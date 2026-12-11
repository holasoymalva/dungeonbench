# Static deployment

Use the Node and pnpm versions from the README. Build, verify and preview locally:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm verify:site
pnpm --filter @dungeonbench/web preview --host 127.0.0.1
```

The site uses relative assets and hash navigation so the same bundle works at an origin root or under a subpath. For the approved HTTPS deployment address, set `DUNGEONBENCH_SITE_URL` when building:

```sh
DUNGEONBENCH_SITE_URL=https://example.com/dungeonbench/ pnpm build
pnpm verify:site
```

Replace the example with the approved destination. The build uses that URL for canonical metadata and absolute Open Graph URLs. The build includes the project's `LICENSE`, both font licenses and `licenses/dependencies.md`.

To bundle approved results, export and review the catalog first, then copy it to `apps/web/dist/data/catalog.json`. Run `pnpm verify:site` again after replacement. The check verifies the release file allowlist, common credential markers, project license, public catalog shape and deterministic replay. It complements the operator's review for sensitive data. Keep private run records, `.env` files and private Sentry links outside the deploy directory.

After owner approval, publish the contents of `apps/web/dist/` to the selected static host. Open the base URL and `#arena`, exercise playback and catalog loading, and verify that the leaderboard and local waterfall agree with any approved catalog. Check the deployed Open Graph image URL. Replay and comparison require neither a backend nor an inference endpoint. [Frontend guide](frontend.md) · [Public export format](public-replays.md)
