#!/usr/bin/env node
/**
 * Take over the publication package of one Research Note from the STUDIES repository (schema phs-research-note/v1):
 *
 *   npm run note:import -- <path to .../package> [--allow-uncommitted]
 *
 * Takes over exactly what the website uses, into src/ (nothing into public/, so an unpublished note cannot leak into a
 * build): manifest, key figures, figure documents and their static graphics, and the shared figure loader. The
 * repository is public, so what no page shows is dropped: suggested titles and captions, the build record and the
 * unrounded numbers behind the key figures. It computes no statistics and changes no shown value. Refused: packages built from uncommitted sources, and data that is not
 * aggregated (identifiers, paths, addresses), a figure loader that does not fit the installed Vega libraries or is older than
 * the one of the site, and loader files that differ from their stated digests. Guide: docs/research-notes.md.
 */
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { LOADER_DIR, LOADER_FILES, PACKAGES_DIR, digest, libraryProblems, older } from './integrity.mjs';

const ROOT = resolve(process.env.SITE_ROOT || join(import.meta.dirname, '..', '..'));
const args = process.argv.slice(2);
const allowUncommitted = args.includes('--allow-uncommitted');
const from = args.find((a) => !a.startsWith('--'));
const fail = (message) => { console.error(`Import refused: ${message}`); process.exit(1); };
if (!from) fail('give the path of the package folder (the one that holds note.json)');

const json = async (path) => {
  try { return JSON.parse(await readFile(join(from, path), 'utf8')); } catch (e) { return fail(`${path}: ${e.message}`); }
};
/** Everything taken over is text; LF line endings, as in the repository, so that a new import shows real changes only. */
const copyText = async (source, to) => writeFile(to, (await readFile(source, 'utf8')).replace(/\r\n/g, '\n'));
/** Only plain file names below data/ and figures/: a manifest must not point anywhere else. */
const safe = (path, folder) => {
  if (typeof path !== 'string' || dirname(path) !== folder || !/^[\w.-]+$/.test(basename(path))) fail(`unexpected path in note.json: ${path}`);
  return path;
};

const note = await json('note.json');
if (note.schema !== 'phs-research-note/v1') fail(`unknown schema "${note.schema}"`);
if (!/^[a-z0-9-]+$/.test(note.id ?? '')) fail('the note id must consist of lower case letters, digits and hyphens');
if (note.public_base !== `/research-notes/${note.id}/`) fail(`public_base must be /research-notes/${note.id}/`);

const provenance = await json('provenance.json');
if (provenance.platform?.tracked_changes !== false && !allowUncommitted)
  fail('the package was built from uncommitted sources or does not say (provenance: tracked_changes is not false). Ask STUDIES for a build of the committed state.');

/* the shared loader: every note of the site uses the one that is imported last, so it may only move forward */
const { runtime } = note;
if (!/^\d+\.\d+\.\d+$/.test(runtime?.loader ?? '') || !runtime.libraries || !runtime.files)
  fail('note.json has no "runtime" (loader version, libraries, digests). Ask STUDIES for a current build.');
const misfit = await libraryProblems(ROOT, runtime.libraries);
if (misfit.length) fail(`${misfit.join('; ')}. Install the versions the package names (npm install --save-exact) in the same change.`);
const installed = join(ROOT, LOADER_DIR, 'runtime.json');
const before = existsSync(installed) ? JSON.parse(await readFile(installed, 'utf8')) : null;
if (before && older(runtime.loader, before.loader))
  fail(`the package brings figure loader ${runtime.loader}, the site already has ${before.loader}. Ask STUDIES for a build with the current loader.`);
for (const name of LOADER_FILES) {
  if (!existsSync(join(from, 'web', name))) fail(`missing file web/${name}`);
  if (await digest(join(from, 'web', name)) !== runtime.files[`web/${name}`]) fail(`web/${name} differs from the digest in note.json`);
}

