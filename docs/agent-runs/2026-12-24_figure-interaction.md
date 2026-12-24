# Interaction of the research-note figures on touch devices (24 Dec 2026)

Canonical report of the run. Lasting documentation: [research-notes.md](../research-notes.md) («The shared loader», «Tests in
the browser»).

## Outcome

The published note `/notes/the-new-corapan-2026-release/` uses the reworked interaction of the STUDIES repository: a tap, click
or hover shows the values of an element in one card inside the figure, and the card goes away reliably. Article text, figures,
data and key figures are unchanged. Later notes get the same behaviour with no work of their own.

## Package taken over

| | |
| --- | --- |
| Package | `corapan-research-corpus`, build `20261224T172119`, imported with `npm run note:import` |
| Source | STUDIES commit `c97c896`, no uncommitted changes (`main` there is `68f340b`, which adds the report) |
| Corpus release | `corapan-csd-2026-12-23.001`, as before |
| Figure loader | 2.0.0 (before: 1), byte for byte the files of STUDIES |
| Vega | 6.4.3, Vega-Lite 6.5.0, vega-embed 7.5.0: unchanged |
| Data | manifest, key figures, figure documents and static graphics identical to the published ones |

The design decision and the causes are documented in STUDIES (PHS-D030, `docs/agent-runs/2026-12-24_research-notes-touch.md`).

## What was wrong on the published page

Measured here in WebKit (iPhone 14 profile) and Chromium (Pixel 7) before the change:

* the values stood below the figure, out of sight under a map, and the first tap moved the page by 27 px;
* in Chromium they stayed after a tap elsewhere;
* about 265 of the 297 shapes of the map are narrower than 24 px.

## Found in the site and corrected in STUDIES

The first version of the new loader cut the card off at the lower edge of the screen when an element lay near the top of a
figure (Spain on the map). The edge tests of this site found it in all eight phone and tablet profiles; it was corrected in the STUDIES
loader before the package was built. This site holds no patch of its own.

## Changes in this repository

* **Import:** needs the package's `runtime` statement; refuses other Vega versions than installed, an older loader than the
  site has, loader files that differ from their digests, and a package that does not state that its sources were committed.
  Writes LF line endings.
* **`data:check`** (part of `release:check` and of the deployment): fails if an imported file was edited, a file was added, a
  package needs a newer loader, or a Vega version was changed alone.
* **Browser tests** `npm run test:figures` on the built site, with Playwright in a `package.json` of its own; the site has no new
  dependency. New CI job `figures`. The same tests run against the published site (`SITE_URL`).
* `ResearchFigure.astro`, the page styles and all other pages are unchanged. No listener, style or container of the site
  interferes with the figures.

## Tests

| Profile | Engine | Result |
| --- | --- | --- |
| iPhone 14, light: every element of all figures | WebKit | passed |
| iPhone 14 dark; iPhone 14 landscape; iPhone SE (320 px) | WebKit | passed |
| Pixel 7, light: every element of all figures | Chromium | passed |
| Pixel 7 dark; Pixel 7 landscape; tablet 1200 px | Chromium | passed |
| Swipe and pinch that start on a figure, layout shifts | Chromium, Pixel 7 | passed |
| Mouse at 1440 px light and dark, 800 px; 1280 px | Chromium; WebKit | passed |
| Mouse at 1280 px, one element per figure (by script, not in the test suite) | Firefox | passed |
| Without JavaScript: static graphic and data table | WebKit | passed |

Checked in the touch profiles: values complete and equal to the data of the figure; card not cut off, also for elements at
the upper and lower edge; page neither moves nor grows nor scrolls sideways; released by the same element, another figure, the text,
the menu, the theme button, a turned screen, the view switch and the country lists; no console message, no failed and no external request.
Static and interactive figures have the same height, so loading causes no jump. The old loader fails 35 of the first 50 of these tests.

`npm run release:check`: passed, 190 tests, 39 pages. Browser tests: 66 of 66. Compared with the published build, only the note page
and its script and style file differ.

## Release

* Branch `feature/figure-interaction`, CI green (jobs `check` and `figures`), merged into `main` as `50842b7` and pushed on
  24 Dec 2026. «Deploy to GitHub Pages» succeeded.
* Published site: all 77 files identical to the checked build; the 66 browser tests pass against `https://hispanistica.com`;
  redirects and the error page answer as before.

## Correction on the same day: loader 2.0.1

Callout lines and labels of the map lay over small countries and caught a tap that hit them exactly (reported by the STUDIES
session). Reproduced here: a new test that samples every figure every 2 px fails with loader 2.0.0 in all eight touch profiles
and passes with 2.0.1. Imported: build `20261224T175602`, STUDIES commit `da8fc17`; compared with the package above only the
loader, its version and the provenance differ. `release:check` passed (190 tests), browser tests 74 of 74.
Released with CI green as merge `a8c1d1d` on 24 Dec 2026; on the published site all 77 files are identical to the checked build and
the 74 browser tests pass.

## Open

* **Not tested: a real iPhone.** Playwright's WebKit is not iOS Safari. The owner's check by hand is outstanding; the steps are in
  [research-notes.md](../research-notes.md#tests-in-the-browser). A screen reader was not tried either.
* On small screens the card covers part of the figure. Taps pass through it, except on its close button: an element
  under that button needs a second tap.
* Marks are not reachable by keyboard; the data table remains the keyboard and screen reader access to the values.
* The deployment does not run the browser tests, CI on the branch does: merge only when both jobs are green.
