# Content guide: routine tasks

After any change: `npm run dev` to look at it, `npm run release:check` before committing. Publishing:
[release.md](release.md).

## 1. A new publication

Nothing to do on the website. Enter the work in **ORCID** (with DOI and the correct work type). The workflow "Data sync"
picks it up every Monday; to publish at once, run it by hand (GitHub → Actions → Data sync → Run workflow, on `main`), or
locally `npm run data:sync` and commit `data/`.

The new work appears in the publication list immediately, without a topic. Details and failure behaviour:
[orcid-sync.md](orcid-sync.md).

## 2. Assign a topic (or a project) to a publication

The job summary of "Data sync" lists works without a topic. Add an entry to `data/editorial/curation.json`, keyed by the
work id (`id` in `data/orcid/works.json`, usually the DOI):

```json
"10.1234/example": {
  "_label": "2027 · Short title",
  "themes": ["variation-standardization"],
  "projects": ["dfg-pluricentricity"]
}
```

Topic ids come from `data/editorial/themes.json`, project slugs from `src/data/site.ts`. `projects` puts the work on
that project's page and into the `?project=` filter. `npm run data:check` reports unknown ids.
`npm run data:classification` rewrites the review table [publication-classification.md](publication-classification.md).

## 3. "New", "Upcoming" and "Updates"

Marks and entries start and end by date in the browser (Europe/Berlin), without a new deployment.

**"New" (publications):** ten calendar months from the publication date (`src/lib/recency.ts`). The date is that of the
ORCID record. Give at least year and month there; with a bare year a work is neither new nor listed in "Updates". If
ORCID cannot be made more precise, add the date to the work's entry in `curation.json`: `"published": "2027-03"` or
`"2027-03-15"`. It only dates the mark and "Updates"; the citation keeps the ORCID year.

**"Updates" on the home page** shows

* announced talks (`status: "scheduled"`) up to their (last) event day, the next one first, at most `upcomingMax`;
* then up to `recentMax` current publications and featured research notes (front matter `featured: true`), newest first.
  Reviews, research data and introductions are left out.

Without a current entry the block disappears. To steer it, in `src/data/site.ts`: `recentPriority` (work ids or
`notes/<name>`, shown first, also otherwise omitted types; an entry still has to be current) and `recentExclude` (work
ids, `notes/<name>` or `talks/<id>`).

## Talks

All talks live in `data/editorial/talks.json`; the Talks page and "Updates" read this file, nothing is entered twice.

```json
{
  "id": "2027-05-04-short-name",
  "title": "Title in the original language, without outer quotation marks",
  "date": "2027-05-04",
  "type": "invited-talk",
  "status": "scheduled",
  "event": "Name of the event",
  "institution": "Institution",
  "location": "Place",
  "topics": ["phonetics-phonology"]
}
```

* `title`: the original wording. Mark object language, examples and titles of works with `*asterisks*` (rendered in
  italics, removed where plain text is needed); quotations in «…», nested ‹…›. No other markup.
* `type`: `keynote`, `plenary-talk`, `invited-talk` (these three are named on the page), `conference-talk`,
  `workshop-talk`, `lecture`, `talk`.
  `invited-talk`: on invitation, in a colloquium, lecture series or research seminar of another university than your
  own at the time. Do not assume an invitation.
* `status`: `scheduled` while announced. **After the date, set it to `held`** (until then the entry says "announced",
  and `npm run data:check` warns). `cancelled` keeps the entry out of the site. Postponed: change `date`.
* `dateEnd`: only for an event of several days of which the day of the talk is not recorded.
* Optional: `coSpeakers` (list), `mode: "online"`, `recurrence: { "frequency": "annual", "untilYear": 2022 }`,
  `links: { "slides": "…", "video": "…", "website": "…" }` (https address or a path of this site).
* `projects` (optional): project slugs, only where the talk belongs to the project. It then appears under "Related work"
  on the project page and in `/talks/?project=<slug>`.
