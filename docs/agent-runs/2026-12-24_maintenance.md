# Maintenance: licence, open access, talks, Impressum, data sync, 24 December 2026

Report, not an instruction. Rules: [AGENTS.md](../../AGENTS.md); how things work now: [docs/](../). Closes the open
points of the [consolidation report](2026-12-24_repository-consolidation.md).

## Done and verified

**Licence (owner's decision of 24 Dec 2026)**

* [LICENSE](../../LICENSE): MIT, Copyright (c) 2025-2026 Felix Tacke, for the software code only. Texts, research notes,
  research and figure data, figures, photographs, logos and third-party material are excluded there and in the README.
  `package.json` says MIT. The Impressum's copyright clause now allows for stated licences. Because of the scope
  paragraph GitHub may not label the repository as «MIT»; that is preferred to suggesting that everything is.
* Panhispanic Studies changed its own licence in its repository (commit `6e10f46`, `MIT + file LICENSE`). Figure loader
  2.0.2 with stylesheet, both carrying the MIT notice, was taken over with `note:import`; data, key figures and graphics
  are unchanged. The notice is present in the delivered script and stylesheet.
* Third-party notices: <https://hispanistica.com/third-party-licenses.txt> (61 entries), written by Vite's licence
  option from the bundled packages. `fast-json-patch` and `semver` are copied into `vega-embed`'s own file and are added
  by a small step in `astro.config.mjs`. Fonts: `public/fonts/LICENSE.txt` (SIL OFL 1.1). The release check requires
  both.

**GitHub:** description and homepage corrected; «Enforce HTTPS» on (`http://` now redirects to `https://`; `www`
redirects to the main domain); repository secret `UNPAYWALL_EMAIL` created. Domain, Pages source, DNS, visibility and
permissions unchanged.

**Open access**

* All twelve manual entries were checked against their sources. Eight were covered by Unpaywall and are removed.
  Five entries remain, all verified: introduction and textbook, the Energeia special issue, the Festschrift chapter, and
  a licence correction: the 2016 article is CC BY-NC-SA 4.0 according to the journal, not CC BY-SA as Unpaywall says.
* Textbook: PDF link and project page now lead to the current version 2 (`10.17192/openumr/598.2`), which the textbook
  itself cites. Introduction: link to its own chapter page.
* Not verifiable directly, because the pages refuse automated access: Circula (Sherbrooke, two articles), De Gruyter,
  Inlibra and Nueva Revista de Filología Hispánica. Their licences rest on Crossref, Unpaywall and OpenAlex. In
  particular the PDF link of the 2017 Circula article should be clicked once.
* The ELiEs review of 22 Dec 2026 had been answered «not found» on its day of publication, and that answer would have
  been reused for thirty days. Unknown DOIs are now asked again at every weekly run.

**Talks:** no `held` or `scheduled` any more. A talk is upcoming through its last day and counts as held from the next
day (Europe/Berlin), in the browser, without a deployment. Only `cancelled` and `postponed` (no new date yet) are
written down. Checked in Chromium and WebKit with the clock set before and after 16 Jan 2027.

**Impressum:** «Wilhelm-Röpke-Straße 6D, 35032 Marburg»; «Inhaltlich verantwortlich gemäß § 18 Abs. 2 MStV». The
operator is unchanged. Visit statistics remain off; no new external requests, no banner.

**Dependencies:** nothing updated. Known advisories and the reason are in [release.md](../release.md#dependencies).

## Release, CI and synchronisation

| Step | Result |
| --- | --- |
| Branch `maintenance/open-points` | CI green (checks and browser tests) before every merge |
| Merge `d23616c` | deployed; 77 of 77 live files identical to the checked build; 74 of 74 browser tests pass on the public address |
| Merge `68e8cc2` (weekly retry) | deployed |
| Data sync, manual run 1 | ORCID 66 works, no change; nothing committed or deployed |
| Data sync, manual run 2 (after the retry) | review found by Unpaywall; commit `fbc5e5f`; deployment by the sync succeeded |
| Data sync, manual run 3 | no change, nothing committed or deployed: idempotent |
| Live after `fbc5e5f` | 77 of 77 files identical to a local build of that commit; 194 tests pass |

Editorial files were not touched by any run. The weekly schedule is unchanged; the first scheduled run is Monday,
28 December 2026.

## Waiting for the owner

* **A real iPhone** has still not been used to try the figures; steps in [research-notes.md](../research-notes.md).
* **GitHub:** an older repository secret `GH_PAGES_TOKEN` is used by no workflow. Delete it and revoke that token.
* **Legal, not reviewed:** whether the official address of the institute is appropriate for a site operated in a
  personal capacity, and whether § 18(2) MStV applies. Retention period of GitHub's logs (not stated by GitHub).
* **Licences:** no licence has been chosen for the site's own texts, research notes or figures; none is granted.

## Changes in ORCID

The bibliography is not edited here. After the change the next sync takes it over; work ids, topics and links stay.

**1. Review, ELiEs.** Title in the form: use the Spanish one (it is German there; the sync warns about it). Add pages and
month to the citation. The note keeps the Infoling publication.

```bibtex
@article{tacke2026-rez-sinner,
  author  = {Tacke, Felix},
  title   = {{Reseña de Sinner, Carsten; Pla Colomer, Francisco Pedro y Valman, Giselle (eds.). 2026. Contradicciones, incoherencias y paradojas en la fonética y fonología del español. Madrid: Iberoamericana Vervuert.}},
  year    = {2026},
  month   = {12},
  journal = {Estudios de Lingüística del Español},
  volume  = {51},
  number  = {2},
  pages   = {148--151},
  doi     = {10.36950/elies.2026.51.2.11},
  url     = {https://bop.unibe.ch/elies/article/view/14185},
  note    = {Also published in Infoling 11.37 (2026): https://infoling.org/informacion/Review582.html}
}
```

URL field of the form: `https://bop.unibe.ch/elies/article/view/14185`.

**2. Textbook** (if the current version is to be cited): DOI identifier and citation `10.17192/openumr/598.2`.

**3. Introduction:** URL field of the form and citation `https://linguistik.hispanistica.com/einleitung/`.

```bibtex
@inbook{tacke2026-lehrbuch-einleitung,
  title     = {{Einleitung}},
  author    = {Tacke, Felix},
  editor    = {Tacke, Felix},
  year      = {2026},
  booktitle = {{Linguistik im Spanischunterricht. Ein digitales Lehrbuch für (angehende) Lehrkräfte}},
  publisher = {Philipps-Universität Marburg},
  address   = {Marburg},
  pages     = {1--6},
  url       = {https://linguistik.hispanistica.com/einleitung/},
  note      = {DOI des Gesamtwerks: https://doi.org/10.17192/openumr/598.2; Zusätzlich Mitautorschaft an sämtlichen Kapiteln laut Schriftenverzeichnis.; Open Access}
}
```

**Worth a look, not changed:** «Alpenromanische Sommercamps» is dated 2021 by «Korpus im Text» and 2020 in ORCID. For the
two Circula texts Crossref gives 149–155 and 18–44, ORCID 148–155 and 19–44.
