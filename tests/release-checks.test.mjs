import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { REQUIRED } from '../scripts/published-pages.mjs';
import { tempSite, run, snapshot, snapshotWork } from './helpers.mjs';

const ROUTES = REQUIRED.map((r) => r.replace(/^\/|\/$/g, ''));
const url = (route) => `https://hispanistica.com/${route ? `${route}/` : ''}`;
const file = (route) => `dist/${route ? `${route}/` : ''}index.html`;
const html = (route, body = '', head = `<link rel="canonical" href="${url(route)}">`) =>
  `<!DOCTYPE html><html><head><title>Page ${route || 'home'}</title><meta name="description" content="d">${head}</head><body id="top"><h1>${route || 'home'}</h1>${body}</body></html>`;
const redirect = (to) => `<!doctype html><meta http-equiv="refresh" content="0;url=https://hispanistica.com${to}"><meta name="robots" content="noindex"><a href="https://hispanistica.com${to}">go</a>`;
const LIST = '<ol class="pubs"><li id="pub-10-1000-a" class="pub" data-type="article" data-themes="topic-a" data-projects="alpha">A</li></ol>';

/** A minimal project tree with a build that passes every check. */
async function built(t, extra = {}) {
  const files = {
    'data/orcid/works.json': snapshot([snapshotWork('10.1000/a')]),
    'astro.config.mjs': "export default { redirects: { '/games': '/projects/games/' } };\n",
    'src/content/notes/demo.md': '---\ntitle: "A made-up demonstration"\nillustrative: true\ndraft: true\n---\n',
    'dist/CNAME': 'hispanistica.com\n',
    'dist/third-party-licenses.txt': '## vega - 1 (BSD-3-Clause)\n## vega-lite - 1 (BSD-3-Clause)\n## vega-embed - 1 (BSD-3-Clause)\n## fast-json-patch - 1 (MIT)\n## semver - 1 (ISC)\n',
    'dist/fonts/LICENSE.txt': 'SIL OPEN FONT LICENSE',
    'dist/robots.txt': 'User-agent: *\nAllow: /\n\nSitemap: https://hispanistica.com/sitemap-index.xml\n',
    'dist/sitemap-index.xml': '<sitemapindex><sitemap><loc>https://hispanistica.com/sitemap-0.xml</loc></sitemap></sitemapindex>',
    'dist/sitemap-0.xml': `<urlset>${ROUTES.filter((r) => r !== 'datenschutz').map((r) => `<url><loc>${url(r)}</loc></url>`).join('')}</urlset>`,
    'dist/projects/corapan-pilot/index.html': redirect('/projects/corapan/'),
    'dist/games/index.html': redirect('/projects/games/'),
    'dist/approach/index.html': redirect('/research/'),
    ...Object.fromEntries(ROUTES.map((r) => [file(r), html(r)])),
    [file('datenschutz')]: html('datenschutz', '', '<meta name="robots" content="noindex, nofollow">'),
    [file('publications')]: html('publications', LIST),
    [file('research')]: html('research', '<a href="/publications/?topic=topic-a,topic-b">t</a> <a href="/publications/?project=alpha&amp;type=article">p</a> <a href="mailto:felix.tacke@uni-marburg.de">m</a>'),
    [file('impressum')]: html('impressum', 'info@uni-marburg.de <img src="/favicon.png" alt=""> <a href="#top">top</a>'),
    'dist/favicon.png': 'png',
    ...extra
  };
  return tempSite(t, files);
}
const dist = (site) => run('scripts/check-dist.mjs', { site });
const links = (site) => run('scripts/check-links.mjs', { site });

test('a clean build passes both release checks', async (t) => {
  const site = await built(t);
  const a = await dist(site);
  assert.equal(a.code, 0, a.out);
  assert.match(a.out, /2 filter links; 0 error\(s\), 0 warning\(s\)/);
  const b = await links(site);
  assert.equal(b.code, 0, b.out);
});

