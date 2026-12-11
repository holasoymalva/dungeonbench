import { useState } from 'react';
import type { PublicReport } from '@dungeonbench/benchmark/public';
import { number } from './display.js';

type Row = PublicReport['models'][number];
const columns = {
  Model: (r: Row) => r.modelId,
  Provider: (r: Row) => r.provider,
  Harness: (r: Row) => r.harness.strategy,
  'Escape rate': (r: Row) => r.successRate,
  Samples: (r: Row) => r.recorded,
  'Median tokens': (r: Row) => r.allRuns.totalTokens.median,
  'Median latency': (r: Row) => r.allRuns.modelLatencyMs.median,
  'Median tool calls': (r: Row) => r.allRuns.toolCalls.median,
  'Invalid actions': (r: Row) => r.invalidActions,
  'Median cost / source': (r: Row) =>
    r.allRunCost.bySourceAndCurrency[0]?.median ?? null,
};
type Column = keyof typeof columns;

export function Leaderboard({ reports }: { reports: PublicReport[] }) {
  const [selection, select] = useState(0),
    [key, setKey] = useState<Column>('Escape rate'),
    [descending, setDescending] = useState(true);
  const report = reports[selection];
  const complete =
    report &&
    report.recordedTrials > 0 &&
    report.recordedTrials === report.plannedTrials;
  const currency = new Set(
    report?.models.flatMap((row) =>
      row.allRunCost.bySourceAndCurrency.map((cost) => cost.currency),
    ),
  );
  const comparableCosts = currency.size === 1;
  const sortedKey =
    key === 'Median cost / source' && !comparableCosts ? 'Escape rate' : key;
  const rows = complete
    ? [...report.models].sort((a, b) => {
        const x = columns[sortedKey](a),
          y = columns[sortedKey](b);
        if (x === null || y === null)
          return Number(x === null) - Number(y === null);
        return (
          (descending ? -1 : 1) *
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y)))
        );
      })
    : [];
  return (
    <>
      <div className="viewintro">
        <h1>Leaderboard</h1>
        <p>
          Measured provider results by experiment, with one sortable column per
          metric. Provider errors and execution stops count as unsuccessful.
        </p>
      </div>
      {report && (
        <label className="cohortPicker">
          Experiment{' '}
          <select value={selection} onChange={(e) => select(+e.target.value)}>
            {reports.map((cohort, i) => (
              <option key={cohort.experimentId} value={i}>
                {cohort.experimentId}
              </option>
            ))}
          </select>
        </label>
      )}
      {!complete ? (
        <section className="panel sectionBlock">
          <h2>
            {report ? 'Cohort still recording' : 'No verified provider results'}
          </h2>
          <p>
            {report
              ? report.recordedTrials +
                ' of ' +
                report.plannedTrials +
                ' trials recorded. Rankings appear when the frozen cohort is complete.'
              : 'Load a public catalog exported from a completed provider experiment. Scripted and mock runs are excluded.'}
          </p>
        </section>
      ) : (
        <>
          <p className="cohortDetails">
            {report.recordedTrials} trials · {report.distinctLayoutsPlanned}{' '}
            layouts · engine {report.engineVersion} · harness{' '}
            {report.harnessVersion}. Median latency is per model call.
          </p>
          <div className="panel tableScroll">
            <table>
              <thead>
                <tr>
                  {(Object.keys(columns) as Column[]).map((label) =>
                    label === 'Median cost / source' && !comparableCosts ? (
                      <th key={label}>{label}</th>
                    ) : (
                      <th
                        key={label}
                        aria-sort={
                          sortedKey === label
                            ? descending
                              ? 'descending'
                              : 'ascending'
                            : 'none'
                        }
                      >
                        <button
                          onClick={() => {
                            setKey(label as Column);
                            setDescending(
                              sortedKey === label
                                ? !descending
                                : label === 'Escape rate',
                            );
                          }}
                        >
                          {label}
                          {sortedKey === label
                            ? descending
                              ? ' ↓'
                              : ' ↑'
                            : ''}
                        </button>
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={[row.provider, row.modelId, row.variantId].join('|')}
                  >
                    {(Object.keys(columns) as Column[])
                      .filter((label) => label !== 'Median cost / source')
                      .map((label) => {
                        const value = columns[label](row);
                        const display =
                          label === 'Escape rate' && typeof value === 'number'
                            ? number(value * 100, '%')
                            : typeof value === 'string'
                              ? value
                              : number(
                                  value,
                                  label === 'Median latency' ? ' ms' : '',
                                );
                        return (
                          <td key={label}>
                            {display}
                            {label === 'Harness' && row.variantId && (
                              <small>{row.variantId}</small>
                            )}
                            {label === 'Escape rate' && (
                              <small>
                                {[
                                  row.providerFailures
                                    ? `${row.providerFailures} provider error${row.providerFailures === 1 ? '' : 's'}`
                                    : null,
                                  row.gameFailures
                                    ? `${row.gameFailures} game failure${row.gameFailures === 1 ? '' : 's'}`
                                    : null,
                                  row.otherStops
                                    ? `${row.otherStops} other stop${row.otherStops === 1 ? '' : 's'}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </small>
                            )}
                            {label === 'Median tokens' && (
                              <small>
                                {row.allRuns.totalTokens.n} measured
                              </small>
                            )}
                          </td>
                        );
                      })}
                    <td>
                      {row.allRunCost.bySourceAndCurrency.map((cost) => (
                        <div key={cost.currency}>
                          {cost.median} {cost.currency} · {cost.source}{' '}
                          <small>{cost.n} measured</small>
                        </div>
                      ))}
                      {row.allRunCost.bySourceAndCurrency.length === 0
                        ? '—'
                        : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
