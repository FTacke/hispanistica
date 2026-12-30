import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPO, tempSite, run, snapshot, snapshotWork, SITE_TS } from './helpers.mjs';
import { parseSite, frontMatter } from '../scripts/orcid/site-refs.mjs';

const WORKS = snapshot([snapshotWork('10.1000/a'), snapshotWork('nd-2020-x-abc123')]);
const check = (site) => run('scripts/check-data.mjs', { site });
const tree = (t, files = {}) => tempSite(t, {
  'data/orcid/works.json': WORKS,
  'data/editorial/curation.json': { items: { '10.1000/a': { themes: ['topic-a'], projects: ['alpha', 'umbrella'] } } },
  'src/data/site.ts': SITE_TS.replace('recentPriority: string[] = []', "recentPriority = ['10.1000/a', 'notes/ok']"),
  'src/content/notes/ok.md': '---\ntitle: "Fine"\nthemes: [topic-a]\nprojects:\n  - alpha\n---\nText\n',
  ...files
});

test('the data and references of this repository are consistent (read-only)', async () => {
  const r = await run('scripts/check-data.mjs', { site: { root: REPO } });
  assert.equal(r.code, 0, r.out);
});

test('a consistent tree passes; works without topic are only a warning', async (t) => {
  const r = await check(await tree(t));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /warning: 1 work\(s\) without topic.*nd-2020-x-abc123/);
});

const review = (more = {}) => ({ author: 'Doe, Jane', year: 2021, journal: 'Journal', volume: '1', pages: '1–2', ...more });
const reviewsOf = (more) => ({ items: { '10.1000/b': { reviews: [review(more)] } } });
const BOOKS = snapshot([snapshotWork('10.1000/a'), snapshotWork('nd-2020-x-abc123'), snapshotWork('10.1000/b', { type: 'monograph' })]);

test('reviews of a book pass, with or without a link', async (t) => {
  const reviews = [review(), review({ year: 2022, doi: '10.1000/R1' }), review({ year: 2023, issueDoi: '10.1000/i' }), review({ year: 2024, url: 'https://example.org/r', urlType: 'article', pdf: 'https://example.org/r.pdf' })];
  const r = await check(await tree(t, { 'data/orcid/works.json': BOOKS, 'data/editorial/book-reviews.json': { items: { '10.1000/b': { reviews } } } }));
  assert.equal(r.code, 0, r.out);
});

