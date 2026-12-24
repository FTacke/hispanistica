#!/usr/bin/env node
/**
 * Open-access discovery via the Unpaywall REST API v2, keyed by the work's OWN DOI (data/orcid/works.json).
 *
 *   UNPAYWALL_EMAIL=name@example.org node scripts/oa/unpaywall.mjs [--refresh] [--max-age=30] [--only=<work id>] [--dry-run]
 *
 * Unpaywall requires a contact e-mail address with every request. It is read from the environment only and is
 * never written to the snapshot, to the output or to the repository. Without it the script does nothing (exit 0).
 *
 * Output: data/oa/unpaywall.json (separate from the ORCID snapshot). Per work: status 'ok' | 'not-found',
 * is_oa, oa_status, best location and all locations (landing page, PDF URL, licence, version, host).
 * Only links are stored. PDFs hosted elsewhere are never downloaded or mirrored.
 *
 * Semantics: 'ok' + is_oa=false means "Unpaywall knows the DOI and found no open copy" – it is NOT proof of closed
 * access. 'not-found' (typical for DataCite DOIs such as Zenodo) and a missing entry mean "unknown".
 *
 * Robustness: a failed, malformed or newly "not found" answer never replaces a good result for the same DOI, and an
 * Unpaywall outage never fails the run (exit 0 with a notice), so it cannot hold back the ORCID update. The file is
 * only rewritten if results changed, or if its date is about four weeks old.
 *
 * Environment for tests: SITE_ROOT, UNPAYWALL_API_BASE, UNPAYWALL_RETRY_MS, UNPAYWALL_TIMEOUT_MS.
 */
import { readJson, writeJsonAtomic, jobSummary, olderThan, ROOT, HEARTBEAT_DAYS } from '../orcid/io.mjs';
import { canonical } from '../orcid/identity.mjs';

const WORKS = `${ROOT}/data/orcid/works.json`;
const OUT = `${ROOT}/data/oa/unpaywall.json`;
const EMAIL = process.env.UNPAYWALL_EMAIL || '';
const API = (process.env.UNPAYWALL_API_BASE || 'https://api.unpaywall.org/v2').replace(/\/$/, '');
const RETRY_MS = Number(process.env.UNPAYWALL_RETRY_MS ?? 1500);
const TIMEOUT_MS = Number(process.env.UNPAYWALL_TIMEOUT_MS ?? 30000);
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const flag = (n) => process.argv.includes(`--${n}`);
const MAX_AGE_DAYS = Number(arg('max-age') ?? 30);
/** a DOI Unpaywall does not know yet is often one just published: it is asked again at every weekly run */
const NOT_FOUND_AGE_DAYS = 1;
/** after this many failed works in a row the service is considered unavailable */
const GIVE_UP_AFTER = 3;
const only = arg('only');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (s) => (EMAIL ? String(s).split(EMAIL).join('***').split(encodeURIComponent(EMAIL)).join('***') : String(s));

async function notice(message) {
  console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'notice: '}${message}`);
  await jobSummary(`## Open access (Unpaywall)\n${message}`);
}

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

/** An entry without the fields that change on their own (query time, Unpaywall's record timestamps, ordering). */
function substance({ checkedAt, lastError, best, locations, ...rest }) {
  const strip = (l) => { if (!l) return l; const { updated, evidence, ...x } = l; return x; };
  return canonical({ ...rest, best: strip(best), locations: (locations ?? []).map(strip).map(canonical).sort() });
}

