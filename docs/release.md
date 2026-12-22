# Release and rollback

## Test locally

```
npm ci
npm run release:check                      # everything CI checks, including the build
npm run preview                            # serves dist/ exactly as it will be published
node scripts/check-links.mjs --external    # optional: request all external links (some publishers block scripts)
```

## Publish

1. Push the branch. `ci.yml` runs the checks; it cannot deploy.
2. `git fetch`; the data sync may have committed to `main` in the meantime.
3. Merge into `main` through a pull request, with a **merge commit** (keeps a rollback to one command).
4. `deploy.yml` checks and builds `main` and pushes `dist/` to the branch `gh-pages`, which GitHub Pages serves.
5. Verify: home page, one project page, publication and talk filters, `/games` and `/approach`, both themes, a phone.

**Approval gate.** `deploy.yml` additionally runs `node scripts/check-release-approval.mjs` and publishes nothing while
the privacy statement is not released (`privacyReviewed` in `src/data/privacy.ts`, see [privacy.md](privacy.md)). This
also stops the deployment that follows the weekly data sync.

## Workflows

| File | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | pull requests, pushes to other branches | checks only, read-only token |
| `deploy.yml` | push to `main`, manual start on `main` | checks, builds, publishes to `gh-pages` |
| `data-sync.yml` | Mondays 04:23 UTC, manual start on `main` | ORCID and open access; commits `data/` if changed and then deploys |

Scheduled workflows run only from the default branch, so the sync starts working after the first merge.

## Repository settings (GitHub)

* Pages: source branch `gh-pages`, custom domain `hispanistica.com`, **Enforce HTTPS** on.
* Actions → Secrets: `UNPAYWALL_EMAIL` (contact address required by Unpaywall; without it that step is skipped),
  optionally `ORCID_API_TOKEN`.
* If `main` gets branch protection, the data sync must be allowed to push to it.

## Roll back

The production state before the relaunch is commit `e5f9875` on `main`, built as `b3f6bc5` on `gh-pages`
(state of the previous site, 3 May 2026).

**Preferred: revert on `main`.** The push deploys the previous state; no history is rewritten.

```
git switch main && git pull
git revert -m 1 <merge commit of the release>
git push
```

If data-sync commits followed the merge, the revert stops with a modify/delete conflict on files in `data/` (the old
site has no such folder). Resolve it with `git rm -r -q -f data` and `git revert --continue`; the result is the previous
site. To publish the relaunch again later, revert the revert commit (`git revert <that commit>`): merging the branch a
second time would not bring the changes back.

**Immediate, if the build itself is the problem:** put the old files back on `gh-pages`.

```
git fetch origin
git switch --detach origin/gh-pages
git rm -r -q .
git checkout b3f6bc5 -- .
git commit -m "Restore the pre-relaunch build"
git push origin HEAD:gh-pages
```

The next deployment from `main` overwrites this again, so also disable the "Data sync" workflow and revert on `main`.

For any later release, use the commit that preceded it in the same way.
