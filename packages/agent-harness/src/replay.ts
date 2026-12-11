import equal from 'fast-deep-equal';
import enginePackage from '@dungeonbench/dungeon-engine/package.json' with { type: 'json' };
import {
  createGame,
  observe,
  type GameState,
  type Observation,
  fixtureIds,
  legacyFixtureIds,
  step,
  type GameEvent,
} from '@dungeonbench/dungeon-engine';
import { z } from 'zod';

const replaySchema = z.object({
  schemaVersion: z.literal(1),
  engineVersion: z.string(),
  fixture: z.enum(fixtureIds),
  seed: z.string(),
  configuration: z
    .object({ actionBudget: z.number().int().positive().optional() })
    .optional(),
  gameEvents: z.array(z.object({ type: z.string() }).passthrough()),
  result: z.object({
    status: z.enum(['won', 'failed', 'stopped']),
    steps: z.number().int().nonnegative(),
    health: z.number().int().nonnegative(),
  }),
});

export interface ReplayFrame {
  state: GameState;
  observation: Observation;
  events: readonly GameEvent[];
}

/** The optional viewer consumes trusted frames. Discard them if verification fails. */
export function replayRun(
  input: unknown,
  visit?: (frame: ReplayFrame) => void,
) {
  const parsed = replaySchema.safeParse(input);
  if (!parsed.success) throw new Error('Invalid run file');
  const run = parsed.data;
  const legacy =
    run.engineVersion === '0.1.0' &&
    legacyFixtureIds.some((id) => id === run.fixture) &&
    run.configuration?.actionBudget === undefined;
  if (run.engineVersion !== enginePackage.version && !legacy)
    throw new Error(`Replay requires engine version ${run.engineVersion}`);

  let state = createGame(
    run.fixture,
    run.seed,
    run.configuration?.actionBudget,
  );
  visit?.({ state, observation: observe(state), events: [] });
  const events: GameEvent[] = [];
  for (const event of run.gameEvents) {
    if (event.type !== 'action') continue;
    if (state.status !== 'playing')
      throw new Error('Replay contains an action after the game ended');
    const transition = step(state, event.action);
    state = transition.state;
    visit?.(transition);
    events.push(...transition.events);
  }
  const result = {
    status: state.status === 'playing' ? 'stopped' : state.status,
    steps: state.steps,
    health: state.health,
  };
  if (!equal(events, run.gameEvents) || !equal(result, run.result)) {
    throw new Error('Replay does not match the stored events or result');
  }
  return { events, result };
}
