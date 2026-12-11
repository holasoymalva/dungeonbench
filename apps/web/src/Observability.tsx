import { useState } from 'react';
import type { PublicReport } from '@dungeonbench/benchmark/public';
import { number, runLabel } from './display.js';
import type { Replay } from './replays.js';

function sentryUrl(template: string, traceId: string | null) {
  if (
    !traceId ||
    !/^[a-fA-F0-9]{32}$/.test(traceId) ||
    !template.includes('{traceId}')
  )
    return null;
  try {
    const url = new URL(template.replaceAll('{traceId}', traceId));
    if (
      url.protocol === 'https:' &&
      (url.hostname === 'sentry.io' || url.hostname.endsWith('.sentry.io')) &&
      !url.username &&
      !url.password
    )
      return url.href;
  } catch {
    /* Incomplete URLs are common while editing. */
  }
  return null;
}

function Trace({ run }: { run: Replay }) {
  const [template, setTemplate] = useState('');
  const url = sentryUrl(template, run.traceId);
  const actual = run.spans.every((span) => span.startedAtMs !== undefined);
  let sum = 0;
  const bars = run.spans.map((span) => {
    const start = actual ? span.startedAtMs! : sum;
    sum = start + span.durationMs;
    return { span, start };
  });
  const scale = Math.max(
    1,
    actual ? (run.durationMs ?? 0) : 0,
    ...bars.map(({ start, span }) => start + span.durationMs),
  );
  const failures = run.spans.filter(
    (span) =>
      span.kind === 'tool' &&
      ['invalid_tool', 'invalid_action', 'infrastructure_error'].includes(
        span.outcome,
      ),
  );
  return (
    <>
      <section className="panel sectionBlock">
        <h2>{runLabel(run)}</h2>
        <div className="facts">
          <span>
            Run ID <strong>{run.runId ?? '—'}</strong>
          </span>
          <span>
            Trace ID <strong>{run.traceId ?? '—'}</strong>
          </span>
          <span>
            Conversation ID <strong>{run.conversationId ?? '—'}</strong>
          </span>
          <span>
            Input tokens <strong>{number(run.usage?.inputTokens)}</strong>
          </span>
          <span>
            Output tokens <strong>{number(run.usage?.outputTokens)}</strong>
          </span>
          <span>
            Failed tool calls{' '}
            <strong>{run.spans.length ? failures.length : '—'}</strong>
          </span>
          <span>
            Repeated actions{' '}
            <strong>{number(run.diagnostics?.repeatedToolCalls)}</strong>
          </span>
          <span>
            Repeated observations{' '}
            <strong>{number(run.diagnostics?.repeatedObservations)}</strong>
          </span>
          <span>
            Movement cycles{' '}
            <strong>{number(run.diagnostics?.movementCycles)}</strong>
          </span>
          <span>
            Context growth{' '}
            <strong>
              {number(run.diagnostics?.promptGrowthBytes, ' bytes')}
            </strong>
          </span>
        </div>
        {run.traceId && (
          <div className="traceSettings">
            <label>
              Sentry trace URL template{' '}
              <input
                value={template}
                placeholder="Paste HTTPS Sentry link with {traceId}"
                onChange={(e) => setTemplate(e.target.value)}
              />
            </label>
            {url && (
              <a
                className="outline"
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                Open in Sentry ↗
              </a>
            )}
          </div>
        )}
      </section>
      <section className="panel sectionBlock">
        <h2>Local trace waterfall</h2>
        {!bars.length ? (
          <p>This replay has no recorded span durations.</p>
        ) : (
          <>
            <p>
              {actual
                ? 'Offsets from the run start, measured by the local harness.'
                : 'This recording contains durations only. Bars follow execution order with gaps omitted.'}{' '}
              Local trace IDs alone do not confirm Sentry ingestion.
            </p>
            <div className="tableScroll">
              <table className="waterfall">
                <thead>
                  <tr>
                    <th>Turn / operation</th>
                    <th>Timeline ({number(scale, ' ms')})</th>
                    <th>Duration</th>
                    <th>Outcome</th>
                    <th>Input / output</th>
                    <th>Prompt</th>
                  </tr>
                </thead>
                <tbody>
                  {bars.map(({ span, start }, index) => (
                    <tr key={index}>
                      <th>
                        {span.turn} · {span.name}
                      </th>
                      <td>
                        <div
                          className="spanTrack"
                          aria-label={number(start, ' ms') + ' start'}
                        >
                          <i
                            className={span.kind + ' ' + span.outcome}
                            style={{
                              left: (100 * start) / scale + '%',
                              width: (100 * span.durationMs) / scale + '%',
                            }}
                          />
                        </div>
                      </td>
                      <td>{number(span.durationMs, ' ms')}</td>
                      <td>{span.outcome.replaceAll('_', ' ')}</td>
                      <td>
                        {number(span.usage?.inputTokens)} /{' '}
                        {number(span.usage?.outputTokens)}
                      </td>
                      <td>{number(span.promptBytes, ' B')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
export function Observability({
  runs,
  reports,
}: {
  runs: Replay[];
  reports: PublicReport[];
}) {
  const [selection, select] = useState(0);
  const candidates = runs.filter(
    (run) => run.model && run.provenance !== 'scripted',
  );
  const run = candidates[selection];
  const comparisons = reports.flatMap((report) =>
    report.comparisons
      .filter((row) => row.success.n > 0)
      .map((row) => ({ row, id: report.experimentId })),
  );
  return (
    <>
      <div className="viewintro">
        <span className="eyebrow">SENTRY AGENT TRACING</span>
        <h1>Observability</h1>
        <p>
          Inspect what agents did, what it cost in tokens, and where time went.
        </p>
      </div>
      {run ? (
        <>
          <label className="cohortPicker">
            Recorded run{' '}
            <select value={selection} onChange={(e) => select(+e.target.value)}>
              {candidates.map((entry, i) => (
                <option value={i} key={i}>
                  {runLabel(entry)} · {entry.source} ·{' '}
                  {entry.runId?.slice(0, 8) ?? i + 1}
                </option>
              ))}
            </select>
          </label>
          <Trace key={selection} run={run} />
        </>
      ) : (
        <section className="panel sectionBlock">
          <h2>No agent traces loaded</h2>
          <p>
            Load a recorded agent run in Replay Chamber, or import a public
            catalog. The local waterfall shows model and tool durations when
            present. Sentry Agent Tracing correlates the same run by trace and
            conversation ID.
          </p>
        </section>
      )}
      <section className="panel sectionBlock">
        <h2>Baseline vs. optimized</h2>
        {comparisons.length === 0 ? (
          <p>
            No measured matched comparisons are available. Import an exported
            provider experiment with completed baseline and treatment pairs.
          </p>
        ) : (
          <div className="tableScroll">
            <table>
              <thead>
                <tr>
                  <th>Experiment / agents</th>
                  <th>Matched</th>
                  <th>Escape Δ</th>
                  <th>Token Δ</th>
                  <th>Model latency Δ</th>
                  <th>Tool calls Δ</th>
                </tr>
              </thead>
              <tbody>
                {comparisons.map(({ row, id }, i) => (
                  <tr key={i}>
                    <th>
                      {id}
                      <small>
                        {row.referenceModel} ({row.control}) →{' '}
                        {row.treatmentModel} ({row.treatment})
                      </small>
                    </th>
                    <td>
                      {row.success.n} / {row.planned}
                      <small>
                        {row.gains} gains · {row.losses} losses
                      </small>
                    </td>
                    <td>
                      {number(
                        row.success.absolute === null
                          ? null
                          : 100 * row.success.absolute,
                        ' pp',
                      )}
                    </td>
                    {(
                      ['totalTokens', 'modelLatencyMs', 'toolCalls'] as const
                    ).map((metric) => {
                      const d = row.allMatched.measurements[metric];
                      return (
                        <td key={metric}>
                          {number(
                            d.absolute,
                            metric === 'modelLatencyMs' ? ' ms' : '',
                          )}
                          <small>{d.n} measured pairs</small>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
