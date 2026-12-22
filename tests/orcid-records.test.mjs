/** ORCID records: versions of a work, types, dates, notes, markup, identity, open access and "New". */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWork, pickPreferred, publicationDate, finalize } from '../scripts/orcid/model.mjs';
import { carryOverIds } from '../scripts/orcid/identity.mjs';
import { cleanText, cleanBibtex } from '../scripts/orcid/text.mjs';
import { parseNote, publicBibtex } from '../src/lib/bibnote.ts';
import { resolveOa } from '../src/lib/oa-rules.ts';
import { recencyWindow, isCurrent } from '../src/lib/recency.ts';

const version = (code, displayIndex, type, extra = {}) => ({ 'put-code': code, 'display-index': String(displayIndex), type, title: { title: { value: 'T' } }, ...extra });
const date = (y, m, d) => ({ year: { value: y }, ...(m && { month: { value: m } }), ...(d && { day: { value: d } }) });
const record = (bibtex, extra = {}) => normalizeWork({
  full: { 'put-code': 1, type: 'book-review', 'publication-date': date('2026'), ...(bibtex && { citation: { 'citation-type': 'bibtex', 'citation-value': bibtex } }), ...extra },
  summary: version(1, 1, 'book-review')
});

test('the preferred version of a group is the one with the highest display-index, and only it counts', () => {
  const own = version(1, 10, 'book-review'), crossref = version(2, 9, 'journal-article');
  for (const list of [[own, crossref], [crossref, own]]) {
    const { preferred, others } = pickPreferred(list);
    assert.equal(preferred['put-code'], 1);
    assert.equal(others.length, 1);
  }
});

test('a book review stays a review although BibTeX says @article and another source says journal article', () => {
  const r = normalizeWork({
    full: { 'put-code': 1, type: 'book-review', citation: { 'citation-type': 'bibtex', 'citation-value': '@article{k, title={R}, year={2026}}' } },
    summary: version(1, 10, 'book-review'), others: [version(2, 9, 'journal-article')]
  });
  assert.equal(r.type, 'review');
  assert.ok(r.issues.includes('other-version-differs-in-type'));
});

test('a complete structured date wins; a contradicting BibTeX date is reported', () => {
  assert.deepEqual(publicationDate(date('2026', '12', '22'), { date: '2026-12-22' }), { year: 2026, month: 12, day: 22, fromBibtex: false, conflict: null });
  const r = publicationDate(date('2026', '12', '22'), { date: '2026-11-01' });
  assert.deepEqual([r.month, r.day], [12, 22]);
  assert.equal(r.conflict, 'orcid=2026-12-22;bibtex=2026-11-01');
});

test('an incomplete structured date is completed from an agreeing BibTeX date', () => {
  const r = record('@article{k, title={R}, year={2026}, month=nov, date={2026-11-15}, pages={148--155}, number={24}}');
  assert.deepEqual([r.year, r.month, r.day, r.dateSource, r.pages, r.number], [2026, 11, 15, 'bibtex', '148–155', '24']);
  assert.deepEqual(publicationDate(date('2026', '11'), { date: '2026-11-15' }).day, 15);
});

test('nothing is filled in: partial stays partial, another year or month is not taken over', () => {
  assert.deepEqual([record('@article{k, title={R}, year={2026}, month={3}}').month, 'day' in record('@article{k, title={R}, year={2026}, month={3}}')], [3, false]);
  assert.equal('month' in record('@article{k, title={R}, year={2026}}'), false);
  assert.equal('month' in record('@article{k, title={R}, year={2025}, date={2025-09-17}}'), false, 'BibTeX year contradicts ORCID');
  assert.equal(publicationDate(date('2026', '10'), { date: '2026-11-15' }).day, null);
  assert.equal(publicationDate(date('2026'), { date: '2026-02-30' }).day, null);
});

