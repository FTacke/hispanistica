# Book review label and unified review titles (29 Dec 2026)

## Changed

* The publication type `review` is now shown as «Book review» (filter: «Book reviews»), also in the description of the
  publications page, the classification table and the sync documentation. Type ids, filter addresses (`?type=review`)
  and work ids are unchanged.
* Full regular data sync (`npm run data:sync`: ORCID, Unpaywall, data check): 66 works, none added or removed, 20
  changed. All 20 book reviews now have titles beginning «Review of …». Editorial assignments stay attached; two works
  keep their earlier id. Unpaywall brought no change.

## ORCID title field against BibTeX

The site shows the BibTeX title. Title field (with subtitle) and BibTeX title were compared character by character for
all works: 65 are identical, one differs.

**Sinner et al., ELiEs** (DOI 10.36950/elies.2026.51.2.11):

| | |
| --- | --- |
| Title field | Review of Sinner, Carsten/Pla Colomer, Francisco Pedro/Valman, Giselle (eds.): Contradicciones, incoherencias y paradojas en la fonética y fonología del español. Madrid/Frankfurt am Main: Iberoamericana/Vervuert, 2026. |
| BibTeX title, shown on the site | Review of Sinner, Carsten; Pla Colomer, Francisco Pedro y Valman, Giselle (eds.). 2026. Contradicciones, incoherencias y paradojas en la fonética y fonología del español. Madrid: Iberoamericana Vervuert. |

To correct in ORCID: put the intended wording (presumably that of the title field, which follows the other reviews)
into the BibTeX citation as well. The page range 148–151 is still missing there. Nothing was edited by hand.

## Release and checks

* `npm run release:check` without errors or warnings; CI on the working branch green (`check`, `figures`).
* Released by merge `4bc91f1`; deployment succeeded.
* Live, in Chromium and WebKit: filter «Book reviews» and the direct address `?type=review` show 20 of 66 entries, all
  with the new titles; no script errors. The delivered page has 20 «Book review» labels and no «Review» label.
