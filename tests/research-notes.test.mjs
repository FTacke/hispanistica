/** Import of a research package: what is copied, and what is refused. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { run, tempSite } from './helpers.mjs';
import { older, packageProblems } from '../scripts/research-notes/integrity.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');
const LIBRARIES = { vega: '6.4.3', 'vega-lite': '6.5.0', 'vega-embed': '7.5.0' };
const runtime = { loader: '2.0.0', libraries: LIBRARIES, files: { 'web/phs-figure.js': sha('//'), 'web/phs-figure.css': sha('/**/') } };

const manifest = {
  schema: 'phs-research-note/v1', id: 'demo-note', status: 'DRAFT', public_base: '/research-notes/demo-note/',
  runtime,
  releases: { corapan: { release_id: 'r-1', manifest_sha256: 'x' } },
  site: { summary: 'suggested summary' },
  figures: [{ id: 'f1', type: 'profile', document: 'figures/f1.figure.json', static: { default: { light: 'figures/f1.light.svg', dark: 'figures/f1.dark.svg', width: 1, height: 1 } } }]
};
const doc = { schema: 'phs-figure/v1', id: 'f1', title: 'suggested title', caption: 'suggested caption', provenance: { status: 'DRAFT' }, table: { columns: [], rows: [] } };
function files({ note = manifest, document = doc, dirty = false } = {}) {
  return {
    'package.json': JSON.stringify({ dependencies: LIBRARIES }),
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
  ['a build that does not state whether its sources were committed', { dirty: null }, /does not say/],
  ['identifiers in figure data', { document: { ...doc, data: { a: [{ recording_id: 'r1' }] } } }, /identifier field "recording_id"/],
  ['a local path', { document: { ...doc, caption: 'D:\\\\corpus\\\\x' } }, /path or address/],
  ['a package without a runtime statement', { note: { ...manifest, runtime: undefined } }, /has no "runtime"/],
  ['other library versions than the installed ones', { note: { ...manifest, runtime: { ...runtime, libraries: { ...LIBRARIES, vega: '7.0.0' } } } }, /needs vega 7\.0\.0, package\.json has 6\.4\.3/],
  ['an edited loader', { note: { ...manifest, runtime: { ...runtime, files: { ...runtime.files, 'web/phs-figure.js': sha('other') } } } }, /web\/phs-figure\.js differs/],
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
  const { site, r } = await load(t, { dirty: true }, ['--allow-uncommitted']);
  assert.equal(r.code, 0, r.out);
  assert.match((await packageProblems(site.root)).join(), /not for a release/);
});

test('the shared loader moves forward only', async (t) => {
  const { site, r } = await load(t);
  assert.equal(r.code, 0, r.out);
  await site.write('package/note.json', { ...manifest, runtime: { ...runtime, loader: '1.9.9' } });
  const again = await run('scripts/research-notes/import.mjs', { site, args: [site.path('package')] });
  assert.equal(again.code, 1);
  assert.match(again.out, /brings figure loader 1\.9\.9, the site already has 2\.0\.0/);
  assert.equal((await site.json('src/lib/research-figures/runtime.json')).loader, '2.0.0');
  assert.ok(older('2.9.0', '2.10.0') && !older('2.0.0', '2.0.0') && !older('3.0.0', '2.9.9'));
});

test('edits, strays and library updates after the import are found', async (t) => {
  const { site } = await load(t);
  const problems = () => packageProblems(site.root);
  assert.deepEqual(await problems(), []);
  // line endings of a checkout are not an edit
  await site.write('src/lib/research-figures/phs-figure.css', '/**/');
  const manifestText = await site.text('src/data/research-notes/demo-note/note.json');
  await site.write('src/data/research-notes/demo-note/note.json', manifestText.replaceAll('\n', '\r\n'));
  assert.deepEqual(await problems(), []);
  await site.write('src/lib/research-figures/phs-figure.js', '// patched');
  await site.write('src/data/research-notes/demo-note/facts.json', '{"facts":[]}');
  await site.write('src/data/research-notes/demo-note/figures/extra.svg', '<svg/>');
  await site.write('package.json', { dependencies: { ...LIBRARIES, vega: '6.5.0' } });
  const text = (await problems()).join('\n');
  for (const expected of [/phs-figure\.js: differs/, /facts\.json: differs/, /extra\.svg: not part/, /needs vega 6\.4\.3, package\.json has 6\.5\.0/]) assert.match(text, expected);
});
