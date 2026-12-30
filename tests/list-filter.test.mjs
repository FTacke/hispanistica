/**
 * Filters and deep links of the overview pages, without a browser: the inline script of
 * src/components/ListFilter.astro (shipped to the pages unchanged) runs against a minimal DOM stand-in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REPO } from './helpers.mjs';
import { filterUrl } from '../src/lib/filter-url.ts';
import { parseSite, exportedLiteral, stripComments } from '../scripts/orcid/site-refs.mjs';

const component = await readFile(join(REPO, 'src/components/ListFilter.astro'), 'utf8');
const script = /<script is:inline>([\s\S]*?)<\/script>/.exec(component)?.[1];

function element(attrs = {}) {
  const listeners = {};
  return {
    attrs, hidden: false, value: '', textContent: '', parentElement: { hidden: false },
    getAttribute: (n) => attrs[n] ?? null,
    setAttribute: (n, v) => { attrs[n] = String(v); },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    fire: (type, event = { preventDefault() {} }) => listeners[type](event),
    scrollIntoView() {}
  };
}

/** Load an overview page with `search` as query string; `controls: false` is the page of the research notes. */
function page(search, works, { types = [...new Set(works.map((w) => w.type))], topics, projects = {}, controls = true, hash = '' }) {
  const items = works.map((w) => element({ 'data-type': w.type, 'data-themes': w.themes.join(' '), 'data-projects': w.projects.join(' ') }));
  const years = [...new Set(works.map((w) => w.year))].map((year) => {
    const s = element();
    // an entry may hold a list of its own (reviews of a book): a selector not restricted to entries would find that
    s.querySelector = (selector) => (selector.startsWith('li[data-themes]') ? items.find((li, i) => works[i].year === year && !li.hidden) ?? null : element());
    return s;
  });
  const buttons = ['all', ...types].map((f) => element({ 'data-f': f }));
  const optional = ['filter-type', 'filter-topic-select'];
  const byId = Object.fromEntries([...component.matchAll(/ id="([\w-]+)"/g)].map((m) => m[1]).filter((id) => controls || !optional.includes(id)).map((id) => [id, element()]));
  byId['filter-list'] = element({ 'data-noun': 'works', 'data-projects': JSON.stringify(projects), 'data-topics': JSON.stringify(topics) });
  byId['filter-list'].querySelectorAll = (s) => (s.includes('.year') ? years : items);
  if (controls) byId['filter-type'].querySelectorAll = () => buttons;
  works.forEach((w, i) => { byId[w.id] = items[i]; });
  const state = { url: null, focus: null };
  for (const [id, el] of Object.entries(byId)) el.focus = () => { state.focus = id; };
  runInNewContext(script, {
    document: { getElementById: (id) => byId[id] ?? null },
    location: { search, pathname: '/publications/', hash }, URLSearchParams, history: { replaceState: (_, __, url) => { state.url = url; } }
  });
  return {
    shown: () => works.filter((_, i) => !items[i].hidden).map((w) => w.id),
    get url() { return state.url; },
    get focus() { return state.focus; },
    el: byId,
    pressed: () => buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.getAttribute('data-f'),
    clickType: (type) => byId['filter-type'].fire('click', { target: { closest: () => buttons.find((b) => b.getAttribute('data-f') === type) } })
  };
}

const WORKS = [
  { id: 'w1', year: 2024, type: 'article', themes: ['lang', 'space'], projects: ['corapan'] },
  { id: 'w2', year: 2023, type: 'chapter', themes: ['space'], projects: [] },
  { id: 'w3', year: 2023, type: 'chapter', themes: ['corpus'], projects: ['corapan', 'mares'] },
  { id: 'w4', year: 2022, type: 'review', themes: [], projects: [] }
];
const OPTIONS = { topics: { lang: 'Language', space: 'Space', corpus: 'Corpus' }, projects: { corapan: 'CO.RA.PAN', mares: 'MARES' } };
const open = (search, more = {}) => page(search, WORKS, { ...OPTIONS, ...more });

