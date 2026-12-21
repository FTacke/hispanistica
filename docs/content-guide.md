# Content guide: research notes and project updates

Notes and updates are Markdown files in `src/content/notes/`, one collection, one set of fields:

```
---
title: "…"
date: 2027-01-15
kind: note          # note | update (short project update)
summary: "One or two sentences for lists and project pages."
dek: "Italic standfirst (notes only)"
projects: [dfg-pluricentricity]    # slugs from src/data/site.ts
themes: [variation-standardization]
featured: false     # true: also shown in the curated "Recent" block of the home page
---
```

* A project page lists every note/update that names it in `projects`; the Research Notes index lists all of them.
  Nothing is maintained twice.
* Structure: use `##` for sections (they form the table of contents); a final `## Sources` section is styled as the
  source list; footnotes (`[^1]`) are collected automatically. Figures and tables: `<figure class="fig">` with
  `.plate` and `<figcaption>`, see `format-demo.md`.
* `draft: true` and `illustrative: true` entries are built in development only and never in a release build.
  `format-demo.md` is such an entry (made-up content, layout preview).
* Illustrative data must never be published as a real note.

## Home page "Recent"

The block lists work ids from `recentWorks` in `src/data/site.ts` (DOI or stable id of the ORCID snapshot; the bibliographic
data are never copied) plus every published note/update with `featured: true`, newest first. No automatic listing of new
ORCID works.

## Projects and URLs

* The project registry is `projects` in `src/data/site.ts` (group, logo, one sentence). Panhispanic Media Corpora is only the
  umbrella name of CO.RA.PAN and CO.PRE.PAN (explanatory page, not a project card or research-line link).
* Logos: image files in `public/img/projects/`, or HTML/CSS logos in `src/components/TypoBanner.astro` (DFG, MARES,
  CO.RA.PAN, CO.PRE.PAN; one shared system for the two corpora).
* **URLs.** All URLs of the previous site still exist. `/projects/corapan/` keeps its address and now documents the
  **Public Pilot Corpus**, because published works, Zenodo records and links in circulation describe that corpus. The current
  research corpus is `/projects/corapan-research/`. `/projects/corapan-pilot/` is a redirect alias (`redirects` in
  `astro.config.mjs`). To move the plain address to the research corpus instead, swap the two slugs in `site.ts` and
  `curation.json` and add redirects for the old pilot address in `astro.config.mjs`.
* Publications are assigned to a project via `projects` in `data/editorial/curation.json`; the project page and the
  `?project=` filter pick them up automatically.