async function lookup(doi) {
  const url = `${API}/${encodeURIComponent(doi).replace(/%2F/gi, '/')}?email=${encodeURIComponent(EMAIL)}`;
  let last;
  for (let n = 1; n <= 4; n++) {
    let wait = RETRY_MS * 3 ** (n - 1);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'hispanistica-oa-sync/1.0' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status === 404) { await res.body?.cancel(); return { status: 'not-found', http: 404 }; }
      if (res.ok) {
        const j = await res.json();
        if (typeof j?.is_oa !== 'boolean' || (j.doi && String(j.doi).toLowerCase() !== doi.toLowerCase()) || (j.oa_locations != null && !Array.isArray(j.oa_locations)))
          return { status: 'error', error: 'unexpected response format' };
        return {
          status: 'ok', http: 200,
          is_oa: j.is_oa, oa_status: j.oa_status ?? null, journal_is_oa: j.journal_is_oa ?? null,
          best: loc(j.best_oa_location) ?? null,
          locations: (j.oa_locations ?? []).map(loc)
        };
      }
      await res.body?.cancel();
      last = `HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) return { status: 'error', error: last };
      const retryAfter = Number(res.headers.get('retry-after'));
      if (retryAfter > 0) wait = Math.min(retryAfter, 60) * RETRY_MS;
    } catch (e) { last = redact(e.cause?.code ? `${e.message} (${e.cause.code})` : e.message); }
    if (n < 4) await sleep(wait);
  }
  return { status: 'error', error: last };
}

async function main() {
  if (!EMAIL) return notice('UNPAYWALL_EMAIL is not set: open-access lookup skipped, stored results stay in use.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(EMAIL)) return notice('UNPAYWALL_EMAIL is not an e-mail address: open-access lookup skipped, stored results stay in use.');

  const works = (await readJson(WORKS))?.works;
  if (!Array.isArray(works) || !works.length) throw new Error(`no works in ${WORKS}`);
  const prev = (await readJson(OUT)) ?? { meta: {}, items: {} };
  const items = {};
  const now = new Date();
  let succeeded = 0, reused = 0, failed = 0, skipped = 0, inARow = 0, lastError = '';
  const changes = [];

  for (const w of works) {
    if (!w.doi) continue;
    // a result for another DOI says nothing about this work
    const old = prev.items[w.id]?.doi === w.doi ? prev.items[w.id] : null;
    const good = old && old.status !== 'error' ? old : null;
    const keep = () => { if (good) items[w.id] = good; };
    if (only && only !== w.id) { keep(); continue; }
    const maxAge = good?.status === 'not-found' ? Math.min(NOT_FOUND_AGE_DAYS, MAX_AGE_DAYS) : MAX_AGE_DAYS;
    if (!flag('refresh') && good && !olderThan(good.checkedAt, maxAge)) { keep(); reused++; continue; }
    if (inARow >= GIVE_UP_AFTER) { keep(); skipped++; continue; }
    const r = await lookup(w.doi);
    if (r.status === 'error') {
      failed++; inARow++; lastError = r.error;
      keep();
    } else {
      succeeded++; inARow = 0;
      if (r.status === 'not-found' && good?.status === 'ok') {
        keep();
        changes.push(`\`${w.id}\`: Unpaywall now answers "not found"; the previous result is kept`);
      } else {
        items[w.id] = { doi: w.doi, checkedAt: now.toISOString(), ...r };
        if (Boolean(good?.is_oa) !== Boolean(r.is_oa)) changes.push(`\`${w.id}\`: ${r.is_oa ? `open access (${r.oa_status})` : 'no open copy any more according to Unpaywall'}`);
      }
    }
    await sleep(Math.min(150, RETRY_MS));
  }

  const stats = { ok_open: 0, ok_no_open_copy: 0, not_found: 0, unknown: 0, no_doi: works.filter((w) => !w.doi).length };
  for (const w of works) {
    if (!w.doi) continue;
    const it = items[w.id];
    if (!it) stats.unknown++; else if (it.status === 'not-found') stats.not_found++; else if (it.is_oa) stats.ok_open++; else stats.ok_no_open_copy++;
  }

  const changed = Object.keys(prev.items).length !== Object.keys(items).length
    || Object.entries(items).some(([id, it]) => !prev.items[id] || substance(prev.items[id]) !== substance(it));
  const heartbeat = !changed && succeeded > 0 && olderThan(prev.meta?.fetchedAt, HEARTBEAT_DAYS);
  const write = !flag('dry-run') && (changed || heartbeat);
  if (write) {
    const fetchedAt = succeeded ? now.toISOString() : prev.meta?.fetchedAt ?? now.toISOString();
    await writeJsonAtomic(OUT, { meta: { api: 'Unpaywall v2', fetchedAt, stats }, items });
  }

  const head = `looked up ${succeeded}, reused ${reused}, failed ${failed}${skipped ? `, not attempted ${skipped}` : ''}; ${write ? 'results written' : 'file left unchanged'}. ${JSON.stringify(stats)}`;
  const text = ['## Open access (Unpaywall)', head, ...changes.map((c) => `- ${c}`)].join('\n');
  console.log(text);
  await jobSummary(text);
  if (failed) await notice(`${failed} Unpaywall lookup(s) failed (last error: ${redact(lastError)}); stored results are kept and the lookup is repeated at the next run.`);
}

try {
  await main();
} catch (e) {
  console.error(`OA lookup failed: ${redact(e.message || e)}`);
  process.exitCode = 1;
}
