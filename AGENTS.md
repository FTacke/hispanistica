# AGENTS.md

Rules for everyone who changes this repository, people and coding agents alike. This is the only rule file;
[CLAUDE.md](CLAUDE.md) only points here.

## Purpose

Personal research website of Felix Tacke (research, teaching, projects, publications, research notes), published at
<https://hispanistica.com>. Static Astro site, no client framework, no CMS, no database. The repository is **public**.

Start with [docs/architecture.md](docs/architecture.md). It is enough to find your way; history is not required.

## Which file is authoritative

| Question | Authority |
| --- | --- |
| Bibliographic data | the public ORCID record, mirrored in `data/orcid/works.json` (written only by `orcid:sync`) |
| Topics, project assignments, extra links | `data/editorial/curation.json`, `themes.json` (topics, shared with talks) |
| Open access | `data/oa/unpaywall.json` (automatic), `data/editorial/oa-manual.json` (by hand) |
| Profile, profile links, biography, steering of "Updates", research lines, project registry and project links | `src/data/site.ts` |
| Talks | `data/editorial/talks.json` |
| Reviews others have written of the owner’s books | `data/editorial/book-reviews.json` |
| Page prose | `src/pages/` |
| Date rules for "New", "Upcoming" and "Updates" | `src/lib/recency.ts` |
| Research notes and project updates | `src/content/notes/` |
| Figures and key figures of a research note | the STUDIES publication package, imported into `src/data/research-notes/` by `note:import` only; see [docs/research-notes.md](docs/research-notes.md) |
| Design | `src/styles/academic.css` and the components in `src/components/`, `src/layouts/` |
| Behaviour, checks, deployment | the code, `package.json` and `.github/workflows/` |

Documentation describes these; if the two disagree, the file in this table wins and the documentation gets fixed.

## Content

* Never invent results, figures, project data, institutional decisions or biographical facts. If something cannot be
  verified, leave it out and say so.
