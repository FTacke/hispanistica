#!/usr/bin/env node
/**
 * Link check on the release build (run `npm run build` first):
 *   node scripts/check-links.mjs             internal links and #anchors only
 *   node scripts/check-links.mjs --external  also requests every external URL (GET, 8 in parallel, 20 s timeout)
 * External status classes: ok (2xx/3xx), blocked (401/403/405/429/999: server refuses automated requests, needs a manual look), broken (4xx/5xx/network).
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = `${root}/dist`;
if (!existsSync(dist)) { console.error('dist/ not found: run npm run build first'); process.exit(2); }
const external = process.argv.includes('--external');

async function walk(d) { const out = []; for (const e of await readdir(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) out.push(...await walk(p)); else if (e.name.endsWith('.html')) out.push(p); } return out; }
const files = await walk(dist);
const ids = new Map(); const links = [];
for (const f of files) {
  const html = await readFile(f, 'utf8');
  const route = '/' + f.slice(dist.length + 1).replace(/\\/g, '/').replace(/index\.html$/, '');
  ids.set(route, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  for (const m of html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)) links.push({ from: route, href: m[1].replace(/&amp;/g, '&') });
}
const problems = []; const ext = new Map();
for (const { from, href } of links) {
  if (!href || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;
  if (/^https?:|^\/\//.test(href)) { ext.set(href, [...(ext.get(href) ?? []), from]); continue; }
  const u = new URL(href, `http://x${from}`);
  let path = u.pathname;
  const fileOk = existsSync(`${dist}${path}`) && statSync(`${dist}${path}`).isFile() ? true : existsSync(`${dist}${path.replace(/\/?$/, '/')}index.html`);
  if (!fileOk) { problems.push(`${from} -> ${href}: target page does not exist`); continue; }
  if (u.hash) { const target = path.endsWith('/') ? path : path + '/'; const set = ids.get(target) ?? ids.get(path); if (set && !set.has(decodeURIComponent(u.hash.slice(1)))) problems.push(`${from} -> ${href}: anchor not found`); }
}
console.log(`pages ${files.length}; links ${links.length}; internal problems ${problems.length}; distinct external URLs ${ext.size}`);
problems.forEach((p) => console.log('BROKEN internal:', p));

if (external) {
  const urls = [...ext.keys()]; const res = { ok: 0, blocked: [], broken: [] }; let i = 0;
  async function worker() {
    while (i < urls.length) {
      const u = urls[i++];
      try {
        const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; hispanistica-link-check/1.0)', Accept: 'text/html,*/*' } });
        if (r.status < 400) res.ok++;
        else if ([401, 403, 405, 429, 999].includes(r.status)) res.blocked.push(`${r.status} ${u}`);
        else res.broken.push(`${r.status} ${u}  (on ${ext.get(u)[0]})`);
        await r.body?.cancel();
      } catch (e) { res.broken.push(`ERR ${u} (${e.cause?.code ?? e.message})  (on ${ext.get(u)[0]})`); }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`external: ok ${res.ok}, blocked ${res.blocked.length}, broken ${res.broken.length}`);
  res.blocked.forEach((b) => console.log('blocked (check manually):', b));
  res.broken.forEach((b) => console.log('BROKEN external:', b));
  if (res.broken.length) process.exitCode = 1;
}
if (problems.length) process.exitCode = 1;
