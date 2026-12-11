import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type HtmlTagDescriptor } from 'vite';

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));
function getSiteUrl(value: string | undefined) {
  if (!value) return null;
  const url = URL.parse(value);
  if (
    url?.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'DUNGEONBENCH_SITE_URL must be an HTTPS URL without credentials, a query, or a fragment',
    );
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

export default defineConfig({
  base: './',
  build: { license: { fileName: 'licenses/dependencies.md' } },
  plugins: [
    {
      name: 'dungeonbench-release-assets',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'LICENSE',
          source: readFileSync(source('../../LICENSE'), 'utf8'),
        });
      },
      transformIndexHtml() {
        const site = getSiteUrl(process.env.DUNGEONBENCH_SITE_URL);
        const tags: HtmlTagDescriptor[] = [
          {
            tag: 'meta',
            attrs: {
              property: 'og:image',
              content: site
                ? new URL('dungeonbench-preview.jpg', site).href
                : './dungeonbench-preview.jpg',
            },
          },
        ];
        if (site) {
          tags.push(
            { tag: 'meta', attrs: { property: 'og:url', content: site.href } },
            { tag: 'link', attrs: { rel: 'canonical', href: site.href } },
          );
        }
        return tags;
      },
    },
  ],
  resolve: {
    alias: [
      {
        find: /^@dungeonbench\/benchmark\/public$/,
        replacement: source('../../packages/benchmark/src/public.ts'),
      },
      {
        find: /^@dungeonbench\/agent-harness\/replay$/,
        replacement: source('../../packages/agent-harness/src/replay.ts'),
      },
      {
        find: /^@dungeonbench\/dungeon-engine$/,
        replacement: source('../../packages/dungeon-engine/src/index.ts'),
      },
    ],
  },
});
