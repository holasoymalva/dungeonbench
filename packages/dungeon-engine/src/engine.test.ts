import { describe, expect, it } from 'vitest';
import {
  createGame,
  fixtureIds,
  observe,
  step,
  type AgentAction,
  type GameState,
} from './index.js';
import { solve, solveFixture } from './solver.js';

const east = { type: 'move', direction: 'east' } as const;
const west = { type: 'move', direction: 'west' } as const;
const south = { type: 'move', direction: 'south' } as const;
const openEast = { type: 'open_door', direction: 'east' } as const;
const pickup = { type: 'pick_up' } as const;
const look = { type: 'look_around' } as const;
const easyPath = [east, east, pickup, openEast, east, east, east] as const;

function play(initial: GameState, actions: readonly unknown[]) {
  let state = initial;
  return actions.map((action) => {
    const result = step(state, action);
    state = result.state;
    return result;
  });
}

describe('reproducibility', () => {
  it('reproduces the full state, observations and events, including after JSON restoration', () => {
    const initial = createGame('easy', 'example');
    const actions = [look, ...easyPath];
    const first = play(initial, actions);
    expect(play(createGame('easy', 'example'), actions)).toEqual(first);
    const restored: GameState = JSON.parse(JSON.stringify(first[2]!.state));
    expect(play(restored, actions.slice(3))).toEqual(first.slice(3));
    expect(Object.isFrozen(restored.player)).toBe(false);
  });

  it('preserves prior state and does not mutate or freeze caller actions', () => {
    const initial = createGame('easy', 7);
    const snapshot = JSON.stringify(initial);
    const action: AgentAction = { ...east };
    const result = step(initial, action);
    expect(JSON.stringify(initial)).toBe(snapshot);
    expect(Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(result.state)).toBe(true);
    expect(Object.isFrozen(result.state.map.tiles)).toBe(true);
    expect(Object.isFrozen(result.state.player)).toBe(true);
    expect(Object.isFrozen(result.observation.visible)).toBe(true);
    expect(Object.isFrozen(result.events[0])).toBe(true);
  });

  it('places traps reproducibly while varying the map across seeds', () => {
    const maps = Array.from(
      { length: 32 },
      (_, seed) => createGame('hard', seed).map,
    );
    expect(new Set(maps.map(({ traps }) => traps.join(','))).size).toBe(3);
    expect(createGame('hard', '0').map).toEqual(maps[0]);
  });
});

describe('movement and inventory', () => {
  it('spawns on a floor tile and rejects wall collisions', () => {
    const state = createGame('easy', 1);
    const blocked = step(state, west);
    expect(blocked.state.player).toEqual({ x: 1, y: 1 });
    expect(blocked.state.steps).toBe(1);
    expect(blocked.events).toContainEqual({
      type: 'invalid_action',
      step: 1,
      reason: 'Wall',
    });
    const moved = step(blocked.state, east);
    expect(moved.events).toContainEqual({
      type: 'moved',
      step: 2,
      to: { x: 2, y: 1 },
    });
  });

  it('requires a carried key to open a door and consumes that key once', () => {
    const initial = createGame('easy', 1);
    const results = play(initial, [
      east,
      east,
      east,
      openEast,
      pickup,
      pickup,
      { type: 'check_inventory' },
      openEast,
      openEast,
      east,
      west,
      east,
    ]);
    expect(results[2]?.events.at(-1)).toMatchObject({ reason: 'Locked door' });
    expect(results[3]?.events.at(-1)).toMatchObject({ reason: 'Missing key' });
    expect(results[4]?.events.at(-1)).toMatchObject({ type: 'key_picked_up' });
    expect(results[5]?.events.at(-1)).toMatchObject({ reason: 'No key here' });
    expect(results[6]?.observation.inventory).toEqual({ keys: 1 });
    expect(results[7]?.events.at(-1)).toMatchObject({ type: 'door_opened' });
    expect(results[7]?.state.inventory.keys).toBe(0);
    expect(results[8]?.events.at(-1)).toMatchObject({
      reason: 'No locked door there',
    });
    expect(results[11]?.state.player).toEqual({ x: 4, y: 1 });
  });

  it.each([
    null,
    'move',
    [],
    {},
    { type: 'warp' },
    { type: 'move' },
    { type: 'inspect', direction: 'toString' },
    { type: 'open_door', direction: 'up' },
  ])('rejects malformed action %j and spends a step', (action) => {
    const initial = createGame('easy', 1);
    const result = step(initial, action);
    expect(result.events).toEqual([
      { type: 'action', step: 1, action: null },
      {
        type: 'invalid_action',
        step: 1,
        reason: 'Malformed or unknown action',
      },
    ]);
    expect(result.state).toEqual({ ...initial, steps: 1 });
    expect(result.observation.inspected).toBeUndefined();
  });
});

