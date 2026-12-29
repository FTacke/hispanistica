# ORCID, open access and editorial data

ORCID is the leading bibliographic source. Everything else is layered on top and kept in separate files, so a
synchronisation can never overwrite editorial work. The site always builds from the files in `data/`, without network.

| Layer | File | Written by | Content |
| --- | --- | --- | --- |
| ORCID snapshot | `data/orcid/works.json` | `npm run orcid:sync` | normalised works (preferred version of each ORCID work group) |
| raw ORCID responses | `data/orcid/raw/*.json` | `npm run orcid:sync` | the API answers behind the snapshot, allow `--from-raw` without network |
| sync status | `data/orcid/sync-status.json` (not committed) | `npm run orcid:sync` | last attempt, last success, error, differences |
| topics, projects, extra links | `data/editorial/curation.json`, `themes.json` | by hand | keyed by work id |
| open access (automatic) | `data/oa/unpaywall.json` | `npm run oa:sync` | Unpaywall result per DOI |
| open access (manual) | `data/editorial/oa-manual.json` | by hand | additions and corrections, also for works without DOI |

## Routine

The workflow [`data-sync.yml`](../.github/workflows/data-sync.yml) runs every Monday: ORCID sync, open-access lookup,
all release checks, then a commit of `data/` to `main` and a deployment, both only if files changed. Its job summary
lists added, removed and changed works, **works that still need a topic**, held-back works and warnings. A failed run
changes nothing on the site; GitHub notifies the repository owner.

The only recurring manual work is editorial and optional: give new works a topic in `curation.json`.

```
npm run data:sync            # orcid:sync + oa:sync + data:check, locally
npm run release:check        # data check, typecheck, tests, build, link check, release check
node scripts/check-links.mjs --external    # also request every external link
```

## ORCID synchronisation

```
npm run orcid:sync                      # anonymous access to the ORCID Public API v3.0 (no credential needed)
ORCID_API_TOKEN=… npm run orcid:sync    # optional public-API token (Bearer); read-only either way
npm run orcid:sync -- --dry-run         # fetch and report, write nothing
npm run orcid:sync -- --from-raw        # re-normalise the stored responses; the sync date stays
npm run orcid:sync -- --force           # accept a result in which works have disappeared
```

* All public works are fetched (`/works`, then `/works/{put-codes}` in bundles of 100, which includes the BibTeX
  `citation`). Only GET requests; the ORCID account is never modified.
* **Work groups:** ORCID groups several versions of one work (e.g. the own entry and a Crossref entry). The preferred
  version is the one with the highest `display-index`; the other versions stay attached as `orcid.otherVersions` and
  never overwrite it.
* **Types:** the native ORCID work type is authoritative (`book-review` → Book review, `journal-article` → Journal article,
  `book-chapter` → Chapter, `data-set` → Research data, `journal-issue` → Edited volume). The BibTeX type is not used
  (reviews are exported as `@article`). Only for ORCID `book` the contributor roles decide between monograph and edited
  volume; this is recorded as `typeSource`.
* **Title, authors and container** (journal, book) come from the BibTeX citation of the entry, which has the complete
  form; ORCID's own form fields fill in where there is no citation. A correction in ORCID therefore has to be made in both
  places. Where they differ, the summary says so.
* **The BibTeX record is published** (disclosure on the publications page) without its `note` and `annote` fields, of which
  only statements about another publication stay. This is presentation, not protection: the complete record is public in
  ORCID and in `data/orcid/` of this repository. Do not keep anything there that must not be public.
* **LaTeX** in citations: accents and special letters are resolved, protective braces removed; other commands stay and are
  reported. Addresses and DOIs are taken over character by character. An address that is not a web address is left out
  and reported.
* **Publication date** of the preferred version, in this binding order:
  1. the complete structured `publication-date` of ORCID;
  2. where it is incomplete, the BibTeX `date` (e.g. `date = {2026-11-15}`), if it agrees with the parts ORCID states;
     the record then carries `dateSource: "bibtex"`;
  3. otherwise year and, where available, month (structured, else BibTeX `month`).

  Contradictions: ORCID wins and the summary reports them. No day or month is invented; dates of import, creation or
  change of an entry are never publication dates. The year of ORCID groups the list; month and day date the "New" mark
  and "Updates". An editorial `published` in `curation.json` (see [content-guide.md](content-guide.md)) outranks all.
* **Note** (BibTeX `note`, parts separated by ";"): the marker `Open Access` counts as author information (below). Parts
  beginning with a relation to another publication (`Also published in …`, `Reprinted in …`, `Translated into …`, also in
  German, Spanish or French) are shown under the entry, linked to the address or DOI given in the part, e.g.
  `Also published in Infoling 11.37 (2026): https://…`. Nothing else of the note is shown.
* **Markup in titles** (Crossref sends HTML): paired known tags only. Italics are kept as `titleMarkup` with `*…*`, the
  plain title is used for keys and metadata, BibTeX gets `\textit{…}`. Angle brackets that are notation stay text;
  nothing from ORCID is rendered as HTML.
* Other versions of a work group are recorded (`orcid.otherVersions`) but supply no data, so that two bibliographic
  versions are never mixed. What is missing in the preferred version is added there, in ORCID.

### Work ids

