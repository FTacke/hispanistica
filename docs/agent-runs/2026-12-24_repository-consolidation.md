# Repository audit and consolidation, 24 December 2026

Report, not an instruction. Rules: [AGENTS.md](../../AGENTS.md); how things work now: [docs/](../).

## Start and scope

`main` at `8dbabf4`, clean, all workflow runs green, 162 tests, 39 built pages. Whole repository examined: publication
pipeline, data model, front end, checks, workflows, documentation, public artifacts. Work was done on
`maintenance/consolidation` in a linked worktree. No redesign, no change to scientific content, persons, assignments,
legal texts or licensing.

## Found and changed

**Publication pipeline**

* A work could silently drop out of the list when a DOI moved from a chapter to its book. Both now stay.
* A title or journal corrected only in the ORCID form had no effect and gave no notice. The BibTeX wording still leads;
  a difference is now reported. Other remarks of the normalization (unknown type, missing authors, unresolved LaTeX)
  were stored but never shown; they now reach the job summary.
* A preprint with a versioned DOI (`…_v1`), or an address without `https://`, would have stopped every weekly run.
* Entries without a BibTeX citation lost subtitle and authors; types such as conference papers and reports lost their
  bibliographic context. LaTeX accents are resolved, DOIs and addresses are no longer altered.
* An open-access result found for an old DOI is no longer used after the DOI changes.

**Input errors that nobody would have noticed** now stop the release: misspelled fields in note front matter (`draf: true`
would have published a draft), talks, curation and manual open-access entries; a work entered twice; unknown notes or talks
in `recentPriority`/`recentExclude`; unknown figure packages; published notes with a future date; project pages without
registry entry and projects without logo; pages without description or with other than one `h1`; images without `alt`.

**Front end**

* The three overview pages had three copies of the filter script, which had drifted apart. One component, `ListFilter`,
  replaces them. This also fixed: a blank Talks page for a combination without results, lost keyboard focus, results not
  announced to screen readers, linked entries hidden behind the sticky bar, overflow at 320 px.
* Filter addresses are built in one place (`src/lib/filter-url.ts`). Talks and notes now show a result line when filtered.
* Smooth scrolling respects reduced motion; Escape closes the mobile menu.
* Research notes carry article metadata (Open Graph, JSON-LD).
* Style sheet: duplicated, unused and overridden rules removed.

**Single sources:** the area of a topic (only `areas` in `site.ts`), the years of the DFG project, the list of published
addresses (`scripts/published-pages.mjs`, used by check and test).

**Documentation:** content guide reorganized by task, with the missing ones added (open access by hand, status and members
of a project, announcing a project start, new page, postponed talk); outdated relaunch instructions removed from the
release guide; statements about notes, slugs and the BibTeX note corrected.

One spelling correction in the published note («programme formats» → «program formats»).

## Deliberately left alone

* No bundler-level lazy loading of the figure library (little gain, risk of layout shift).
* TypeScript 7 and vega-embed 8: held back by `@astrojs/check` and by the figure loader from STUDIES.
* Titles carry no `lang` attribute: neither ORCID nor the talks state the language, and it was not guessed.

## Validation

* `release:check`: 184 tests, 39 pages, no broken internal links, no errors or warnings in the release check.
* Position, size and style of every visible element compared with the previous build: 100 views (all pages, three
  widths, light and dark). Differences only in the notes list (one wrapper element) and the narrowed select field.
* Chrome, Edge and Firefox: note with figures, themes, small screens; without JavaScript; filters, deep links and keyboard.
* Live ORCID request: 66 works, no changes, no file rewritten. Unusual work types checked with temporary test data.
* An independent review of the complete change found eight points, all corrected before the release. Among them: a
  withdrawn project logo had been restored by mistake, and the instruction for adding a page would have broken the tests.

## Open, for the owner

1. **License:** README and `package.json` say MIT, but there is no license file.
2. **GitHub:** switch on "Enforce HTTPS"; correct description and website of the repository; add the secret
   `UNPAYWALL_EMAIL`, without which open-access data are not refreshed.
3. **ORCID:** the 2026 review of Sinner et al. has a German title in the form and a Spanish one in the citation. The site
   shows the Spanish one.
4. **Talks:** after 16 January 2027 set the talk in Frankfurt to `held` or `cancelled`.
5. **Open access:** 12 manual entries are not verified; they show the mark without a link.
6. **Legal:** address in the Impressum and § 18(2) MStV, see [privacy.md](../privacy.md).
7. **First scheduled data sync:** Monday, 28 December 2026. It has not yet run in production.
8. **`npm audit`** reports advisories below Astro (build time only), see [release.md](../release.md#dependencies).

## Release

Merged into `main` as `8b2312f` on 24 December 2026 after a green CI run of the branch; "Deploy to GitHub Pages" and "pages
build and deployment" succeeded. The live site was then compared with the checked build: all 75 files identical.
Redirects, the 404 page, filters, deep links and the note with its figures were tested on the live site, without errors
or requests to other hosts.
