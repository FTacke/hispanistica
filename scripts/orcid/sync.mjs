#!/usr/bin/env node
/**
 * ORCID Public API v3.0 -> local snapshot.
 *
 *   node scripts/orcid/sync.mjs                 anonymous read access (default)
 *   ORCID_API_TOKEN=... node scripts/orcid/sync.mjs   optional public-API access token (Bearer)
 *   node scripts/orcid/sync.mjs --from-raw      re-normalise the stored raw responses, no network (keeps the sync date)
 *   node scripts/orcid/sync.mjs --dry-run       fetch and report, write nothing
 *   node scripts/orcid/sync.mjs --force         accept a result in which works have disappeared
 *
 * Contract (details: docs/orcid-sync.md):
 *  - the snapshot (data/orcid/works.json) is only ever replaced by a COMPLETE, validated result. Otherwise the last
 *    valid snapshot stays, the failure is recorded in data/orcid/sync-status.json and the exit code is 1;
 *  - works keep their id, so editorial data are never orphaned silently;
 *  - files are only rewritten if works changed, or if the stored sync date is about four weeks old.
 * Read-only: only GET requests are issued; nothing is ever written to the ORCID record.
 *
 * Environment for tests: SITE_ROOT, ORCID_DATA_DIR, ORCID_API_BASE, ORCID_RETRY_MS, ORCID_TIMEOUT_MS.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pickPreferred, normalizeWork, finalize } from './model.mjs';
import { carryOverIds, diffWorks } from './identity.mjs';
import { readSite } from './site-refs.mjs';
import { ROOT, readJson, writeJsonAtomic, jobSummary, olderThan, HEARTBEAT_DAYS } from './io.mjs';

const DIR = resolve(ROOT, process.env.ORCID_DATA_DIR || 'data/orcid');
const P = { snapshot: `${DIR}/works.json`, status: `${DIR}/sync-status.json`, rawList: `${DIR}/raw/works-list.json`, rawBulk: `${DIR}/raw/works-bulk.json` };
const ORCID = process.env.ORCID_ID || '0000-0002-6716-7839';
const BASE = (process.env.ORCID_API_BASE || 'https://pub.orcid.org/v3.0').replace(/\/$/, '');
const TOKEN = process.env.ORCID_API_TOKEN || '';
const RETRY_MS = Number(process.env.ORCID_RETRY_MS ?? 1000);
const TIMEOUT_MS = Number(process.env.ORCID_TIMEOUT_MS ?? 30000);
const args = new Set(process.argv.slice(2));
const FROM_RAW = args.has('--from-raw'), DRY = args.has('--dry-run'), FORCE = args.has('--force');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(path, attempts = 4) {
  const headers = { Accept: 'application/json', 'User-Agent': 'hispanistica-orcid-sync/1.0' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const short = path.length > 60 ? `${path.slice(0, 60)}…` : path;
  let last;
  for (let n = 1; n <= attempts; n++) {
    let wait = RETRY_MS * 3 ** (n - 1);
    try {
      const res = await fetch(`${BASE}/${ORCID}${path}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) {
        try { return await res.json(); } catch { throw new Error(`invalid or truncated JSON for ${short}`); }
      }
      await res.body?.cancel();
      last = new Error(`HTTP ${res.status} for ${short}`);
      if (res.status !== 429 && res.status < 500) throw Object.assign(last, { fatal: true });
      const retryAfter = Number(res.headers.get('retry-after'));
      if (retryAfter > 0) wait = Math.min(retryAfter, 60) * RETRY_MS;
    } catch (e) {
      if (e.fatal) throw new Error(`ORCID request failed: ${e.message}`);
      last = new Error(e.cause?.code ? `${e.message} (${e.cause.code})` : e.message);
    }
    if (n < attempts) await sleep(wait);
  }
  throw new Error(`ORCID request failed after ${attempts} attempts: ${last?.message}`);
}

/** Check the /works listing and return all put codes. */
function putCodes(list) {
  if (!Array.isArray(list?.group)) throw new Error('Unexpected ORCID response: no "group" array in /works');
  return list.group.flatMap((g, i) => {
    const summaries = g?.['work-summary'];
    if (!Array.isArray(summaries) || !summaries.length || summaries.some((s) => !Number.isFinite(s?.['put-code'])))
      throw new Error(`Unexpected ORCID response: work group ${i + 1} has no usable work summary`);
    return summaries.map((s) => s['put-code']);
  });
}

