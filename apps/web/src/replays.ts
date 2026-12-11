import {
  budgets,
  diagnostics,
  recordedSpans,
  publicReplay,
  runSource,
  strategy,
  usage,
  type TraceSpan,
} from '@dungeonbench/benchmark/public';
import type { RunRecord } from '@dungeonbench/agent-harness';
import {
  replayRun,
  type ReplayFrame,
} from '@dungeonbench/agent-harness/replay';
import type {
  GameEvent,
  VisibleCell,
  AgentAction,
} from '@dungeonbench/dungeon-engine';
import { z } from 'zod';
import fork from './demos/fork-v1.json' with { type: 'json' };
import easy from './demos/easy.json' with { type: 'json' };
import gallery from './demos/gallery-v1.json' with { type: 'json' };

export const fixtureNames = {
  easy: 'The Iron Passage',
  medium: 'The Ashen Crossing',
  hard: 'The Sunken Hall',
  'fork-v1': 'The Cinder Keep',
  'gallery-v1': 'The Hollow Gallery',
};
export const cellId = (x: number, y: number) => x + ',' + y;
const text = z.string().max(256);
const count = z.number().int().nonnegative();
const metadata = z.object({
  engineVersion: text,
  fixture: text,
  harness: z.object({ strategy }).optional(),
  harnessVersion: text.optional(),
  runId: text.optional(),
  conversationId: text.optional(),
  diagnostics: diagnostics.optional(),
  source: runSource.optional(),
  modelId: text.optional(),
  provider: text.optional(),
  benchmark: z
    .object({ source: z.enum(['provider', 'scripted', 'mock']) })
    .optional(),
  configuration: budgets.optional(),
  usage: usage.optional(),
  modelCalls: count.optional(),
  durationMs: z.number().nonnegative().optional(),
  reportedCost: z
    .object({
      amount: z.number().nonnegative(),
      currency: z.string().regex(/^[A-Z]{3}$/),
    })
    .nullable()
    .optional(),
  terminationReason: text.optional(),
  telemetry: z.object({ traceId: text.nullable() }).optional(),
  gameEvents: z.array(z.unknown()).max(4096),
});

export interface Frame extends ReplayFrame {
  memory: ReadonlyMap<string, VisibleCell>;
  action: AgentAction | null;
  detail: string;
  kind: 'ok' | 'error' | 'reward' | 'info';
}

function feedback(
  events: readonly GameEvent[],
  observation: ReplayFrame['observation'],
): Pick<Frame, 'detail' | 'kind'> {
  for (const event of [...events].reverse()) {
    switch (event.type) {
      case 'won':
        return { detail: 'Exit reached', kind: 'reward' };
      case 'failed':
        return {
          detail:
            event.reason === 'health'
              ? 'Health depleted'
              : 'Action budget exhausted',
          kind: 'error',
        };
      case 'invalid_action':
        return { detail: event.reason, kind: 'error' };
      case 'key_picked_up':
        return { detail: 'Key collected', kind: 'reward' };
      case 'door_opened':
        return { detail: 'Door unlocked', kind: 'reward' };
      case 'trap_triggered':
        return { detail: 'Trap triggered', kind: 'error' };
      case 'moved':
        return {
          detail: 'Moved to ' + event.to.x + ', ' + event.to.y,
          kind: 'ok',
        };
    }
  }
  const { inspected, inventory } = observation;
  if (inspected)
    return {
      detail: inspected.trap ? 'Trap detected' : inspected.tile + ' · clear',
      kind: 'info',
    };
  if (inventory)
    return {
      detail:
        inventory.keys +
        ' ' +
        (inventory.keys === 1 ? 'key' : 'keys') +
        ' carried',
      kind: 'info',
    };
  return {
    detail: events.length
      ? observation.visible.length + ' visible tiles'
      : 'Entered dungeon',
    kind: 'info',
  };
}

