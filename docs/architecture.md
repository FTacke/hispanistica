# Architecture

Static site built with Astro. All pages are rendered at build time from files in this repository; a build needs no
network. The browser runs small inline scripts (theme and mobile menu, list filters, date marks); only a note with
figures loads a bundled script (Vega-Lite). Visit statistics are switched
off ([privacy.md](privacy.md)).

```
ORCID Public API ─ orcid:sync ─> data/orcid/works.json ┐
Unpaywall ──────── oa:sync ────> data/oa/unpaywall.json │
by hand ───────────────────────> data/editorial/*.json ─┼─> src/data/{publications,oa}.ts ─┐
by hand ───────────────────────> src/data/site.ts ──────┘                                  ├─> src/pages ─> dist/
by hand ───────────────────────> src/content/notes/*.{md,mdx} ─────────────────────────────┤
STUDIES package ── note:import ─> src/data/research-notes/ ────────────────────────────────┘
```

## Where things are

| Path | Content |
| --- | --- |
| `src/pages/` | one file per URL; `projects/<slug>.astro` are the project pages, `404.astro` the error page |
| `src/layouts/SiteLayout.astro` | head, title pattern (`siteTitle`), structured data, header, navigation, footer, theme and menu scripts |
| `src/layouts/ProjectLayout.astro` | frame of a project page; adds the project's research notes, publications, talks and updates |
| `src/components/` | `ProjectRow` (overview entry), `ProjectLinks`, `ProjectPills`, `NoteEntry`, `Banner`/`TypoBanner` (logos), `ListFilter` (filters, deep links and result line of the three overview lists) |
| `src/data/site.ts` | profile, links, biography, steering of "Updates", research lines, project registry |
| `src/data/publications.ts`, `oa.ts` | joins snapshot, editorial layer and open-access data; no content of its own |
| `data/editorial/book-reviews.json`, `src/lib/book-reviews.ts`, `src/components/BookReviews.astro` | reviews of the owner’s books: the list, order and link labels, rendering below the book |
| `src/content.config.ts` | schema of the notes collection |
| `src/lib/filter-url.ts` | the links to the overview lists that carry a filter (`?topic=`, `?type=`, `?project=`) |
| `src/lib/notes.ts` | note queries; hides drafts and illustrative entries in release builds (`--mode drafts` shows drafts) |
| `src/data/research-notes/`, `src/lib/research-figures/` | imported publication packages and the shared figure loader, written only by `note:import` ([research-notes.md](research-notes.md)) |
| `src/components/research/`, `src/lib/research-packages.ts`, `src/pages/research-notes/` | rendering of key figures and figures; static graphics of shown notes |
| `src/lib/recency.ts`, `src/components/RecencyScript.astro` | date windows of "New", "Upcoming" and "Updates": computed at build time, compared with today (Europe/Berlin) in the browser |
| `data/editorial/talks.json`, `src/data/talks.ts`, `src/lib/talks.ts`, `src/components/TalksList.astro` | talks: the one list, loading, rules (dates, "Upcoming"), page |
| `src/components/MetaLine.astro`, `TalkEntry.astro`, `PubEntry.astro` | the one metadata line (fixes its order) and the two entry renderings used by lists and project pages |
| `src/lib/context.ts` | bibliographic context by work type, for the home page |
| `src/lib/bibnote.ts`, `oa-rules.ts`, `scripts/orcid/text.mjs` | what the ORCID note may show, which open-access statement counts, cleaning of markup in imported text |
| `src/data/privacy.ts`, `src/components/Statistics.astro` | visit statistics and release state of the privacy statement |
| `src/styles/academic.css` | the whole design system, light and dark |
| `public/` | files served as they are: fonts, images, `CNAME`, `robots.txt`, favicons (monogram as SVG, ICO, PNG, touch icon). Unreferenced PNG logos and `favicon.png` keep addresses of the previous site |
| `data/` | synchronised snapshots and editorial layers, see [orcid-sync.md](orcid-sync.md) |
| `scripts/` | synchronisation, release checks and the import of research packages (plain Node, no dependencies) |
| `tests/` | `node:test`, mock APIs and temporary directories; `tests/browser/`: figures of the built site in WebKit and Chromium, with a `package.json` of its own |
| `.github/workflows/` | `ci.yml`, `deploy.yml`, `data-sync.yml` |

`node_modules/`, `.astro/`, `dist/` and `data/orcid/sync-status.json` are generated and not committed.

## Pages and addresses

`/`, `/research/`, `/teaching/`, `/projects/`, `/publications/`, `/talks/`, `/notes/`, `/impressum/`,
`/datenschutz/` (`noindex` until released), and the project pages (the former `/approach/` redirects to `/research/`; addresses of earlier versions such as `/toolkit` redirect as listed in
`astro.config.mjs`):

| Address | Project |
| --- | --- |
| `/projects/dfg-pluricentricity/` | DFG project |
| `/projects/mares/` | MARES |
| `/projects/corapan-research/` | CO.RA.PAN, current research corpus |
| `/projects/copre-pan/` | CO.PRE.PAN |
| `/projects/panhispanic-media-corpora/` | umbrella name of the two corpora (explanatory page, not a project) |
| `/projects/promat/`, `/linguistik/`, `/games/` | teaching and digital resources |
| `/projects/corapan/` | CO.RA.PAN – Public Pilot Corpus (address of the previous site, kept) |
| `/projects/marele/` | MAR.ELE |

Redirects: `/projects/corapan-pilot` → `/projects/corapan/`, `/games` → `/projects/games/`. Other applications link to
`/projects/marele/`, `/projects/promat/` and `/games`.

`/projects/corapan/` kept its address because published works, Zenodo records and links in circulation describe the pilot
corpus. To give the plain address to the research corpus instead, swap the two slugs in `site.ts`, `curation.json`,
`talks.json` and the front matter of the notes, rename the two page files and adjust the redirects.

## Checks

`npm run release:check` = `data:check` (references between data and content, misspelled fields, double entries, untouched research packages that fit the installed Vega versions) → `typecheck` → `test` → `build` →
`check:links` (internal links and anchors) → `check:dist` (published addresses present, no drafts, no internal content, one
`h1`, description and `alt` texts, sitemap and indexing consistent, licence notices of fonts and bundled libraries present). CI runs it on branches and pull requests, and the deploy workflow runs it again before publishing.
`npm run test:figures` tests the interactive figures in real browser engines; CI runs it, the deployment does not.

## Extension points

Research notes are Markdown or MDX. Figures from corpus data come as publication packages from the STUDIES
repository and are drawn by one shared component ([research-notes.md](research-notes.md)); a few hand-made figures can
still be written as HTML or inline SVG ([content-guide.md](content-guide.md)). There is no presentation infrastructure.
