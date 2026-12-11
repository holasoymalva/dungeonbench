import { useEffect, useRef, useState } from 'react';
import { Dungeon } from './Dungeon.js';
import { Icon } from './icons.js';
import { actionText, demos, loadReplay, type Replay } from './replays.js';
import { knight, cloakColor, sprite } from './art/sprites.js';

const repo = 'https://github.com/holasoymalva/dungeonbench';
const pad = (n: number) => String(n).padStart(2, '0');
function Portrait({ model }: { model: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.clearRect(0, 0, 22, 22);
    sprite(c, knight, cloakColor(model), 3, 3);
  }, [model]);
  return (
    <canvas
      className="portrait"
      width="22"
      height="22"
      ref={ref}
      aria-hidden="true"
    />
  );
}
export function App() {
  const [run, setRun] = useState<Replay>(demos[0]!);
  const [index, setIndex] = useState(9);
  const [playing, play] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fog, setFog] = useState(false);
  const [library, setLibrary] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const expandDialog = useRef<HTMLDialogElement>(null);
  const final = run.frames.length - 1;
  const frame = run.frames[index]!;
  const { state } = frame;
  const initial = run.frames[0]!.state;
  const jump = (n: number) => {
    play(false);
    setIndex(Math.min(final, Math.max(0, n)));
  };
  const select = (next: Replay) => {
    setRun(next);
    setIndex(0);
    play(false);
    setLibrary(false);
    setError('');
  };
  useEffect(() => {
    if (!playing) return;
    if (index === final) {
      play(false);
      return;
    }
    const timer = setTimeout(
      () => setIndex((i) => Math.min(i + 1, final)),
      850 / speed,
    );
    return () => clearTimeout(timer);
  }, [index, playing, final, speed]);
  useEffect(() => {
    if (library) dialog.current?.showModal();
    else dialog.current?.close();
  }, [library]);
  useEffect(() => {
    if (expanded) expandDialog.current?.showModal();
    else expandDialog.current?.close();
  }, [expanded]);
  async function readFile(f: File) {
    try {
      if (f.size > 4 * 1024 * 1024)
        throw new Error('Choose a file smaller than 4 MiB.');
      select(loadReplay(JSON.parse(await f.text())));
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? 'This file is not valid JSON.'
          : e instanceof Error
            ? e.message
            : 'Could not open run.',
      );
    }
  }
  const recent = run.frames.slice(Math.max(1, index - 3), index + 1).reverse();
  const status =
    state.status === 'won'
      ? 'Escaped'
      : state.status === 'failed'
        ? 'Failed'
        : index === final
          ? 'Stopped'
          : playing
            ? 'Playing'
            : 'Paused';
  const viewport = <Dungeon frame={frame} fog={fog} model={run.model} />;
  const controls = (
    <div className="transport">
      <button
        className="play"
        disabled={!final}
        aria-label={playing ? 'Pause replay' : 'Play replay'}
        onClick={() => {
          if (index === final) setIndex(0);
          play(!playing);
        }}
      >
        <Icon name={playing ? 'pause' : 'play'} size={14} />
        <span>{playing ? 'Pause' : 'Play'}</span>
      </button>
      <button
        className="step"
        disabled={index === 0}
        aria-label="Previous action"
        onClick={() => jump(index - 1)}
      >
        <Icon name="prev" />
      </button>
      <button
        className="step"
        disabled={index === final}
        aria-label="Next action"
        onClick={() => jump(index + 1)}
      >
        <Icon name="next" />
      </button>
      <input
        type="range"
        aria-label="Replay position"
        min="0"
        max={final}
        value={index}
        onChange={(e) => jump(+e.target.value)}
        style={{
          background:
            'linear-gradient(to right, var(--gold) ' +
            (final ? (100 * index) / final : 0) +
            '%, #383839 0)',
        }}
      />
      <span className="counter">
        {pad(index)} <i>/</i> {pad(final)}
      </span>
      <button
        className="speed"
        aria-label={'Playback speed ' + speed + ' times'}
        onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}
      >
        {speed}×
      </button>
    </div>
  );
  return (
    <>
      <header className="top">
        <div className="navwrap">
          <a className="brand" href="./" aria-label="DungeonBench home">
            <Icon name="keep" size={29} />
            <span>
              Dungeon<span>Bench</span>
            </span>
          </a>
          <nav aria-label="Main navigation">
            <button
              className="active"
              aria-label="Replay viewer"
              onClick={() => setLibrary(false)}
            >
              <Icon name="eye" />
              <span className="navLong">Replay viewer</span>
              <span className="navShort">Viewer</span>
            </button>
            <button aria-label="Run library" onClick={() => setLibrary(true)}>
              <Icon name="book" />
              <span className="navLong">Run library</span>
              <span className="navShort">Library</span>
            </button>
          </nav>
          <a
            aria-label="GitHub repository"
            className="repo"
            href={repo}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="github" /> <span>GitHub</span>
            <Icon name="arrow" size={12} />
          </a>
        </div>
      </header>
      <main>
        <div className="pagehead">
          <div>
            <div className="eyebrow">
              <span className="littleline" /> DUNGEON OBSERVATORY
            </div>
            <h1>Replay chamber</h1>
            <p>Every decision costs tokens.</p>
          </div>
          <button className="outline" onClick={() => file.current?.click()}>
            <Icon name="upload" size={15} />
            Load replay
          </button>
        </div>
        <input
          ref={file}
          hidden
          type="file"
          accept=".json,application/json"
          aria-label="Load run JSON"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void readFile(f);
            e.target.value = '';
          }}
        />
        {error && (
          <div role="alert" className="error">
            {error}{' '}
            <button onClick={() => setError('')} aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}
        <div className="workspace">
          <section className="panel chamber">
            <div className="panelhead">
              <div className="sectionlabel">
                <Icon name="grid" />
                Dungeon viewport
              </div>
              <span className="replayBadge">
                <b />
                Replay
              </span>
            </div>
            <div className="stage">
              <div className="stageTitle">
                <span className="eyebrow">
                  FIXTURE / {run.fixture.toUpperCase()}
                </span>
                <h2>{run.title}</h2>
              </div>
              <span className="compass" aria-hidden="true">
                <b>N</b>✥
              </span>
              {!expanded && viewport}
              <div className="stageTools">
                <button
                  className={fog ? 'vision on' : 'vision'}
                  aria-pressed={fog}
                  onClick={() => setFog(!fog)}
                >
                  <Icon name="eye" size={13} />
                  {fog ? 'Agent vision' : 'Spectator view'}
                </button>
                <button
                  className="expand"
                  aria-label="Expand dungeon"
                  onClick={() => setExpanded(true)}
                >
                  <Icon name="expand" size={15} />
                </button>
              </div>
            </div>
            <div className="hud">
              <div>
                <span>Health</span>
                <strong
                  className="hearts"
                  aria-label={
                    state.health + ' of ' + initial.health + ' health'
                  }
                >
                  {Array.from({ length: initial.health }, (_, i) => (
                    <i key={i} className={i < state.health ? 'full' : ''}>
                      <Icon name="heart" size={16} />
                    </i>
                  ))}
                </strong>
              </div>
              <div>
                <span>Inventory</span>
                <strong className="keycount">
                  <Icon name="key" size={17} />
                  {state.inventory.keys}{' '}
                  <small>{state.inventory.keys === 1 ? 'key' : 'keys'}</small>
                </strong>
              </div>
              <div>
                <span>Action budget</span>
                <strong>
                  {pad(state.steps)} <small>/ {state.maxSteps}</small>
                </strong>
              </div>
            </div>
            {!expanded && controls}
          </section>
          <aside>
            <section className="panel inspector">
              <div className="panelhead">
                <div className="sectionlabel">
                  <Icon name="sword" />
                  Run inspector
                </div>
                <span className="stud" />
              </div>
              <div className="agent">
                <Portrait model={run.model} />
                <div>
                  <small className="eyebrow">ACTIVE AGENT</small>
                  <h3>
                    {run.model ??
                      (run.source.startsWith('Scripted')
                        ? 'Scripted knight'
                        : 'Recorded agent')}
                  </h3>
                  <span className="agentType">{run.source}</span>
                </div>
              </div>
              <dl>
                <div>
                  <dt>Playback</dt>
                  <dd className={state.status === 'failed' ? 'bad' : 'mint'}>
                    <b className="dot" />
                    {status}
                  </dd>
                </div>
                <div>
                  <dt>Run tokens</dt>
                  <dd>
                    {run.tokens?.toLocaleString() ?? '—'}
                    {run.tokenBudget !== null &&
                      ' / ' + run.tokenBudget.toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt>Engine</dt>
                  <dd>v{run.engineVersion}</dd>
                </div>
                <div>
                  <dt>Knight position</dt>
                  <dd>
                    {state.player.x}, {state.player.y}
                  </dd>
                </div>
                {run.provider && (
                  <div>
                    <dt>Provider</dt>
                    <dd>{run.provider}</dd>
                  </div>
                )}
                {run.modelCalls !== null && (
                  <div>
                    <dt>Model calls</dt>
                    <dd>{run.modelCalls}</dd>
                  </div>
                )}
                {run.durationMs !== null && (
                  <div>
                    <dt>Run duration</dt>
                    <dd>{(run.durationMs / 1000).toFixed(2)} s</dd>
                  </div>
                )}
                {run.cost && (
                  <div>
                    <dt>Reported cost</dt>
                    <dd>
                      {run.cost.amount} {run.cost.currency}
                    </dd>
                  </div>
                )}
                {index === final && (
                  <div>
                    <dt>Termination</dt>
                    <dd>{run.termination.replaceAll('_', ' ')}</dd>
                  </div>
                )}
                {run.traceId && (
                  <div>
                    <dt>Trace ID</dt>
                    <dd className="trace">{run.traceId}</dd>
                  </div>
                )}
              </dl>
            </section>
            <section className="panel stream">
              <div className="panelhead">
                <div className="sectionlabel">
                  <Icon name="log" />
                  Event stream
                </div>
                <span className="mono muted">{pad(index)}</span>
              </div>
              <ol>
                {recent.map((f) => (
                  <li key={f.state.steps} className={f.kind}>
                    <span className="eventid">{pad(f.state.steps)}</span>
                    <span>
                      <b>{actionText(f.action)}</b>
                      <small>{f.detail}</small>
                    </span>
                    <i aria-hidden="true">
                      {f.kind === 'error'
                        ? '×'
                        : f.kind === 'reward'
                          ? '✦'
                          : f.kind === 'info'
                            ? '·'
                            : '✓'}
                    </i>
                  </li>
                ))}
              </ol>
              {index === 0 && (
                <p className="initialEvent">Knight entered the dungeon.</p>
              )}
            </section>
          </aside>
        </div>
        <footer>
          <span>
            <b className="dot" />
            Local replay engine
          </span>
          <span>
            DungeonBench <i>/</i> Open source
          </span>
        </footer>
      </main>
      <dialog
        aria-label="Run library"
        ref={dialog}
        onClose={() => setLibrary(false)}
      >
        <div className="panelhead">
          <div className="sectionlabel">
            <Icon name="book" />
            Run library
          </div>
          <button
            className="close"
            aria-label="Close library"
            onClick={() => setLibrary(false)}
          >
            ×
          </button>
        </div>
        <p>Scripted replays</p>
        {demos.map((d) => (
          <button
            className="libraryEntry"
            key={d.fixture}
            onClick={() => select(d)}
          >
            <span>
              {d.title}
              <small>
                {d.fixture} · {d.result.steps} actions
              </small>
            </span>
            <span className={d.result.status === 'won' ? 'mint' : 'bad'}>
              {d.result.status === 'won' ? 'Escaped' : 'Failed'} ›
            </span>
          </button>
        ))}
      </dialog>
      <dialog
        aria-label="Expanded dungeon"
        className="expanded"
        ref={expandDialog}
        onClose={() => setExpanded(false)}
      >
        <div className="panelhead">
          <h2>{run.title}</h2>
          <button
            className="close"
            aria-label="Close expanded dungeon"
            onClick={() => setExpanded(false)}
          >
            ×
          </button>
        </div>
        {expanded && (
          <>
            <div className="stage">{viewport}</div>
            {controls}
          </>
        )}
      </dialog>
    </>
  );
}
