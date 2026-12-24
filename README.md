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

The software code written for this website, including the shared figure loader, is under the [MIT License](LICENSE).

The license does not cover the content: texts and research notes, research data and figure data, scholarly figures,
photographs and logos, publications and other third-party material keep their own rights and licenses; where an item
states a license (for example CC BY 4.0), that license applies to it. Protected corpora are not part of this repository.

Third-party software and fonts keep their original licenses. The build writes the notices for the libraries bundled into
the site's scripts to [third-party-licenses.txt](https://hispanistica.com/third-party-licenses.txt); the fonts are under
the [SIL Open Font License](public/fonts/LICENSE.txt); the map outlines in the figures come from Natural Earth (public
domain).