A new work gets its DOI as id (own DOI, relationship `self`); without DOI `nd-<year>-<title words>-<hash>`.
**Afterwards the id never changes.** A work of the previous snapshot is recognised by its ORCID put code, work group,
DOI or title and year, so adding a DOI, correcting a title or preferring another version keeps topics, projects and
open-access entries attached. If the DOI of a listed work was wrong and later turns up on the right one, the latter gets an
id of the second form. The DOI shown on the site is the separate `doi` field; an id is only a key. The summary
reports such cases ("Id kept …"). Consequence: ids come from the history of the snapshot; do not delete
`works.json` to "start fresh".

### When the snapshot is rewritten

Only if works changed, or if the stored sync date is about four weeks old. Record timestamps, display indexes and the
order of identifiers do not count as changes. The date on the publications page is therefore the date of the last write:
at most about five weeks behind the last successful run. The monthly write also keeps GitHub from disabling the
schedule after 60 days without activity.

### When something is wrong

The snapshot is replaced only by a complete, validated result. In all cases marked "stops" the last valid snapshot
stays, `sync-status.json` records the error and the exit code is 1.

| Situation | Behaviour |
| --- | --- |
| API unreachable, timeout, HTTP 429/5xx, invalid JSON | up to 4 attempts with back-off (`Retry-After` honoured), then stops |
| other HTTP errors (e.g. 404, expired token) | stops at once |
| unexpected structure, no works, preferred version missing in the bulk answer (also as per-item error), record without type | stops |
| a listed work lost its title or year | stops |
| a **new** work without title or year | held back and reported; everything else is updated |
| a work used in `curation.json`, `oa-manual.json` or `src/data/site.ts` disappeared | stops; remove the reference if the deletion is intended (or `--force`, then `data:check` still demands it) |
| more than 5 % (at least 4) of the listed works disappeared | stops unless `--force` |
| fewer works disappeared, none of them referenced | accepted and reported |
| two ORCID groups with the same id | the first (or already listed) one is shown, the other reported |
| error for a non-preferred version | warning |
| title or journal differ between form and citation, contradicting dates, unknown work type, missing authors or journal, unusable address, unresolved LaTeX | published as far as known, and reported as warning |
| everything committed, but the deployment failed | the site stays as it was; run the failed job again (the next run sees no change and would not deploy) |

Editorial files are never written by any script.

## Open access (Unpaywall)

```
UNPAYWALL_EMAIL=name@example.org npm run oa:sync     # every work with a DOI; results are reused for 30 days, «not found» for one
npm run oa:sync -- --refresh                          # re-query everything
```

* Unpaywall requires a contact e-mail address. It is read from the environment (in GitHub: repository secret
  `UNPAYWALL_EMAIL`) and never stored. Without it the script does nothing and exits 0.
* Stored per DOI: status, `is_oa`, `oa_status`, best location and all locations (landing page, PDF link, licence,
  version such as published version / accepted manuscript / preprint, host). **Only links are stored; no PDF is
  downloaded or mirrored.**
* **An outage cannot do damage:** errors, malformed answers and a sudden "not found" keep the earlier result for that
  DOI; after three failures in a row the remaining lookups are skipped; the exit code stays 0, with a notice. A result
  is dropped only when the work is gone or has another DOI, and is not used from the moment the DOI changes.
* The file is rewritten only if results changed, or if it is about four weeks old.
* **Unknown is not closed.** The site distinguishes `open`, `no open copy found` (Unpaywall knows the DOI but found
  none) and `unknown` (no DOI, DOI not covered, e.g. DataCite/Zenodo, or not yet checked). Only `open` is marked (a
  small "Open access" pill); there is no access filter and no mark for unknown or closed. PDF / full-text links are
  shown only where Unpaywall reports an address or a manual entry has a `verified` date.
* **Marker in the ORCID note:** `Open Access` marks a work as open where there is no manual entry and Unpaywall reports
  no open copy (mark only, no full-text link; the tooltip says it is unverified). Order: manual `override`, Unpaywall,
  manual entry, marker.
* **Manual layer** (`oa-manual.json`): for works without DOI, repository versions, DataCite DOIs. Used where Unpaywall
  has no open location; `"override": true` replaces the Unpaywall result. Entries without `verified` date are shown
  as open (pill only, no link) and flagged as author information in the tooltip. Keep an entry only where Unpaywall has
  nothing or is wrong; all current ones were checked against the original pages on 24 Dec 2026.

## Editorial layer

* `curation.json`: `themes` (ids from `themes.json`), `projects` (slugs from `src/data/site.ts`), optional `links`.
  A work **without** an entry is still listed (no topic).
* `npm run data:check` fails on anything that would silently vanish from the site: unknown work ids (curation,
  `oa-manual.json`, `recentPriority`, `recentExclude`), unknown topic ids and project slugs (curation, research areas, note front matter),
  misspelled fields, works entered twice, and on an invalid snapshot. Works without topic are a warning.
* Current status of the classification: first draft; the complete table for scientific control is
  [publication-classification.md](publication-classification.md) (`npm run data:classification`).
* Filters (type, topic) have shareable URLs: `/publications/?topic=language-space&type=chapter&project=corapan`. A
  research line may name several topics: `?topic=language-policy-minority,language-space` (any of them matches). The
  former parameter `theme` is still read as an alias of `topic`; anything unknown is ignored. Internally the ids stay `themes` in the
  data files; "Topic" is only the public name.
* The public page carries one source line ("Bibliographic data: public ORCID record …, synchronized <date>"). Data
  sources, enrichment and editorial classification are documented here, not on the page.

## Release checks

See [architecture.md](architecture.md) (checks) and [release.md](release.md). Tests: `npm test` (mock APIs and temporary
directories; no network).