async function loadRemote() {
  const list = await getJson('/works');
  const codes = putCodes(list);
  const bulk = [];
  for (let i = 0; i < codes.length; i += 100) {
    const part = await getJson(`/works/${codes.slice(i, i + 100).join(',')}`);
    if (!Array.isArray(part?.bulk)) throw new Error('Unexpected ORCID response: no "bulk" array');
    bulk.push(...part.bulk);
  }
  return { list, bulk: { bulk } };
}

/** What a remark of the normalisation means for the maintainer; the others speak for themselves. */
const EXPLAINED = {
  'date-conflict': 'contradicting publication dates; the ORCID date is used',
  'title-differs': 'the title field and the BibTeX citation differ; the site shows the BibTeX title, so correct both in ORCID',
  'container-differs': 'the journal field and the BibTeX citation differ; the site shows the BibTeX one, so correct both in ORCID'
};
/** Remarks of the normalisation as warnings, by the final ids of the works. */
const remarks = (works) => works.flatMap((w) => w.issues
  // an article registered elsewhere for a book review is the normal case, not a finding
  .filter((i) => i !== 'other-version-differs-in-type')
  .map((i) => {
    const [, kind, detail] = /^([a-z-]+):?([\s\S]*)$/.exec(i);
    return `${w.id}: ${EXPLAINED[kind] ?? kind.replace(/-/g, ' ')}${detail ? ` (${detail})` : ''}`;
  }));

/** Normalise the preferred version of every work group. Throws if any of them is not available. */
function build(list, bulkDoc) {
  putCodes(list);
  if (!Array.isArray(bulkDoc?.bulk)) throw new Error('Unexpected ORCID response: no "bulk" array');
  const full = new Map();
  const itemErrors = [];
  for (const b of bulkDoc.bulk) {
    if (b?.work) full.set(b.work['put-code'], b.work);
    else itemErrors.push(String(b?.error?.['developer-message'] ?? JSON.stringify(b?.error ?? b)).slice(0, 160));
  }
  const records = list.group.map((g) => {
    const { preferred, others } = pickPreferred(g['work-summary']);
    const code = preferred['put-code'];
    const rec = full.get(code);
    if (!rec) throw new Error(`Incomplete ORCID response: preferred work ${code} is missing from the bulk response${itemErrors.length ? ` (item errors: ${itemErrors.join('; ')})` : ''}`);
    if (typeof rec.type !== 'string' || !rec.type) throw new Error(`Malformed ORCID record: work ${code} has no type`);
    const groupIds = (g['external-ids']?.['external-id'] ?? []).map((e) => `${e['external-id-type']}:${e['external-id-value']}`).sort();
    return normalizeWork({ full: rec, summary: preferred, others, groupIds });
  });
  const warnings = itemErrors.map((m) => `ORCID returned an error for a non-preferred version: ${m}`);
  return { records, warnings, lastModified: list['last-modified-date']?.value ?? null };
}

/** Every place that refers to a work by id: losing such a work would orphan editorial content. */
async function references() {
  const refs = new Map();
  const add = (id, where) => refs.set(id, [...(refs.get(id) ?? []), where]);
  const curation = await readJson(`${ROOT}/data/editorial/curation.json`, { items: {} });
  const manual = await readJson(`${ROOT}/data/editorial/oa-manual.json`, { items: {} });
  const reviews = await readJson(`${ROOT}/data/editorial/book-reviews.json`, { items: {} });
  Object.keys(curation.items ?? {}).forEach((id) => add(id, 'curation.json'));
  Object.keys(manual.items ?? {}).forEach((id) => add(id, 'oa-manual.json'));
  Object.keys(reviews.items ?? {}).forEach((id) => add(id, 'book-reviews.json'));
  if (existsSync(`${ROOT}/src/data/site.ts`)) (await readSite(ROOT)).workIds.forEach((id) => add(id, 'src/data/site.ts'));
  return { refs, curation: curation.items ?? {} };
}

