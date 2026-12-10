import type {
  AgentAction,
  Observation,
  Position,
} from '@dungeonbench/dungeon-engine';
import type { TokenUsage, ToolCallRecord } from './run.js';

const positionKey = ({ x, y }: Position): string => `${x},${y}`;

export class Diagnostics {
  private readonly actions = new Set<string>();
  private readonly observations = new Set<string>();
  private readonly positions = new Map<string, number>();
  private readonly context: {
    turn: number;
    promptBytes: number;
    inputTokens: number | null;
  }[] = [];
  private moveIndex = 0;
  private repeatedToolCalls = 0;
  private repeatedObservations = 0;
  private revisits = 0;
  private movementCycles = 0;
  private invalidStreak = 0;
  private longestInvalidStreak = 0;
  private executed = 0;

  constructor(observation: Observation) {
    this.observe(observation);
    this.positions.set(positionKey(observation.position), 0);
  }

  private observe({
    position,
    health,
    status,
    visible,
    inspected,
    inventory,
  }: Observation) {
    const key = JSON.stringify({
      position,
      health,
      status,
      visible,
      inspected,
      inventory,
    });
    if (this.observations.has(key)) this.repeatedObservations++;
    this.observations.add(key);
  }

  recordModel(turn: number, promptBytes: number, inputTokens: number | null) {
    this.context.push({ turn, promptBytes, inputTokens });
  }

  recordTool(
    action: AgentAction | null,
    outcome: ToolCallRecord['outcome'],
    observation: Observation,
  ) {
    this.executed++;
    if (action) {
      const key = JSON.stringify(action);
      if (this.actions.has(key)) this.repeatedToolCalls++;
      this.actions.add(key);
    }
    this.invalidStreak =
      outcome === 'invalid_tool' || outcome === 'invalid_action'
        ? this.invalidStreak + 1
        : 0;
    this.longestInvalidStreak = Math.max(
      this.invalidStreak,
      this.longestInvalidStreak,
    );
    this.observe(observation);
    if (outcome === 'ok' && action?.type === 'move') {
      this.moveIndex++;
      const position = positionKey(observation.position);
      const previous = this.positions.get(position);
      if (previous !== undefined) {
        this.revisits++;
        if (this.moveIndex - previous <= 8) this.movementCycles++;
      }
      this.positions.set(position, this.moveIndex);
    }
  }

  result(usage: TokenUsage, escaped: boolean) {
    const first = this.context[0];
    const last = this.context.at(-1);
    return {
      repeatedToolCalls: this.repeatedToolCalls,
      longestInvalidStreak: this.longestInvalidStreak,
      repeatedObservations: this.repeatedObservations,
      revisits: this.revisits,
      movementCycles: this.movementCycles,
      contextByTurn: this.context,
      promptGrowthBytes:
        first && last ? last.promptBytes - first.promptBytes : null,
      inputTokenGrowth:
        first?.inputTokens != null && last?.inputTokens != null
          ? last.inputTokens - first.inputTokens
          : null,
      inputOutputTokenRatio:
        usage.inputTokens !== null && usage.outputTokens
          ? usage.inputTokens / usage.outputTokens
          : null,
      executedToolCallsPerEscape: escaped ? this.executed : null,
    };
  }
}
