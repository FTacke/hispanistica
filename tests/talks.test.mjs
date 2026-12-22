/** Talks: the canonical list, date labels, the Upcoming window and the topic filter. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REPO } from './helpers.mjs';
import { dateLabel, listed, plainTitle, titleParts, upcomingWindow, venue } from '../src/lib/talks.ts';
import { berlinDay } from '../src/lib/recency.ts';
import { checkTalks } from '../scripts/talks-check.mjs';

const read = async (p) => JSON.parse(await readFile(join(REPO, p), 'utf8'));
const { talks } = await read('data/editorial/talks.json');
const themes = new Set((await read('data/editorial/themes.json')).themes.map((t) => t.id));

test('the canonical list is valid', () => {
  assert.deepEqual(checkTalks(talks, themes, '2026-12-22'), { errors: [], warnings: [] });
});

test('cancelled talks are not listed; newest first', () => {
  const t = (title, date, status = 'held') => ({ title, date, status });
  assert.deepEqual(listed([t('a', '2020-01-01'), t('b', '2021-01-01', 'cancelled'), t('c', '2022-01-01')]).map((x) => x.title), ['c', 'a']);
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

test('only an announced talk is upcoming, through its last day', () => {
  assert.equal(upcomingWindow({ date: '2027-01-16', status: 'held' }), null);
  assert.equal(upcomingWindow({ date: '2027-01-16', status: 'cancelled' }), null);
  assert.equal(upcomingWindow({ date: '2027-01-16', status: 'scheduled' }).until, '2027-01-17');
  assert.equal(upcomingWindow({ date: '2027-01-30', dateEnd: '2027-02-01', status: 'scheduled' }).until, '2027-02-02');
});

test('a passed announcement is reported, not treated as held', () => {
  const talk = { id: 'x', title: 'X', event: 'E', date: '2027-01-16', type: 'talk', status: 'scheduled', topics: [] };
  assert.deepEqual(checkTalks([talk], themes, '2027-01-16').warnings, []);
  assert.match(checkTalks([talk], themes, '2027-01-17').warnings[0], /announced date has passed/);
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
  const talk = (title) => ({ id: 'x', title, event: 'E', date: '2020-01-01', type: 'talk', status: 'held', topics: [] });
  assert.equal(checkTalks([talk('a *b* c')], themes).errors.length, 0);
  for (const bad of ['a *b c', 'a <em>b</em>', '[a](b)']) assert.equal(checkTalks([talk(bad)], themes).errors.length, 1, bad);
});

/* topic filter of the talks page */
const component = await readFile(join(REPO, 'src/components/TalksList.astro'), 'utf8');
const script = /<script is:inline>([\s\S]*?)<\/script>/.exec(component)?.[1];

function open(search) {
  const el = (attrs = {}) => ({ hidden: false, value: '', textContent: '', parentElement: { hidden: false }, getAttribute: (n) => attrs[n] ?? null, addEventListener(type, fn) { this[type] = fn; }, scrollIntoView() {} });
  const items = [el({ 'data-themes': 'a b', 'data-projects': 'alpha' }), el({ 'data-themes': 'b', 'data-projects': '' }), el({ 'data-themes': 'c', 'data-projects': 'alpha beta' })];
  const year = el();
  year.querySelector = () => items.find((li) => !li.hidden) ?? null;
  const list = el({ 'data-topics': JSON.stringify({ a: 'A', b: 'B', c: 'C' }), 'data-projects': JSON.stringify({ alpha: 'Alpha', beta: 'Beta' }) });
  list.querySelectorAll = (s) => (s === '.year' ? [year] : items);
  const byId = { talks: list, 'talk-topic': el(), 'talk-multi': el(), 'talk-multi-name': el(), 'talk-multi-clear': el(), 'talk-project-chip': el(), 'talk-project-name': el(), 'talk-project-clear': el() };
  const state = {};
  runInNewContext(script, { document: { getElementById: (id) => byId[id] }, location: { search, pathname: '/talks/', hash: '' }, URLSearchParams, history: { replaceState: (_, __, url) => { state.url = url; } } });
  return { shown: () => items.map((li) => !li.hidden), state, byId };
}

test('topic deep links filter the talks', () => {
  assert.deepEqual(open('').shown(), [true, true, true]);
  assert.deepEqual(open('?topic=b').shown(), [true, true, false]);
  assert.deepEqual(open('?topic=a,c').shown(), [true, false, true]);
  assert.deepEqual(open('?topic=unknown').shown(), [true, true, true]);
  assert.equal(open('?topic=c').state.url, '/talks/?topic=c');
});

test('choosing a topic updates list and address; "All topics" resets', () => {
  const p = open('');
  p.byId['talk-topic'].value = 'c';
  p.byId['talk-topic'].change();
  assert.deepEqual(p.shown(), [false, false, true]);
  assert.equal(p.state.url, '/talks/?topic=c');
  p.byId['talk-topic'].value = 'all';
  p.byId['talk-topic'].change();
  assert.equal(p.state.url, '/talks/');
});

test('project deep links, alone and with a topic; the filter can be removed', () => {
  assert.deepEqual(open('?project=alpha').shown(), [true, false, true]);
  assert.deepEqual(open('?project=alpha&topic=c').shown(), [false, false, true]);
  assert.deepEqual(open('?project=unknown').shown(), [true, true, true]);
  const p = open('?project=beta');
  assert.equal(p.byId['talk-project-name'].textContent, 'Beta');
  assert.equal(p.state.url, '/talks/?project=beta');
  p.byId['talk-project-clear'].click();
  assert.deepEqual(p.shown(), [true, true, true]);
});

test('talk projects must exist', () => {
  const talk = { id: 'x', title: 'X', event: 'E', date: '2020-01-01', type: 'talk', status: 'held', topics: [], projects: ['ghost'] };
  assert.match(checkTalks([talk], themes, '2026-01-01', new Set(['promat'])).errors[0], /unknown project "ghost"/);
});
