#!/usr/bin/env node
/**
 * Link check on the release build (run `npm run build` first):
 *   node scripts/check-links.mjs [distDir]             internal links, assets and #anchors
 *   node scripts/check-links.mjs [distDir] --external  also requests every external page link (GET, 8 in parallel, 20 s timeout)
 * Absolute links to the site's own domain count as internal.
 * External status classes: ok (2xx/3xx), blocked (401/403/405/429/999: server refuses automated requests, needs a manual look), broken (4xx/5xx/network).
 */
import { readFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { ROOT, walk, tags } from './orcid/io.mjs';

const OWN = /^(https?:)?\/\/(www\.)?hispanistica\.com(?=[/?#]|$)/i;
const dist = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || `${ROOT}/dist`);
const external = process.argv.includes('--external');

if (!existsSync(dist)) {
  console.error(`${dist} not found: run npm run build first`);
  process.exit(2);
}

const all = await walk(dist);
const route = (f) => '/' + relative(dist, f).replace(/\\/g, '/').replace(/(^|\/)index\.html$/, '$1');
const ids = new Map(), links = [];
for (const f of all) {
  if (f.endsWith('.css')) {
    for (const m of (await readFile(f, 'utf8')).matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) links.push({ from: route(f), href: m[2] });
  }
  if (!f.endsWith('.html')) continue;
  const html = await readFile(f, 'utf8');
  const from = route(f);
  ids.set(from, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  for (const a of tags(html, 'a')) if (a.href !== undefined) links.push({ from, href: a.href, page: true });
  for (const [name, attr] of [['link', 'href'], ['img', 'src'], ['script', 'src'], ['source', 'src'], ['iframe', 'src']])
    for (const t of tags(html, name)) if (t[attr]) links.push({ from, href: t[attr] });
}

const problems = [], ext = new Map();
const isFile = (p) => existsSync(p) && statSync(p).isFile();
for (const { from, href, page } of links) {
  if (!href || /^(mailto|tel|javascript|data):/i.test(href)) continue;
  const own = OWN.test(href);
  if (!own && /^(https?:|\/\/)/i.test(href)) {
    if (page) ext.set(href, [...(ext.get(href) ?? []), from]);
    continue;
  }
  let path, hash;
  try {
    const u = new URL(own ? href.replace(OWN, '') || '/' : href, `http://x${from}`);
    path = decodeURIComponent(u.pathname);
    hash = decodeURIComponent(u.hash.slice(1));
  } catch { problems.push(`${from} -> ${href}: not a valid address`); continue; }
  const dir = path.replace(/\/?$/, '/');
  if (!isFile(`${dist}${path}`) && !isFile(`${dist}${dir}index.html`)) { problems.push(`${from} -> ${href}: target does not exist`); continue; }
  if (hash) {
    const set = ids.get(dir) ?? ids.get(path);
    if (set && !set.has(hash)) problems.push(`${from} -> ${href}: anchor not found`);
  }
}
console.log(`pages ${ids.size}; links ${links.length}; internal problems ${problems.length}; distinct external URLs ${ext.size}`);
problems.forEach((p) => console.log('BROKEN internal:', p));

if (external) {
  const urls = [...ext.keys()];
  const res = { ok: 0, blocked: [], broken: [] };
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const u = urls[i++];
      try {
        const r = await fetch(u.startsWith('//') ? `https:${u}` : u, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; hispanistica-link-check/1.0)', Accept: 'text/html,*/*' } });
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
