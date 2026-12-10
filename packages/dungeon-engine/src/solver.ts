import { createGame, step } from './engine.js';
import type { AgentAction, Direction, FixtureId, GameState } from './types.js';

const directions: readonly Direction[] = ['north', 'south', 'east', 'west'];
const actions: readonly AgentAction[] = [
  ...directions.map((direction): AgentAction => ({ type: 'move', direction })),
  ...directions.map((direction): AgentAction => ({
    type: 'open_door',
    direction,
  })),
  { type: 'pick_up' },
];

function signature(state: GameState): string {
  return [
    state.player.x,
    state.player.y,
    state.health,
    state.inventory.keys,
    state.openedDoors.join(','),
    state.collectedKeys.join(','),
    state.triggeredTraps.join(','),
  ].join('|');
}

/** Trusted reference search. Do not import into an agent harness or expose as a tool. */
export function solve(state: GameState): readonly AgentAction[] | null {
  const queue: { state: GameState; path: readonly AgentAction[] }[] = [
    { state, path: [] },
  ];
  const seen = new Set([signature(state)]);
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]!;
    if (current.state.status === 'won') return current.path;
    if (current.state.status !== 'playing') continue;
    for (const action of actions) {
      const result = step(current.state, action);
      if (result.events.some((event) => event.type === 'invalid_action'))
        continue;
      const path = [...current.path, action];
      if (result.state.status === 'won') return path;
      if (result.state.status !== 'playing') continue;
      const key = signature(result.state);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ state: result.state, path });
    }
  }
  return null;
}

export function solveFixture(
  fixture: FixtureId,
  seed: string | number,
): readonly AgentAction[] | null {
  return solve(createGame(fixture, seed));
}
