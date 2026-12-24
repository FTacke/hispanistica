# Release and rollback

## Test locally

```
npm ci
npm run release:check                      # everything CI checks, including the build
npm run test:figures                       # interactive figures in WebKit and Chromium (research-notes.md)
npm run preview                            # serves dist/ exactly as it will be published
node scripts/check-links.mjs --external    # optional: request all external links (some publishers block scripts)
```

## Publish

1. Push the branch. `ci.yml` runs the checks; it cannot deploy.
2. `git fetch`; the data sync may have committed to `main` in the meantime.
3. When CI is green, merge into `main` with a **merge commit** (keeps a rollback to one command), through a pull request or
   locally with `git merge --no-ff`.
4. `deploy.yml` checks and builds `main` and pushes `dist/` to the branch `gh-pages`, which GitHub Pages serves.
5. Wait for "Deploy to GitHub Pages" and then "pages build and deployment". Verify: home page, one project page, publication and talk filters, `/games` and `/approach`, both themes, a phone.

**Approval gate.** `deploy.yml` additionally runs `node scripts/check-release-approval.mjs` and publishes nothing while
the privacy statement is not released (`privacyReviewed` in `src/data/privacy.ts`, see [privacy.md](privacy.md)). This
also stops the deployment that follows the weekly data sync.

## Workflows

| File | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | pull requests, pushes to other branches | checks and browser tests of the figures, read-only token |
| `deploy.yml` | push to `main`, manual start on `main` | checks, builds, publishes to `gh-pages` |
| `data-sync.yml` | Mondays 04:23 UTC, manual start on `main` | ORCID and open access; commits `data/` if changed and then deploys |

A deployment that failed after a data commit is repeated by hand (run the failed job again): the next sync finds no change
and would not deploy.

## Dependencies

There is no update bot. `npm outdated` and `npm audit` now and then, updates in a commit of their own, then
`release:check` and `test:figures`. Constraints and known advisories (24 Dec 2026):

* `vega`, `vega-lite` and `vega-embed` follow the figure loader that STUDIES delivers (pinned versions); do not update
  them on their own (`data:check` refuses it; [research-notes.md](research-notes.md#the-shared-loader)). A `vega` 6.4.4
  exists; it comes with the next loader that is built against it.
* `typescript` stays on 6 as long as `@astrojs/check` requires it.
* `npm audit` reports advisories in `css-select`, `css-what` and `domutils` below `svgo` (via Astro). `svgo` is current
  (4.1.0) but requires the affected major versions. They concern only the build machine and the repository's own files,
  not the published static site. `npm audit fix --force` would downgrade Astro; wait for `svgo` and Astro instead.

## Repository settings (GitHub)

* Pages: source branch `gh-pages`, custom domain `hispanistica.com`, **Enforce HTTPS** on (since 24 Dec 2026).
* Actions → Secrets: `UNPAYWALL_EMAIL` (contact address required by Unpaywall; without it that step is skipped),
  optionally `ORCID_API_TOKEN`.
* If `main` gets branch protection, the data sync must be allowed to push to it.

## Roll back

**Preferred: revert on `main`.** The push deploys the previous state; no history is rewritten.

```
git switch main && git pull
git revert -m 1 <merge commit of the release>
git push
```

A data-sync commit made after the merge can conflict in `data/`; keep the newer data. To publish the release again later,
revert the revert commit: merging the branch a second time would not bring the changes back.

**Immediate, if the build itself is the problem:** put the old files back on `gh-pages`.

```
git fetch origin
git log --oneline origin/gh-pages          # one commit per deployment
git switch --detach origin/gh-pages
git rm -r -q .
git checkout <earlier commit> -- .
git commit -m "Restore an earlier build"
git push origin HEAD:gh-pages
```

The next deployment from `main` overwrites this again, so also disable the "Data sync" workflow and revert on `main`.

The previous website (until 22 Dec 2026) is commit `e5f9875` on `main`, built as `b3f6bc5` on `gh-pages`. It had no `data/`
folder: reverting that far conflicts there, `git rm -r -q -f data` resolves it.
