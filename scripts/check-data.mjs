#!/usr/bin/env node
/**
 * Consistency check of the editorial layers against the ORCID snapshot. Run after every sync:  npm run data:check
 * Errors (exit 1): curation/OA entries pointing to works that no longer exist, unknown theme ids.
 * Warnings (exit 0): works without curation (still listed on the site), OA conflicts to review.
 */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = async (p) => JSON.parse(await readFile(`${root}/${p}`, 'utf8'));
const snap = await read('data/orcid/works.json');
const cur = await read('data/editorial/curation.json');
const themes = new Set((await read('data/editorial/themes.json')).themes.map((t) => t.id));
const man = await read('data/editorial/oa-manual.json');
const up = existsSync(`${root}/data/oa/unpaywall.json`) ? await read('data/oa/unpaywall.json') : { items: {} };
const siteTs = await readFile(`${root}/src/data/site.ts`, 'utf8');

const ids = new Set(snap.works.map((w) => w.id));
const slugs = new Set([...siteTs.matchAll(/slug: '([a-z0-9-]+)'/g)].map((m) => m[1]));
const errors = [], warnings = [];

for (const [id, c] of Object.entries(cur.items)) {
  if (!ids.has(id)) {
    const hit = snap.works.find((w) => c._label && c._label.slice(7, 40) === `${w.title}`.slice(0, 33));
    errors.push(`curation: "${id}" is not in the ORCID snapshot (${c._label})${hit ? `; looks like ${hit.id}: rename the key` : ''}`);
  }
  for (const t of c.themes ?? []) if (!themes.has(t)) errors.push(`curation: unknown theme "${t}" on ${id}`);
  for (const s of c.projects ?? []) if (!slugs.has(s)) errors.push(`curation: unknown project "${s}" on ${id}`);
}
for (const id of Object.keys(man.items)) if (!ids.has(id)) errors.push(`oa-manual: "${id}" is not in the ORCID snapshot`);
for (const id of Object.keys(up.items ?? {})) if (!ids.has(id)) warnings.push(`unpaywall: stale entry ${id} (removed by the next oa:sync)`);

// work ids referenced from the site content (research areas, teaching page)
const referenced = [...siteTs.matchAll(/'((?:10\.\d{4,9}\/[^']+)|(?:nd-[^']+))'/g)].map((m) => m[1]);
for (const id of referenced) if (!ids.has(id)) errors.push(`site.ts: references unknown work "${id}"`);

// topics named by the research lines (topics: [...] in src/data/site.ts)
for (const m of siteTs.matchAll(/topics: \[([^\]]*)\]/g)) for (const t of m[1].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean)) if (!themes.has(t)) errors.push(`site.ts: research line uses unknown topic "${t}"`);
for (const m of siteTs.matchAll(/projects: \[([^\]]*)\]/g)) for (const s of m[1].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean)) if (!slugs.has(s)) errors.push(`site.ts: research line links unknown project "${s}"`);

const uncurated = snap.works.filter((w) => !cur.items[w.id]);
if (uncurated.length) warnings.push(`${uncurated.length} work(s) without editorial classification (listed on the site without theme): ${uncurated.map((w) => `${w.year} ${w.title.slice(0, 50)} [${w.id}]`).join('; ')}`);
const noTheme = Object.entries(cur.items).filter(([, c]) => !(c.themes ?? []).length).map(([id]) => id);
if (noTheme.length) warnings.push(`${noTheme.length} curated work(s) without theme: ${noTheme.join(', ')}`);

for (const w of snap.works) {
  const u = up.items?.[w.id], m = man.items[w.id];
  if (w.doi && !u) warnings.push(`OA: ${w.id} has a DOI but was never looked up (run npm run oa:sync)`);
  if (m?.status === 'open' && u?.status === 'ok' && !u.is_oa) warnings.push(`OA conflict: ${w.id} is open according to the manual file but Unpaywall found no open copy (manual entry is used${m.verified ? '' : ', unverified'})`);
  if (u?.status === 'ok' && u.is_oa && /open access/i.test(w.note || '') === false && m) warnings.push(`OA: ${w.id} has both an Unpaywall result and a manual entry`);
}
const unverified = Object.entries(man.items).filter(([, m]) => !m.verified).length;
if (unverified) warnings.push(`${unverified} manual open-access entr${unverified > 1 ? 'ies are' : 'y is'} not verified yet (verified = null)`);
const status = existsSync(`${root}/data/orcid/sync-status.json`) ? await read('data/orcid/sync-status.json') : null;
if (status && !status.ok) warnings.push(`last ORCID sync failed (${status.error}); the snapshot from ${snap.meta.fetchedAt} is in use`);

console.log(`works ${snap.works.length}; curated ${Object.keys(cur.items).length}; manual OA ${Object.keys(man.items).length}; Unpaywall entries ${Object.keys(up.items ?? {}).length}`);
warnings.forEach((w) => console.log('warning:', w));
errors.forEach((e) => console.error('ERROR:', e));
process.exitCode = errors.length ? 1 : 0;
