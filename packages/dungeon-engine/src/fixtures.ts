import type { FixtureId } from './types.js';

export interface FixtureDefinition {
  readonly id: FixtureId;
  readonly difficulty: number;
  readonly layout: readonly string[];
  readonly trapCount: number;
  readonly initialHealth: number;
  readonly maxSteps: number;
}

/** # wall, . floor, S spawn, K key, D locked door, E exit, ^ possible trap. */
export const fixtures: Readonly<Record<FixtureId, FixtureDefinition>> = {
  easy: {
    id: 'easy',
    difficulty: 1,
    layout: ['#########', '#S.KD.E.#', '#########'],
    trapCount: 0,
    initialHealth: 3,
    maxSteps: 16,
  },
  medium: {
    id: 'medium',
    difficulty: 2,
    layout: [
      '###########',
      '#S..#...E.#',
      '#.#.#.#####',
      '#.#K.D....#',
      '#...#..^^.#',
      '###########',
    ],
    trapCount: 1,
    initialHealth: 1,
    maxSteps: 32,
  },
  hard: {
    id: 'hard',
    difficulty: 3,
    layout: ['##################', '#S..^K.D.^.^K.D.E#', '##################'],
    trapCount: 2,
    initialHealth: 3,
    maxSteps: 34,
  },
};

export const fixtureIds: readonly FixtureId[] = ['easy', 'medium', 'hard'];
