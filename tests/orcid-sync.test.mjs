import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { tempSite, sync, orcidApi, orcidWork, daysAgo } from './helpers.mjs';

const FILES = ['data/orcid/works.json', 'data/orcid/raw/works-list.json', 'data/orcid/raw/works-bulk.json'];
const read = (site) => Promise.all(FILES.map((f) => site.text(f)));
const snap = (site) => site.json('data/orcid/works.json');
const ids = async (site) => (await snap(site)).works.map((w) => w.id).sort();

const BASE = [
  orcidWork(1, { title: 'With DOI', doi: '10.1000/one' }),
  orcidWork(2, { title: 'Without DOI', year: 2021, type: 'book-chapter' }),
  orcidWork(3, { title: 'Third', doi: '10.1000/three' })
];
const without = (n) => BASE.filter((w) => w['put-code'] !== n);

/** A fixture tree that already holds a valid snapshot of `groups`. */
async function synced(t, groups = BASE, files = {}) {
  const site = await tempSite(t, files);
  const r = await sync(t, site, groups);
  assert.equal(r.code, 0, r.out);
  return site;
}
async function age(site, days) {
  const s = await snap(site);
  s.meta.fetchedAt = daysAgo(days);
  await site.write('data/orcid/works.json', s);
  return s.meta.fetchedAt;
}

test('first run writes snapshot, raw responses and status; the job summary names works without topic', async (t) => {
  const site = await tempSite(t, { 'data/editorial/curation.json': { items: { '10.1000/one': { themes: ['topic-a'] } } } });
  const r = await sync(t, site, BASE, { env: { GITHUB_STEP_SUMMARY: site.path('summary.md') } });
  assert.equal(r.code, 0, r.out);
  assert.equal((await snap(site)).works.length, 3);
  assert.equal((await site.json('data/orcid/sync-status.json')).ok, true);
  assert.ok(existsSync(site.path(FILES[1])) && existsSync(site.path(FILES[2])));
  const summary = await site.text('summary.md');
  const topicless = summary.split('Works without a topic')[1];
  assert.match(topicless, /Without DOI/);
  assert.match(topicless, /Third/);
  assert.doesNotMatch(topicless, /With DOI/);
});

test('volatile fields and ordering do not rewrite any file', async (t) => {
  const extra = [{ 'external-id-type': 'isbn', 'external-id-value': '1' }, { 'external-id-type': 'issn', 'external-id-value': '2' }];
  const site = await synced(t, [orcidWork(1, { doi: '10.1000/one', extra }), BASE[1]]);
  const before = await read(site);
  const touched = [
    orcidWork(1, { doi: '10.1000/one', extra: [...extra].reverse(), modified: 999, displayIndex: 5 }),
    orcidWork(2, { title: 'Without DOI', year: 2021, type: 'book-chapter', modified: 999 })
  ];
  const r = await sync(t, site, touched.reverse());
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(await read(site), before);
});

test('an unchanged record renews the sync date only after about four weeks', async (t) => {
  const site = await synced(t);
  const young = await age(site, 20);
  assert.equal((await sync(t, site, BASE)).code, 0);
  assert.equal((await snap(site)).meta.fetchedAt, young);
  await age(site, 28);
  const r = await sync(t, site, BASE);
  assert.match(r.out, /sync date renewed/);
  assert.ok(Date.now() - Date.parse((await snap(site)).meta.fetchedAt) < 60_000);
});

test('a real change is written', async (t) => {
  const site = await synced(t);
  const r = await sync(t, site, [...BASE, orcidWork(4, { title: 'New one', year: 2027 })]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\+1 added/);
  assert.equal((await snap(site)).works[0].title, 'New one');
});

const failures = {
  'HTTP 500': () => [500, {}],
  'HTTP 404': () => [404, {}],
  'truncated JSON': () => [200, '{"group": ['],
  'HTML instead of JSON': () => [200, '<html>maintenance</html>'],
  'no group array': () => [200, {}],
  'empty record': () => [200, { group: [] }],
  'group without summary': () => [200, { group: [{ 'work-summary': [] }] }],
  'no bulk array': (url) => (url.pathname.endsWith('/works') ? orcidApi(BASE)(url) : [200, {}]),
  'per-item error for a preferred work': (url) => (url.pathname.endsWith('/works') ? orcidApi(BASE) : orcidApi(without(2)))(url),
  'record without type': orcidApi([{ ...BASE[0], type: undefined }, BASE[1], BASE[2]]),
  'known work lost its title': orcidApi([orcidWork(1, { title: '', doi: '10.1000/one' }), BASE[1], BASE[2]]),
  'known work lost its year': orcidApi([BASE[0], orcidWork(2, { title: 'Without DOI', year: null, type: 'book-chapter' }), BASE[2]])
};
for (const [name, handler] of Object.entries(failures)) {
  test(`keeps the last snapshot and exits 1: ${name}`, async (t) => {
    const site = await synced(t);
    const before = await read(site);
    const r = await sync(t, site, handler, { env: { GITHUB_STEP_SUMMARY: site.path('summary.md') } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /SYNC FAILED: .{15}/);
    assert.match(await site.text('summary.md'), /\*\*Failed:\*\*/);
    assert.deepEqual(await read(site), before);
    assert.equal((await site.json('data/orcid/sync-status.json')).ok, false);
  });
}

test('keeps the last snapshot and exits 1: API unreachable', async (t) => {
  const site = await synced(t);
  const before = await read(site);
  const r = await sync(t, site, BASE, { env: { ORCID_API_BASE: 'http://127.0.0.1:1' } });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /after 4 attempts/);
  assert.deepEqual(await read(site), before);
});

