/** Import of a research package: what is copied, and what is refused. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { run, tempSite } from './helpers.mjs';

const manifest = {
  schema: 'phs-research-note/v1', id: 'demo-note', status: 'DRAFT', public_base: '/research-notes/demo-note/',
  releases: { corapan: { release_id: 'r-1', manifest_sha256: 'x' } },
  site: { summary: 'suggested summary' },
  figures: [{ id: 'f1', type: 'profile', document: 'figures/f1.figure.json', static: { default: { light: 'figures/f1.light.svg', dark: 'figures/f1.dark.svg', width: 1, height: 1 } } }]
};
const doc = { schema: 'phs-figure/v1', id: 'f1', title: 'suggested title', caption: 'suggested caption', provenance: { status: 'DRAFT' }, table: { columns: [], rows: [] } };
function files({ note = manifest, document = doc, dirty = false } = {}) {
  return {
    'package/note.json': JSON.stringify(note),
    'package/provenance.json': JSON.stringify({ platform: { commit: 'abc', tracked_changes: dirty } }),
    'package/data/facts.json': '{"facts":[{"id":"w","value":"1 thousand","label":"Words","group":"lead","number":1234}]}',
    'package/figures/f1.figure.json': JSON.stringify(document),
    'package/figures/f1.light.svg': '<svg/>', 'package/figures/f1.dark.svg': '<svg/>',
    'package/figures/f1.light.png': 'png', 'package/data/f1.csv': 'a',
    'package/web/phs-figure.js': '//', 'package/web/phs-figure.css': '/**/'
  };
}
const load = async (t, options, args = []) => {
  const site = await tempSite(t, files(options));
  return { site, r: await run('scripts/research-notes/import.mjs', { site, args: [site.path('package'), ...args] }) };
};

test('import copies what the page uses into src/, nothing into public/', async (t) => {
  const { site, r } = await load(t);
  assert.equal(r.code, 0, r.out);
  for (const f of ['note.json', 'facts.json', 'source.json', 'figures/f1.figure.json', 'figures/f1.light.svg', 'figures/f1.dark.svg'])
    assert.ok(existsSync(site.path(`src/data/research-notes/demo-note/${f}`)), f);
  assert.ok(existsSync(site.path('src/lib/research-figures/phs-figure.js')));
  assert.equal(existsSync(site.path('public')), false);
  assert.equal(existsSync(join(site.path('src/data/research-notes/demo-note'), 'figures', 'f1.light.png')), false);
  assert.equal(JSON.parse(await readFile(site.path('src/data/research-notes/demo-note/source.json'), 'utf8')).platform.commit, 'abc');
});

for (const [name, options, message] of [
  ['a build from uncommitted sources', { dirty: true }, /uncommitted sources/],
  ['identifiers in figure data', { document: { ...doc, data: { a: [{ recording_id: 'r1' }] } } }, /identifier field "recording_id"/],
  ['a local path', { document: { ...doc, caption: 'D:\\\\corpus\\\\x' } }, /path or address/],
  ['a manifest pointing outside the package', { note: { ...manifest, figures: [{ ...manifest.figures[0], document: '../secret.json' }] } }, /unexpected path/]
]) {
  test(`import refuses ${name}`, async (t) => {
    const { site, r } = await load(t, options);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, message);
    assert.equal(existsSync(site.path('src/data/research-notes/demo-note')), false);
  });
}

test('what no page shows is not taken into the repository', async (t) => {
  const { site, r } = await load(t);
  assert.equal(r.code, 0, r.out);
  const read = (f) => readFile(site.path(`src/data/research-notes/demo-note/${f}`), 'utf8');
  assert.doesNotMatch((await read('note.json')) + (await read('facts.json')) + (await read('figures/f1.figure.json')) + (await read('source.json')), /suggested|DRAFT|manifest_sha256|1234|provenance/);
  assert.deepEqual(JSON.parse(await read('facts.json')).facts, [{ id: 'w', value: '1 thousand', label: 'Words', group: 'lead' }]);
});

test('an uncommitted build can be taken over on purpose', async (t) => {
  const { r } = await load(t, { dirty: true }, ['--allow-uncommitted']);
  assert.equal(r.code, 0, r.out);
});