const violations = {
  'second h1': [{ [file('teaching')]: html('teaching', '<h1>Again</h1>') }, /2 h1 headings, expected exactly one/],
  'image without alt': [{ [file('teaching')]: html('teaching', '<img src="/favicon.png">') }, /image \/favicon\.png has no alt attribute/],
  'page without description': [{ [file('teaching')]: html('teaching').replace(/<meta name="description"[^>]*>/, '') }, /no meta description/],
  'filter link to an unknown project in the notes': [{ [file('teaching')]: html('teaching', '<a href="/notes/?project=ghost">n</a>') }, /unknown project "ghost"/],
  'draft note page': [{ [file('notes/demo')]: html('notes/demo') }, /draft or illustrative note demo\.md is in the build/],
  'file of a draft package': [{ 'src/content/notes/n.mdx': '---\ntitle: "Unreleased"\npackage: pkg\ndraft: true\n---\n', 'dist/research-notes/pkg/figures/a.svg': '<svg/>' }, /file of the unpublished research package "pkg"/],
  'key figure of a draft package': [{ 'src/content/notes/n.mdx': '---\ntitle: "Unreleased"\npackage: pkg\ndraft: true\n---\n', 'src/data/research-notes/pkg/facts.json': '{"facts":[{"label":"Words of speech","value":"9.9 million"}]}', [file('teaching')]: html('teaching', 'Words of speech: 9.9 million') }, /shows a key figure of the unpublished research package/],
  'figure document without a published note': [{ [file('teaching')]: html('teaching', '<script type="application/json">{"schema":"phs-figure/v1"}</script>') }, /contains a research figure/],
  'draft note listed': [{ [file('notes')]: html('notes', 'A made-up demonstration') }, /shows the title of the unpublished note/],
  'demo marker': [{ [file('notes')]: html('notes', '<span>Illustrative data</span>') }, /demo\/preview content/],
  'Windows path': [{ [file('teaching')]: html('teaching', 'C:\\example\\project') }, /local Windows path/],
  'home directory in a data file': [{ 'dist/x.json': '{"a":"/home/runner/work/"}' }, /local home directory/],
  'foreign e-mail address': [{ [file('teaching')]: html('teaching', 'someone@example.org') }, /not cleared for publication: someone@example\.org/],
  'manuscript marker': [{ [file('teaching')]: html('teaching', 'paper_v3') }, /version marker/],
  'status file': [{ [file('teaching')]: html('teaching', 'see STATUS.md') }, /internal project file/],
  'local server': [{ [file('teaching')]: html('teaching', '<a href="http://localhost:4321/">x</a>') }, /local server address/],
  'prototype path': [{ [file('teaching')]: html('teaching', '<a href="/prototype/a/">x</a>') }, /prototype path/],
  'source file': [{ 'dist/notes.md': 'x' }, /file type does not belong/],
  'noindex on a normal page': [{ [file('teaching')]: html('teaching', '', '<meta name="robots" content="noindex">') }, /teaching\/index\.html: noindex/],
  'missing title': [{ [file('teaching')]: '<html></html>' }, /no <title>/],
  'canonical on another host': [{ [file('teaching')]: html('teaching', '', '<link rel="canonical" href="https://example.github.io/teaching/">') }, /canonical is/],
  'robots blocks everything': [{ 'dist/robots.txt': 'User-agent: *\nDisallow: /\n' }, /blocks the whole site/],
  'sitemap entry without page': [{ 'dist/sitemap-0.xml': '<loc>https://hispanistica.com/nope/</loc>' }, /does not exist in the build/],
  'wrong CNAME': [{ 'dist/CNAME': 'preview.example.org' }, /CNAME is/],
  'redirect to the wrong page': [{ 'dist/games/index.html': redirect('/projects/') }, /expected a redirect to \/projects\/games\//],
  'unknown topic in a link': [{ [file('teaching')]: html('teaching', '<a href="/publications/?topic=nope">x</a>') }, /unknown topic "nope"/],
  'unknown project in a link': [{ [file('teaching')]: html('teaching', '<a href="/publications/?project=ghost">x</a>') }, /unknown project "ghost"/],
  'unknown type in a link': [{ [file('teaching')]: html('teaching', '<a href="https://hispanistica.com/publications/?type=poem">x</a>') }, /unknown type "poem"/],
  'missing notice of a bundled library': [{ 'dist/third-party-licenses.txt': '## vega - 1\n## vega-embed - 1\n' }, /no notice for vega-lite/],
  'missing font licence': [{ 'dist/fonts/LICENSE.txt': '' }, /font licence is missing/],
  'incomplete publication list': [{ [file('publications')]: html('publications') }, /lists 0 of 1 works/]
};
for (const [name, [files, message]] of Object.entries(violations)) {
  test(`check-dist fails on: ${name}`, async (t) => {
    const r = await dist(await built(t, files));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, message);
  });
}

for (const [name, path] of [['page of the previous site', file('impressum')], ['replaced page without redirect', 'dist/approach/index.html'], ['redirect alias', 'dist/projects/corapan-pilot/index.html'], ['CNAME', 'dist/CNAME']]) {
  test(`check-dist fails on a missing ${name}`, async (t) => {
    const site = await built(t);
    await rm(site.path(path));
    assert.equal((await dist(site)).code, 1);
  });
}

test('version-like strings from the ORCID record (addresses, BibTeX) do not block a release', async (t) => {
  const site = await built(t, {
    [file('publications')]: html('publications', `${LIST}<a href="https://example.org/paper_v2.pdf">https://example.org/paper_v2.pdf</a><pre class="bibtex">note={TODO_v2}</pre>`)
  });
  const r = await dist(site);
  assert.equal(r.code, 0, r.out);
});

test('check-links reports missing pages, anchors and assets, also via the own domain', async (t) => {
  const site = await built(t, {
    [file('teaching')]: html('teaching', '<a href="/nope/">a</a> <a href="/research/#nope">b</a> <a href="https://hispanistica.com/gone/">c</a> <img src="/img/none.png"> <script>var s = \'<a href="/in-script/">\';</script>')
  });
  const r = await links(site);
  assert.equal(r.code, 1);
  assert.match(r.out, /internal problems 4/);
  assert.doesNotMatch(r.out, /in-script/);
});

test('both checks exit 2 without a build', async (t) => {
  const site = await tempSite(t);
  assert.equal((await dist(site)).code, 2);
  assert.equal((await links(site)).code, 2);
});