test('the component provides the inline script and every element it uses', () => {
  assert.ok(script, 'inline script not found');
  for (const [, id] of script.matchAll(/(?:get|clear)\('((?=[\w-]*-)[\w-]+)'/g)) assert.match(component, new RegExp(`id="${id}"`), `#${id} is missing in the markup`);
});

test('without parameters every work is shown', () => {
  const p = open('');
  assert.deepEqual(p.shown(), ['w1', 'w2', 'w3', 'w4']);
  assert.equal(p.url, '/publications/');
  assert.equal(p.el['filter-status'].textContent, '');
});

for (const [search, expected] of [
  ['?topic=space', ['w1', 'w2']],
  ['?topic=lang,corpus', ['w1', 'w3']],
  ['?theme=corpus', ['w3']],
  ['?topic=unknown', ['w1', 'w2', 'w3', 'w4']],
  ['?type=chapter', ['w2', 'w3']],
  ['?type=nonsense', ['w1', 'w2', 'w3', 'w4']],
  ['?project=corapan', ['w1', 'w3']],
  ['?project=unknown', ['w1', 'w2', 'w3', 'w4']],
  ['?project=toString&topic=constructor', ['w1', 'w2', 'w3', 'w4']],
  ['?type=chapter&topic=space,corpus&project=mares', ['w3']],
  ['?type=review&topic=lang', []]
]) {
  test(`deep link ${search}`, () => {
    const p = open(search);
    assert.deepEqual(p.shown(), expected);
    assert.equal(p.el['filter-empty'].hidden, expected.length > 0);
    assert.equal(p.el['filter-status'].textContent, expected.length === 4 ? '' : expected.length ? `${expected.length} of 4 works` : 'No works match this combination.');
  });
}

test('shared URLs stay readable and the controls mirror them', () => {
  const p = open('?type=chapter&topic=space,corpus&project=mares');
  assert.equal(p.url, '/publications/?type=chapter&topic=space,corpus&project=mares');
  assert.equal(p.pressed(), 'chapter');
  assert.equal(p.el['filter-topic-chip'].hidden, false);
  assert.equal(p.el['filter-topic-name'].textContent, 'Space · Corpus');
  assert.equal(p.el['filter-project-name'].textContent, 'MARES');
  assert.equal(open('?theme=lang').url, '/publications/?topic=lang');
});

test('changing and removing filters', () => {
  const p = open('?project=corapan');
  p.clickType('chapter');
  assert.deepEqual(p.shown(), ['w3']);
  p.el['filter-project-clear'].fire('click');
  assert.equal(p.focus, 'filter-topic-select', 'the keyboard position is kept');
  assert.deepEqual(p.shown(), ['w2', 'w3']);
  p.el['filter-topic-select'].value = 'corpus';
  p.el['filter-topic-select'].fire('change');
  assert.equal(p.url, '/publications/?type=chapter&topic=corpus');
  p.el['filter-reset'].fire('click');
  assert.equal(p.shown().length, 4);
});

test('focus never goes to a hidden control', () => {
  const p = open('?topic=lang,space&project=corapan');
  assert.equal(p.el['filter-topic-select'].parentElement.hidden, true);
  p.el['filter-project-clear'].fire('click');
  assert.equal(p.focus, 'filter-list');
});

test('a link to an entry that the filter would hide shows the entry', () => {
  assert.equal(open('?type=chapter', { hash: '#w1' }).shown().length, 4);
  const p = open('?type=chapter', { hash: '#w2' });
  assert.deepEqual(p.shown(), ['w2', 'w3']);
  assert.equal(p.url, '/publications/?type=chapter#w2');
  p.clickType('review');
  assert.equal(p.url, '/publications/?type=review', 'the address of a filter set by hand must not lead back to the entry');
});

test('without controls of its own the bar appears only while a link has set a filter', () => {
  assert.equal(open('', { controls: false }).el['filter-bar'].hidden, true);
  const p = open('?topic=corpus&type=chapter', { controls: false });
  assert.deepEqual(p.shown(), ['w3']);
  assert.equal(p.el['filter-bar'].hidden, false);
  assert.equal(p.el['filter-topic-name'].textContent, 'Corpus');
  p.el['filter-topic-clear'].fire('click');
  assert.equal(p.el['filter-bar'].hidden, true);
  assert.equal(p.focus, 'filter-list');
});

/* the links the site itself generates */
test('research-line links produced by filterUrl() are understood by the lists', async () => {
  const themes = JSON.parse(await readFile(join(REPO, 'data/editorial/themes.json'), 'utf8')).themes;
  const curation = JSON.parse(await readFile(join(REPO, 'data/editorial/curation.json'), 'utf8')).items;
  const works = JSON.parse(await readFile(join(REPO, 'data/orcid/works.json'), 'utf8')).works
    .map((w) => ({ id: w.id, year: w.year, type: w.type, themes: curation[w.id]?.themes ?? [], projects: curation[w.id]?.projects ?? [] }));
  const site = stripComments(await readFile(join(REPO, 'src/data/site.ts'), 'utf8'));
  assert.deepEqual(parseSite(site).problems, []);
  const lines = [...exportedLiteral(site, 'areas').matchAll(/\btopics:\s*\[([^\]]*)\]/g)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
  assert.ok(lines.length > 0);
  for (const topics of lines) {
    const url = filterUrl('/publications/', { topic: topics });
    const p = page(url.slice(url.indexOf('?')), works, { topics: Object.fromEntries(themes.map((x) => [x.id, x.label])) });
    assert.equal(p.url, url, `${url} is not preserved: unknown topic`);
    assert.deepEqual(p.shown(), works.filter((w) => w.themes.some((x) => topics.includes(x))).map((w) => w.id));
  }
});