test('an unreadable snapshot is reported and not overwritten', async (t) => {
  const site = await tempSite(t, { 'data/orcid/works.json': '{ broken' });
  const r = await sync(t, site, BASE);
  assert.equal(r.code, 1);
  assert.equal(await site.text('data/orcid/works.json'), '{ broken');
});

test('a temporary rate limit is retried', async (t) => {
  const site = await tempSite(t);
  let calls = 0;
  const r = await sync(t, site, (url) => (calls++ === 0 ? [429, {}, { 'Retry-After': '1' }] : orcidApi(BASE)(url)));
  assert.equal(r.code, 0, r.out);
});

test('an error for a non-preferred version is only a warning', async (t) => {
  const site = await tempSite(t);
  const group = [orcidWork(1, { doi: '10.1000/one', displayIndex: 2 }), orcidWork(9, { doi: '10.1000/one', displayIndex: 0 })];
  const full = orcidApi([group]), partial = orcidApi([group[0]]);
  const r = await sync(t, site, (url) => (url.pathname.endsWith('/works') ? full : partial)(url));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /non-preferred version/);
});

const curated = (id) => ({ 'data/editorial/curation.json': { items: { [id]: { themes: ['topic-a'], projects: ['alpha'] } } } });

test('a DOI added later or a corrected title keeps the id, so curation stays attached', async (t) => {
  const site = await synced(t);
  const nd = (await ids(site)).find((i) => i.startsWith('nd-'));
  await site.write('data/editorial/curation.json', curated(nd)['data/editorial/curation.json']);
  const withDoi = orcidWork(2, { title: 'Without DOI', year: 2021, type: 'book-chapter', doi: '10.1000/late' });
  let r = await sync(t, site, [BASE[0], withDoi, BASE[2]]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Id kept/);
  assert.match(r.out, /\+0 added, -0 removed, ~1 changed/);
  let w = (await snap(site)).works.find((x) => x.id === nd);
  assert.equal(w.doi, '10.1000/late');

  r = await sync(t, site, [BASE[0], orcidWork(2, { title: 'Corrected title', year: 2022, type: 'book-chapter', doi: '10.1000/late' }), BASE[2]]);
  assert.equal(r.code, 0, r.out);
  w = (await snap(site)).works.find((x) => x.id === nd);
  assert.equal(w.title, 'Corrected title');

  // and the following run is quiet again
  const before = await read(site);
  r = await sync(t, site, [BASE[0], orcidWork(2, { title: 'Corrected title', year: 2022, type: 'book-chapter', doi: '10.1000/late' }), BASE[2]]);
  assert.match(r.out, /~0 changed/);
  assert.deepEqual(await read(site), before);
});

test('a new preferred version from another source keeps the id', async (t) => {
  const own = orcidWork(2, { title: 'Without DOI', year: 2021, displayIndex: 1 });
  const site = await synced(t, [BASE[0], own]);
  const before = await ids(site);
  const crossref = orcidWork(8, { title: 'Without DOI: the subtitle', year: 2021, doi: '10.1000/cr', displayIndex: 3 });
  const r = await sync(t, site, [BASE[0], [crossref, own]]);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(await ids(site), before);
});

test('an entry deleted and created again in ORCID is recognised by title and year', async (t) => {
  const site = await synced(t);
  const before = await ids(site);
  const r = await sync(t, site, [BASE[0], orcidWork(77, { title: 'Without DOI', year: 2021, type: 'book-chapter', doi: '10.1000/new' }), BASE[2]]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /matched by title and year/);
  assert.deepEqual(await ids(site), before);
});

