# Static deployment

Use the Node and pnpm versions from the README. Build and preview locally:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter @dungeonbench/web preview --host 127.0.0.1
```

After owner approval, serve `apps/web/dist/` from an HTTPS static host or subpath. The site uses relative assets and hash navigation. It has no backend, provider credentials, anonymous inference endpoint or server configuration. If social crawlers need an absolute image URL, set `og:image` in `apps/web/index.html` to the deployed HTTPS URL for `dungeonbench-preview.jpg` before building.

To bundle approved results, export and review the catalog first, then replace `apps/web/dist/data/catalog.json` in the deployment output. Keep local operator artifacts, `.env` files and private Sentry links outside the deploy directory.

After upload, open the base URL and `#arena`, exercise the playback controls, and check the leaderboard and local waterfall against the approved catalog. Verify that the catalog and assets load from the intended host. See the [frontend guide](frontend.md) and [public export documentation](public-replays.md).
