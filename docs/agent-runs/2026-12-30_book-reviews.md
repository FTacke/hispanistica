# Reviews of the owner's books (30 Dec 2026)

## Start and end state

* Start: `main` at `2b814c0`, clean; no earlier structure for reviews of the books existed.
* End: implemented on the branch `content/book-reviews`, merged into `main` with `b953c65` on the owner's approval and
  deployed. The links were then corrected as the owner decided, see the last section.
* Live check of `/publications/` after the deployment (Chromium and WebKit, 1100 px light and 375 px dark): 3, 6 and 5
  reviews, all closed at first, 13 linked, Goebl without a link, six review DOIs, 66 entries, no horizontal overflow, no
  script errors.

## Implementation

* `data/editorial/book-reviews.json`: 14 reviews, keyed by the work id of the book (the same keys as the curation).
  `doi` (the review itself) and `issueDoi` (the whole issue) are separate fields.
* `/publications/`: «Reviews of this book (n)» below each of the three books, closed by default, oldest first, within a
  year by family name. Not on project pages, not counted, not filtered. Rendering in `BookReviews.astro`, order and link
  labels in `src/lib/book-reviews.ts`.
* The year headings of the list filter now look at entries only, so that the nested list cannot keep an empty year open.
* `data:check` validates the file (unknown or non-book ids, fields, links, doubled entries); the ORCID sync treats a
  book with reviews like any other referenced work and does not let it disappear silently.
* Upkeep: [content-guide.md](../content-guide.md), section 10.

## Validation

* `npm run release:check` passes (202 tests, 66 publications, no errors or warnings).
* ORCID sync, replayed from the stored responses: no change.
* Built page in Chromium and WebKit: 3, 6 and 5 reviews (14), 13 with a link, Goebl without, six review DOIs; all closed
  at first; open and close by keyboard; no horizontal overflow at 320 and 375 px; light and dark; no script errors.
* All 70 combinations of type and topic filter show the same entries and years as the live site.

## Data and link findings

* Crossref agrees with the given data for Albrecht, Patzelt, Rojas and Linzmeier (with pages), and for Monjour and
  Staudinger without stating pages.
* **Visser:** kept at 400–404, as in the publication list of the owner. The Dialnet record says 400–403; no statement of
  the publisher was found.
* **Kunert:** Crossref lists a DOI of the review, `10.24053/vox-2023-011` (Narr, CC BY 4.0), which is not in the given
  data. It was not added; the entry links to the Dialnet record as specified.
* **Kunert and Visser:** «Read review» leads to a bibliographic record without freely readable text (Dialnet: registered
  users only; for Visser no full text). A label of its own would be more accurate.
* **Andrés Díaz:** the alternative IEC address is the review itself (7 pages) and is shown as «PDF».
* Not verifiable by script, not circumvented: SciELO (Rojas) and RACO (Andrés Díaz) answer automated requests with a
  bot check (403); De Gruyter answers 202. The addresses were kept.

## Links corrected after publication

Owner's decision: Dialnet records and pages without full text are not linked. Kunert and Visser are listed without a link;
Andrés Díaz keeps the PDF only; the Rojas link works (checked by the owner). The link type `record` was removed. Now 14
reviews, 11 with a link. The review DOI of Kunert named above was not added.

Then Kramer too (owner’s decision): the page of the issue (DOI of the whole issue `10.46771/2366078300212`) does not list the
review and showed no full text. Now 10 of the 14 reviews have a link; Goebl, Kramer, Kunert and Visser have none.