test('a work with curation that disappears blocks the sync until --force', async (t) => {
  const site = await synced(t, BASE, curated('10.1000/three'));
  const before = await read(site);
  const curation = await site.text('data/editorial/curation.json');
  let r = await sync(t, site, without(3));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /10\.1000\/three, used in curation\.json/);
  assert.deepEqual(await read(site), before);

  r = await sync(t, site, without(3), { args: ['--force'] });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Editorial data without a work/);
  assert.equal(await site.text('data/editorial/curation.json'), curation, 'editorial files are never touched');
});

for (const [where, files] of Object.entries({
  'recentPriority': { 'src/data/site.ts': "export const recentPriority = ['10.1000/three'];\nexport const recentExclude = [];\nexport const areas = [];\nexport const projects = [{ slug: 'alpha' }];\n" },
  'oa-manual.json': { 'data/editorial/oa-manual.json': { items: { '10.1000/three': { status: 'open' } } } },
  'book-reviews.json': { 'data/editorial/book-reviews.json': { items: { '10.1000/three': { reviews: [] } } } }
})) {
  test(`a work referenced in ${where} cannot disappear silently`, async (t) => {
    const site = await synced(t, BASE, files);
    const r = await sync(t, site, without(3));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(where === 'recentPriority' ? 'site\\.ts' : where.replace('.', '\\.')));
  });
}

test('single unreferenced works may disappear, a larger loss is rejected', async (t) => {
  const many = Array.from({ length: 20 }, (_, i) => orcidWork(100 + i, { doi: `10.1000/m${i}` }));
  const site = await synced(t, many);
  let r = await sync(t, site, many.slice(1));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /-1 removed/);
  const before = await read(site);
  r = await sync(t, site, many.slice(8));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /previously listed works are missing/);
  assert.deepEqual(await read(site), before);
});

test('a new work without publication year is held back and reported, the rest is updated', async (t) => {
  const site = await synced(t);
  const r = await sync(t, site, [...BASE, orcidWork(4, { title: 'Undated', year: null }), orcidWork(5, { title: 'Dated' })]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Held back \(1\)[\s\S]*Undated/);
  assert.deepEqual((await snap(site)).works.map((w) => w.title).filter((x) => /dated/i.test(x)), ['Dated']);
});

test('duplicate ids are listed once and reported', async (t) => {
  const site = await tempSite(t);
  const r = await sync(t, site, [...BASE, orcidWork(4, { title: 'Twin', doi: '10.1000/one' })]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /duplicate id 10\.1000\/one/);
  assert.equal((await ids(site)).filter((i) => i === '10.1000/one').length, 1);
});

test('--dry-run writes nothing', async (t) => {
  const site = await tempSite(t);
  const r = await sync(t, site, BASE, { args: ['--dry-run'] });
  assert.equal(r.code, 0, r.out);
  assert.ok(!existsSync(site.path('data/orcid')));
});

test('--from-raw needs no network and does not move the sync date', async (t) => {
  const site = await synced(t);
  const dated = await age(site, 40);
  const r = await sync(t, site, () => [500, {}], { args: ['--from-raw'] });
  assert.equal(r.code, 0, r.out);
  assert.equal((await snap(site)).meta.fetchedAt, dated);
});

test('a DOI that moves from a chapter to its book leaves both works in the list, now and in the next run', async (t) => {
  const site = await synced(t, [orcidWork(1, { title: 'The chapter', type: 'book-chapter', doi: '10.1000/book' })]);
  const corrected = [orcidWork(1, { title: 'The chapter', type: 'book-chapter', doi: '10.1000/book.7' }), orcidWork(2, { title: 'The book', type: 'book', doi: '10.1000/book' })];
  for (let run = 0; run < 2; run++) {
    const r = await sync(t, site, corrected);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /NOT listed/);
    const works = (await snap(site)).works;
    assert.deepEqual(Object.fromEntries(works.map((w) => [w.title, w.doi])), { 'The chapter': '10.1000/book.7', 'The book': '10.1000/book' });
    assert.equal(works.find((w) => w.title === 'The chapter').id, '10.1000/book');
    assert.match(works.find((w) => w.title === 'The book').id, /^nd-2020-the-book-/);
  }
});

test('remarks on records reach the summary, except that another version has another type', async (t) => {
  const site = await synced(t);
  const odd = { ...orcidWork(4, { title: 'Odd one', type: 'cartographic-material' }), contributors: null };
  const review = [orcidWork(5, { title: 'A review', type: 'book-review' }), orcidWork(6, { title: 'A review', displayIndex: 0 })];
  const r = await sync(t, site, [...BASE, odd, review]);
  assert.match(r.out, /unmapped orcid type \(cartographic-material\)/);
  assert.match(r.out, /no authors or editors/);
  assert.doesNotMatch(r.out, /other version/);
});
