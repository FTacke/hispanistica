/**
 * Consistency check of the snapshot, the editorial layers and every reference to them:  npm run data:check
 * Offline; run after every sync and before every release.
 * Errors (exit 1): invalid snapshot, references that would silently vanish on the site (unknown work ids, topic ids,
 * project slugs or research packages in curation, oa-manual, book-reviews, src/data/site.ts and note front matter), misspelled fields,
 * keys given twice in the hand-kept files, future-dated notes, and research packages that were edited by hand or do not fit the
 * figure loader and the installed Vega libraries (research-notes/integrity.mjs).
 * Warnings (exit 0): works without topic (still listed on the site), open-access points to review.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { ROOT, readJson, duplicateKeys, jobSummary } from './orcid/io.mjs';
import { readSite, readNotes, asList } from './orcid/site-refs.mjs';
import { TYPE_LABELS, normalizeDoi } from './orcid/model.mjs';
import { berlinDay, checkTalks } from './talks-check.mjs';
import { packageProblems } from './research-notes/integrity.mjs';

const errors = [], warnings = [];
const load = async (path, required = true) => {
  try {
    const doc = await readJson(`${ROOT}/${path}`);
    if (!doc && required) errors.push(`${path}: missing or empty`);
    if (doc && path.startsWith('data/editorial/')) for (const k of duplicateKeys(await readFile(`${ROOT}/${path}`, 'utf8'))) errors.push(`${path}: "${k}" is given twice; only the last entry would count`);
    return doc;
  } catch (e) { errors.push(e.message); return null; }
};

const snap = (await load('data/orcid/works.json')) ?? { meta: {}, works: [] };
const cur = (await load('data/editorial/curation.json')) ?? { items: {} };
const themeList = (await load('data/editorial/themes.json'))?.themes ?? [];
const man = (await load('data/editorial/oa-manual.json')) ?? { items: {} };
const up = (await load('data/oa/unpaywall.json', false)) ?? { items: {} };
const bookReviews = (await load('data/editorial/book-reviews.json', false)) ?? { items: {} };
const site = await readSite(ROOT);
const notes = await readNotes(ROOT);
errors.push(...site.problems);

/* snapshot schema */
const works = Array.isArray(snap.works) ? snap.works : [];
if (!works.length) errors.push('snapshot: no works');
if (Number.isNaN(Date.parse(snap.meta?.fetchedAt ?? ''))) errors.push('snapshot: meta.fetchedAt is not a date');
if (snap.meta?.works !== works.length) errors.push('snapshot: meta.works does not match the number of works');
const ids = new Set(), anchors = new Map();
for (const w of works) {
  const at = `snapshot: work ${w.id ?? '(no id)'}`;
  if (typeof w.id !== 'string' || !w.id) { errors.push(`${at}: no id`); continue; }
  if (ids.has(w.id)) errors.push(`${at}: duplicate id`);
  ids.add(w.id);
  const anchor = w.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); // as in src/data/publications.ts
  if (anchors.has(anchor) && anchors.get(anchor) !== w.id) errors.push(`${at}: same page anchor as ${anchors.get(anchor)}`);
  anchors.set(anchor, w.id);
  if (typeof w.title !== 'string' || !w.title) errors.push(`${at}: no title`);
  if (!Number.isInteger(w.year)) errors.push(`${at}: no publication year`);
  if (!(w.type in TYPE_LABELS)) errors.push(`${at}: unknown type "${w.type}"`);
  if (!Array.isArray(w.authors) || !Array.isArray(w.editors)) errors.push(`${at}: authors/editors are not lists`);
  if (w.doi !== null && normalizeDoi(w.doi) !== w.doi) errors.push(`${at}: invalid DOI "${w.doi}"`);
  if (w.url && !/^https?:\/\//i.test(w.url)) warnings.push(`snapshot: url of ${w.id} is not an http(s) address: ${w.url}`);
}

/* topics */
const themes = new Set(themeList.map((t) => t.id));
if (themes.size !== themeList.length) errors.push('themes.json: duplicate topic ids');
for (const t of themeList) {
  if (!t.id || !t.label) errors.push('themes.json: every topic needs id and label');
}
const topic = (t, where) => { if (!themes.has(t)) errors.push(`${where}: unknown topic "${t}"`); };
const project = (s, where) => { if (!site.slugs.has(s)) errors.push(`${where}: unknown project "${s}"`); };

