/** "New" marks and "Recent": the date rule, the selection and the script that applies the windows in the browser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REPO } from './helpers.mjs';
import { parseDate, recencyWindow, isCurrent, isSecondary, recentCandidates } from '../src/lib/recency.ts';
import { normalizeWork } from '../scripts/orcid/model.mjs';

test('ten calendar months from the publication day', () => {
  assert.deepEqual(recencyWindow({ year: 2026, month: 4, day: 28 }), { from: '2026-04-28', until: '2027-02-28' });
  assert.deepEqual(recencyWindow({ year: 2026, month: 1, day: 15 }), { from: '2026-01-15', until: '2026-11-15' });
  // the target month is shorter: end of that month, not the following one
  assert.deepEqual(recencyWindow({ year: 2026, month: 4, day: 30 }), { from: '2026-04-30', until: '2027-02-28' });
});

test('a month without a day counts from the first; a bare year never counts', () => {
  assert.deepEqual(recencyWindow({ year: 2026, month: 3 }), { from: '2026-03-01', until: '2027-01-01' });
  assert.equal(recencyWindow({ year: 2026 }), null);
  assert.equal(isCurrent(null, '2026-06-01'), false);
});

test('start, expiry and future dates', () => {
  const w = recencyWindow({ year: 2026, month: 4, day: 28 });
  assert.equal(isCurrent(w, '2026-04-27'), false, 'not before publication');
  assert.equal(isCurrent(w, '2026-04-28'), true);
  assert.equal(isCurrent(w, '2027-02-27'), true);
  assert.equal(isCurrent(w, '2027-02-28'), false, 'expired');
});

test('editorial dates need at least a month', () => {
  assert.deepEqual(parseDate('2026-03'), { year: 2026, month: 3 });
  assert.deepEqual(parseDate('2026-03-05'), { year: 2026, month: 3, day: 5 });
  for (const bad of ['2026', '2026-13', '2026-02-30', 'March 2026', '', undefined]) assert.equal(parseDate(bad), null, String(bad));
});

test('reviews, research data and introductions are secondary', () => {
  assert.equal(isSecondary('review', 'Rezension zu X'), true);
  assert.equal(isSecondary('dataset', 'A corpus'), true);
  assert.equal(isSecondary('chapter', 'Einleitung'), true);
  assert.equal(isSecondary('chapter', 'Introducción: las lenguas'), true);
  assert.equal(isSecondary('article', 'Introducing a method'), false);
});

const entry = (id, month, extra = {}) => ({ id, title: id, window: month ? recencyWindow({ year: 2026, month }) : null, ...extra });
const ids = (list) => list.map((x) => x.id);

test('newest first; expired, undated and secondary entries stay out', () => {
  const items = [entry('march', 3), entry('june', 6), entry('old', 1, { window: recencyWindow({ year: 2024, month: 1 }) }), entry('undated'), entry('review', 7, { secondary: true })];
  assert.deepEqual(ids(recentCandidates(items, '2026-08-01')), ['june', 'march']);
});

test('priority, featured entries and exclusion', () => {
  const items = [entry('a', 3), entry('b', 6), entry('c', 5, { featured: true }), entry('review', 2, { secondary: true }), entry('d', 7)];
  assert.deepEqual(ids(recentCandidates(items, '2026-08-01', { priority: ['review', 'a'], exclude: ['d'] })), ['review', 'a', 'c', 'b']);
});

test('priority does not revive an expired entry; future entries stay as candidates', () => {
  const items = [entry('old', 1, { window: recencyWindow({ year: 2024, month: 1 }) }), entry('next', 12)];
  assert.deepEqual(ids(recentCandidates(items, '2026-08-01', { priority: ['old'] })), ['next']);
});

test('the sync keeps the day of the ORCID publication date, but none without a month', () => {
  const date = (month, day) => normalizeWork({
    full: { type: 'journal-article', 'put-code': 1, 'publication-date': { year: { value: '2026' }, ...(month && { month: { value: month } }), ...(day && { day: { value: day } }) } },
    summary: { 'put-code': 1, title: { title: { value: 'T' } } }
  });
  assert.deepEqual([date('04', '28').month, date('04', '28').day], [4, 28]);
  assert.equal('day' in date('04'), false);
  assert.equal('day' in date(undefined, '28'), false);
});

/* the browser script */
const component = await readFile(join(REPO, 'src/components/RecencyScript.astro'), 'utf8');
const script = /<script is:inline>([\s\S]*?)<\/script>/.exec(component)?.[1];
const node = (from, until) => ({ hidden: null, getAttribute: (n) => ({ 'data-from': from, 'data-until': until })[n] });

/** Run the script at noon UTC of `day` (the same date in Europe/Berlin). */
function browse(day, { marks = [], after = [], entries = [], needs = [], max = { talk: 2, work: 3 } }) {
  const list = { getAttribute: (n) => String(max[n.replace('data-max-', '')]), querySelectorAll: () => entries };
  const block = { hidden: null, querySelector: () => list, querySelectorAll: () => needs };
  class FixedDate extends Date { constructor() { super(`${day}T12:00:00Z`); } }
  const found = { '[data-while]': marks, '[data-after]': after, '[data-updates]': [block] };
  runInNewContext(script, { Date: FixedDate, Intl, document: { querySelectorAll: (s) => found[s] } });
  return block;
}

test('in the browser: marks start and expire without a new build', () => {
  const at = (day) => { const m = node('2026-04-28', '2027-02-28'); const a = node('', '2027-02-28'); browse(day, { marks: [m], after: [a] }); return [!m.hidden, !a.hidden]; };
  assert.deepEqual(['2026-04-27', '2026-04-28', '2027-02-27', '2027-02-28'].map(at), [[false, false], [true, false], [true, false], [false, true]]);
});

test('in the browser: at most `max` current entries per group, and no block without any', () => {
  const entry = (group, from, until) => { const n = node(from, until); const get = n.getAttribute; n.getAttribute = (a) => (a === 'data-group' ? group : get(a)); return n; };
  const entries = () => [entry('talk', '0000-01-01', '2027-01-17'), entry('work', '2026-09-01', '2027-07-01'), entry('work', '2026-05-01', '2027-03-01'), entry('work', '2026-04-01', '2027-02-01'), entry('work', '2026-03-01', '2027-01-01')];
  let list = entries();
  let block = browse('2026-08-01', { entries: list, max: { talk: 2, work: 2 } });
  assert.deepEqual(list.map((e) => !e.hidden), [true, false, true, true, false], 'the future entry does not take a place; the talk has its own');
  assert.equal(block.hidden, false);
  list = entries();
  browse('2027-01-17', { entries: list });
  assert.equal(list[0].hidden, true, 'the talk has passed');
  list = entries();
  block = browse('2027-09-01', { entries: list });
  assert.equal(block.hidden, true);
});

test('in the browser: the Research Notes link shows only while a note is listed', () => {
  const link = { hidden: null, getAttribute: () => 'note' };
  const note = node('2026-04-01', '2027-02-01');
  const get = note.getAttribute;
  note.getAttribute = (a) => ({ 'data-group': 'work', 'data-kind': 'note' })[a] ?? get(a);
  browse('2026-08-01', { entries: [note], needs: [link] });
  assert.equal(link.hidden, false);
  browse('2027-08-01', { entries: [note], needs: [link] });
  assert.equal(link.hidden, true);
});
