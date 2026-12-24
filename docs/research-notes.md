# Research Notes

The permanent publication area for short reports from ongoing research, separate from the bibliography (which comes
from ORCID). Front matter fields, sections and footnotes are described in
[content-guide.md](content-guide.md#7-publish-a-research-note-or-project-update); this page covers project pills,
figures made from corpus data, preview and release.

## Where a note appears

Nothing is entered twice. A published note appears

* in the menu entry «Research Notes» (shown once one entry is published) and on `/notes/`, newest first,
* on its own page `/notes/<file name>/`,
* on every project page named in `projects`, under «Related work», before publications and talks (entries of
  `kind: update` get a section «Updates» of their own),
* on the Research page, under «Related work» of every research line that shares a topic with the note's `themes`, as a
  link to the list filtered by those topics (`/notes/?topic=…`; `?project=<slug>` filters by project). Entries of
  `kind: update` do not count here,
* in «Updates» on the home page if `featured: true`, for as long as the entry is current.

`projects` takes any number of project slugs. Each is shown as an outlined pill that links to the project page. The
text of a pill is the project's `name` in `src/data/site.ts`, or its `pill` field where the name alone would not be
clear. Pills name projects; the filled marks «New» and «Upcoming» are a different thing.

`themes` takes topic ids from `data/editorial/themes.json`. As with publications and talks, topics and projects are
separate assignments.

## Figures: who does what

| STUDIES repository | This repository |
| --- | --- |
| analysis, data aggregation, figure definitions, key figures, static graphics, shared figure loader | article text, page design, integration, preview, publication |

This site computes no statistics, reads no corpus and changes no number. A wrong value or label is corrected in STUDIES
and imported again.

The hand-over is one folder, the *publication package* of a note (`phs-research-note/v1`, figures `phs-figure/v1`),
built by STUDIES against frozen corpus releases. Take the package that STUDIES names as final. Its `INTEGRATION.md`
describes the format; where it suggests copying files to `public/`, use the import below instead.

## Add a note with figures

1. **Import the package.**

   ```
   npm run note:import -- <path to .../package>
   ```

   This replaces `src/data/research-notes/<id>/` (manifest, key figures, figure documents, static graphics,
   `source.json` with the release ids and the STUDIES commit) and copies the shared loader to
   `src/lib/research-figures/`. What no page shows is left out, because the repository is public: suggested titles and
   captions, the build record and the unrounded numbers behind the key figures. It refuses a package built from uncommitted sources (`--allow-uncommitted` for a local try-out, never for a release)
   and data that holds identifiers, file paths or addresses. It cannot judge whether an aggregate is meant to be public:
   look at the figure documents before the first release. Everything in them reaches the reader's browser, displayed
   or not.

2. **Write `src/content/notes/<name>.mdx`.**

   ```mdx
   ---
   title: "…"
   date: 2027-03-01
   kind: note
   summary: "One or two sentences for lists and project pages."
   projects: [corapan-research, dfg-pluricentricity]
   themes: [digital-corpus]
   featured: true
   package: <id>
   draft: true
   ---
   import KeyFigures from '../../components/research/KeyFigures.astro';
   import ResearchFigure from '../../components/research/ResearchFigure.astro';

   Text.

   <KeyFigures note="<id>" />

   ## Section

   <ResearchFigure note="<id>" figure="<figure id>" />

   <ResearchFigure note="<id>" figure="<figure id>" title="Optional title">Optional caption.</ResearchFigure>
   ```

   `package` must name the imported folder: it decides whether the package's files are built at all. A note needs no
   JavaScript of its own. Source lines at the end go into `<div class="note-colophon">`.

3. **Preview** the note exactly as it will look when published, menu and home page included:

   ```
   npm run dev:drafts      # live preview
   npm run build:drafts    # static build in dist-drafts/ (not committed)
   ```

   Look at it in both themes, on a narrow screen and, once per new figure type, without JavaScript.

4. **Check:** `npm run release:check`.

## What a figure does on the page

`ResearchFigure` renders, at build time, a light and a dark static graphic and the data as a table; both work without
JavaScript. In the browser the shared loader replaces the graphic with the interactive Vega-Lite view (`vega`,
`vega-lite` and `vega-embed` are bundled with the site; nothing is loaded from elsewhere, so the privacy statement is not
affected). If drawing fails, the static graphic stays. The package's suggested titles and captions are not shown: what
stands around a figure belongs to the article. `KeyFigures` shows `facts.json` as delivered.

The loader and its style sheet are shared by all notes. Importing a package made with a newer STUDIES version replaces
them for every note: open the earlier notes afterwards.

## Release

A draft is left out of the built site, but **not out of the repository**, which is public. As long as the owner has not
released the figures of a corpus release:

* do not push a branch that holds the note or its package, and do not merge it;
* keep the infrastructure and a note with its data in separate commits, so that the former can be published alone.

After the release:

1. If STUDIES has approved the package in a new build, import that one.
2. Set `draft: false` and `date` to the day of publication.
3. Add `/notes/<name>/` to `scripts/published-pages.mjs`.
4. `npm run release:check`, then [release.md](release.md).

`check:dist` fails if a release build contains a draft, a file of a package that no published note uses, or one of its
key figures. The Vega libraries are built into `dist/assets/` even while no published page loads them; they hold no data.
