const root = 'https://github.com/holasoymalva/dungeonbench/blob/main/docs/';
export function Methodology() {
  return (
    <>
      <div className="viewintro">
        <span className="eyebrow">DUNGEONBENCH PROTOCOL</span>
        <h1>Methodology</h1>
        <p>Reproducible dungeons. Measured agent behavior.</p>
      </div>
      <section className="panel sectionBlock">
        <h2>01 · Play the same dungeon</h2>
        <p>
          A versioned fixture and seed fix the layout. The agent sees local
          observations and interacts through six tools. Each call costs one
          action. Reaching the exit alive counts as an escape.
        </p>
      </section>
      <section className="panel sectionBlock">
        <h2>02 · Hold experimental conditions fixed</h2>
        <p>
          Models and harness variants share cases, budgets, and repetition
          counts. The leaderboard keeps experiments separate and displays
          completed cohorts. Provider failures count in the escape-rate
          denominator. Missing measurements remain unknown.
        </p>
      </section>
      <section className="panel sectionBlock">
        <h2>03 · Compare effects and tradeoffs</h2>
        <p>
          Matched comparisons pair the same fixture, seed, and repetition.
          Report gains and losses alongside token and latency changes. Repeated
          layouts and small samples limit what the results can establish.
        </p>
      </section>
      <section className="panel sectionBlock">
        <h2>04 · Verify decisions</h2>
        <p>
          Offline replay verifies the recorded actions against the engine.
          Sentry Agent Tracing correlates real model and tool calls. Scripted
          demonstrations illustrate gameplay and stay outside the rankings.
        </p>
        <p className="methodLinks">
          <a href={root + 'benchmark-methodology.md'}>Benchmark protocol ↗</a>
          <a href={root + 'observability.md'}>Sentry instrumentation ↗</a>
          <a href="#observability">Evidence status</a>
        </p>
      </section>
    </>
  );
}
