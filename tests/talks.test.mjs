/** Talks: the canonical list, date labels, the Upcoming window and the topic filter. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { REPO } from './helpers.mjs';
import { dateLabel, listed, plainTitle, titleParts, upcomingWindow, venue } from '../src/lib/talks.ts';
import { berlinDay } from '../src/lib/recency.ts';
import { checkTalks } from '../scripts/talks-check.mjs';

const read = async (p) => JSON.parse(await readFile(join(REPO, p), 'utf8'));
const { talks } = await read('data/editorial/talks.json');
const themes = new Set((await read('data/editorial/themes.json')).themes.map((t) => t.id));

test('the canonical list is valid', () => {
  assert.deepEqual(checkTalks(talks, themes).errors, []);
});

test('cancelled and postponed talks are not listed; newest first', () => {
  const t = (title, date, status) => ({ title, date, status });
  assert.deepEqual(listed([t('a', '2020-01-01'), t('b', '2021-01-01', 'cancelled'), t('c', '2022-01-01'), t('d', '2027-01-01', 'postponed')]).map((x) => x.title), ['c', 'a']);
});

test('date labels: single day, range within and across months', () => {
  assert.equal(dateLabel({ date: '2026-11-11' }), '11 Nov');
  assert.equal(dateLabel({ date: '2013-07-10', dateEnd: '2013-07-12' }), '10–12 Jul');
  assert.equal(dateLabel({ date: '2012-09-30', dateEnd: '2012-10-02' }), '30 Sep – 2 Oct');
  assert.equal(dateLabel({ date: '2027-01-16' }, true), '16 Jan 2027');
});

test('venue line', () => {
  assert.equal(venue({ event: 'E', institution: 'I', location: 'L' }), 'E\u00a0· I, L');
  assert.equal(venue({ event: 'E', mode: 'online' }), 'E\u00a0· Online');
});

test('a talk is upcoming through its last day and held from the next, by its date alone', () => {
  assert.equal(upcomingWindow({ date: '2027-01-16' }).until, '2027-01-17');
  assert.equal(upcomingWindow({ date: '2027-01-30', dateEnd: '2027-02-01' }).until, '2027-02-02');
});

test('a cancellation or an open postponement goes before the date', () => {
  assert.equal(upcomingWindow({ date: '2027-01-16', status: 'cancelled' }), null);
  assert.equal(upcomingWindow({ date: '2027-01-16', status: 'postponed' }), null);
});

test('only exceptions carry a status', () => {
  const talk = (status) => ({ id: 'x', title: 'X', event: 'E', date: '2027-01-16', type: 'talk', status, topics: [] });
  for (const ok of [undefined, 'cancelled', 'postponed']) assert.deepEqual(checkTalks([talk(ok)], themes).errors, []);
  for (const bad of ['held', 'scheduled']) assert.match(checkTalks([talk(bad)], themes).errors[0], /leave it out/);
  assert.deepEqual(talks.filter((t) => t.status && !['cancelled', 'postponed'].includes(t.status)), []);
});

test('"today" is the day in Europe/Berlin', () => {
  assert.equal(berlinDay(new Date('2027-01-16T22:59:00Z')), '2027-01-16');
  assert.equal(berlinDay(new Date('2027-01-16T23:00:00Z')), '2027-01-17');
});

test('italics in titles: parts for display, plain text for metadata', () => {
  assert.deepEqual(titleParts('Zu *ecco* und *voilà*.'), [{ text: 'Zu ', italic: false }, { text: 'ecco', italic: true }, { text: ' und ', italic: false }, { text: 'voilà', italic: true }, { text: '.', italic: false }]);
  assert.equal(plainTitle('*Es war einmal …* außerhalb'), 'Es war einmal … außerhalb');
});

test('broken or foreign markup in a title is an error', () => {
  const talk = (title) => ({ id: 'x', title, event: 'E', date: '2020-01-01', type: 'talk', topics: [] });
  assert.equal(checkTalks([talk('a *b* c')], themes).errors.length, 0);
  for (const bad of ['a *b c', 'a <em>b</em>', '[a](b)']) assert.equal(checkTalks([talk(bad)], themes).errors.length, 1, bad);
});

test('a misspelled field is an error', () => {
  const talk = { id: 'x', title: 'X', event: 'E', date: '2020-01-01', enddate: '2020-01-02', type: 'talk', topics: [] };
  assert.match(checkTalks([talk], themes).errors[0], /unknown field "enddate"/);
});

test('talk projects must exist', () => {
  const talk = { id: 'x', title: 'X', event: 'E', date: '2020-01-01', type: 'talk', topics: [], projects: ['ghost'] };
  assert.match(checkTalks([talk], themes, new Set(['promat'])).errors[0], /unknown project "ghost"/);
});
