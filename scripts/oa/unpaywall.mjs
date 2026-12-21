#!/usr/bin/env node
/**
 * Open-access discovery via the Unpaywall REST API v2, keyed by the work's OWN DOI (data/orcid/works.json).
 *
 *   UNPAYWALL_EMAIL=name@example.org node scripts/oa/unpaywall.mjs [--refresh] [--max-age=30] [--only=<work id>] [--dry-run]
 *
 * Unpaywall requires a contact e-mail address with every request. It is read from the environment only and is
 * never written to the snapshot or to the repository.
 *
 * Output: data/oa/unpaywall.json (separate from the ORCID snapshot). Per work: status 'ok' | 'not-found' | 'error',
 * is_oa, oa_status, best location and all locations (landing page, PDF URL, licence, version, host).
 * Only links are stored. PDFs hosted elsewhere are never downloaded or mirrored.
 *
 * Semantics: 'ok' + is_oa=false means "Unpaywall knows the DOI and found no open copy" – it is NOT proof of closed
 * access. 'not-found' (typical for DataCite DOIs such as Zenodo) and 'error' mean "unknown". A previous good
 * result is never replaced by an error.
 */
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKS = `${root}/data/orcid/works.json`;
const OUT = `${root}/data/oa/unpaywall.json`;
const EMAIL = process.env.UNPAYWALL_EMAIL || '';
const API = (process.env.UNPAYWALL_API_BASE || 'https://api.unpaywall.org/v2').replace(/\/$/, '');
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const flag = (n) => process.argv.includes(`--${n}`);
const MAX_AGE_DAYS = Number(arg('max-age') ?? 30);
const only = arg('only');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!EMAIL || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(EMAIL)) {
  console.error('UNPAYWALL_EMAIL is not set (or not an e-mail address). Unpaywall requires a contact address; set it in the environment, it is not stored.');
  process.exit(2);
}

const works = JSON.parse(await readFile(WORKS, 'utf8')).works;
const prev = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : { meta: {}, items: {} };
const items = { ...prev.items };

const loc = (l) => l && ({
  landingPage: l.url_for_landing_page ?? null,
  pdf: l.url_for_pdf ?? null,
  url: l.url ?? null,
  license: l.license ?? null,
  version: l.version ?? null,
  hostType: l.host_type ?? null,
  host: l.repository_institution ?? null,
  evidence: l.evidence ?? null,
  updated: l.updated ?? null
});

async function lookup(doi) {
  const url = `${API}/${encodeURIComponent(doi).replace(/%2F/gi, '/')}?email=${encodeURIComponent(EMAIL)}`;
  let last;
  for (let n = 1; n <= 4; n++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'hispanistica-oa-sync/1.0' }, signal: AbortSignal.timeout(30000) });
      if (res.status === 404) return { status: 'not-found', http: 404 };
      if (res.ok) {
        const j = await res.json();
        return {
          status: 'ok', http: 200,
          is_oa: Boolean(j.is_oa), oa_status: j.oa_status ?? null, journal_is_oa: j.journal_is_oa ?? null,
          best: loc(j.best_oa_location) ?? null,
          locations: (j.oa_locations ?? []).map(loc)
        };
      }
      last = `HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) return { status: 'error', http: res.status, error: last };
      await sleep(Number(res.headers.get('retry-after') || 0) * 1000 || 1500 * 3 ** (n - 1));
    } catch (e) { last = String(e.message || e); await sleep(1500 * 3 ** (n - 1)); }
  }
  return { status: 'error', http: null, error: last };
}

const now = new Date();
const fresh = (it) => it && it.status !== 'error' && (now - new Date(it.checkedAt)) < MAX_AGE_DAYS * 864e5;
let done = 0, kept = 0, errors = 0;
for (const w of works) {
  if (!w.doi || (only && only !== w.id)) continue;
  if (!flag('refresh') && fresh(items[w.id]) && items[w.id].doi === w.doi) { kept++; continue; }
  const r = await lookup(w.doi);
  const entry = { doi: w.doi, checkedAt: now.toISOString(), ...r };
  if (r.status === 'error') {
    errors++;
    // keep a previous good result; only note the failed attempt
    items[w.id] = items[w.id]?.status && items[w.id].status !== 'error' ? { ...items[w.id], lastError: { at: entry.checkedAt, error: r.error } } : entry;
  } else items[w.id] = entry;
  done++;
  await sleep(150);
}
// drop entries for works that no longer exist
for (const id of Object.keys(items)) if (!works.some((w) => w.id === id)) delete items[id];

const stats = { ok_open: 0, ok_no_open_copy: 0, not_found: 0, error: 0, no_doi: works.filter((w) => !w.doi).length };
for (const w of works) { const it = items[w.id]; if (!w.doi) continue; if (!it || it.status === 'error') stats.error++; else if (it.status === 'not-found') stats.not_found++; else if (it.is_oa) stats.ok_open++; else stats.ok_no_open_copy++; }
console.log(`Unpaywall: looked up ${done}, reused ${kept}, failed ${errors}`, JSON.stringify(stats));
if (!flag('dry-run')) {
  await mkdir(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  await writeFile(tmp, JSON.stringify({ meta: { api: 'Unpaywall v2', fetchedAt: done ? now.toISOString() : prev.meta.fetchedAt ?? now.toISOString(), stats }, items }, null, 1) + '\n', 'utf8');
  await rename(tmp, OUT);
}
if (errors && !Object.keys(items).length) process.exitCode = 1;
