import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tempSite, run, mock, snapshot, snapshotWork, daysAgo } from './helpers.mjs';

const OUT = 'data/oa/unpaywall.json';
const EMAIL = 'someone@example.org';
const DOIS = ['10.1000/a', '10.1000/b', '10.1000/c', '10.1000/d', '10.1000/e'];

const answer = (doi, open = false, stamp = '2026-01-01') => ({
  doi, is_oa: open, oa_status: open ? 'gold' : 'closed', journal_is_oa: open,
  best_oa_location: open ? { url: `https://example.org/${doi}`, version: 'publishedVersion', updated: stamp, evidence: stamp } : null,
  oa_locations: open ? [{ url: `https://example.org/${doi}`, version: 'publishedVersion', updated: stamp, evidence: stamp }] : []
});
/** Unpaywall mock: DOIs in `open` are open access. */
const api = (open = [], stamp) => (url) => {
  const doi = decodeURIComponent(url.pathname.slice(1));
  return [200, answer(doi, open.includes(doi), stamp)];
};

async function oa(t, site, handler, { args = [], env = {} } = {}) {
  const server = await mock(t, handler);
  const r = await run('scripts/oa/unpaywall.mjs', { site, args, env: { UNPAYWALL_EMAIL: EMAIL, UNPAYWALL_API_BASE: server.url, ...env } });
  return { ...r, requests: server.requests };
}
const site3 = (t, dois = DOIS) => tempSite(t, { 'data/orcid/works.json': snapshot(dois.map((d) => snapshotWork(d))) });
/** A tree whose stored results were queried `days` ago. */
async function stored(t, { open = ['10.1000/a'], days = 40, metaDays = days, dois = DOIS } = {}) {
  const site = await site3(t, dois);
  assert.equal((await oa(t, site, api(open))).code, 0);
  const doc = await site.json(OUT);
  doc.meta.fetchedAt = daysAgo(metaDays);
  Object.values(doc.items).forEach((i) => (i.checkedAt = daysAgo(days)));
  await site.write(OUT, doc);
  return site;
}

test('without UNPAYWALL_EMAIL: exit 0 with a notice, nothing requested or written', async (t) => {
  const site = await stored(t);
  const before = await site.text(OUT);
  const r = await oa(t, site, api(), { env: { UNPAYWALL_EMAIL: '' } });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /UNPAYWALL_EMAIL is not set/);
  assert.equal(r.requests.length, 0);
  assert.equal(await site.text(OUT), before);
});

test('results are stored per work and the contact address never appears', async (t) => {
  const site = await site3(t);
  const r = await oa(t, site, api(['10.1000/a']));
  assert.equal(r.code, 0, r.out);
  const text = await site.text(OUT);
  assert.equal(JSON.parse(text).items['10.1000/a'].is_oa, true);
  assert.doesNotMatch(text + r.out, /someone|example\.org@|%40example/);
});

test('fresh results are not queried again', async (t) => {
  const site = await stored(t, { days: 5 });
  const r = await oa(t, site, api());
  assert.equal(r.requests.length, 0);
});

test('a DOI Unpaywall did not know is asked again at the next weekly run, and found once it is listed', async (t) => {
  const site = await site3(t);
  await oa(t, site, (url) => (url.pathname.endsWith('a') ? [404, {}] : api()(url)));
  const doc = await site.json(OUT);
  Object.values(doc.items).forEach((i) => (i.checkedAt = daysAgo(2)));
  await site.write(OUT, doc);
  const r = await oa(t, site, api(['10.1000/a']));
  assert.equal(r.requests.length, 1, 'only the unknown DOI');
  assert.equal((await site.json(OUT)).items['10.1000/a'].is_oa, true);
  assert.equal((await oa(t, site, api(['10.1000/a']))).requests.length, 0, 'repeating the run asks nothing');
});

test('unchanged results after 30 days do not rewrite a recently written file', async (t) => {
  const site = await stored(t, { days: 40, metaDays: 7 });
  const before = await site.text(OUT);
  // only Unpaywall's own record timestamps differ
  const r = await oa(t, site, api(['10.1000/a'], '2027-05-05'));
  assert.equal(r.requests.length, DOIS.length);
  assert.match(r.out, /file left unchanged/);
  assert.equal(await site.text(OUT), before);
});

test('unchanged results are re-dated once the file is four weeks old', async (t) => {
  const site = await stored(t, { days: 40 });
  await oa(t, site, api(['10.1000/a']));
  assert.ok(Date.now() - Date.parse((await site.json(OUT)).meta.fetchedAt) < 60_000);
});

test('a changed result is written', async (t) => {
  const site = await stored(t, { days: 40, metaDays: 7 });
  const r = await oa(t, site, api(['10.1000/a', '10.1000/b']));
  assert.match(r.out, /10\.1000\/b.*open access/);
  assert.equal((await site.json(OUT)).items['10.1000/b'].is_oa, true);
});

const outages = {
  'HTTP 500': () => [500, {}],
  'HTTP 422': () => [422, {}],
  'not JSON': () => [200, '<html></html>'],
  'JSON without is_oa': () => [200, { message: 'maintenance' }],
  'answer for another DOI': () => [200, answer('10.1000/zzz', true)]
};
for (const [name, handler] of Object.entries(outages)) {
  test(`outage does not degrade stored results and does not fail the run: ${name}`, async (t) => {
    const site = await stored(t);
    const before = await site.text(OUT);
    const r = await oa(t, site, handler);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /notice: .*lookup\(s\) failed/);
    assert.match(r.out, /not attempted 2/);
    assert.equal(await site.text(OUT), before);
  });
}

test('outage: unreachable service', async (t) => {
  const site = await stored(t);
  const before = await site.text(OUT);
  const r = await oa(t, site, api(), { env: { UNPAYWALL_API_BASE: 'http://127.0.0.1:1' } });
  assert.equal(r.code, 0, r.out);
  assert.equal(await site.text(OUT), before);
});

test('a sudden "not found" keeps the earlier result', async (t) => {
  const site = await stored(t, { days: 40, metaDays: 7 });
  const before = await site.text(OUT);
  const r = await oa(t, site, () => [404, {}]);
  assert.equal(r.code, 0, r.out);
  assert.equal(await site.text(OUT), before);
});

test('entries of removed works and of replaced DOIs are dropped', async (t) => {
  const site = await stored(t, { days: 5 });
  await site.write('data/orcid/works.json', snapshot([snapshotWork('10.1000/a'), snapshotWork('10.1000/b', { doi: '10.1000/b-new' })]));
  const r = await oa(t, site, () => [500, {}]);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(Object.keys((await site.json(OUT)).items), ['10.1000/a']);
});
