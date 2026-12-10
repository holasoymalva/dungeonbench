import {
  createGame,
  step,
  type AgentAction,
} from '@dungeonbench/dungeon-engine';

const east = { type: 'move', direction: 'east' } as const;
const script: readonly AgentAction[] = [
  { type: 'look_around' },
  { type: 'move', direction: 'north' },
  east,
  { type: 'inspect', direction: 'east' },
  east,
  { type: 'open_door', direction: 'east' },
  { type: 'pick_up' },
  { type: 'check_inventory' },
  { type: 'open_door', direction: 'east' },
  east,
  east,
  east,
];

let state = createGame('easy', 'demo-v1');
console.log('DungeonBench | easy | seed demo-v1');

for (const action of script) {
  const result = step(state, action);
  state = result.state;
  const events = result.events
    .filter((event) => event.type !== 'action')
    .map((event) =>
      event.type === 'invalid_action' ? event.reason : event.type,
    );
  const detail = result.observation.inspected ?? result.observation.inventory;
  console.log(
    String(state.steps).padStart(2, '0'),
    JSON.stringify(action),
    events.join(', ') || (detail ? JSON.stringify(detail) : 'ok'),
  );
}

console.log(
  `Result: ${state.status} | steps: ${state.steps}/${state.maxSteps} | health: ${state.health}`,
);
if (state.status !== 'won') process.exitCode = 1;