/* editorial layers */
const known = (id, where, label) => {
  if (ids.has(id)) return;
  const title = String(label ?? '').replace(/^\d{4} · /, '').slice(0, 30);
  const hit = title && works.find((w) => String(w.title).startsWith(title));
  errors.push(`${where}: "${id}" is not in the ORCID snapshot${label ? ` (${label})` : ''}${hit ? `; looks like ${hit.id}: rename the key` : ''}`);
};
const fields = (entry, allowed, where) => { for (const f of Object.keys(entry)) if (!allowed.includes(f)) errors.push(`${where}: unknown field "${f}"`); };
for (const [id, c] of Object.entries(cur.items ?? {})) {
  fields(c, ['_label', 'themes', 'projects', 'links', 'published'], `curation ${id}`);
  known(id, 'curation', c._label);
  for (const f of ['themes', 'projects', 'links']) if (c[f] !== undefined && !Array.isArray(c[f])) errors.push(`curation: "${f}" of ${id} is not a list`);
  asList(c.themes).forEach((t) => topic(t, `curation ${id}`));
  asList(c.projects).forEach((s) => project(s, `curation ${id}`));
  if (c.published !== undefined && !(/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/.test(c.published))) errors.push(`curation: "published" of ${id} must be YYYY-MM or YYYY-MM-DD`);
  if (Array.isArray(c.links) && c.links.some((l) => !l?.label || !l?.href)) errors.push(`curation: every link of ${id} needs label and href`);
}
const OA_STATUS = ['open', 'closed', 'unknown'], VERSIONS = [null, 'publishedVersion', 'acceptedVersion', 'submittedVersion'];
for (const [id, m] of Object.entries(man.items ?? {})) {
  known(id, 'oa-manual', m._label);
  fields(m, ['_label', 'status', 'version', 'license', 'landingPage', 'pdf', 'host', 'basis', 'verified', 'override'], `oa-manual ${id}`);
  if (!OA_STATUS.includes(m.status)) errors.push(`oa-manual: status of ${id} must be one of ${OA_STATUS.join(', ')}`);
  if (!VERSIONS.includes(m.version ?? null)) errors.push(`oa-manual: unknown version "${m.version}" on ${id}`);
  if (m.verified && !/^\d{4}-\d{2}-\d{2}$/.test(m.verified)) errors.push(`oa-manual: "verified" of ${id} must be null or a date (YYYY-MM-DD)`);
  for (const f of ['landingPage', 'pdf']) if (m[f] && !/^https?:\/\//i.test(m[f])) errors.push(`oa-manual: ${f} of ${id} is not an http(s) address`);
}

/* reviews of the owner's books */
const URL_TYPES = ['article', 'record', 'issue', 'volume'];
for (const [id, book] of Object.entries(bookReviews.items ?? {})) {
  known(id, 'book-reviews', book._label);
  fields(book, ['_label', 'reviews'], `book-reviews ${id}`);
  const work = works.find((w) => w.id === id);
  if (work && !['monograph', 'edited'].includes(work.type)) errors.push(`book-reviews: ${id} is not a book but of type "${work.type}"`);
  const seen = new Set();
  if (!asList(book.reviews).length) errors.push(`book-reviews: ${id} has no list "reviews"`);
  for (const [i, r] of asList(book.reviews).entries()) {
    const at = `book-reviews ${id}, review ${i + 1}${r.author ? ` (${r.author})` : ''}`;
    fields(r, ['author', 'year', 'journal', 'volume', 'issue', 'pages', 'doi', 'issueDoi', 'url', 'urlType', 'pdf'], at);
    if (!/^[^,]+, .+/.test(r.author ?? '')) errors.push(`${at}: "author" must be given as "Family, Given"`);
    if (!Number.isInteger(r.year)) errors.push(`${at}: "year" must be a number`);
    for (const f of ['journal', 'volume', 'pages']) if (typeof r[f] !== 'string' || !r[f]) errors.push(`${at}: "${f}" is missing`);
    if (['doi', 'issueDoi', 'url'].filter((f) => r[f] !== undefined).length > 1) errors.push(`${at}: give only one of "doi", "issueDoi" and "url"`);
    for (const f of ['doi', 'issueDoi']) if (r[f] !== undefined && normalizeDoi(r[f]) !== String(r[f]).toLowerCase()) errors.push(`${at}: "${f}" is not a bare DOI`);
    for (const f of ['url', 'pdf']) if (r[f] !== undefined && !/^https:\/\//i.test(r[f])) errors.push(`${at}: "${f}" is not an https address`);
    if (r.url !== undefined && !URL_TYPES.includes(r.urlType)) errors.push(`${at}: "urlType" must be one of ${URL_TYPES.join(', ')}`);
    if (r.url === undefined && r.urlType !== undefined) errors.push(`${at}: "urlType" without "url"`);
    const key = `${r.author}|${r.year}|${r.journal}`;
    if (seen.has(key)) errors.push(`${at}: entered twice`);
    seen.add(key);
  }
}

/* site content */
for (const id of site.workIds) if (!ids.has(id)) errors.push(`src/data/site.ts: ${site.recentWorks.includes(id) ? '"recentPriority"/"recentExclude"' : 'content'} refers to unknown work "${id}"`);
site.areaTopics.forEach((t) => topic(t, 'src/data/site.ts research area'));
site.areaProjects.forEach((s) => project(s, 'src/data/site.ts research area'));
for (const n of notes) {
  const where = `note ${n.file}`;
  if (!n.data) { errors.push(`${where}: no front matter`); continue; }
  asList(n.data.themes).forEach((t) => topic(t, where));
  asList(n.data.projects).forEach((s) => project(s, where));
  const pack = n.data.package;
  if (pack && !existsSync(`${ROOT}/src/data/research-notes/${pack}/note.json`)) errors.push(`${where}: unknown package "${pack}" (npm run note:import)`);
  // lists and project pages show a published entry at once, whatever its date says
  if (!n.data.draft && !n.data.illustrative && String(n.data.date ?? '').slice(0, 10) > berlinDay()) errors.push(`${where}: "date" lies in the future; it is the day of publication (keep draft: true until then)`);
}
errors.push(...await packageProblems(ROOT));

/* talks */
const talks = (await load('data/editorial/talks.json', false))?.talks ?? [];
const talkReport = checkTalks(talks, themes, site.slugs);
errors.push(...talkReport.errors);
warnings.push(...talkReport.warnings);
const steerable = new Set([...notes.map((n) => `notes/${n.slug}`), ...talks.map((t) => `talks/${t.id}`)]);
for (const id of site.recentIds) if (!site.recentWorks.includes(id) && !steerable.has(id)) errors.push(`src/data/site.ts: "recentPriority"/"recentExclude" refers to unknown entry "${id}"`);

/* review hints */
for (const id of Object.keys(up.items ?? {})) if (!ids.has(id)) warnings.push(`unpaywall: stale entry ${id} (removed by the next oa:sync)`);
const noTheme = works.filter((w) => !cur.items?.[w.id]?.themes?.length);
if (noTheme.length) warnings.push(`${noTheme.length} work(s) without topic (listed on the site without one): ${noTheme.map((w) => `${w.year} ${String(w.title).slice(0, 50)} [${w.id}]`).join('; ')}`);
for (const w of works) {
  const u = up.items?.[w.id], m = man.items?.[w.id];
  if (w.doi && !u) warnings.push(`OA: ${w.id} has a DOI but no lookup result yet (npm run oa:sync)`);
  if (u && u.doi !== w.doi) warnings.push(`OA: the stored result for ${w.id} belongs to another DOI (npm run oa:sync)`);
  if (m?.status === 'open' && u?.status === 'ok' && !u.is_oa) warnings.push(`OA conflict: ${w.id} is open according to the manual file but Unpaywall found no open copy (manual entry is used${m.verified ? '' : ', unverified'})`);
}
const unverified = Object.values(man.items ?? {}).filter((m) => !m.verified).length;
if (unverified) warnings.push(`${unverified} manual open-access entr${unverified > 1 ? 'ies are' : 'y is'} not verified yet (verified = null)`);
const status = await readJson(`${ROOT}/data/orcid/sync-status.json`).catch(() => null);
if (status && !status.ok) warnings.push(`last ORCID sync failed (${status.error}); the snapshot from ${snap.meta.fetchedAt} is in use`);

console.log(`works ${works.length}; curated ${Object.keys(cur.items ?? {}).length}; manual OA ${Object.keys(man.items ?? {}).length}; Unpaywall entries ${Object.keys(up.items ?? {}).length}; notes ${notes.length}; talks ${talks.length}`);
warnings.forEach((w) => console.log('warning:', w));
errors.forEach((e) => console.error('ERROR:', e));
await jobSummary([
  '## Data check',
  errors.length ? `**Failed with ${errors.length} error(s):**` : `OK (${works.length} works, ${noTheme.length} without topic).`,
  ...errors.map((e) => `- ${e}`),
  ...talkReport.warnings.map((w) => `- To do: ${w}`)
].join('\n'));
process.exitCode = errors.length ? 1 : 0;
