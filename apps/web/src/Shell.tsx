import { useEffect, useRef, useState } from 'react';
import type { PublicReport } from '@dungeonbench/benchmark/public';
import { App } from './App.js';
import { Arena } from './Arena.js';
import { Leaderboard } from './Leaderboard.js';
import { Observability } from './Observability.js';
import { Methodology } from './Methodology.js';
import { alternate, readCatalog } from './data.js';
import { demos, type Replay } from './replays.js';
import { Icon } from './icons.js';

const pages = [
  ['replay', 'Replay Chamber'],
  ['arena', 'Battle Arena'],
  ['leaderboard', 'Leaderboard'],
  ['observability', 'Observability'],
  ['methodology', 'Methodology'],
] as const;
const activePage = () =>
  pages.find(([key]) => '#' + key === location.hash)?.[0] ?? 'replay';

export function Shell() {
  const [page, setPage] = useState(activePage);
  const [runs, setRuns] = useState<Replay[]>([
    demos[0]!,
    alternate,
    ...demos.slice(1),
  ]);
  const [reports, setReports] = useState<PublicReport[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  function addRuns(incoming: Replay[]) {
    setRuns((current) => [
      ...current,
      ...incoming.filter(
        (run, i) =>
          !run.runId ||
          ![...current, ...incoming.slice(0, i)].some(
            (entry) => entry.runId === run.runId,
          ),
      ),
    ]);
  }
  function install(input: unknown) {
    const { runs, report } = readCatalog(input);
    addRuns(runs);
    if (report)
      setReports((current) => [
        ...current.filter((item) => item.experimentId !== report.experimentId),
        report,
      ]);
    return runs.length;
  }
  useEffect(() => {
    const change = () => setPage(activePage());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    document.title =
      'DungeonBench · ' + pages.find(([key]) => key === page)![1];
  }, [page]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('./data/catalog.json', { signal: controller.signal })
      .then(async (response) => {
        if (
          response.ok &&
          response.headers.get('content-type')?.includes('application/json')
        )
          install(await response.json());
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setNotice(
            error instanceof Error
              ? error.message
              : 'Could not read the bundled catalog.',
          );
      });
    return () => controller.abort();
  }, []);
  async function importFile(file: File) {
    setBusy(true);
    setNotice('');
    try {
      if (file.size > 16 * 1024 * 1024)
        throw new Error('Choose a catalog smaller than 16 MiB.');
      const count = install(JSON.parse(await file.text()));
      setNotice('Catalog loaded · ' + count + ' recorded runs');
    } catch (error) {
      setNotice(
        error instanceof SyntaxError
          ? 'This file is not valid JSON.'
          : error instanceof Error
            ? error.message
            : 'Could not load catalog.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="top">
        <div className="navwrap">
          <a className="brand" href="#replay" aria-label="DungeonBench home">
            <Icon name="keep" size={29} />
            <span>
              Dungeon<span>Bench</span>
            </span>
          </a>
          <nav aria-label="Main navigation">
            {pages.map(([key, label]) => (
              <a
                href={'#' + key}
                key={key}
                aria-current={page === key ? 'page' : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
          <a
            aria-label="GitHub repository"
            className="repo"
            href="https://github.com/holasoymalva/dungeonbench"
            rel="noreferrer"
            target="_blank"
          >
            <Icon name="github" />
            <span>GitHub</span>
            <Icon name="arrow" size={12} />
          </a>
        </div>
      </header>
      <div hidden={page !== 'replay'}>
        <App
          visible={page === 'replay'}
          libraryRuns={runs}
          onImport={(run) => addRuns([run])}
        />
      </div>
      {page !== 'replay' && (
        <main className="subview">
          {page !== 'methodology' && (
            <div className="viewActions">
              <button
                className="outline"
                disabled={busy}
                onClick={() => picker.current?.click()}
              >
                <Icon name="upload" />
                {busy ? 'Loading…' : 'Load catalog'}
              </button>
            </div>
          )}
          {notice && page !== 'methodology' && (
            <div className="notice" role="status">
              {notice}{' '}
              <button className="step" onClick={() => setNotice('')}>
                Dismiss
              </button>
            </div>
          )}
          <input
            ref={picker}
            hidden
            type="file"
            accept=".json,application/json"
            aria-label="Load catalog JSON"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importFile(file);
              e.target.value = '';
            }}
          />
          {page === 'arena' && <Arena runs={runs} />}
          {page === 'leaderboard' && <Leaderboard reports={reports} />}
          {page === 'observability' && (
            <Observability reports={reports} runs={runs} />
          )}
          {page === 'methodology' && <Methodology />}
          <footer>
            <span>
              <b className="dot" />
              Local replay engine
            </span>
            <a href="#observability">Sentry Agent Tracing</a>
          </footer>
        </main>
      )}
    </>
  );
}
