/**
 * Filter logic and topic deep links of the publication list, without a browser: the inline script of
 * src/components/PublicationsList.astro (shipped to the page unchanged) runs against a minimal DOM stand-in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REPO } from './helpers.mjs';
import { parseSite, exportedLiteral, stripComments } from '../scripts/orcid/site-refs.mjs';

const component = await readFile(join(REPO, 'src/components/PublicationsList.astro'), 'utf8');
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

/** Load the list page with `search` as query string. */
function page(search, works, { types = [...new Set(works.map((w) => w.type))], topics, projects = {} }) {
  const items = works.map((w) => element({ 'data-type': w.type, 'data-themes': w.themes.join(' '), 'data-projects': w.projects.join(' ') }));
  const years = [...new Set(works.map((w) => w.year))].map((year) => {
    const s = element();
    s.querySelector = () => items.find((li, i) => works[i].year === year && !li.hidden) ?? null;
    return s;
  });
  const buttons = ['all', ...types].map((f) => element({ 'data-f': f }));
  const byId = Object.fromEntries(['filters', 'empty', 'result-line', 'project-chip', 'project-name', 'project-clear', 'topic-select', 'topic-multi', 'topic-multi-name', 'topic-multi-clear', 'reset', 'list'].map((id) => [id, element()]));
  byId.list = element({ 'data-projects': JSON.stringify(projects), 'data-topics': JSON.stringify(topics) });
  byId.filters.querySelectorAll = () => buttons;
  byId.filters.querySelector = (selector) => buttons.find((b) => selector.includes(`data-f="${b.getAttribute('data-f')}"`)) ?? null;
  const location = { search, pathname: '/publications/', hash: '' };
  const state = { url: null };
  runInNewContext(script, {
    document: { getElementById: (id) => byId[id] ?? null, querySelectorAll: (s) => (s.includes('.year') ? years : items) },
    location, URLSearchParams, history: { replaceState: (_, __, url) => { state.url = url; } }
  });
  return {
    shown: () => works.filter((_, i) => !items[i].hidden).map((w) => w.id),
    get url() { return state.url; },
    el: byId,
    pressed: () => buttons.find((b) => b.getAttribute('aria-pressed') === 'true')?.getAttribute('data-f'),
    clickType: (type) => byId.filters.fire('click', { target: { closest: () => buttons.find((b) => b.getAttribute('data-f') === type) } })
  };
}

const WORKS = [
  { id: 'w1', year: 2024, type: 'article', themes: ['lang', 'space'], projects: ['corapan'] },
  { id: 'w2', year: 2023, type: 'chapter', themes: ['space'], projects: [] },
  { id: 'w3', year: 2023, type: 'chapter', themes: ['corpus'], projects: ['corapan', 'mares'] },
  { id: 'w4', year: 2022, type: 'review', themes: [], projects: [] }
];
const OPTIONS = { topics: { lang: 'Language', space: 'Space', corpus: 'Corpus' }, projects: { corapan: 'CO.RA.PAN', mares: 'MARES' } };
const open = (search) => page(search, WORKS, OPTIONS);

test('the component provides the inline script and every element it uses', () => {
  assert.ok(script, 'inline script not found');
  for (const [, id] of script.matchAll(/getElementById\('([\w-]+)'\)/g)) assert.match(component, new RegExp(`id="${id}"`), `#${id} is missing in the markup`);
});

test('without parameters every work is shown', () => {
  const p = open('');
  assert.deepEqual(p.shown(), ['w1', 'w2', 'w3', 'w4']);
  assert.equal(p.url, '/publications/');
  assert.equal(p.el['result-line'].hidden, true);
});

for (const [search, expected] of [
  ['?topic=space', ['w1', 'w2']],
  ['?topic=lang,corpus', ['w1', 'w3']],
  ['?theme=corpus', ['w3']],
  ['?topic=unknown', ['w1', 'w2', 'w3', 'w4']],
  ['?type=chapter', ['w2', 'w3']],
  ['?type=nonsense', ['w1', 'w2', 'w3', 'w4']],
  ['?project=corapan', ['w1', 'w3']],
  ['?type=chapter&topic=space,corpus&project=mares', ['w3']],
  ['?type=review&topic=lang', []]
]) {
  test(`deep link ${search}`, () => {
    const p = open(search);
    assert.deepEqual(p.shown(), expected);
    assert.equal(p.el.empty.hidden, expected.length > 0);
  });
}

test('shared URLs stay readable and the controls mirror them', () => {
  const p = open('?type=chapter&topic=space,corpus&project=mares');
  assert.equal(p.url, '/publications/?type=chapter&topic=space,corpus&project=mares');
  assert.equal(p.pressed(), 'chapter');
  assert.equal(p.el['topic-multi'].hidden, false);
  assert.equal(p.el['topic-multi-name'].textContent, 'Space · Corpus');
  assert.equal(p.el['project-name'].textContent, 'MARES');
  assert.equal(open('?theme=lang').url, '/publications/?topic=lang');
});

test('changing and removing filters', () => {
  const p = open('?project=corapan');
  p.clickType('chapter');
  assert.deepEqual(p.shown(), ['w3']);
  p.el['project-clear'].fire('click');
  assert.deepEqual(p.shown(), ['w2', 'w3']);
  p.el['topic-select'].value = 'corpus';
  p.el['topic-select'].fire('change');
  assert.equal(p.url, '/publications/?type=chapter&topic=corpus');
  p.el.reset.fire('click');
  assert.equal(p.shown().length, 4);
});

/* the links the site itself generates */
test('research-line links produced by pubsUrl() are understood by the list', { skip: !stripTypeScriptTypes && 'needs Node type stripping' }, async () => {
  const source = await readFile(join(REPO, 'src/data/publications.ts'), 'utf8');
  const fn = /export function pubsUrl[\s\S]*?\n}\n/.exec(source.replace(/\r\n/g, '\n'))?.[0];
  assert.ok(fn, 'pubsUrl() not found');
  const pubsUrl = runInNewContext(`${stripTypeScriptTypes(fn.replace('export ', ''))}; pubsUrl`, { URLSearchParams });
  const themes = JSON.parse(await readFile(join(REPO, 'data/editorial/themes.json'), 'utf8')).themes;
  const curation = JSON.parse(await readFile(join(REPO, 'data/editorial/curation.json'), 'utf8')).items;
  const works = JSON.parse(await readFile(join(REPO, 'data/orcid/works.json'), 'utf8')).works
    .map((w) => ({ id: w.id, year: w.year, type: w.type, themes: curation[w.id]?.themes ?? [], projects: curation[w.id]?.projects ?? [] }));
  const site = stripComments(await readFile(join(REPO, 'src/data/site.ts'), 'utf8'));
  assert.deepEqual(parseSite(site).problems, []);
  const lines = [...exportedLiteral(site, 'areas').matchAll(/\btopics:\s*\[([^\]]*)\]/g)].map((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
  assert.ok(lines.length > 0);
  for (const topics of lines) {
    const url = pubsUrl({ topic: topics });
    const p = page(url.slice(url.indexOf('?')), works, { topics: Object.fromEntries(themes.map((x) => [x.id, x.label])) });
    assert.equal(p.url, url, `${url} is not preserved: unknown topic`);
    assert.deepEqual(p.shown(), works.filter((w) => w.themes.some((x) => topics.includes(x))).map((w) => w.id));
  }
});
