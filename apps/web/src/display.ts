import type { Replay } from './replays.js';
export const number = (n: number | null | undefined, suffix = '') =>
  n == null
    ? '—'
    : new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(n) +
      suffix;
export const runLabel = (run: Replay) =>
  run.model ??
  (run.provenance === 'scripted' ? 'Scripted knight' : 'Recorded agent');
export const status = (run: Replay) =>
  ({ won: 'Escaped', failed: 'Failed', stopped: 'Stopped' })[run.result.status];
