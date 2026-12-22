/** What leaves the browser for the visit statistics, and when. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REPO, run, tempSite } from './helpers.mjs';

const component = await readFile(join(REPO, 'src/components/Statistics.astro'), 'utf8');
const script = /<script is:inline[^>]*>([\s\S]*?)<\/script>/.exec(component)?.[1];

function visit({ host = 'hispanistica.com', path = '/talks/', search = '', referrer = '', mode = 'consent', stored = {}, click } = {}) {
  const sent = [];
  const store = { ...stored };
  const box = { hidden: true, addEventListener(_, fn) { this.click = fn; }, querySelector: () => ({ focus() {} }) };
  class Image { set src(url) { sent.push(url); } }
  const window = {};
  window.top = window;
  runInNewContext(script, {
    window, Image, URL, URLSearchParams, Math,
    CustomEvent: class {},
    navigator: { webdriver: false },
    location: { hostname: host, pathname: path, search },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    document: {
      referrer, visibilityState: 'visible', dispatchEvent() {},
      currentScript: { dataset: { mode, endpoint: 'https://x.goatcounter.com/count', hosts: 'hispanistica.com www.hispanistica.com' } },
      getElementById: () => box, querySelectorAll: () => []
    }
  });
  if (click) box.click({ target: { closest: () => ({ getAttribute: () => click }) } });
  return { sent, box, store };
}

test('nothing is sent before consent; the question is asked', () => {
  const v = visit();
  assert.deepEqual(v.sent, []);
  assert.equal(v.box.hidden, false);
});

test('"Allow" counts the visit and is remembered; "Decline" sends nothing', () => {
  const yes = visit({ click: 'yes' });
  assert.equal(yes.sent.length, 1);
  assert.equal(yes.store['hispanistica-statistics'], 'yes');
  assert.equal(yes.box.hidden, true);
  const no = visit({ click: 'no' });
  assert.deepEqual(no.sent, []);
  const later = visit({ stored: { 'hispanistica-statistics': 'no' } });
  assert.deepEqual([later.sent.length, later.box.hidden], [0, true]);
});

test('only path and referring host are sent: no query, no full address', () => {
  const [url] = visit({ mode: 'direct', search: '?email=a%40b.de', referrer: 'https://search.example/results?q=private+words' }).sent;
  const q = new URL(url).searchParams;
  assert.deepEqual([...q.keys()].sort(), ['p', 'r', 'rnd']);
  assert.equal(q.get('p'), '/talks/');
  assert.equal(q.get('r'), 'search.example');
  assert.doesNotMatch(url, /private|email/);
});

test('own pages are not a referrer', () => {
  const [url] = visit({ mode: 'direct', referrer: 'https://hispanistica.com/research/' }).sent;
  assert.equal(new URL(url).searchParams.has('r'), false);
});

test('never outside the live site, and not for excluded own visits', () => {
  for (const host of ['localhost', '127.0.0.1', 'ftacke.github.io']) {
    assert.deepEqual(visit({ host, mode: 'direct' }).sent, [], host);
    assert.equal(visit({ host }).box.hidden, true, host);
    assert.deepEqual(visit({ host, search: '?statistics=preview', click: 'yes' }).sent, [], host);
  }
  assert.deepEqual(visit({ mode: 'direct', stored: { skipgc: 't' } }).sent, []);
});

test('the deployment stays blocked while the privacy statement is not released', async (t) => {
  const state = /export const privacyReviewed = (true|false);/.exec(await readFile(join(REPO, 'src/data/privacy.ts'), 'utf8'))?.[1];
  assert.ok(state, 'privacyReviewed not found');
  const result = await run('scripts/check-release-approval.mjs', { site: await tempSite(t) });
  assert.equal(result.code, state === 'true' ? 0 : 1, result.out);
});