const line = (w) => `${w.year ?? '?'} · ${(w.title || '(no title)').slice(0, 90)} \`${w.id}\``;
const bullets = (title, items, max = 25) =>
  items.length ? [`\n**${title} (${items.length})**`, ...items.slice(0, max).map((x) => `- ${x}`), ...(items.length > max ? [`- … and ${items.length - max} more`] : [])] : [];

async function main() {
  const startedAt = new Date().toISOString();
  let prevSnap = null, prevStatus = null;
  try {
    prevStatus = await readJson(P.status).catch(() => null);
    prevSnap = await readJson(P.snapshot);
    const prevWorks = prevSnap?.works ?? [];
    let list, bulk;
    if (FROM_RAW) {
      list = await readJson(P.rawList); bulk = await readJson(P.rawBulk);
      if (!list || !bulk) throw new Error('--from-raw: no stored raw responses found');
    } else {
      ({ list, bulk } = await loadRemote());
    }
    const { records, warnings, lastModified } = build(list, bulk);
    const { refs, curation } = await references();

    const carried = carryOverIds(prevWorks, records);
    // Incomplete records: a known work that lost its title or year means a bad response or record; a new one waits.
    const held = [];
    const usable = carried.records.filter((r) => {
      if (r.title && r.year) return true;
      const before = carried.matched.get(r);
      const missing = [!r.title && 'title', !r.year && 'publication year'].filter(Boolean).join(' and ');
      if (before && ((!r.title && before.title) || (!r.year && before.year)))
        throw new Error(`Validation failed: work "${before.title}" (${before.id}) has no ${missing} any more; check the ORCID record`);
      if (before) return true;
      held.push(`${r.title || `put code ${r.orcid.putCode}`}: no ${missing} in the ORCID record; not listed until added`);
      return false;
    });
    const { records: works, report } = finalize(usable);
    if (!works.length) throw new Error('Validation failed: zero works');
    if (prevSnap && prevSnap.meta.orcid !== ORCID && !FORCE) throw new Error(`Validation failed: snapshot belongs to ORCID ${prevSnap.meta.orcid}, not ${ORCID} (use --force if intended)`);

    const d = diffWorks(prevWorks, works);
    const prevById = new Map(prevWorks.map((w) => [w.id, w]));
    const protectedGone = d.removed.filter((id) => refs.has(id));
    if (protectedGone.length && !FORCE) {
      throw new Error(
        `Validation failed: ${protectedGone.length} work(s) with editorial data are missing from the ORCID result: ` +
        protectedGone.map((id) => `"${prevById.get(id).title}" (${id}, used in ${refs.get(id).join(' + ')})`).join('; ') +
        '. If they were removed on purpose, delete those references or run with --force.'
      );
    }
    const allowed = Math.max(3, Math.floor(prevWorks.length * 0.05));
    if (d.removed.length > allowed && !FORCE) {
      throw new Error(`Validation failed: ${d.removed.length} previously listed works are missing (${works.length} vs ${prevWorks.length} in the last snapshot; at most ${allowed} are accepted automatically). Use --force if intended.`);
    }

    const changed = !prevSnap || d.added.length + d.removed.length + d.changed.length > 0 || prevSnap.meta.orcid !== ORCID;
    const heartbeat = !changed && !FROM_RAW && olderThan(prevSnap.meta.fetchedAt, HEARTBEAT_DAYS);
    const write = changed || heartbeat;
    const counts = Object.fromEntries([...new Set(works.map((w) => w.type))].sort().map((t) => [t, works.filter((w) => w.type === t).length]));

    const snapshot = {
      meta: {
        orcid: ORCID,
        api: `ORCID Public API v3.0 (${TOKEN ? 'token' : 'anonymous'})`,
        source: FROM_RAW ? 'stored raw responses' : 'live',
        // the date of the data: re-normalising stored responses does not make them newer
        fetchedAt: FROM_RAW && prevSnap ? prevSnap.meta.fetchedAt : startedAt,
        orcidLastModified: lastModified,
        groups: list.group.length,
        works: works.length,
        counts
      },
      works
    };

    if (!DRY && write) {
      if (!FROM_RAW) { await writeJsonAtomic(P.rawList, list); await writeJsonAtomic(P.rawBulk, bulk); }
      await writeJsonAtomic(P.snapshot, snapshot);
    }

    const byId = new Map(works.map((w) => [w.id, w]));
    warnings.push(...remarks(works));
    const withoutTopic = works.filter((w) => !curation[w.id]?.themes?.length);
    const doiUses = new Map();
    works.filter((w) => w.doi).forEach((w) => doiUses.set(w.doi, [...(doiUses.get(w.doi) ?? []), w.id]));
    for (const [doi, ids] of doiUses) if (ids.length > 1) warnings.push(`several works carry the DOI ${doi}: ${ids.join(', ')}`);
    report.duplicateIds.forEach((x) => warnings.push(`duplicate id ${x.id}: put code ${x.dropped} ("${x.title}") is NOT listed, put code ${x.kept} is`));
    report.nearDuplicates.forEach((x) => warnings.push(`possible duplicate (same title and year): ${x.ids.join(', ')}`));
    const orphaned = protectedGone.map((id) => `\`${id}\` is still referenced in ${refs.get(id).join(' + ')}: remove it there, or the release checks fail`);

    const status = {
      ok: true,
      lastAttemptAt: startedAt,
      lastSuccessfulSyncAt: FROM_RAW ? prevStatus?.lastSuccessfulSyncAt ?? prevSnap?.meta.fetchedAt ?? null : startedAt,
      mode: FROM_RAW ? 'from-raw' : TOKEN ? 'token' : 'anonymous',
      snapshotChanged: changed,
      snapshotWritten: write && !DRY,
      works: works.length,
      counts,
      diff: d,
      keptIds: carried.kept,
      heldBack: held,
      withoutTopic: withoutTopic.map((w) => w.id),
      duplicates: report,
      warnings
    };
    if (!DRY) await writeJsonAtomic(P.status, status);

    const verdict = DRY
      ? `dry run, nothing written (a real run would ${write ? 'write the snapshot' : 'leave the files unchanged'})`
      : changed ? 'snapshot written'
      : heartbeat ? 'no changes; sync date renewed (about four weeks old)'
      : `no changes; files left as they are (dated ${prevSnap.meta.fetchedAt.slice(0, 10)})`;
    const text = [
      '## ORCID synchronisation',
      `OK: ${list.group.length} work groups, ${works.length} works; +${d.added.length} added, -${d.removed.length} removed, ~${d.changed.length} changed. ${verdict}.`,
      ...bullets('Added', d.added.map((id) => line(byId.get(id)))),
      ...bullets('Removed', d.removed.map((id) => line(prevById.get(id)))),
      ...bullets('Changed', d.changed.map((id) => line(byId.get(id)))),
      ...bullets('Id kept so that editorial data stay attached', carried.kept.map((k) => `\`${k.id}\` (would now be \`${k.computed}\`; changed: ${k.changed.join(', ') || 'preferred version'}; matched by ${k.matchedBy})`)),
      ...bullets('Editorial data without a work', orphaned),
      ...bullets('Held back', held),
      ...bullets('Works without a topic (add them in data/editorial/curation.json)', withoutTopic.map(line)),
      ...bullets('Warnings', warnings)
    ].join('\n');
    console.log(text);
    await jobSummary(text);
  } catch (e) {
    const error = String(e.message || e);
    const status = {
      ok: false,
      lastAttemptAt: startedAt,
      lastSuccessfulSyncAt: prevStatus?.lastSuccessfulSyncAt ?? prevSnap?.meta?.fetchedAt ?? null,
      error,
      snapshotKept: Boolean(prevSnap),
      keptSnapshotWorks: prevSnap?.works?.length ?? 0
    };
    if (!DRY) await writeJsonAtomic(P.status, status).catch(() => {});
    console.error(`SYNC FAILED: ${error}`);
    console.error(prevSnap ? `Last valid snapshot kept (${prevSnap.works.length} works, fetched ${prevSnap.meta.fetchedAt}).` : 'No previous snapshot available.');
    await jobSummary(['## ORCID synchronisation', `**Failed:** ${error}`, '', prevSnap ? `The last valid snapshot is kept (${prevSnap.works.length} works, dated ${String(prevSnap.meta.fetchedAt).slice(0, 10)}).` : 'No previous snapshot available.'].join('\n'));
    process.exitCode = 1;
  }
}
await main();