/* aggregate data only: no identifiers, paths or addresses anywhere in what would be published */
const FORBIDDEN_KEY = /^(recording|document|doc|speaker|unit|sentence|token|utterance|segment|file)_?(id|uid|key|name|path)$/i;
const FORBIDDEN_TEXT = /[A-Za-z]:\\|\/(home|Users)\/|file:\/\/|https?:\/\/(?!vega\.github\.io\/schema\/)|\.(mp3|wav|flac|json\.gz|parquet)\b/;
function audit(value, where) {
  if (typeof value === 'string') { if (FORBIDDEN_TEXT.test(value)) fail(`${where} holds a path or address: "${value.slice(0, 80)}"`); return; }
  if (Array.isArray(value)) { value.forEach((v) => audit(v, where)); return; }
  if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEY.test(k)) fail(`${where} holds the identifier field "${k}"`);
      audit(v, where);
    }
}

const facts = await json('data/facts.json');
audit(facts, 'data/facts.json');
const files = [];
for (const figure of note.figures ?? []) {
  const document = safe(figure.document, 'figures');
  const doc = await json(document);
  if (doc.schema !== 'phs-figure/v1' || doc.id !== figure.id) fail(`${document} is not the phs-figure/v1 document of ${figure.id}`);
  // geometry is coordinates from Natural Earth; its property names are checked like everything else
  audit(doc, document);
  const still = figure.static?.default;
  files.push(document, safe(still?.light, 'figures'), safe(still?.dark, 'figures'));
}
for (const path of files) if (!existsSync(join(from, path))) fail(`missing file ${path}`);

/* all checks passed: replace the note's folder, so that no file of an earlier version stays behind */
const target = join(ROOT, PACKAGES_DIR, note.id);
await rm(target, { recursive: true, force: true });
await mkdir(join(target, 'figures'), { recursive: true });
const releases = Object.fromEntries(Object.entries(note.releases ?? {}).map(([k, r]) => [k, { release_id: r.release_id }]));
const save = (name, value, indent) => writeFile(join(target, name), JSON.stringify(value, null, indent) + '\n');
await save('note.json', {
  schema: note.schema, id: note.id, language: note.language, public_base: note.public_base,
  figures: (note.figures ?? []).map(({ id, type, document, static: still }) => {
    const { light, dark, width, height } = still.default;
    return { id, type, document, static: { default: { light, dark, width, height } } };
  })
}, 2);
await save('facts.json', { facts: (facts.facts ?? []).map(({ id, value, label, group }) => ({ id, value, label, group })) }, 2);
for (const path of files) {
  if (!path.endsWith('.figure.json')) { await copyText(join(from, path), join(target, path)); continue; }
  const { title, caption, provenance: build, ...shown } = await json(path);
  await save(path, shown);
}
const commit = provenance.platform?.commit ?? null;
const digests = {};
for (const path of ['note.json', 'facts.json', ...files]) digests[path] = await digest(join(target, path));
await save('source.json', {
  releases,
  platform: { commit, uncommitted: provenance.platform?.tracked_changes !== false },
  loader: runtime.loader,
  files: digests
}, 2);
const loader = join(ROOT, LOADER_DIR);
await mkdir(loader, { recursive: true });
for (const name of LOADER_FILES) await copyText(join(from, 'web', name), join(loader, name));
await writeFile(installed, JSON.stringify({
  loader: runtime.loader, commit, libraries: runtime.libraries,
  files: Object.fromEntries(LOADER_FILES.map((name) => [name, runtime.files[`web/${name}`]]))
}, null, 2) + '\n');

console.log(`Imported "${note.id}" (${note.status}): ${note.figures.length} figures, ${facts.facts?.length ?? 0} key figures.`);
console.log(`Releases: ${Object.values(releases).map((r) => r.release_id).join(', ')}`);
console.log(`Figure loader: ${before && before.loader !== runtime.loader ? `${before.loader} -> ` : ''}${runtime.loader}, shared by all notes.`);
console.log('Next: reference the figures in the note (.mdx), then `npm run dev:drafts` and `npm run test:figures`.');