test('note: only the open-access marker and statements about another publication have an effect', () => {
  assert.deepEqual(parseNote('Rezension; Open Access'), { openAccess: true, hints: [] });
  assert.deepEqual(parseNote('Habilitation; DOI des Gesamtwerks: https://doi.org/10.1/x; Veröffentlicht am 2026-02-26'), { openAccess: false, hints: [] });
  assert.deepEqual(parseNote('Also published in Infoling 11.37 (2026): https://infoling.org/informacion/Review582.html').hints,
    [{ lead: 'Also published in', venue: 'Infoling', rest: ' 11.37 (2026)', href: 'https://infoling.org/informacion/Review582.html' }]);
  assert.deepEqual(parseNote('Reprinted in: Collected Essays, ed. A. Author, 10–20').hints[0], { lead: 'Reprinted in', venue: 'Collected Essays', rest: ', ed. A. Author, 10–20', href: null });
  assert.equal(parseNote('Translated into Spanish (2027), doi:10.1000/tr').hints[0].href, 'https://doi.org/10.1000/tr');
});

test('open access: manual entries and Unpaywall keep their priority over the note', () => {
  assert.deepEqual(resolveOa(undefined, undefined, true), { state: 'open', source: 'orcid-note', status: 'manual', unverified: true });
  assert.equal(resolveOa({ status: 'closed' }, undefined, true).state, 'unknown', 'a manual entry overrides the marker');
  assert.equal(resolveOa(undefined, { status: 'ok', is_oa: true, oa_status: 'gold' }, true).source, 'unpaywall');
  assert.equal(resolveOa(undefined, { status: 'ok', is_oa: false }, false).state, 'no-open-copy');
});

test('HTML in titles: italics become *…*, other known tags vanish, notation in angle brackets stays', () => {
  assert.deepEqual(cleanText('On <i>ecco</i> and <span class="x">voilà</span> &amp; co'), { plain: 'On ecco and voilà & co', markup: 'On *ecco* and voilà & co' });
  assert.deepEqual(cleanText('The graphemes <b> and <v> in Spanish'), { plain: 'The graphemes <b> and <v> in Spanish', markup: null });
  assert.equal(cleanText('<script>x</script>').plain, '<script>x</script>', 'unknown tags are text, never markup');
  const r = record('@article{k, title={About <i>he aquí</i>}, year={2026}}');
  assert.equal(r.title, 'About he aquí');
  assert.equal(r.titleMarkup, 'About *he aquí*');
  assert.match(r.bibtex, /\\textit\{he aquí\}/);
  assert.doesNotMatch(r.bibtex, /<i>/);
  assert.equal(cleanBibtex('@misc{k, title={A & B}}'), '@misc{k, title={A & B}}');
});

test('a new DOI and a new preferred title keep the id, so topics and projects stay attached; no duplicate', () => {
  const previous = [{ id: 'nd-2026-old-abc', title: 'Old title', year: 2026, type: 'review', doi: null, orcid: { putCode: 1, otherVersions: [] } }];
  const next = [{ id: '10.1000/new', title: 'New title', year: 2026, type: 'review', doi: '10.1000/new', orcid: { putCode: 1, otherVersions: [{ putCode: 2 }] } }];
  const { records } = carryOverIds(previous, next);
  assert.equal(records[0].id, 'nd-2026-old-abc');
  assert.equal(finalize([...records, { ...records[0] }]).records.length, 1);
});

test('"New" follows the best attested date', () => {
  const r = record('@article{k, title={R}, year={2026}, date={2026-11-15}}');
  const w = recencyWindow(r);
  assert.equal(isCurrent(w, '2026-12-22'), true);
  assert.equal(isCurrent(w, '2026-11-14'), false);
  assert.equal(isCurrent(w, '2027-09-15'), false);
});

test('BibTeX on the site carries no working remarks, but keeps statements about other publications', () => {
  const plain = publicBibtex('@misc{k, title={{T}}, note={Laufender {interner} Vermerk; DOI: Forschungsdaten}, year={2024}}');
  assert.equal(plain, '@misc{k, title={{T}}, year={2024}}');
  const kept = publicBibtex('@article{k, title={T}, note = {Rezension; Also published in Infoling 11.37 (2026): https://x.org/a}}');
  assert.match(kept, /note=\{Also published in Infoling 11\.37 \(2026\): https:\/\/x\.org\/a\}\n\}$/);
  assert.doesNotMatch(kept, /Rezension/);
  assert.equal(publicBibtex('@book{k, title={A note on notes}}'), '@book{k, title={A note on notes}}');
});
