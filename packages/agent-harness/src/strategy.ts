import type {
  AgentAction,
  Observation,
  Position,
  VisibleCell,
} from '@dungeonbench/dungeon-engine';
import { z } from 'zod';

export const strategies = ['baseline-v1', 'optimized-v1'] as const;

export const harnessStrategySchema = z
  .strictObject({
    strategy: z.enum(strategies).default('baseline-v1'),
    flags: z
      .strictObject({
        showRemainingModelTurns: z.boolean().default(false),
        showRemainingMeasuredTokens: z.boolean().default(false),
        compactHistory: z.boolean().default(false),
      })
      .prefault({}),
  })
  .superRefine(({ strategy, flags }, context) => {
    if (strategy === 'baseline-v1' && Object.values(flags).some(Boolean)) {
      context.addIssue({
        code: 'custom',
        path: ['flags'],
        message: 'baseline-v1 cannot enable experimental flags',
      });
    }
  });

export type HarnessSelection = z.input<typeof harnessStrategySchema>;
export type HarnessConfiguration = z.output<typeof harnessStrategySchema>;

export type HistoryEntry =
  | {
      readonly observation: Observation;
    }
  | {
      readonly action: AgentAction | null;
      readonly feedback: string;
      readonly observation: Observation;
    };

export interface PreparedPrompt {
  baseline: string;
  sent: string;
  historyEntries: number;
  compactedEntries: number;
  compactionApplied: boolean;
  memoryVisitedPositions: number;
  memoryDiscoveredCells: number;
}

const cellKey = ({ x, y }: Position): string => `${x},${y}`;

function recordCell(
  cells: Map<
    string,
    { tile: VisibleCell['tile']; key: boolean; trap?: boolean }
  >,
  cell: VisibleCell,
  includeWall: boolean,
) {
  if (!includeWall && cell.tile === 'wall' && cell.trap === undefined) return;
  const key = cellKey(cell.position);
  const previous = cells.get(key);
  const trap = cell.trap ?? previous?.trap;
  cells.set(key, {
    tile: cell.tile,
    key: cell.key,
    ...(trap === undefined ? {} : { trap }),
  });
}

function formatCell(
  coord: string,
  cell: { tile: VisibleCell['tile']; key: boolean; trap?: boolean },
): string {
  const parts: string[] = [coord, cell.tile];
  if (cell.key) parts.push('key');
  if (cell.trap === true) parts.push('trap');
  else if (cell.trap === false) parts.push('safe');
  return parts.join(':');
}

function compactHistoryEntries(history: readonly HistoryEntry[]) {
  const older = history.slice(0, -1);
  const latest = history[history.length - 1]!;
  const visitedSet = new Set<string>();
  const discoveredCells = new Map<
    string,
    { tile: VisibleCell['tile']; key: boolean; trap?: boolean }
  >();
  let lastKnownInventory: Observation['inventory'] | undefined;
  const priorSteps: {
    action: AgentAction | null;
    feedback: string;
    position: Position;
    health: number;
  }[] = [];

  for (const entry of older) {
    const { observation } = entry;
    visitedSet.add(cellKey(observation.position));
    for (const cell of observation.visible) {
      recordCell(discoveredCells, cell, false);
    }
    if (observation.inspected) {
      recordCell(discoveredCells, observation.inspected, true);
    }
    if (observation.inventory) {
      lastKnownInventory = observation.inventory;
    }
    if ('action' in entry) {
      priorSteps.push({
        action: entry.action,
        feedback: entry.feedback,
        position: observation.position,
        health: observation.health,
      });
    }
  }

  // Keep discovered memory consistent with the latest observation (e.g., collected keys, opened doors, new inspections).
  for (const cell of latest.observation.visible) {
    if (discoveredCells.has(cellKey(cell.position))) {
      recordCell(discoveredCells, cell, true);
    }
  }
  if (latest.observation.inspected) {
    recordCell(discoveredCells, latest.observation.inspected, true);
  }

  const visited = [...visitedSet];
  const discovered = [...discoveredCells.entries()].map(([coord, cell]) =>
    formatCell(coord, cell),
  );
  const memory = {
    visited,
    discovered,
    ...(lastKnownInventory && !latest.observation.inventory
      ? { lastKnownInventory }
      : {}),
  };

  return {
    payload: { memory, priorSteps, latest },
    compactedEntries: older.length,
    memoryVisitedPositions: visited.length,
    memoryDiscoveredCells: discovered.length,
  };
}

export function preparePrompt(
  history: readonly HistoryEntry[],
  configuration: HarnessConfiguration,
  remaining: { modelTurnsAfterCurrent: number; measuredTokens: number | null },
): PreparedPrompt {
  const baseline = JSON.stringify(history);
  const {
    showRemainingModelTurns,
    showRemainingMeasuredTokens,
    compactHistory,
  } = configuration.flags;
  const budgets =
    showRemainingModelTurns || showRemainingMeasuredTokens
      ? {
          ...(showRemainingModelTurns
            ? {
                modelTurnsAfterCurrentRequest: remaining.modelTurnsAfterCurrent,
              }
            : {}),
          ...(showRemainingMeasuredTokens
            ? {
                measuredTokensRemainingBeforeCurrentRequest:
                  remaining.measuredTokens,
              }
            : {}),
        }
      : undefined;

  if (compactHistory && history.length > 1) {
    const compacted = compactHistoryEntries(history);
    const sent = JSON.stringify(
      budgets ? { ...compacted.payload, budgets } : compacted.payload,
    );
    return {
      baseline,
      sent,
      historyEntries: history.length,
      compactedEntries: compacted.compactedEntries,
      compactionApplied: true,
      memoryVisitedPositions: compacted.memoryVisitedPositions,
      memoryDiscoveredCells: compacted.memoryDiscoveredCells,
    };
  }

  const sent = budgets ? JSON.stringify({ history, budgets }) : baseline;
  return {
    baseline,
    sent,
    historyEntries: history.length,
    compactedEntries: 0,
    compactionApplied: false,
    memoryVisitedPositions: 0,
    memoryDiscoveredCells: 0,
  };
}
