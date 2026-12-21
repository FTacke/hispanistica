# ORCID, open access and editorial data

ORCID is the leading bibliographic source. Everything else is layered on top and kept in separate files, so a
synchronisation can never overwrite editorial work.

| Layer | File | Written by | Content |
| --- | --- | --- | --- |
| ORCID snapshot | `data/orcid/works.json` | `npm run orcid:sync` | normalised works (preferred version of each ORCID work group) |
| raw ORCID responses | `data/orcid/raw/*.json` | `npm run orcid:sync` | last valid API answers, allow `--from-raw` re-normalisation without network |
| sync status | `data/orcid/sync-status.json` (not committed) | `npm run orcid:sync` | last attempt, last success, error, diff |
| themes, projects, extra links | `data/editorial/curation.json`, `themes.json` | by hand | keyed by stable work id |
| open access (automatic) | `data/oa/unpaywall.json` | `npm run oa:sync` | Unpaywall result per DOI |
| open access (manual) | `data/editorial/oa-manual.json` | by hand | additions and corrections, also for works without DOI |

## ORCID synchronisation

```
npm run orcid:sync                      # anonymous access to the ORCID Public API v3.0 (works without any credential)
ORCID_API_TOKEN=… npm run orcid:sync    # optional public-API token (Bearer); read-only either way
npm run orcid:sync -- --from-raw        # re-normalise stored responses, no network
npm run orcid:sync -- --dry-run         # fetch and report, write nothing
```

* All public works are fetched (`/works`, then `/works/{put-codes}` in bundles of 100, which includes the BibTeX `citation`).
* **Work groups:** ORCID groups several versions of one work (e.g. the own entry and a Crossref entry). The preferred
  version is the one with the highest `display-index`; the other versions stay attached as `orcid.otherVersions` and
  never overwrite it. This matters: for four works the Crossref version exists, and for one review it says
  `journal-article` while the preferred entry says `book-review`.
* **Types:** the native ORCID work type is authoritative (`book-review` → Review, `journal-article` → Journal article,
  `book-chapter` → Chapter, `data-set` → Research data, `journal-issue` → Edited volume). The BibTeX type is not used
  (reviews are exported as `@article`). Only for ORCID `book` the contributor roles decide between monograph and edited
  volume; this is recorded as `typeSource`.
* **Identity:** the work id is the DOI (own DOI, relationship `self`). Works without DOI get `nd-<year>-<title words>-<hash>`,
  derived from title, year, type, container and pages. Unmatched near-duplicates are reported, never merged silently.
* **Failure behaviour:** the snapshot is replaced only by a complete, validated result. Network errors, HTTP errors,
  malformed answers and a result with less than 70 % of the previous works (override: `--force`) leave the last valid
  snapshot in place, write `sync-status.json` and exit with code 1. Retries: 4 attempts with back-off, `Retry-After` honoured.
* Read-only: only GET requests; the ORCID account is never modified.

## Open access (Unpaywall)

```
UNPAYWALL_EMAIL=name@example.org npm run oa:sync        # looks up every work with its own DOI (reuses results younger than 30 days)
npm run oa:sync -- --refresh                              # re-query everything
```

* Unpaywall requires a contact e-mail address; it is read from the environment and is never stored.
* Stored per DOI: status, `is_oa`, `oa_status`, best location and all locations (landing page, PDF link, licence, version
  such as published version / accepted manuscript / preprint, host). **Only links are stored; no PDF is downloaded or mirrored.**
* A previous good result is never replaced by an error.
* **Unknown is not closed.** The site distinguishes `open`, `no open copy found` (Unpaywall knows the DOI but found none) and
  `unknown` (no DOI, DOI not covered, e.g. DataCite/Zenodo, or not yet checked). Only `open` is marked (a small green
  "Open access" pill); there is no access filter and no mark for unknown or closed. PDF / full-text links are shown only
  where Unpaywall reports an address or a manual entry has a `verified` date.
* **Manual layer** (`oa-manual.json`): for works without DOI, repository versions, DataCite DOIs. Used where Unpaywall
  has no open location; `"override": true` replaces the Unpaywall result. Entries without `verified` date are shown
  as open (pill only, no link) and flagged as author information in the tooltip; the 12 initial entries come from the author's note
  "Open Access" in the ORCID record and still need link, licence and version.

## Editorial layer

* `curation.json`: `themes` (ids from `themes.json`), `projects` (slugs from `src/data/site.ts`), optional `links`.
  A work **without** an entry is still listed (no theme). `npm run data:check` reports uncurated works, orphaned keys
  (e.g. after a title change of a work without DOI), unknown themes and OA conflicts.
* Current status of the classification: first draft; the complete table for scientific control is
  [publication-classification.md](publication-classification.md) (`npm run data:classification`).
* Filters (type, topic) have shareable URLs: `/publications/?topic=language-space&type=chapter&project=corapan`. A research
  line may name several topics: `?topic=language-policy-minority,language-space` (any of them matches). The former
  parameter `theme` is still read as an alias of `topic`; `oa` is ignored. Internally the ids stay `themes` in the data files;
  "Topic" is only the public name.
* The public page carries one source line ("Bibliographic data: public ORCID record …, synchronised <date of the last
  successful sync>"). Data sources, enrichment and editorial classification are documented here, not on the page.

## Routine

```
npm run data:sync            # orcid:sync + oa:sync + data:check
npm run build                # release build
node scripts/check-links.mjs [--external]
```

A prepared (inactive) automation is in [automation/orcid-sync.workflow.yml.example](automation/orcid-sync.workflow.yml.example).
It is deliberately outside `.github/workflows`; activating it means copying it there.