export function loadReplay(input: unknown, scripted = false) {
  const isPublic =
    input !== null && typeof input === 'object' && 'publicVersion' in input;
  const exported = isPublic ? publicReplay.parse(input) : null;
  const raw = input as Partial<RunRecord> | null;
  let spans: TraceSpan[] = [];
  if (exported) spans = exported.spans ?? [];
  else if (
    Array.isArray(raw?.executionEvents) &&
    raw.executionEvents.length <= 8192
  ) {
    try {
      spans = recordedSpans(raw.executionEvents);
    } catch {
      /* Unsupported diagnostics leave gameplay available. */
    }
  }
  const meta = metadata.safeParse(exported ?? input);
  if (!meta.success)
    throw new Error(
      'Choose a DungeonBench run JSON (up to 4,096 game events).',
    );
  const frames: Frame[] = [];
  const memory = new Map<string, VisibleCell>();
  const { result } = replayRun(exported ?? input, (frame) => {
    const { observation, events } = frame;
    for (const cell of observation.visible) {
      const key = cellId(cell.position.x, cell.position.y);
      const previous = memory.get(key);
      memory.set(
        key,
        previous?.trap === undefined ? cell : { ...cell, trap: previous.trap },
      );
    }
    if (observation.inspected) {
      const cell = observation.inspected;
      memory.set(cellId(cell.position.x, cell.position.y), cell);
    }
    for (const event of events) {
      if (event.type === 'trap_triggered') {
        const key = cellId(event.at.x, event.at.y);
        memory.set(key, { ...memory.get(key)!, trap: false });
      }
    }
    const action = events.find((e) => e.type === 'action')?.action ?? null;
    frames.push({
      ...frame,
      memory: new Map(memory),
      action,
      ...feedback(events, observation),
    });
  });
  const data = meta.data;
  const initial = frames[0]!.state;
  const fixture = initial.fixture;
  const source =
    data.source ?? data.benchmark?.source ?? (scripted ? 'scripted' : null);
  return {
    frames,
    result,
    fixture,
    engineVersion: data.engineVersion,
    title: fixtureNames[fixture],
    source:
      source === 'scripted'
        ? scripted
          ? 'Scripted demo'
          : 'Scripted run'
        : source === 'mock'
          ? 'Mock run'
          : source === 'provider'
            ? 'Provider run'
            : 'Imported run',
    provenance: source,
    budgeted:
      data.configuration?.tokenBudget !== undefined &&
      data.configuration.maxModelTurns !== undefined &&
      data.configuration.timeoutMs !== undefined,
    runId: data.runId ?? null,
    conversationId: data.conversationId ?? null,
    harness: data.harness?.strategy ?? null,
    harnessVersion: data.harnessVersion ?? null,
    usage: data.usage,
    diagnostics: data.diagnostics,
    spans,
    matchKey: JSON.stringify([
      data.engineVersion,
      fixture,
      initial.map,
      initial.player,
      initial.health,
      initial.maxSteps,
      data.configuration?.tokenBudget,
      data.configuration?.maxModelTurns,
      data.configuration?.timeoutMs,
      source,
      data.harnessVersion,
    ]),
    model: data.modelId ?? null,
    provider: data.provider ?? null,
    tokens: data.usage?.totalTokens ?? null,
    tokenBudget: data.configuration?.tokenBudget ?? null,
    modelCalls: data.modelCalls ?? null,
    durationMs: data.durationMs ?? null,
    cost: data.reportedCost ?? null,
    traceId: data.telemetry?.traceId ?? null,
    termination: data.terminationReason ?? result.status,
  };
}
export type Replay = ReturnType<typeof loadReplay>;
export const compatible = (first: Replay, second: Replay) =>
  first.matchKey === second.matchKey &&
  (first.provenance === 'scripted' ||
    (first.budgeted &&
      second.budgeted &&
      first.harnessVersion !== null &&
      first.harness !== null &&
      second.harness !== null));

export function actionTimes(run: Replay) {
  const offsets = [0];
  if (run.durationMs === null || run.frames.length === 1) return null;
  for (const span of run.spans) {
    if (span.kind !== 'tool' || span.actionIndex == null) continue;
    if (span.actionIndex !== offsets.length || span.startedAtMs === undefined)
      return null;
    const end = span.startedAtMs + span.durationMs;
    if (end < offsets.at(-1)! || end > run.durationMs) return null;
    offsets.push(end);
  }
  return offsets.length === run.frames.length ? offsets : null;
}
export const demos = [fork, easy, gallery].map((data) =>
  loadReplay(data, true),
);
export function actionText(action: AgentAction | null) {
  if (!action) return 'invalid_action()';
  return (
    action.type +
    '(' +
    ('direction' in action ? (action.direction ?? '') : '') +
    ')'
  );
}
