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
  run.result.status === 'won'
    ? 'Escaped'
    : run.result.status === 'failed'
      ? 'Failed'
      : run.termination === 'provider_error'
        ? 'Provider error'
        : run.termination === 'token_budget'
          ? 'Token budget exhausted'
          : 'Stopped';
