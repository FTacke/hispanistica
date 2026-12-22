/** Visit statistics: switched off; what would leave the browser if switched on. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { REPO, run, tempSite } from './helpers.mjs';

const component = await readFile(join(REPO, 'src/components/Statistics.astro'), 'utf8');
const script = /<script is:inline[^>]*>([\s\S]*?)<\/script>/.exec(component)?.[1];

function visit({ host = 'hispanistica.com', path = '/talks/', search = '', referrer = '', stored = {} } = {}) {
  const sent = [];
  class Image { set src(url) { sent.push(url); } }
  const window = {};
  window.top = window;
  runInNewContext(script, {
    window, Image, URL, Math,
    navigator: { webdriver: false },
    location: { hostname: host, pathname: path, search },
    localStorage: { getItem: (k) => stored[k] ?? null },
    document: { referrer, visibilityState: 'visible', currentScript: { dataset: { endpoint: 'https://x.goatcounter.com/count', hosts: 'hispanistica.com www.hispanistica.com' } } }
  });
  return sent;
}

test('statistics are off, and there is no consent banner', async () => {
  const config = await readFile(join(REPO, 'src/data/privacy.ts'), 'utf8');
  assert.match(config, /\n  mode: 'off',/);
  assert.match(component, /\{statistics\.mode === 'direct' && \(\s*<script/);
  assert.doesNotMatch(component, /consent|<button/i);
});

test('if switched on: only path and referring host are sent, no query, no full address', () => {
  const [url] = visit({ search: '?email=a%40b.de', referrer: 'https://search.example/results?q=private+words' });
  const q = new URL(url).searchParams;
  assert.deepEqual([...q.keys()].sort(), ['p', 'r', 'rnd']);
  assert.equal(q.get('p'), '/talks/');
  assert.equal(q.get('r'), 'search.example');
  assert.doesNotMatch(url, /private|email/);
  assert.equal(new URL(visit({ referrer: 'https://hispanistica.com/research/' })[0]).searchParams.has('r'), false);
});

test('if switched on: never outside the live site, and not for excluded own visits', () => {
  for (const host of ['localhost', '127.0.0.1', 'ftacke.github.io']) assert.deepEqual(visit({ host }), [], host);
  assert.deepEqual(visit({ stored: { skipgc: 't' } }), []);
});

test('the deployment stays blocked while the privacy statement is not released', async (t) => {
  const state = /export const privacyReviewed = (true|false);/.exec(await readFile(join(REPO, 'src/data/privacy.ts'), 'utf8'))?.[1];
  assert.ok(state, 'privacyReviewed not found');
  const result = await run('scripts/check-release-approval.mjs', { site: await tempSite(t) });
  assert.equal(result.code, state === 'true' ? 0 : 1, result.out);
});
