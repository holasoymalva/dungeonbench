import { fixtures } from './fixtures.js';
import type {
  AgentAction,
  Direction,
  DungeonMap,
  FixtureId,
  GameEvent,
  GameState,
  Observation,
  Position,
  StepResult,
  Tile,
  VisibleCell,
} from './types.js';

const directions: Readonly<Record<Direction, Position>> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
};

function freeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value))
    return value;
  const copy = Array.isArray(value)
    ? value.map(freeze)
    : Object.fromEntries(
        Object.entries(value).map(([key, child]) => [key, freeze(child)]),
      );
  return Object.freeze(copy) as T;
}

function randomSeed(seed: string): () => number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++)
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  return () => {
    hash = (hash + 0x6d2b79f5) | 0;
    let value = hash;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function isDirection(value: unknown): value is Direction {
  return typeof value === 'string' && Object.hasOwn(directions, value);
}

function parseAction(input: unknown): AgentAction | null {
  if (input === null || typeof input !== 'object' || Array.isArray(input))
    return null;
  const { type, direction } = input as Record<string, unknown>;
  switch (type) {
    case 'look_around':
    case 'pick_up':
    case 'check_inventory':
      return { type };
    case 'move':
    case 'open_door':
      return isDirection(direction) ? { type, direction } : null;
    case 'inspect':
      return direction === undefined
        ? { type }
        : isDirection(direction)
          ? { type, direction }
          : null;
    default:
      return null;
  }
}

function index(map: DungeonMap, position: Position): number {
  return position.y * map.width + position.x;
}

function at(position: Position, direction: Direction): Position {
  const delta = directions[direction];
  return { x: position.x + delta.x, y: position.y + delta.y };
}

function tileAt(state: GameState, position: Position): Tile {
  if (
    position.x < 0 ||
    position.y < 0 ||
    position.x >= state.map.width ||
    position.y >= state.map.height
  )
    return 'wall';
  const tile = state.map.tiles[index(state.map, position)] ?? 'wall';
  return tile === 'door' &&
    state.openedDoors.includes(index(state.map, position))
    ? 'floor'
    : tile;
}

function cell(
  state: GameState,
  position: Position,
  inspect = false,
): VisibleCell {
  const id = index(state.map, position);
  const result: VisibleCell = {
    position,
    tile: tileAt(state, position),
    key:
      tileAt(state, position) !== 'wall' &&
      state.map.keys.includes(id) &&
      !state.collectedKeys.includes(id),
  };
  return inspect
    ? {
        ...result,
        trap:
          result.tile !== 'wall' &&
          state.map.traps.includes(id) &&
          !state.triggeredTraps.includes(id),
      }
    : result;
}

export function observe(state: GameState, action?: AgentAction): Observation {
  const visible = [
    state.player,
    ...Object.keys(directions).map((direction) =>
      at(state.player, direction as Direction),
    ),
  ]
    .filter(
      (position) =>
        position.x >= 0 &&
        position.y >= 0 &&
        position.x < state.map.width &&
        position.y < state.map.height,
    )
    .map((position) => cell(state, position));
  const base: Observation = {
    position: state.player,
    health: state.health,
    stepsRemaining: Math.max(0, state.maxSteps - state.steps),
    status: state.status,
    visible,
  };
  if (
    action?.type === 'inspect' &&
    (action.direction === undefined || isDirection(action.direction))
  ) {
    const target = action.direction
      ? at(state.player, action.direction)
      : state.player;
    return freeze({ ...base, inspected: cell(state, target, true) });
  }
  if (action?.type === 'check_inventory')
    return freeze({ ...base, inventory: { ...state.inventory } });
  return freeze(base);
}

export function createGame(
  fixture: FixtureId,
  seed: string | number,
  actionBudget?: number,
): GameState {
  if (!Object.hasOwn(fixtures, fixture)) throw new Error('Unknown fixture');
  const definition = fixtures[fixture];
  if (
    actionBudget !== undefined &&
    (!Number.isSafeInteger(actionBudget) || actionBudget < 1)
  ) {
    throw new RangeError('Action budget must be a positive integer');
  }
  const width = definition.layout[0]?.length ?? 0;
  if (!width || definition.layout.some((row) => row.length !== width))
    throw new Error('Invalid fixture layout');
  const tiles: Tile[] = [];
  const keys: number[] = [];
  const candidates: number[] = [];
  let spawn: Position | undefined;
  for (const [y, row] of definition.layout.entries()) {
    for (const [x, symbol] of [...row].entries()) {
      const id = y * width + x;
      if (symbol === 'S') spawn = { x, y };
      if (symbol === 'K') keys.push(id);
      if (symbol === '^') candidates.push(id);
      if (!'#.SKDE^'.includes(symbol))
        throw new Error(`Unknown fixture symbol: ${symbol}`);
      tiles.push(
        symbol === '#'
          ? 'wall'
          : symbol === 'D'
            ? 'door'
            : symbol === 'E'
              ? 'exit'
              : 'floor',
      );
    }
  }
  if (!spawn || candidates.length < definition.trapCount)
    throw new Error('Invalid fixture features');
  const random = randomSeed(`${fixture}:${String(seed)}`);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  return freeze({
    fixture,
    seed: String(seed),
    map: {
      width,
      height: definition.layout.length,
      tiles,
      keys,
      traps: candidates.slice(0, definition.trapCount).sort((a, b) => a - b),
    },
    player: spawn,
    health: definition.initialHealth,
    inventory: { keys: 0 },
    steps: 0,
    maxSteps: actionBudget ?? definition.maxSteps,
    status: 'playing',
    openedDoors: [],
    collectedKeys: [],
    triggeredTraps: [],
  });
}

export function step(state: GameState, input: unknown): StepResult {
  if (state.status !== 'playing') {
    return freeze({
      state,
      observation: observe(state),
      events: [
        { type: 'invalid_action', step: state.steps, reason: 'Game is over' },
      ],
    });
  }
  const turn = state.steps + 1;
  const action = parseAction(input);
  const events: GameEvent[] = [{ type: 'action', step: turn, action }];
  let next: GameState = { ...state, steps: turn };
  const invalid = (reason: string): void => {
    events.push({ type: 'invalid_action', step: turn, reason });
  };
  switch (action?.type) {
    case 'look_around':
    case 'check_inventory':
    case 'inspect':
      break;
    case 'move': {
      const target = at(state.player, action.direction);
      const tile = tileAt(state, target);
      if (tile === 'wall') {
        invalid('Wall');
        break;
      }
      if (tile === 'door') {
        invalid('Locked door');
        break;
      }
      next = { ...next, player: target };
      events.push({ type: 'moved', step: turn, to: target });
      const id = index(state.map, target);
      if (state.map.traps.includes(id) && !state.triggeredTraps.includes(id)) {
        next = {
          ...next,
          health: state.health - 1,
          triggeredTraps: [...state.triggeredTraps, id],
        };
        events.push({
          type: 'trap_triggered',
          step: turn,
          at: target,
          damage: 1,
        });
      }
      if (tile === 'exit' && next.health > 0) {
        next = { ...next, status: 'won' };
        events.push({ type: 'won', step: turn });
      }
      break;
    }
    case 'pick_up': {
      const id = index(state.map, state.player);
      if (!state.map.keys.includes(id) || state.collectedKeys.includes(id)) {
        invalid('No key here');
        break;
      }
      next = {
        ...next,
        inventory: { keys: state.inventory.keys + 1 },
        collectedKeys: [...state.collectedKeys, id],
      };
      events.push({ type: 'key_picked_up', step: turn, at: state.player });
      break;
    }
    case 'open_door': {
      const target = at(state.player, action.direction);
      if (tileAt(state, target) !== 'door') {
        invalid('No locked door there');
        break;
      }
      if (state.inventory.keys === 0) {
        invalid('Missing key');
        break;
      }
      next = {
        ...next,
        inventory: { keys: state.inventory.keys - 1 },
        openedDoors: [...state.openedDoors, index(state.map, target)],
      };
      events.push({ type: 'door_opened', step: turn, at: target });
      break;
    }
    default:
      invalid('Malformed or unknown action');
  }
  if (next.status === 'playing' && next.health <= 0) {
    next = { ...next, status: 'failed' };
    events.push({ type: 'failed', step: turn, reason: 'health' });
  } else if (next.status === 'playing' && turn >= next.maxSteps) {
    next = { ...next, status: 'failed' };
    events.push({ type: 'failed', step: turn, reason: 'step_budget' });
  }
  next = freeze(next);
  return freeze({
    state: next,
    observation: observe(next, action ?? undefined),
    events,
  });
}
