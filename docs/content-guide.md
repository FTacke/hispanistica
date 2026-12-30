# Content guide: routine tasks

After any change: `npm run dev` to look at it, `npm run release:check` before committing. Publishing:
[release.md](release.md). The checks stop on unknown ids, misspelled fields and entries given twice, so a passing
`release:check` means that an entry has arrived where it belongs.

| Task | Section |
| --- | --- |
| Publications: new, topic, open access, "New" | 1–4 |
| Talks | 5 |
| A review of one of the books | 10 |
| Projects: text, members, status, new project | 6 |
| Research notes and project updates, e.g. the start of a project | 7 |
| Figures and tables | 8 |
| Something on the home page | 4 |
| A new ordinary page | 9 |

## 1. A new publication

Nothing to do on the website. Enter the work in **ORCID** (with DOI and the correct work type). The workflow "Data sync"
picks it up every Monday; to publish at once, run it by hand (GitHub → Actions → Data sync → Run workflow, on `main`), or
locally `npm run data:sync` and commit `data/`.

Correct a wrong title or journal in ORCID **in both places**, the form field and the BibTeX citation: the site shows the
BibTeX wording, and the job summary reports where the two differ.

The new work appears in the publication list immediately, without a topic. Details and failure behaviour:
[orcid-sync.md](orcid-sync.md).

## 2. Assign a topic (or a project) to a publication

The job summary of "Data sync" lists works without a topic. In `data/editorial/curation.json`, edit the entry of the work;
only if there is none yet, add one, keyed by the work id (`id` in `data/orcid/works.json`, usually the DOI):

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

## 3. Open access by hand

Unpaywall is asked automatically. Add an entry to `data/editorial/oa-manual.json`, again keyed by the work id, only for a
work it does not know (no DOI, repository copy, Zenodo) or gets wrong (then with `"override": true`):

```json
"nd-2026-example-abc123": {
  "_label": "2026 · Short title",
  "status": "open",
  "version": "publishedVersion",
  "license": "cc-by",
  "landingPage": "https://…",
  "pdf": "https://…",
  "host": "Name of the repository",
  "basis": "Where the information comes from",
  "verified": "2027-03-01"
}
```

