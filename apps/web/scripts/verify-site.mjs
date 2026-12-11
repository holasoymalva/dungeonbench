import console from 'node:console';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { replayRun } from '@dungeonbench/agent-harness/replay';
import { publicCatalog } from '@dungeonbench/benchmark/public';

const requiredFiles = [
  'index.html',
  'keep.svg',
  'dungeonbench-preview.jpg',
  'LICENSE',
  'licenses/dependencies.md',
  'licenses/ibm-plex-mono.txt',
  'licenses/pixelify-sans.txt',
  'data/catalog.json',
];
const bundleAsset = /^assets\/[a-zA-Z0-9_.-]+\.(js|css|woff2?)$/;
const root = process.argv[2]
  ? resolve(process.argv[2])
  : fileURLToPath(new URL('../dist/', import.meta.url));
const credentialVariables = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GOOGLE_GENERATIVE_AI_API_KEY',
  'SENTRY_DSN',
  'SENTRY_AUTH_TOKEN',
];

async function listFiles(directory, prefix = '') {
  const collected = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) {
      collected.push(
        ...(await listFiles(join(directory, entry.name), relative + '/')),
      );
    } else {
      if (!entry.isFile())
        throw new Error('The site contains a non-regular file');
      collected.push(relative);
    }
  }
  return collected;
}

async function verify() {
  const files = await listFiles(root);
  if (
    files.some(
      (file) => !requiredFiles.includes(file) && !bundleAsset.test(file),
    )
  ) {
    throw new Error('The site contains a file outside the release allowlist');
  }
  if (requiredFiles.some((file) => !files.includes(file))) {
    throw new Error('The site is missing required assets or attribution');
  }
  if (!files.some((file) => bundleAsset.test(file) && file.endsWith('.js'))) {
    throw new Error('The site has no JavaScript bundle');
  }
  for (const file of files) {
    if (!/\.(html|js|css|json|svg)$/.test(file)) continue;
    const content = await readFile(join(root, file), 'utf8');
    if (
      credentialVariables.some((name) => {
        const value = process.env[name]?.trim();
        return (
          content.includes(name) ||
          (value && value.length >= 8 && content.includes(value))
        );
      })
    ) {
      throw new Error(
        'The site includes a provider or Sentry credential marker',
      );
    }
  }
  const license = await readFile(join(root, 'LICENSE'), 'utf8');
  if (
    license !==
    (await readFile(new URL('../../../LICENSE', import.meta.url), 'utf8'))
  ) {
    throw new Error('The site license differs from the repository license');
  }
  const catalogPath = join(root, 'data/catalog.json');
  if ((await stat(catalogPath)).size > 16 * 1024 * 1024) {
    throw new Error('The catalog exceeds the browser import limit');
  }
  const raw = JSON.parse(await readFile(catalogPath, 'utf8'));
  const parsed = publicCatalog.safeParse(raw);
  if (!parsed.success || !isDeepStrictEqual(parsed.data, raw)) {
    throw new Error('The catalog contains invalid or non-public fields');
  }
  for (const run of parsed.data.runs) replayRun(run);
  console.log(
    `Verified ${files.length} static files and ${parsed.data.runs.length} catalog replays.`,
  );
}

try {
  await verify();
} catch (error) {
  console.error(
    error instanceof SyntaxError ? 'Invalid catalog JSON' : error.message,
  );
  process.exitCode = 1;
}