* [LICENSE](LICENSE) (MIT) covers the software code only, not texts, data, figures, images or third-party material
  (owner's decision, 24 Dec 2026). Grant nothing further without the owner's decision.
* **Unpublished research stays unpublished.** Manuscripts and internal documents may be read as background, never copied
  into this repository. No exact size figures for the new CO.RA.PAN and CO.PRE.PAN corpora until the owner releases them.
  Released so far (23 Dec 2026): the key figures and the aggregated figure data of the first CO.RA.PAN Research Note
  (`corapan-csd-2026-12-23.001`), and nothing beyond what that note shows.
* `CO.RA.PAN` (current research corpus, `/projects/corapan-research/`) and `CO.RA.PAN – Public Pilot Corpus`
  (`/projects/corapan/`) are different corpora. Do not mix their descriptions.
* Do not call the new media corpora "not yet" public or announce a public release: their source data are copyrighted
  and open publication is not planned.
* No personal interview data (MARES). No application not yet funded is presented as funded. A shortlisting is not an award.
* Data of a corpus release are public once they are in this repository, draft or not. A branch that holds them is not
  pushed before the owner has released the figures. Never edit an imported package or the shared
  figure loader (`src/lib/research-figures/`) by hand, and do not build a second interaction for figures: corrections are
  made in STUDIES and imported.
* Illustrative or made-up material carries `draft: true` and `illustrative: true` and never reaches a release build.
* The bibliography is not maintained by hand. Wrong title, year or type: correct it in ORCID, then synchronise.

## Language and typography

* The website is written in **American English** (German legal pages excepted). Original titles of publications and
  talks, official project, institution and event names, quotations and bibliographic metadata stay as they are. Dates
  keep the international form (`16 Jan 2027`).
* House typography in every language: quotation marks «…», nested ‹…›, apostrophe ’. Object language and examples in
  italics, without extra quotation marks. IPA and slashes unchanged; terminology not italicized; no outer quotation
  marks around titles of talks and publications. Never alter source metadata or quoted wording to fit.

## Design

* Keep the established appearance. Reuse `ProjectLayout`, `ProjectRow`, `ProjectLinks`, `Banner`, `TypoBanner`,
  `PubEntry`, `TalkEntry`, `NoteEntry`, `ListFilter` and the existing classes before writing new ones.
* Colours and typefaces only through the CSS variables in `academic.css`, so that light and dark mode both work.
* Small logos, one column of text, no three-column layouts. Fonts are self-hosted; add no third-party font, script or embed.
* **Metadata lines** read: status marks → content type → context → further links. The marks ("New" / "Upcoming", "Open
  access") stand side by side; then the type, then the bibliographic or institutional context, then DOI/PDF/BibTeX. It is
  running text with middle dots; missing fields are left out. Lists that do not show the date elsewhere put it right
  after the marks. Use `MetaLine.astro` (and `PubEntry`, `TalkEntry`); do not build such a line by hand. Marks take
  their dates from the shared rules, never from a hand-kept flag.
* **Topics and projects are different assignments.** `topics` place a work or talk in the research lines; `projects`
  only where it belongs to that project. Do not derive projects from topics or from title similarity; leave unclear
  cases out and report them. Work that preceded a funding period is not presented as a result of it.
  The DFG project lists only the preparatory works the owner named (2025 chapter and 2024 "Rethinking Standard
  Languages"; the keynote of 9 June and the SIDG talk of 7 September 2026); new work joins it from the funding start on
  1 February 2027. Do not assign older work to it because it concerns standardology or pluricentricity.
  Work on the CO.RA.PAN pilot is never moved to the redeveloped research corpus. Assignments are data; what a project
  page shows of them is set in the registry (`related`), so hide there instead of deleting assignments.

## Links, metadata, accessibility

* Published URLs are not broken: a moved or renamed page gets an entry in `redirects` (`astro.config.mjs`) and in
  `scripts/check-dist.mjs`.
* A new page or published note is added to `scripts/published-pages.mjs`.
* Every page has its own title and description, exactly one `h1`, and no skipped heading levels.
* Images have `alt` text; charts and maps have a text equivalent and do not rely on colour alone.
* Keyboard focus stays visible; text contrast meets WCAG AA in both themes; German text carries `lang="de"`.
* A new claim about a linked resource ("open data", "public web application") has to be checked against the resource.

## Privacy and security

* Visit statistics are **off** (`src/data/privacy.ts`) until it is established that they need no consent; see
  [docs/privacy.md](docs/privacy.md). No consent banner. Changing what is sent means changing the privacy statement and
  that document with it. `privacyReviewed` is set by the owner's decision only.
  Felix Tacke is operator and controller; the university appears as affiliation, never as provider.
* No secrets, tokens, local machine paths, private data or unpublished material in tracked files **or in the history**.
  Check what a push would publish, including all its commits.
* The only e-mail addresses allowed in the built site are listed in `scripts/check-dist.mjs`.
* Secrets come from the environment (locally) or from GitHub repository secrets; `.env.example` lists names only.

## Git

* One canonical checkout; parallel work uses a linked worktree outside it, never a second clone.
* Treat changes you did not make as someone else's work. Commit with explicit paths, never `git add -A`.
* A larger change leaves one report in `docs/agent-runs/`. Reports are history; rules and instructions live in this file and
  in `docs/`.
* Short imperative subject; separate commits for separate concerns, dependency upgrades on their own.
* No force push. Branches named `archive/*` are local and are never pushed.
* Agents commit and push only when asked.

## Develop, test, release

Node 24 (`.nvmrc`).

```
npm ci
npm run dev             # local preview, drafts visible
npm run dev:drafts      # drafts as they will look when published
npm run release:check   # must pass before any commit that is meant to be released
npm run test:figures    # figures of the notes in WebKit and Chromium (once before: npm run test:figures:install)
```

* **Local is local.** Pushing a working branch runs the checks only. Merging to `main` publishes the website, so it needs
  the owner's approval, as do running the deploy or sync workflows and changing GitHub settings.
* The weekly data sync commits `data/` to `main` on its own. Fetch before you start and before you merge.
* Release and rollback: [docs/release.md](docs/release.md).
