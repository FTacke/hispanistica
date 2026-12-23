# Research Notes and the first CO.RA.PAN note (23 Dec 2026)

Canonical report of the run. Lasting documentation: [research-notes.md](../research-notes.md).

## Outcome

* The publication area «Research Notes» and the first note, «The new CO.RA.PAN: a first look at the 2026 release»
  (`/notes/the-new-corapan-2026-release/`), dated 23 Dec 2026.
* The owner approved the note and released its five key figures and the aggregated data of its three figures, including
  tooltips, country selection and data tables. Nothing else of the corpus release is released.
* **Published** on 23 Dec 2026; deployment and live check are in the last section.

## What was built

* Menu entry, list at `/notes/` with a topic and project filter, note page, entry under «Updates» on the home page.
* Several projects per note, shown as outlined pills that link to the project pages.
* Research page: «Research Notes →» under «Related work» of every research line that shares a topic with a note.
* Project pages: «Related work» with Research Notes, Publications and Talks in this order; the former section «Updates
  and notes» is gone, project updates get a section «Updates» when there are any.
* MDX notes; `KeyFigures` and `ResearchFigure` for publication packages of the STUDIES repository; `npm run note:import`;
  draft preview mode; release checks against anything of a draft reaching a build.
* One pill shape for status marks, access and projects. The header pills of a note were stretched by their row and had
  their text near the top; they are now aligned on the baseline of author and date.
* New dependencies: `@astrojs/mdx`, `vega`, `vega-lite`, `vega-embed`.

## Source of the figures

STUDIES publication package of build `20261223T174146` (commit `c86fe3c`, no uncommitted changes) for the release
`corapan-csd-2026-12-23.001`. No corpus repository or release store was read or changed; nothing was recomputed here.
The import leaves out what no page shows (suggested texts, build record, unrounded numbers).

## Decisions taken in this run

* Package files go into `src/`, not `public/`, and are built only for shown notes. Built asset files are named by hash.
* The article text is the given text, unchanged; the figures have no titles or captions.
* The sea of the map takes the page background. Each figure keeps a collapsed data table.
* The list summary of the note is the first sentence of the article.
* Topics of the note: `variation-standardization` and `digital-corpus`. The line above the title stays «Research note»;
  topics are not printed there.

## Validation before publication

| Check | Result |
| --- | --- |
| Article text against the given text | identical, 17 blocks |
| Imported files against the package | agree, 12 of 12 |
| Key figures, data tables and map tooltips against the package | no deviation; tooltips for all 20 countries |
| Built site | no identifiers, paths, addresses, build records or unrounded numbers |
| Chrome and Edge, 1440, 390 and 320 px, light and dark | no overflow; three figures live |
| Figure 3 | single and compare view, all 20 countries, independent selection, keyboard |
| Firefox, 1440 and 390 px, light and dark | figures live, compare view, station and map readout |
| Without JavaScript | static graphics and data tables |
| Header pills | same baseline as author and date; same height as the status marks |
| Research page, project pages, filtered list, menu | links lead to the right pages; filter can be removed |
| Network and console | no external request, no failed response, no error or warning |
| `npm run release:check` | passed: 162 tests, 39 pages, `check:dist` clean; 713 internal links without problems |

Not tested: Safari and iOS, a physical touch device (taps were emulated), a screen reader.

## Limitations

* The note page loads a Vega bundle of about 865 kB (about 290 kB compressed).
* The static graphics have a white ground, visible only without JavaScript or if drawing fails. The static version of
  figure 3 shows the default country only.
* `npm audit`: 6 advisories (4 moderate, 2 high), 5 of them present on `main` before this run.

## Publication and live check

* Branch `feature/research-notes` pushed, CI passed, merged into `main` with the merge commit `c3b753a` (no pull request,
  as for the relaunch). `deploy.yml` and the Pages build succeeded (`gh-pages` `6801d32`).
* Unpushed commits were rebuilt before the first push, so that no unused package content is in the public history.
* Live at <https://hispanistica.com>: note, figures (Chrome and Firefox), figure 3 in both views with all countries, map
  and station tooltips, theme change, menu, links from the home, Research and both project pages, filtered list, header
  pills. No external request, no failed response, no console error.
* The published note, figure graphics and scripts equal the local build; the package's data files are not served.

Rollback: `git revert -m 1 c3b753a` and push ([release.md](../release.md)). This removes the site's pages; the files
stay readable in the public repository history.
