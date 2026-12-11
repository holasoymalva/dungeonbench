import { useEffect, useState } from 'react';
import { Dungeon } from './Dungeon.js';
import { actionTimes, compatible, type Replay } from './replays.js';
import { Icon } from './icons.js';
import { number, runLabel, status } from './display.js';

export function Arena({ runs }: { runs: Replay[] }) {
  const [slots, setSlots] = useState([0, 1, -1]);
  const [position, seek] = useState(0);
  const [playing, play] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState<'actions' | 'elapsed'>('actions');
  const selected = slots.flatMap((slot) => (runs[slot] ? [runs[slot]] : []));
  const timelines = selected.map(actionTimes);
  const elapsedAvailable = selected.length >= 2 && timelines.every(Boolean);
  const elapsed = clock === 'elapsed' && elapsedAvailable;
  const end = Math.ceil(
    Math.max(
      0,
      ...selected.map((run) => (elapsed ? run.durationMs! : run.result.steps)),
    ),
  );
  const active = selected.length >= 2;
  useEffect(() => {
    if (!playing || !active) return;
    const start = performance.now();
    let previous = start;
    const timer = window.setInterval(
      () => {
        const now = performance.now();
        const increment = elapsed ? (now - previous) * speed : 1;
        previous = now;
        seek((current) => Math.min(end, current + increment));
      },
      elapsed ? 40 : 700 / speed,
    );
    return () => clearInterval(timer);
  }, [playing, active, elapsed, end, speed]);
  useEffect(() => {
    if (position >= end) play(false);
  }, [position, end]);
  function reset() {
    play(false);
    seek(0);
  }
  function change(slot: number, value: number) {
    const next = [...slots];
    next[slot] = value;
    if (slot === 0) {
      for (const index of [1, 2]) {
        const existing = runs[next[index]!];
        if (
          existing &&
          (next[index] === value || !compatible(runs[value]!, existing))
        )
          next[index] = -1;
      }
    }
    setSlots(next);
    setClock('actions');
    reset();
  }
  return (
    <>
      <div className="viewintro">
        <h1>Battle Arena</h1>
        <p>Compare two or three recordings on the same dungeon and limits.</p>
      </div>
      <section className="panel arenaTools" aria-label="Comparison setup">
        <div className="slotpick">
          {slots.map((slot, i) => (
            <label key={i}>
              Run {i + 1}
              {i === 2 ? ' (optional)' : ''}
              <select
                aria-label={'Run ' + (i + 1)}
                value={slot}
                onChange={(e) => change(i, +e.target.value)}
              >
                {i > 0 && (
                  <option value={-1}>Select a compatible replay</option>
                )}
                {runs.map((run, index) => (
                  <option
                    key={index}
                    value={index}
                    disabled={
                      i > 0 &&
                      (slots.some((other, j) => j !== i && other === index) ||
                        !compatible(runs[slots[0]!]!, run))
                    }
                  >
                    {runLabel(run)} · {run.title}
                    {run.runId
                      ? ' · ' + run.runId.slice(0, 8)
                      : ' · ' + (index + 1)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="arenaMode">
          <label>
            Sync by{' '}
            <select
              aria-label="Sync by"
              value={elapsed ? 'elapsed' : 'actions'}
              onChange={(e) => {
                setClock(e.target.value === 'elapsed' ? 'elapsed' : 'actions');
                reset();
              }}
            >
              <option value="actions">Recorded action</option>
              <option value="elapsed" disabled={!elapsedAvailable}>
                Recorded elapsed time
              </option>
            </select>
          </label>
          <p>
            {elapsed
              ? 'The shared clock advances from each run’s start. Actions appear when their recorded tool calls complete.'
              : 'Each column shows the same action number. Earlier finishes hold on their final frame.'}{' '}
            {elapsedAvailable
              ? ''
              : 'Elapsed mode requires recorded timings for every action.'}
          </p>
        </div>
      </section>
      {active ? (
        <>
          <div className="panel transport arenaPlayback">
            <button
              className="play"
              onClick={() => {
                if (position >= end) seek(0);
                play(!playing);
              }}
              aria-label={playing ? 'Pause arena' : 'Play arena'}
              disabled={!end}
            >
              <Icon name={playing ? 'pause' : 'play'} />
              {playing ? 'Pause' : 'Play'}
            </button>
            <button className="step" onClick={reset}>
              Restart
            </button>
            <input
              aria-label="Arena position"
              type="range"
              min={0}
              max={end}
              step={1}
              disabled={!end}
              value={Math.min(end, Math.round(position))}
              onChange={(e) => {
                play(false);
                seek(+e.target.value);
              }}
            />
            <span className="counter">
              {elapsed
                ? (position / 1000).toFixed(2) + ' s'
                : Math.round(position) + ' / ' + end}
            </span>
            <label>
              Speed{' '}
              <select
                aria-label="Speed"
                value={speed}
                onChange={(e) => setSpeed(+e.target.value)}
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
              </select>
            </label>
          </div>
          <div className="arenaGrid" data-runs={selected.length}>
            {selected.map((run, i) => {
              const times = timelines[i];
              const step = elapsed
                ? times!.filter((time) => time <= position).length - 1
                : Math.min(position, run.result.steps);
              const frame = run.frames[Math.floor(step)]!;
              const final =
                frame.state.steps === run.result.steps &&
                (!elapsed || position >= run.durationMs!);
              return (
                <article
                  key={slots.filter((slot) => slot >= 0)[i]}
                  className="panel arenaCard"
                >
                  <div className="panelhead">
                    <h2>
                      {runLabel(run)} <small>Run {i + 1}</small>
                    </h2>
                    <span
                      className={
                        final && run.result.status === 'won' ? 'mint' : 'muted'
                      }
                    >
                      {final ? status(run) : 'In dungeon'}
                    </span>
                  </div>
                  <div className="stage">
                    <Dungeon
                      frame={frame}
                      fog={false}
                      model={['c', 'b', 'a'][i]!}
                    />
                  </div>
                  <div className="arenaStats">
                    <span>
                      Health <strong>{frame.state.health}</strong>
                    </span>
                    <span>
                      Actions{' '}
                      <strong>
                        {frame.state.steps} / {frame.state.maxSteps}
                      </strong>
                    </span>
                    <span>
                      Run tokens <strong>{number(run.tokens)}</strong>
                    </span>
                  </div>
                  <div className="runmeta">
                    {run.source} · {run.harness ?? 'No harness'}
                  </div>
                </article>
              );
            })}
          </div>
          <section className="panel sectionBlock">
            <h2>Recorded outcomes</h2>
            <div className="tableScroll">
              <table>
                <thead>
                  <tr>
                    <th>Run</th>
                    <th>Result</th>
                    <th>Actions</th>
                    <th>Tokens</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.map((run, i) => (
                    <tr key={i}>
                      <th>
                        {i + 1} · {runLabel(run)}
                      </th>
                      <td>{status(run)}</td>
                      <td>{run.result.steps}</td>
                      <td>{number(run.tokens)}</td>
                      <td>{number(run.durationMs, ' ms')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <div className="panel sectionBlock">
          <h2>Choose a second recording</h2>
          <p>
            The engine, initial layout, source and execution limits must match.
            Providers can differ.
          </p>
        </div>
      )}
    </>
  );
}
