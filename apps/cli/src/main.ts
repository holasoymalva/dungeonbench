import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createOpenAI } from '@ai-sdk/openai';
import { replayRun, runDungeon } from '@dungeonbench/agent-harness';
import { fixtureIds, type FixtureId } from '@dungeonbench/dungeon-engine';

import { configureTelemetry } from '@dungeonbench/telemetry';

const help = `Usage:
  pnpm dungeonbench run --model openai/<model> --fixture <easy|medium|hard> --seed <seed>
    [--max-model-turns 24] [--token-budget 30000] [--timeout-ms 120000] [--out <file>]
  pnpm dungeonbench replay <run-file>`;

function positiveInteger(value: string, flag: string): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 1) {
    throw new Error(`--${flag} must be a positive integer`);
  }
  return number;
}

async function main(args: string[]) {
  const [command, ...rest] = args;
  if (command === '--help' || command === undefined) {
    console.log(help);
    return;
  }
  if (command === 'replay') {
    if (rest.length !== 1 || !rest[0])
      throw new Error('Provide one run file to replay');
    const { events, result } = replayRun(
      JSON.parse(await readFile(rest[0], 'utf8')),
    );
    for (const event of events) console.log(JSON.stringify(event));
    console.log(JSON.stringify(result));
    return;
  }
  if (command !== 'run') throw new Error(help);

  const { values } = parseArgs({
    args: rest,
    options: {
      model: { type: 'string' },
      fixture: { type: 'string' },
      seed: { type: 'string' },
      'max-model-turns': { type: 'string', default: '24' },
      'token-budget': { type: 'string', default: '30000' },
      'timeout-ms': { type: 'string', default: '120000' },
      out: { type: 'string' },
    },
  });
  const modelId = /^openai\/([^/\s]+)$/.exec(values.model ?? '')?.[1];
  if (!modelId) throw new Error('Use --model openai/<model>');
  const fixture = fixtureIds.find(
    (id): id is FixtureId => id === values.fixture,
  );
  if (!fixture) throw new Error('Use --fixture easy, medium, or hard');
  if (!values.seed) throw new Error('Use --seed <seed>');
  const configuration = {
    maxModelTurns: positiveInteger(
      values['max-model-turns'],
      'max-model-turns',
    ),
    tokenBudget: positiveInteger(values['token-budget'], 'token-budget'),
    timeoutMs: positiveInteger(values['timeout-ms'], 'timeout-ms'),
  };

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey)
    throw new Error('Set OPENAI_API_KEY in the shell or repository .env');
  const openai = createOpenAI({ apiKey });
  const tokenCount = (value: unknown) =>
    typeof value === 'number' ? value : null;
  const telemetry = configureTelemetry();
  let run;
  let flushStatus: Awaited<ReturnType<typeof telemetry.flush>>;
  try {
    run = await runDungeon({
      model: openai.chat(modelId),
      provider: 'openai',
      fixture,
      seed: values.seed,
      configuration,
      ...(telemetry.telemetry ? { telemetry: telemetry.telemetry } : {}),
      initialTelemetryStatus: telemetry.initialStatus,
      readCachedInputTokens: (raw) => {
        const details = raw?.prompt_tokens_details;
        return details &&
          typeof details === 'object' &&
          'cached_tokens' in details
          ? tokenCount(details.cached_tokens)
          : null;
      },
      readReportedUsage: (raw) => ({
        inputTokens: tokenCount(raw?.prompt_tokens),
        outputTokens: tokenCount(raw?.completion_tokens),
        totalTokens: tokenCount(raw?.total_tokens),
      }),
    });
  } finally {
    flushStatus = await telemetry.flush();
  }
  run.telemetry.flushStatus = flushStatus;
  const path = resolve(values.out ?? `runs/${run.runId}.json`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(run, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(`Run: ${path}`);
  console.log(
    JSON.stringify({
      ...run.result,
      terminationReason: run.terminationReason,
      usage: run.usage,
      telemetry: run.telemetry,
      conversationId: run.conversationId,
    }),
  );
  if (run.result.status !== 'won') process.exitCode = 1;
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'DungeonBench command failed',
  );
  process.exitCode = 1;
});