Links appear only with a `verified` date, the day somebody opened them; with `null` the work carries the mark alone.
`"override": true` puts the entry above Unpaywall. More: [orcid-sync.md](orcid-sync.md#open-access-unpaywall).

## 4. "New", "Upcoming" and "Updates" on the home page

Marks and entries start and end by date in the browser (Europe/Berlin), without a new deployment.

**"New" (publications):** ten calendar months from the publication date (`src/lib/recency.ts`). The date is that of the
ORCID record. Give at least year and month there; with a bare year a work is neither new nor listed in "Updates". If
ORCID cannot be made more precise, add the date to the work's entry in `curation.json`: `"published": "2027-03"` or
`"2027-03-15"`. It only dates the mark and "Updates"; the citation keeps the ORCID year.

**"Updates" on the home page** shows

* upcoming talks up to their (last) event day, the next one first, at most `upcomingMax`;
* then up to `recentMax` current publications and featured research notes (front matter `featured: true`), newest first.
  Reviews, research data and introductions are left out.

Only talks, works and notes can appear there. To highlight something else, such as the start of a project, publish a short
project update about it (section 7).

Without a current entry the block disappears. To steer it, in `src/data/site.ts`: `recentPriority` (work ids or
`notes/<name>`, shown first, also otherwise omitted types; an entry still has to be current) and `recentExclude` (work
ids, `notes/<name>` or `talks/<id>`).

## 5. Talks

All talks live in `data/editorial/talks.json`; the Talks page and "Updates" read this file, nothing is entered twice.

```json
{
  "id": "2027-05-04-short-name",
  "title": "Title in the original language, without outer quotation marks",
  "date": "2027-05-04",
  "type": "invited-talk",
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
* **No upkeep after the date:** a talk is upcoming through its (last) event day and counts as held from the next day on
  (Europe/Berlin), in the browser, without a new deployment.
* Exceptions only, and they go before the date: `status: "cancelled"`, or `status: "postponed"` while there is no new
  date (both keep the entry out of the site). Postponed to a new date: change `date`, remove the status and keep the
  `id`, even if it contains the old date; links to the entry use it.
* `dateEnd`: only for an event of several days of which the day of the talk is not recorded.
* Optional: `coSpeakers` (list), `mode: "online"`, `recurrence: { "frequency": "annual", "untilYear": 2022 }`,
  `links: { "slides": "…", "video": "…", "website": "…" }` (https address or a path of this site).
* `projects` (optional): project slugs, only where the talk belongs to the project. It then appears under "Related work"
  on the project page and in `/talks/?project=<slug>`.
* `topics`: ids from `data/editorial/themes.json`, shared with the publications. The Research page links both lists
  filtered by the topics of a research line (`areas` in `site.ts`). Only topics with a talk appear in the
  filter. Deep link: `/talks/?topic=language-space` (several: comma-separated).

## 6. Update or add a project

*Update:*

| What | Where |
| --- | --- |
| text, members, funding | prose of `src/pages/projects/<slug>.astro` |
| name, overview sentence, external links | registry `projects` in `src/data/site.ts` |
| status | `group` in the registry: `research`, `corpora`, `teaching` or `earlier` (finished); then the tense of the prose |
| DFG project | full title, number and dates: `dfg` in `src/data/site.ts`; short title: registry, page and logo |
| works, talks, notes | assigned in their own data (`projects`), see sections 2, 5 and 7 |

*Add:*

1. Entry in `projects` (`slug`, `name`, `card`, `group`, `href`, optional `links`, and either `img` or
   `tile`). `pill` is a clearer label for notes, if the name alone does not say enough.
2. Page `src/pages/projects/<slug>.astro` using `<ProjectLayout slug="…" title="…" description="…">` and, for external links, `<ProjectLinks slug="…" />`.
   Videos go into `media` and are placed with `<ProjectLinks slug="…" media />`. `ProjectLayout` takes `subtitle` (small
   heading under the logo). What a project page leaves out under "Related work" is set in the registry
   (`related: { talks: false, data: false }`); the assignments in the data stay as they are.
3. Logo: image of ratio about 2.7 : 1 in `public/img/projects/`, or a typographic logo: its name in
   `TileVariant` (`site.ts`), its text in `src/components/TypoBanner.astro`, its colors as `.tb--<name>` in `academic.css`.
4. Where it belongs, add the slug to a research line (`areas` in `site.ts`). The Projects page lists it by its group;
   the Teaching page shows the `teaching` group
   in the same order.
5. Add the address to `scripts/published-pages.mjs`, so that it cannot get lost later.

Do not rename a published address without a redirect (see [architecture.md](architecture.md)).

## 7. Publish a research note or project update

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
# updated: 2027-02-01   # day of a later change of content, shown on the page
# package: <id>         # research package of the note's figures
---
```

`date` is the day of publication. It does not schedule anything: an entry without `draft: true` is public with the next
deployment, and the checks refuse a future date.

Where an entry then appears is described in [research-notes.md](research-notes.md#where-a-note-appears); nothing is entered
twice. Use `##` for sections (they form the table of contents) and `[^1]` for footnotes. Literature goes into a final
`## Sources` section; a note with corpus figures states data and tools in `<div class="note-colophon">` instead.

*A project update*, e.g. "The project has started": the same file with `kind: update`, a title, a `summary`, the project
in `projects` and one or two paragraphs. It appears on the project page and in the notes list; `featured: true` also
brings it to the home page for as long as it is current.

Before publishing, add the address to `scripts/published-pages.mjs`.

The menu entry "Research Notes" appears as soon as one entry is published; drafts and illustrative entries do not count.

## 8. Maps, charts, tables and other visualisations in a note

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

## 9. A new ordinary page

1. `src/pages/<name>.astro`, starting from a similar page such as `teaching.astro`: `<SiteLayout title="…"
   description="…" current="<name>">`, one `h1`, no skipped heading level. The address is `/<name>/`.
2. If it belongs in the menu: an entry in `nav` in `src/data/site.ts` whose `id` is the value of `current`.
3. Add the address to `scripts/published-pages.mjs`. The sitemap picks the page up by itself.

A page that moves or disappears needs a redirect ([architecture.md](architecture.md)).

A new *kind* of content (beyond pages, notes, talks and works) needs data in one place, a schema or check for it, and one
component that renders an entry; follow the talks as the smallest complete example (`talks.json`, `talks-check.mjs`,
`src/lib/talks.ts`, `TalkEntry.astro`).

## 10. A review of one of the books

Reviews that others have written of a book are entered in `data/editorial/book-reviews.json`, **not** in ORCID. They
appear only on the publications page, closed, below the book («Reviews of this book (n)»), and count nowhere. Order and
number follow from the data.

Add one object to the `reviews` of the book (key = work id of the book, as in `curation.json`):

```json
{ "author": "Family, Given", "year": 2027, "journal": "Journal title", "volume": "12", "issue": "2", "pages": "101–105", "doi": "10.1234/example" }
```

Give at most one link, the one that fits, and none if there is none (the review is then listed without a link):

| Field | Link to | Label |
| --- | --- | --- |
| `doi` | DOI of the review itself | DOI |
| `issueDoi` | DOI of the whole issue, where the review has none | Journal issue |
| `url` with `"urlType": "article"` | the page of the review itself | Read review |
| `url` with `"urlType": "issue"` or `"volume"` | the whole issue or volume | Journal issue, Journal volume |

`pdf` links a PDF of the review, alone or beside one of these. Do not link bibliographic records or pages without the
full text, Dialnet for example (owner’s decision, 30 Dec 2026). Open a link before entering it; never construct a DOI. Where sources disagree,
the publisher’s data win. `npm run data:check` reports unknown book ids, misspelled fields and doubled entries.

## Test, publish, roll back

See [release.md](release.md).
