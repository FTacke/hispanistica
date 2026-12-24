#!/usr/bin/env node
/**
 * Release gate on the built site (run `npm run build` first):  node scripts/check-dist.mjs [distDir]
 * Exit 1 on errors, 2 if there is no build. Internal links and anchors are the job of check-links.mjs.
 *
 *  1. every URL of the previous site and every redirect alias exists; CNAME is the custom domain
 *  2. no draft or illustrative research note
 *  3. no internal content (local paths, foreign e-mail addresses, manuscript markers, secrets, source files)
 *  4. noindex only where intended; title present; canonical, robots.txt and sitemap consistent if present
 *  5. the publication list is complete and every filter link names existing types, topics and projects
 *  6. the talks list is complete
 *  7. the licence notices of the delivered fonts and bundled libraries are there
 */
import { REQUIRED } from './published-pages.mjs';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, relative, basename, extname } from 'node:path';
import { ROOT, readJson, jobSummary, walk, tags, unescapeHtml } from './orcid/io.mjs';
import { readSite, readNotes, stripComments } from './orcid/site-refs.mjs';
import { TYPE_LABELS } from './orcid/model.mjs';

const DOMAIN = 'hispanistica.com';
const ORIGIN = `https://${DOMAIN}`;
/** published addresses: never removed without a redirect; add every new page and research note here */
const REQUIRED_REDIRECTS = { '/projects/corapan-pilot': '/projects/corapan/', '/approach': '/research/' };
const NOINDEX_ALLOWED = ['/datenschutz/', '/404.html'];
/** the author's public address and the university contact named in the Impressum */
const EMAILS_ALLOWED = ['felix.tacke@uni-marburg.de', 'info@uni-marburg.de'];
const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.xml', '.txt', '.svg', '.webmanifest', '']);
const FORBIDDEN_FILES = new Set(['.md', '.mdx', '.ts', '.tsx', '.astro', '.map', '.env', '.bak', '.tmp', '.log', '.tex', '.doc', '.docx', '.xlsx', '.zip']);
/** [pattern, label, prose]: `prose` patterns ignore addresses and BibTeX, which come verbatim from the ORCID record */
const PATTERNS = [
  [/(?<![\w%])[C-H]:\\{1,2}[A-Za-z_]/, 'local Windows path'],
  [/(?<![\w])[C-H]:\/(?!\/)[A-Za-z_]/, 'local Windows path'],
  [/file:\/\/\//i, 'file:// address'],
  [/(^|["'\s(=>])\/(home|Users)\/[\w.-]+\//, 'local home directory'],
  [/\blocalhost\b|\b127\.0\.0\.1\b/, 'local server address'],
  [/relaunch-prototype|\bworktrees?\/|prototype\/relaunch|(href|src)="\/(prototype|proto|variants|lab|mockups?|preview)\//i, 'leftover prototype path'],
  [/_v\d+(?![A-Za-z0-9])/, 'manuscript version marker (_vN)', true],
  [/\b(STATUS|AGENTS|CLAUDE)\.md\b/, 'internal project file'],
  [/\b(TODO|FIXME|TBD)\b|[Ll]orem [Ii]psum/, 'unfinished text', true],
  [/ghp_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9_]{20}|AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY|ORCID_API_TOKEN|UNPAYWALL_EMAIL/, 'secret or secret name']
];

const dist = resolve(process.argv[2] || `${ROOT}/dist`);
if (!existsSync(dist)) {
  console.error(`${dist} not found: run npm run build first`);
  process.exit(2);
}

const errors = [], warnings = [];
const rel = (f) => relative(dist, f).replace(/\\/g, '/');
const routeOf = (r) => '/' + r.replace(/(^|\/)index\.html$/, '$1');
const files = await walk(dist);
const pages = new Map(), texts = new Map();

for (const f of files) {
  const r = rel(f), ext = extname(f).toLowerCase(), name = basename(f);
  if (FORBIDDEN_FILES.has(ext) || (name.startsWith('.') && name !== '.nojekyll' && !r.startsWith('.well-known/'))) errors.push(`${r}: file type does not belong in a release`);
  if (!TEXT.has(ext)) {
    // binary files: only unambiguous user directories (embedded metadata)
    if (/[A-Za-z]:[\\/](Users|dev)[\\/]/.test((await readFile(f)).toString('latin1'))) errors.push(`${r}: contains a local path`);
    continue;
  }
  const text = await readFile(f, 'utf8');
  texts.set(r, text);
  if (ext === '.html') {
    const refresh = tags(text, 'meta').find((m) => m['http-equiv']?.toLowerCase() === 'refresh');
    pages.set(routeOf(r), {
      file: r,
      html: text,
      redirect: refresh ? /url=(.*)$/i.exec(refresh.content ?? '')?.[1]?.trim() ?? '' : null,
      noindex: tags(text, 'meta').some((m) => m.name === 'robots' && /noindex/i.test(m.content ?? ''))
    });
  }
}
const pathOf = (url) => { try { return new URL(url, ORIGIN).pathname; } catch { return null; } };
const exists = (path) => pages.has(path.replace(/\/?$/, '/')) || pages.has(path) || existsSync(`${dist}${path}`);

/* 1. URLs, redirects, CNAME */
for (const route of REQUIRED) if (!pages.has(route)) errors.push(`required page ${route} is missing`);
const redirects = { ...REQUIRED_REDIRECTS };
for (const ext of ['mjs', 'js', 'ts']) {
  const config = `${ROOT}/astro.config.${ext}`;
  if (!existsSync(config)) continue;
  const block = /\bredirects\s*:\s*\{([^{}]*)\}/.exec(stripComments(await readFile(config, 'utf8')))?.[1] ?? '';
  for (const m of block.matchAll(/['"]([^'"]+)['"]\s*:\s*['"]([^'"]+)['"]/g)) redirects[m[1]] = m[2];
}
for (const [from, to] of Object.entries(redirects)) {
  if (from.includes('[')) continue;
  const page = pages.get(from.replace(/\/?$/, '/'));
  if (!page) errors.push(`redirect ${from} -> ${to} is missing`);
  else if (page.redirect === null || pathOf(page.redirect) !== to) errors.push(`${from}: expected a redirect to ${to}, found ${page.redirect ?? 'a normal page'}`);
  else if (!exists(to)) errors.push(`${from}: redirect target ${to} does not exist`);
}
const cname = texts.get('CNAME')?.trim();
if (cname !== DOMAIN) errors.push(cname === undefined ? 'CNAME is missing' : `CNAME is "${cname}", expected ${DOMAIN}`);

/* 2. drafts and illustrative notes */
const plain = [...pages.values()].map((p) => [p.file, unescapeHtml(p.html)]);
for (const note of await readNotes(ROOT)) {
  if (!note.data?.draft && !note.data?.illustrative && !/^format-demo/.test(note.file)) continue;
  if (pages.has(`/notes/${note.slug}/`)) errors.push(`/notes/${note.slug}/: draft or illustrative note ${note.file} is in the build`);
  const title = note.data?.title;
  if (title) for (const [file, html] of plain) if (html.includes(title)) errors.push(`${file}: shows the title of the unpublished note ${note.file}`);
}
/* research packages: nothing of a package may be in the build unless a published note uses it */
const notes = await readNotes(ROOT);
const shown = new Set(notes.filter((n) => n.data?.package && !n.data.draft && !n.data.illustrative).map((n) => n.data.package));
for (const id of new Set(notes.map((n) => n.data?.package).filter((x) => x && !shown.has(x)))) {
  for (const f of files) if (rel(f).startsWith(`research-notes/${id}/`)) errors.push(`${rel(f)}: file of the unpublished research package "${id}"`);
  const facts = (await readJson(`${ROOT}/src/data/research-notes/${id}/facts.json`).catch(() => null))?.facts ?? [];
  for (const [file, html] of plain) for (const fact of facts) if (html.includes(fact.label) && html.includes(fact.value)) errors.push(`${file}: shows a key figure of the unpublished research package "${id}" (${fact.label})`);
}
for (const n of notes.filter((x) => x.data?.draft || x.data?.illustrative))
  for (const f of files) if (rel(f).toLowerCase().includes(n.slug)) errors.push(`${rel(f)}: file name names the unpublished note ${n.file}`);
if (!shown.size) for (const [file, text] of texts) if (/phs-figure\/v1|"manifest_sha256"/.test(text)) errors.push(`${file}: contains a research figure although no published note uses one`);
for (const [file, text] of texts) {
  if (/Illustrative data|Preview only\.|preview only, not published|format-demo/.test(text)) errors.push(`${file}: contains demo/preview content`);
}

/* 3. internal content */
for (const [file, text] of texts) {
  const scan = text.replace(/\/(assets|_astro)\/[^"'()\s<>]+/g, ''); // hashed asset names are random
  const prose = scan.replace(/<pre class="bibtex"[\s\S]*?<\/pre>/g, '').replace(/(?:https?:\/\/|\bdoi:)[^\s"'<>]+/g, '');
  for (const [pattern, label, proseOnly] of PATTERNS) {
    const subject = proseOnly ? prose : scan;
    const m = pattern.exec(subject);
    if (m) errors.push(`${file}: ${label}: "…${subject.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ')}…"`);
  }
  const mails = [...scan.matchAll(/[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g)].map((m) => m[0].toLowerCase())
    .filter((m) => !/\.(png|jpe?g|svg|webp|avif|gif|css|js|woff2?)$/.test(m) && !EMAILS_ALLOWED.includes(m));
  if (mails.length) errors.push(`${file}: e-mail address not cleared for publication: ${[...new Set(mails)].join(', ')}`);
}

/* 4. indexing and metadata */
const titles = new Map();
const published = (await readNotes(ROOT)).some((n) => n.data && !n.data.draft && !n.data.illustrative);
for (const [route, p] of pages) {
  if (p.redirect !== null) continue;
  if (p.noindex && !NOINDEX_ALLOWED.includes(route) && !(route === '/notes/' && !published)) errors.push(`${p.file}: noindex (only ${NOINDEX_ALLOWED.join(', ')} and redirects may carry it)`);
  const title = /<title>([\s\S]*?)<\/title>/i.exec(p.html)?.[1]?.trim();
  if (!title) errors.push(`${p.file}: no <title>`);
  else if (!p.noindex) titles.set(title, [...(titles.get(title) ?? []), route]);
  const meta = tags(p.html, 'meta');
  if (!p.noindex && !meta.find((m) => m.name === 'description')?.content) errors.push(`${p.file}: no meta description`);
  const h1 = tags(p.html, 'h1').length;
  if (h1 !== 1) errors.push(`${p.file}: ${h1} h1 headings, expected exactly one`);
  for (const img of tags(p.html, 'img')) if (img.alt === undefined) errors.push(`${p.file}: image ${img.src} has no alt attribute`);
  const canonical = tags(p.html, 'link').find((l) => l.rel === 'canonical')?.href;
  const ogUrl = meta.find((m) => m.property === 'og:url')?.content;
  for (const [label, url] of [['canonical', canonical], ['og:url', ogUrl]]) {
    if (url === undefined || route === '/404.html') continue;
    if (!url.startsWith(`${ORIGIN}/`) || pathOf(url)?.replace(/\/?$/, '/') !== route) errors.push(`${p.file}: ${label} is ${url}, expected ${ORIGIN}${route}`);
  }
  const image = meta.find((m) => m.property === 'og:image')?.content;
  if (image && image.startsWith(`${ORIGIN}/`) && !existsSync(`${dist}${pathOf(image)}`)) errors.push(`${p.file}: og:image ${image} does not exist`);
}
for (const [title, routes] of titles) if (routes.length > 1) warnings.push(`same title "${title}" on ${routes.join(', ')}`);

const robots = texts.get('robots.txt');
if (robots !== undefined) {
  let agents = [], inRules = false;
  for (const line of robots.split(/\r?\n/)) {
    const [, key, value] = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(line) ?? [];
    if (!key) continue;
    const k = key.toLowerCase(), v = value.trim();
    if (k === 'user-agent') { if (inRules) agents = []; agents.push(v); inRules = false; continue; }
    if (k === 'sitemap') {
      if (!v.startsWith(`${ORIGIN}/`) || !existsSync(`${dist}${pathOf(v)}`)) errors.push(`robots.txt: sitemap ${v} is not a file of this site`);
      continue;
    }
    inRules = true;
    if (k === 'disallow' && v === '/' && agents.includes('*')) errors.push('robots.txt: blocks the whole site');
  }
}
for (const [file, text] of texts) {
  if (!/^sitemap[^/]*\.xml$/.test(file)) continue;
  for (const [, raw] of text.matchAll(/<loc>([^<]*)<\/loc>/g)) {
    const url = unescapeHtml(raw.trim()), path = pathOf(url);
    if (!url.startsWith(`${ORIGIN}/`)) errors.push(`${file}: ${url} is not on ${ORIGIN}`);
    else if (!exists(path)) errors.push(`${file}: ${url} does not exist in the build`);
    else {
      const p = pages.get(path.replace(/\/?$/, '/'));
      if (p && (p.noindex || p.redirect !== null)) warnings.push(`${file}: lists ${url}, which is ${p.noindex ? 'noindex' : 'a redirect'}`);
    }
  }
}

/* 5. publications, and the filter links to all three lists */
const site = await readSite(ROOT);
errors.push(...site.problems);
const themes = new Set(((await readJson(`${ROOT}/data/editorial/themes.json`))?.themes ?? []).map((t) => t.id));
const works = (await readJson(`${ROOT}/data/orcid/works.json`))?.works ?? [];
const list = pages.get('/publications/');
const listed = list ? tags(list.html, 'li').filter((li) => /(^|\s)pub(\s|$)/.test(li.class ?? '')) : [];
if (list) {
  if (listed.length !== works.length) errors.push(`publications page lists ${listed.length} of ${works.length} works of the snapshot (rebuild after a sync)`);
  for (const li of listed) for (const t of (li['data-themes'] ?? '').split(' ').filter(Boolean)) if (!themes.has(t)) errors.push(`publications page: unknown topic "${t}" on ${li.id}`);
}
const talkItems = tags(pages.get('/talks/')?.html ?? '', 'li').filter((li) => /(^|\s)talk(\s|$)/.test(li.class ?? ''));
const noteItems = tags(pages.get('/notes/')?.html ?? '', 'li').filter((li) => li['data-projects'] !== undefined);
const lists = { publications: [listed, 'publication'], talks: [talkItems, 'talk'], notes: [noteItems, 'research note'] };
let filterLinks = 0;
for (const p of pages.values()) {
  for (const { href } of tags(p.html, 'a')) {
    if (!href) continue;
    let url;
    try { url = new URL(href, `${ORIGIN}${routeOf(p.file)}`); } catch { continue; }
    const target = url.hostname === DOMAIN && url.search && lists[/^\/(\w+)\/?$/.exec(url.pathname)?.[1]];
    if (!target) continue;
    const [entries, noun] = target;
    filterLinks++;
    const q = url.searchParams, at = `${p.file}: link ${href}`;
    const topics = (q.get('topic') ?? q.get('theme') ?? '').split(',').filter(Boolean);
    const type = q.get('type'), project = q.get('project');
    let ok = true;
    for (const t of topics) if (!themes.has(t)) { errors.push(`${at}: unknown topic "${t}"`); ok = false; }
    if (type && !(type in TYPE_LABELS)) { errors.push(`${at}: unknown type "${type}"`); ok = false; }
    if (project && !site.slugs.has(project)) { errors.push(`${at}: unknown project "${project}"`); ok = false; }
    for (const key of q.keys()) if (!['topic', 'theme', 'type', 'project'].includes(key)) warnings.push(`${at}: unknown parameter "${key}"`);
    const has = (li, attr, value) => (li[attr] ?? '').split(' ').includes(value);
    if (ok && entries.length && !entries.some((li) => (!type || li['data-type'] === type) && (!topics.length || topics.some((t) => has(li, 'data-themes', t))) && (!project || has(li, 'data-projects', project))))
      warnings.push(`${at}: the filter matches no ${noun}`);
  }
}

/* 6. talks: the built list is complete (cancelled and postponed talks excepted) */
const talks = ((await readJson(`${ROOT}/data/editorial/talks.json`))?.talks ?? []).filter((t) => !t.status);
const talkPage = pages.get('/talks/');
if (talkPage && talks.length) {
  const shown = new Set(tags(talkPage.html, 'li').map((li) => li.id));
  const missing = talks.filter((t) => !shown.has(`talk-${t.id}`));
  if (missing.length) errors.push(`talks page lacks ${missing.length} talk(s), e.g. ${missing[0].id}`);
}

/* 7. licence notices: written by Vite for the bundled modules (astro.config.mjs), by hand for the fonts */
const notices = texts.get('third-party-licenses.txt') ?? '';
for (const name of ['vega', 'vega-lite', 'vega-embed', 'fast-json-patch', 'semver']) if (!notices.includes(`## ${name} - `)) errors.push(`third-party-licenses.txt: no notice for ${name}`);
if (!texts.get('fonts/LICENSE.txt')?.includes('SIL OPEN FONT LICENSE')) errors.push('fonts/LICENSE.txt: the font licence is missing');

const summary = `release check: ${files.length} files, ${pages.size} pages, ${listed.length} publications, ${filterLinks} filter links; ${errors.length} error(s), ${warnings.length} warning(s)`;
console.log(summary);
warnings.forEach((w) => console.log('warning:', w));
errors.forEach((e) => console.error('ERROR:', e));
await jobSummary(['## Release check (dist/)', summary, ...errors.map((e) => `- ERROR: ${e}`), ...warnings.map((w) => `- warning: ${w}`)].join('\n'));
process.exitCode = errors.length ? 1 : 0;