const broken = {
  'unknown id in recentPriority': [{ 'src/data/site.ts': SITE_TS.replace('recentPriority: string[] = []', "recentPriority = [\n  '10.1000/gone', // note\n]") }, /"recentPriority"\/"recentExclude" refers to unknown work "10\.1000\/gone"/],
  'unknown note in recentPriority': [{ 'src/data/site.ts': SITE_TS.replace('recentPriority: string[] = []', "recentPriority = ['notes/gone']") }, /refers to unknown entry "notes\/gone"/],
  'work entered twice in curation': [{ 'data/editorial/curation.json': '{"items":{"10.1000/a":{"themes":["topic-a"]},"10.1000/a":{"themes":[]}}}' }, /"10\.1000\/a" is given twice/],
  'misspelled field in curation': [{ 'data/editorial/curation.json': { items: { '10.1000/a': { publised: '2026-01' } } } }, /curation 10\.1000\/a: unknown field "publised"/],
  'misspelled field in a manual OA entry': [{ 'data/editorial/oa-manual.json': { items: { '10.1000/a': { status: 'open', overide: true } } } }, /oa-manual 10\.1000\/a: unknown field "overide"/],
  'unknown topic in a research area': [{ 'src/data/site.ts': SITE_TS.replace("topics: ['topic-a']", "topics: [\n'topic-a', 'nope']") }, /research area: unknown topic "nope"/],
  'unknown project in a research area': [{ 'src/data/site.ts': SITE_TS.replace("projects: ['alpha']", "projects: ['ghost']") }, /research area: unknown project "ghost"/],
  'site.ts block renamed': [{ 'src/data/site.ts': SITE_TS.replace('const areas', 'const fields') }, /cannot find "export const areas"/],
  'unknown topic in a note': [{ 'src/content/notes/bad.md': '---\ntitle: x\nthemes:\n  - "nope"\n---\n' }, /note bad\.md: unknown topic "nope"/],
  'unknown project in a draft note': [{ 'src/content/notes/bad.md': '---\ntitle: x\ndraft: true\nprojects: ["ghost"] # soon\n---\n' }, /note bad\.md: unknown project "ghost"/],
  'unknown package in a note': [{ 'src/content/notes/bad.mdx': '---\ntitle: x\ndate: 2026-01-01\npackage: ghost\n---\n' }, /note bad\.mdx: unknown package "ghost"/],
  'published note with a future date': [{ 'src/content/notes/bad.md': '---\ntitle: x\ndate: 2999-01-01\n---\n' }, /note bad\.md: "date" lies in the future/],
  'orphaned curation': [{ 'data/editorial/curation.json': { items: { '10.1000/gone': { themes: [] } } } }, /curation: "10\.1000\/gone" is not in the ORCID snapshot/],
  'unknown topic in curation': [{ 'data/editorial/curation.json': { items: { '10.1000/a': { themes: ['nope'] } } } }, /unknown topic "nope"/],
  'unknown project in curation': [{ 'data/editorial/curation.json': { items: { '10.1000/a': { projects: ['ghost'] } } } }, /unknown project "ghost"/],
  'orphaned manual OA entry': [{ 'data/editorial/oa-manual.json': { items: { '10.1000/gone': { status: 'open' } } } }, /oa-manual: "10\.1000\/gone"/],
  'invalid manual OA entry': [{ 'data/editorial/oa-manual.json': { items: { '10.1000/a': { status: 'yes', verified: true } } } }, /status of 10\.1000\/a must be/],
  'orphaned book reviews': [{ 'data/editorial/book-reviews.json': { items: { '10.1000/gone': { reviews: [review()] } } } }, /book-reviews: "10\.1000\/gone" is not in the ORCID snapshot/],
  'reviews of something that is not a book': [{ 'data/editorial/book-reviews.json': { items: { '10.1000/a': { reviews: [review()] } } } }, /10\.1000\/a is not a book/],
  'misspelled field in a book review': [{ 'data/editorial/book-reviews.json': reviewsOf({ isueDoi: '10.1000/x' }) }, /review 1 \(Doe, Jane\): unknown field "isueDoi"/],
  'two links on one book review': [{ 'data/editorial/book-reviews.json': reviewsOf({ doi: '10.1000/x', url: 'https://example.org/r', urlType: 'article' }) }, /give only one of/],
  'review link without a type': [{ 'data/editorial/book-reviews.json': reviewsOf({ url: 'https://example.org/r' }) }, /"urlType" must be one of/],
  'DOI given as an address': [{ 'data/editorial/book-reviews.json': reviewsOf({ doi: 'https://doi.org/10.1000/x' }) }, /"doi" is not a bare DOI/],
  'duplicate work id': [{ 'data/orcid/works.json': snapshot([snapshotWork('10.1000/a'), snapshotWork('10.1000/a')]) }, /duplicate id/],
  'work without year': [{ 'data/orcid/works.json': snapshot([snapshotWork('10.1000/a', { year: null })]) }, /no publication year/],
  'unknown work type': [{ 'data/orcid/works.json': snapshot([snapshotWork('10.1000/a', { type: 'poem' })]) }, /unknown type "poem"/],
  'invalid JSON': [{ 'data/editorial/curation.json': '{,}' }, /Cannot read .*curation\.json/]
};
for (const [name, [files, message]] of Object.entries(broken)) {
  test(`fails on ${name}`, async (t) => {
    const r = await check(await tree(t, { 'data/orcid/works.json': name.includes('book') || name.includes('review') || name.includes('DOI') ? BOOKS : WORKS, ...files }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, message);
  });
}

test('site parser tolerates additional fields and nested objects', () => {
  const s = parseSite(SITE_TS);
  assert.deepEqual([...s.slugs], ['alpha', 'umbrella']);
  assert.deepEqual(s.areaProjects, ['alpha']);
  assert.deepEqual(s.areaTopics, ['topic-a']);
  assert.deepEqual(s.problems, []);
});

test('a bare DOI in the project registry is not a work reference, one elsewhere is', () => {
  const s = parseSite(SITE_TS.replace("name: 'Alpha',", "name: 'Alpha', doi: '10.5281/zenodo.1',") + "export const picks = ['10.1000/pick'];\n");
  assert.deepEqual(s.workIds, ['10.1000/pick']);
});

test('front matter: CRLF, BOM, comments and both list styles', () => {
  const data = frontMatter('\uFEFF---\r\ntitle: "A: B # C"\r\nprojects: [a, \'b\'] # c\r\nthemes:\r\n  - x\r\ndraft: true # d\r\n---\r\n');
  assert.deepEqual(data, { title: 'A: B # C', projects: ['a', 'b'], themes: ['x'], draft: true });
});

test('the classification table is deterministic', async (t) => {
  const site = await tree(t, { 'data/oa/unpaywall.json': { items: {} }, 'docs/.keep': '' });
  const export_ = () => run('scripts/export-classification.mjs', { site });
  assert.equal((await export_()).code, 0);
  const first = await site.text('docs/publication-classification.md');
  await export_();
  assert.equal(await site.text('docs/publication-classification.md'), first);
  assert.doesNotMatch(first, new RegExp(`Generated ${new Date().getFullYear()}-`));
});
