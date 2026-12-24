/**
 * What ties the imported research packages to the site: the shared figure loader fits the installed Vega libraries, no
 * package needs a newer loader than the site has, and nothing that was imported has been edited by hand. Used by the
 * import (import.mjs) and by `npm run data:check`, so that a release cannot leave these tracks. See docs/research-notes.md.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export const LOADER_DIR = 'src/lib/research-figures';
export const PACKAGES_DIR = 'src/data/research-notes';
export const LOADER_FILES = ['phs-figure.js', 'phs-figure.css'];

/** SHA-256 with LF line endings, whatever the checkout uses (all imported files are text). */
export const digest = async (path) => createHash('sha256').update((await readFile(path, 'utf8')).replace(/\r\n/g, '\n')).digest('hex');

/** a < b for versions x.y.z */
export function older(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
}

const json = async (path) => JSON.parse(await readFile(path, 'utf8'));

/** Libraries the loader was built and tested with, against the exact versions in package.json. */
export async function libraryProblems(root, libraries) {
  const { dependencies = {} } = await json(join(root, 'package.json'));
  return Object.entries(libraries ?? {}).filter(([name, version]) => dependencies[name] !== version)
    .map(([name, version]) => `the figure loader needs ${name} ${version}, package.json has ${dependencies[name] ?? 'none'}`);
}

/** Everything `npm run data:check` reports about the imported files. */
export async function packageProblems(root) {
  const packages = existsSync(join(root, PACKAGES_DIR))
    ? (await readdir(join(root, PACKAGES_DIR), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  if (!packages.length) return [];
  const problems = [];
  const compare = async (dir, files, hint) => {
    for (const [name, sha] of Object.entries(files ?? {})) {
      if (!existsSync(join(root, dir, name))) problems.push(`${dir}/${name}: missing (${hint})`);
      else if (await digest(join(root, dir, name)) !== sha) problems.push(`${dir}/${name}: differs from the imported file (${hint})`);
    }
  };
  const hint = 'never edit it here: correct it in STUDIES and run npm run note:import';

  const runtimeFile = `${LOADER_DIR}/runtime.json`;
  if (!existsSync(join(root, runtimeFile))) return [`${runtimeFile}: missing (npm run note:import)`];
  const runtime = await json(join(root, runtimeFile));
  problems.push(...(await libraryProblems(root, runtime.libraries)).map((p) => `${p} (update them only together with the loader, see docs/research-notes.md)`));
  for (const name of LOADER_FILES) if (!runtime.files?.[name]) problems.push(`${runtimeFile}: no digest of ${name}`);
  await compare(LOADER_DIR, runtime.files, hint);

  for (const id of packages) {
    const dir = `${PACKAGES_DIR}/${id}`;
    const source = existsSync(join(root, dir, 'source.json')) ? await json(join(root, dir, 'source.json')) : {};
    if (!source.files || !source.loader) { problems.push(`${dir}/source.json: does not state loader and files (npm run note:import)`); continue; }
    if (source.platform?.uncommitted) problems.push(`${dir}: imported for a try-out from uncommitted sources, not for a release`);
    if (older(runtime.loader, source.loader)) problems.push(`${dir}: needs figure loader ${source.loader}, the site has ${runtime.loader}`);
    await compare(dir, source.files, hint);
    const present = (await readdir(join(root, dir), { recursive: true, withFileTypes: true })).filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name).slice(join(root, dir).length + 1).replaceAll('\\', '/'));
    for (const name of present) if (name !== 'source.json' && !source.files[name]) problems.push(`${dir}/${name}: not part of the imported package`);
  }
  return problems;
}
