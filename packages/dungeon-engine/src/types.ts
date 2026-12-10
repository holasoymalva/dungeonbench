export type Direction = 'north' | 'south' | 'east' | 'west';
export type Tile = 'wall' | 'floor' | 'door' | 'exit';
export type GameStatus = 'playing' | 'won' | 'failed';
export type FixtureId = 'easy' | 'medium' | 'hard' | 'fork-v1' | 'gallery-v1';

export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface DungeonMap {
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly Tile[];
  readonly keys: readonly number[];
  readonly traps: readonly number[];
}

/** Trusted engine state. Never pass this object to an agent. */
export interface GameState {
  readonly fixture: FixtureId;
  readonly seed: string;
  readonly map: DungeonMap;
  readonly player: Position;
  readonly health: number;
  readonly inventory: { readonly keys: number };
  readonly steps: number;
  readonly maxSteps: number;
  readonly status: GameStatus;
  readonly openedDoors: readonly number[];
  readonly collectedKeys: readonly number[];
  readonly triggeredTraps: readonly number[];
}

export type AgentAction =
  | { readonly type: 'look_around' }
  | { readonly type: 'move'; readonly direction: Direction }
  | { readonly type: 'inspect'; readonly direction?: Direction }
  | { readonly type: 'pick_up' }
  | { readonly type: 'open_door'; readonly direction: Direction }
  | { readonly type: 'check_inventory' };

export interface VisibleCell {
  readonly position: Position;
  readonly tile: Tile;
  readonly key: boolean;
  /** Traps are only disclosed by an explicit inspect action. */
  readonly trap?: boolean;
}

/** The only data an agent may receive from the engine. */
export interface Observation {
  readonly position: Position;
  readonly health: number;
  readonly stepsRemaining: number;
  readonly status: GameStatus;
  readonly visible: readonly VisibleCell[];
  readonly inspected?: VisibleCell;
  readonly inventory?: { readonly keys: number };
}

export type GameEvent =
  | {
      readonly type: 'action';
      readonly step: number;
      readonly action: AgentAction | null;
    }
  | {
      readonly type: 'invalid_action';
      readonly step: number;
      readonly reason: string;
    }
  | { readonly type: 'moved'; readonly step: number; readonly to: Position }
  | {
      readonly type: 'key_picked_up';
      readonly step: number;
      readonly at: Position;
    }
  | {
      readonly type: 'door_opened';
      readonly step: number;
      readonly at: Position;
    }
  | {
      readonly type: 'trap_triggered';
      readonly step: number;
      readonly at: Position;
      readonly damage: number;
    }
  | { readonly type: 'won'; readonly step: number }
  | {
      readonly type: 'failed';
      readonly step: number;
      readonly reason: 'health' | 'step_budget';
    };

export interface StepResult {
  readonly state: GameState;
  readonly observation: Observation;
  readonly events: readonly GameEvent[];
}