* `topics`: ids from `data/editorial/themes.json`, shared with the publications. The Research page links both lists
  filtered by the topics of a research line (`areas` in `site.ts`). Only topics with a talk appear in the
  filter. Deep link: `/talks/?topic=language-space` (several: comma-separated).

## 4. Update or add a project

*Update:* prose in `src/pages/projects/<slug>.astro`; overview sentence and external links in the registry `projects` in
`src/data/site.ts`.

*Add:*

1. Entry in `projects` (`slug`, `name`, `card`, `group`, `href`, optional `links`, and `img` or `tile`).
2. Page `src/pages/projects/<slug>.astro` using `<ProjectLayout slug="…" title="…" description="…">` and, for external links, `<ProjectLinks slug="…" />`.
   Videos go into `media` and are placed with `<ProjectLinks slug="…" media />`. `ProjectLayout` takes `subtitle` (small
   heading under the logo). What a project page leaves out under "Related work" is set in the registry
   (`related: { talks: false, data: false }`); the assignments in the data stay as they are.
3. Logo: image of ratio about 2.7 : 1 in `public/img/projects/`, or a variant in `src/components/TypoBanner.astro`.
4. Where it belongs, add the slug to a research line (`areas` in `site.ts`). The Projects page lists it by its group;
   the Teaching page shows the `teaching` group
   in the same order.

Do not rename a published address without a redirect (see [architecture.md](architecture.md)).

## 5. Publish a research note or project update

Create `src/content/notes/<name>.md` (`.mdx` if it uses components); the file name becomes the address `/notes/<name>/`.

```yaml
---
title: "…"
date: 2027-01-15
kind: note              # note | update (short project update)
summary: "One or two sentences for lists and project pages."
dek: "Italic standfirst (notes only)"
projects: [dfg-pluricentricity]     # slugs from src/data/site.ts
themes: [variation-standardization] # ids from data/editorial/themes.json
featured: false         # true: may appear in "Updates" on the home page
draft: false            # true: visible in npm run dev and npm run dev:drafts only
# package: <id>         # research package of the note's figures
---
```

The Research Notes index, every named project page and the research lines of its topics list it; nothing is entered
twice. Each project is shown as a pill that links to its page. Use `##` for sections (they
form the table of contents), footnotes as `[^1]`, and a final `## Sources` section.

The menu entry "Research Notes" appears as soon as one entry is published; drafts and illustrative entries do not count.

## 6. Maps, charts, tables and other visualisations in a note

Figures made from corpus data come from the STUDIES repository and are imported, not written by hand:
[research-notes.md](research-notes.md). The following is for a simple figure without such a package.

[`format-demo.md`](../src/content/notes/format-demo.md) shows a table, a bar chart, a schematic map, footnotes and
sources with made-up data (`npm run dev`, `/notes/format-demo/`).

```html
<figure class="fig">
  <div class="plate">
    <p class="ftitle">Figure 1 · Title</p>
    <p class="fsub">Corpus version, sample, unit of measurement</p>
    <svg viewBox="0 0 400 200" role="img" aria-label="What the figure shows, in words">…</svg>
  </div>
  <figcaption><b>Figure 1.</b> Caption and source.</figcaption>
</figure>
```

* No blank lines inside the `<figure>` block, or Markdown takes over.
* In SVG use the theme variables (`style="fill:var(--accent)"`, `--text`, `--muted`, `--rule-strong`, `--bg-soft`,
  `--accent-soft`), so that both themes work. Do not encode information by colour alone.
* Tables: `<table class="data-table">`, numeric columns `class="num"`.
* Raster images or exported maps: `public/img/notes/`, referenced as `<img src="/img/notes/…" alt="…">`.
* Name corpus version, sample and source for every figure. Made-up data only in `illustrative: true` entries.

## 7. and 8. Test, publish, roll back

See [release.md](release.md).
