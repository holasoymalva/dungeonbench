import { publicCatalog } from '@dungeonbench/benchmark/public';
import { loadReplay } from './replays.js';
import example from './demos/fork-alternate.json' with { type: 'json' };

export const alternate = loadReplay(example, true);
export function readCatalog(input: unknown) {
  const result = publicCatalog.parse(input);
  return {
    report: result.report,
    runs: result.runs.map((run) => loadReplay(run)),
  };
}
