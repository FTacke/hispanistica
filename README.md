# Hispanistica

Personal research website of Prof. Dr. Felix Tacke (Hispanic linguistics, Marburg University): research, teaching,
projects, publications and research notes. Published at <https://hispanistica.com>.

Static site built with [Astro](https://astro.build), deployed to GitHub Pages. Publication data come from the public
ORCID record and are refreshed weekly.

## Run

Node 24 (see `.nvmrc`).

```
npm ci
npm run dev             # http://localhost:4321
npm run dev:drafts      # the same, with drafts shown as published
npm run release:check   # data check, typecheck, tests, build, link and release checks
npm run preview         # serve the built site
npm run data:sync       # refresh ORCID and open-access data (see docs/orcid-sync.md)
```

Environment variables are optional and listed in `.env.example`; the site builds without any.

## Documentation

| Document | Content |
| --- | --- |
| [AGENTS.md](AGENTS.md) | binding rules for working on this repository |
| [docs/architecture.md](docs/architecture.md) | how the site is put together, addresses, checks |
| [docs/content-guide.md](docs/content-guide.md) | routine tasks: publications, talks, projects, notes, figures, new pages |
| [docs/research-notes.md](docs/research-notes.md) | Research Notes, figures from the STUDIES repository, release |
| [docs/release.md](docs/release.md) | testing, publishing, workflows, rollback |
| [docs/privacy.md](docs/privacy.md) | visit statistics, privacy statement, open legal points |
| [docs/publication-classification.md](docs/publication-classification.md) | generated review table of topics |
| [docs/orcid-sync.md](docs/orcid-sync.md) | publication data pipeline |
| [docs/agent-runs/](docs/agent-runs/) | reports of larger changes: history, not instructions |

## License

**This repository grants no general license at present.** All rights remain with their holders.

The intended standard takes effect only for material whose rights have been clarified and which is then marked as
licensed:

| Material | Intended terms |
| --- | --- |
| Own software code | MIT License |
| Scholarly texts and materials | CC BY 4.0, where stated for the individual item |
| Research data and metadata | licensed separately |
| Protected corpora | restricted access |
| Third-party software, fonts and other content | their own license terms |

Not covered by any of this: the figure loader (`src/lib/research-figures/`) and the research-note packages
(`src/data/research-notes/`), imported from the Panhispanic Studies repository, which reserves all rights, and logos and
images.

Earlier versions of this file stated that the source code is available under the MIT License. Rights already validly
granted are not affected.

**Third-party notices.** The build writes the licenses of the libraries bundled into the site's scripts to
[third-party-licenses.txt](https://hispanistica.com/third-party-licenses.txt); the fonts are under the
[SIL Open Font License](public/fonts/LICENSE.txt); the map outlines in the figures come from Natural Earth (public
domain).