describe('visibility and traps', () => {
  it('exposes only the current tile and orthogonal neighbors, without hidden metadata', () => {
    const state = createGame('hard', 1);
    const observation = observe(state);
    expect(Object.keys(observation).sort()).toEqual([
      'health',
      'position',
      'status',
      'stepsRemaining',
      'visible',
    ]);
    expect(observation.visible.map(({ position }) => position)).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 1, y: 2 },
      { x: 2, y: 1 },
      { x: 0, y: 1 },
    ]);
    expect(
      observation.visible.every((cell) => !cell.key && !('trap' in cell)),
    ).toBe(true);
    expect(observation.visible.some((cell) => cell.tile === 'exit')).toBe(
      false,
    );
    expect(
      step(state, { type: 'inspect', x: 16, y: 1 }).observation.inspected
        ?.position,
    ).toEqual(state.player);
  });

  it('reveals a trap through inspect and triggers it only on the first entry', () => {
    const initial = Array.from({ length: 32 }, (_, seed) =>
      createGame('hard', seed),
    ).find((state) => state.map.traps.includes(state.map.width + 4))!;
    const result = play(initial, [
      east,
      east,
      { type: 'inspect', direction: 'east' },
      east,
      west,
      east,
    ]);
    expect(
      result[1]?.observation.visible.find(({ position }) => position.x === 4),
    ).not.toHaveProperty('trap');
    expect(result[2]?.observation.inspected).toMatchObject({
      position: { x: 4, y: 1 },
      trap: true,
    });
    expect(result[3]?.events.at(-1)).toMatchObject({
      type: 'trap_triggered',
      damage: 1,
    });
    expect(result[3]?.state.health).toBe(2);
    expect(result[5]?.state.health).toBe(2);
    expect(result[5]?.events.map(({ type }) => type)).toEqual([
      'action',
      'moved',
    ]);
  });
});

describe('terminal states and fixture solvability', () => {
  it('wins on the exit even if the move spends the last step', () => {
    const initial = createGame('easy', 'final-step');
    const actions = [
      ...Array<AgentAction>(initial.maxSteps - easyPath.length).fill(look),
      ...easyPath,
    ];
    const result = play(initial, actions).at(-1)!;
    expect(result.state.status).toBe('won');
    expect(result.observation.stepsRemaining).toBe(0);
    expect(result.events.at(-1)).toEqual({
      type: 'won',
      step: initial.maxSteps,
    });
    expect(step(result.state, west).state).toBe(result.state);
  });

  it('fails when the step budget is exhausted, including on an invalid action', () => {
    const initial = createGame('easy', 1);
    const result = play(initial, [
      ...Array(initial.maxSteps - 1).fill(look),
      null,
    ]).at(-1)!;
    expect(result.events.at(-1)).toEqual({
      type: 'failed',
      step: initial.maxSteps,
      reason: 'step_budget',
    });
    expect(result.state.status).toBe('failed');
    expect(solve(result.state)).toBeNull();
    expect(step(result.state, look).state).toBe(result.state);
  });

  it('fails on lethal trap damage', () => {
    const initial = createGame('medium', 'lethal');
    const trapX = initial.map.traps[0]! % initial.map.width;
    const results = play(initial, [
      east,
      east,
      south,
      south,
      pickup,
      east,
      openEast,
      east,
      east,
      ...Array<AgentAction>(trapX - 6).fill(east),
      south,
    ]);
    const result = results.at(-1)!;
    expect(result.state.health).toBe(0);
    expect(result.state.status).toBe('failed');
    expect(result.events.slice(-2)).toMatchObject([
      { type: 'trap_triggered' },
      { type: 'failed', reason: 'health' },
    ]);
  });

  it.each(fixtureIds)(
    'finds a deterministic winning path for all %s layouts',
    (fixture) => {
      const variants = new Map<string, GameState>();
      for (let seed = 0; seed < 64; seed++) {
        const state = createGame(fixture, seed);
        variants.set(state.map.traps.join(','), state);
      }
      const expectedVariants = {
        easy: 1,
        medium: 2,
        hard: 3,
        'fork-v1': 2,
        'gallery-v1': 2,
      };
      expect(variants.size).toBe(expectedVariants[fixture]);
      for (const state of variants.values()) {
        const path = solve(state);
        expect(path).not.toBeNull();
        expect(path).toEqual(solveFixture(fixture, state.seed));
        const final = play(state, path!).at(-1)?.state;
        expect(final?.status).toBe('won');
        expect(final?.steps).toBeLessThanOrEqual(state.maxSteps);
      }
    },
  );
});
