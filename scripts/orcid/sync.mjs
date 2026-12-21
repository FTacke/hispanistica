#!/usr/bin/env node
/**
 * ORCID Public API v3.0 -> local snapshot.
 *
 *   node scripts/orcid/sync.mjs                 anonymous read access (default)
 *   ORCID_API_TOKEN=... node scripts/orcid/sync.mjs   optional public-API access token (Bearer)
 *   node scripts/orcid/sync.mjs --from-raw      re-normalise the stored raw responses, no network
 *   node scripts/orcid/sync.mjs --dry-run       fetch and report, write nothing
 *   node scripts/orcid/sync.mjs --force         accept a snapshot that is much smaller than the previous one
 *
 * Contract: the snapshot (data/orcid/works.json) is only ever replaced by a COMPLETE, validated result.
 * Any failure (network, HTTP error, malformed or suspiciously small response) leaves the last valid snapshot in
 * place, records the failure in data/orcid/sync-status.json and exits with code 1.
 * Read-only: only GET requests are issued; nothing is ever written to the ORCID record.
 */
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickPreferred, normalizeWork, finalize } from './model.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = resolve(root, process.env.ORCID_DATA_DIR || 'data/orcid');
const P = { snapshot: `${DIR}/works.json`, status: `${DIR}/sync-status.json`, rawList: `${DIR}/raw/works-list.json`, rawBulk: `${DIR}/raw/works-bulk.json` };
const ORCID = process.env.ORCID_ID || '0000-0002-6716-7839';
const BASE = (process.env.ORCID_API_BASE || 'https://pub.orcid.org/v3.0').replace(/\/$/, '');
const TOKEN = process.env.ORCID_API_TOKEN || '';
const args = new Set(process.argv.slice(2));
const FROM_RAW = args.has('--from-raw'), DRY = args.has('--dry-run'), FORCE = args.has('--force');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = async (p) => (existsSync(p) ? JSON.parse(await readFile(p, 'utf8')) : null);
async function writeJsonAtomic(p, data) {
  await mkdir(dirname(p), { recursive: true });
  const tmp = `${p}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 1) + '\n', 'utf8');
  await rename(tmp, p);
}

async function getJson(path, attempts = 4) {
  const headers = { Accept: 'application/json', 'User-Agent': 'hispanistica-orcid-sync/1.0' };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  let last;
  for (let n = 1; n <= attempts; n++) {
    try {
      const res = await fetch(`${BASE}/${ORCID}${path}`, { headers, signal: AbortSignal.timeout(30000) });
      if (res.ok) return await res.json();
      last = new Error(`HTTP ${res.status} for ${path.slice(0, 60)}`);
      if (res.status !== 429 && res.status < 500) throw Object.assign(last, { fatal: true });
      const ra = Number(res.headers.get('retry-after'));
      await sleep((ra ? ra * 1000 : 1000 * 3 ** (n - 1)));
    } catch (e) {
      if (e.fatal) throw e;
      last = e;
      await sleep(1000 * 3 ** (n - 1));
    }
  }
  throw new Error(`ORCID request failed after ${attempts} attempts: ${last?.message}`);
}

async function loadRemote() {
  const list = await getJson('/works');
  if (!Array.isArray(list?.group)) throw new Error('Unexpected ORCID response: no "group" array in /works');
  const codes = list.group.flatMap((g) => g['work-summary'].map((w) => w['put-code']));
  const bulk = [];
  for (let i = 0; i < codes.length; i += 100) {
    const part = await getJson(`/works/${codes.slice(i, i + 100).join(',')}`);
    if (!Array.isArray(part?.bulk)) throw new Error('Unexpected ORCID response: no "bulk" array');
    bulk.push(...part.bulk);
  }
  return { list, bulk: { bulk } };
}

function build(list, bulkDoc) {
  const full = new Map();
  const warnings = [];
  for (const b of bulkDoc.bulk) {
    if (b.work) full.set(b.work['put-code'], b.work);
    else warnings.push(`bulk item without work: ${JSON.stringify(b.error ?? b).slice(0, 120)}`);
  }
  const records = [];
  for (const g of list.group) {
    const { preferred, others } = pickPreferred(g['work-summary']);
    const rec = full.get(preferred['put-code']);
    if (!rec) throw new Error(`Preferred work ${preferred['put-code']} missing from bulk response`);
    const groupIds = (g['external-ids']?.['external-id'] ?? []).map((e) => `${e['external-id-type']}:${e['external-id-value']}`);
    records.push(normalizeWork({ full: rec, summary: preferred, others, groupIds }));
  }
  const { records: works, report } = finalize(records);
  return { works, report, warnings, lastModified: list['last-modified-date']?.value ?? null };
}

const sig = (w) => JSON.stringify(w);
function diff(prev, next) {
  const a = new Map((prev ?? []).map((w) => [w.id, w])), b = new Map(next.map((w) => [w.id, w]));
  return {
    added: [...b.keys()].filter((k) => !a.has(k)),
    removed: [...a.keys()].filter((k) => !b.has(k)),
    changed: [...b.keys()].filter((k) => a.has(k) && sig(a.get(k)) !== sig(b.get(k)))
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const prevSnap = await readJson(P.snapshot);
  const prevStatus = await readJson(P.status);
  try {
    let list, bulk;
    if (FROM_RAW) {
      list = await readJson(P.rawList); bulk = await readJson(P.rawBulk);
      if (!list || !bulk) throw new Error('--from-raw: no stored raw responses found');
    } else {
      ({ list, bulk } = await loadRemote());
    }
    const { works, report, warnings, lastModified } = build(list, bulk);

    if (!works.length) throw new Error('Validation failed: zero works');
    if (works.some((w) => !w.title || !w.year)) warnings.push('works without title or year: ' + works.filter((w) => !w.title || !w.year).map((w) => w.id).join(', '));
    if (prevSnap && works.length < prevSnap.works.length * 0.7 && !FORCE) {
      throw new Error(`Validation failed: ${works.length} works vs ${prevSnap.works.length} in the last snapshot (use --force if intended)`);
    }

    const d = diff(prevSnap?.works, works);
    const changed = d.added.length + d.removed.length + d.changed.length > 0 || !prevSnap;
    const counts = Object.fromEntries([...new Set(works.map((w) => w.type))].sort().map((t) => [t, works.filter((w) => w.type === t).length]));
    const issueCounts = {};
    works.forEach((w) => w.issues.forEach((i) => { const k = i.split(':')[0]; issueCounts[k] = (issueCounts[k] || 0) + 1; }));

    const snapshot = {
      meta: {
        orcid: ORCID,
        api: `ORCID Public API v3.0 (${TOKEN ? 'token' : 'anonymous'})`,
        source: FROM_RAW ? 'stored raw responses' : 'live',
        fetchedAt: changed || !prevSnap ? startedAt : prevSnap.meta.fetchedAt,
        orcidLastModified: lastModified,
        groups: list.group.length,
        works: works.length,
        counts
      },
      works
    };

    if (!DRY) {
      if (!FROM_RAW) { await writeJsonAtomic(P.rawList, list); await writeJsonAtomic(P.rawBulk, bulk); }
      if (changed) await writeJsonAtomic(P.snapshot, snapshot);
    }
    const status = {
      ok: true,
      lastAttemptAt: startedAt,
      lastSuccessfulSyncAt: startedAt,
      mode: FROM_RAW ? 'from-raw' : TOKEN ? 'token' : 'anonymous',
      snapshotChanged: changed,
      works: works.length,
      counts,
      diff: { added: d.added, removed: d.removed, changed: d.changed },
      issueCounts,
      duplicates: report,
      warnings
    };
    if (!DRY) await writeJsonAtomic(P.status, status);
    console.log(`ORCID ${ORCID}: ${list.group.length} groups -> ${works.length} works ${DRY ? '(dry run)' : changed ? '(snapshot written)' : '(unchanged)'}`);
    console.log('types:', JSON.stringify(counts));
    if (prevSnap) console.log(`diff: +${d.added.length} -${d.removed.length} ~${d.changed.length}`);
    if (Object.keys(issueCounts).length) console.log('issues:', JSON.stringify(issueCounts));
    if (report.duplicateIds.length || report.nearDuplicates.length) console.log('duplicates:', JSON.stringify(report));
    warnings.forEach((w) => console.warn('warning:', w));
  } catch (e) {
    const status = {
      ok: false,
      lastAttemptAt: startedAt,
      lastSuccessfulSyncAt: prevStatus?.lastSuccessfulSyncAt ?? prevSnap?.meta?.fetchedAt ?? null,
      error: String(e.message || e),
      snapshotKept: Boolean(prevSnap),
      keptSnapshotWorks: prevSnap?.works?.length ?? 0
    };
    if (!DRY) await writeJsonAtomic(P.status, status).catch(() => {});
    console.error(`SYNC FAILED: ${status.error}`);
    console.error(prevSnap ? `Last valid snapshot kept (${prevSnap.works.length} works, fetched ${prevSnap.meta.fetchedAt}).` : 'No previous snapshot exists.');
    process.exitCode = 1;
  }
}
main();
