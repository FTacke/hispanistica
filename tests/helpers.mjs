/**
 * Shared test fixtures: a throw-away project tree (scripts read it via SITE_ROOT), a local mock of the ORCID and
 * Unpaywall APIs, and a runner for the scripts. Nothing here reads or writes the real data/ or uses the network.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ORCID = '0000-0002-6716-7839';
export const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();

export const SITE_TS = `// fixture
export const nav = [{ id: 'research', label: 'Research', href: '/research/' }] as const;
export const recentPriority: string[] = [];
export const recentExclude: string[] = [];
export const areas = [
  { id: 'area-one', title: 'One [bracketed]', text: 'don\\'t', topics: ['topic-a'], projects: ['alpha'] }
];
export const projects: Project[] = [
  { slug: 'alpha', name: 'Alpha', href: p('alpha'), links: [{ label: 'x', href: 'https://example.org/' }] }
];
export const umbrella = { slug: 'umbrella', name: 'Umbrella' };
`;

export async function tempSite(t, files = {}) {
  const root = await mkdtemp(join(tmpdir(), 'hispanistica-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const site = {
    root,
    path: (p) => join(root, p),
    async write(p, content) {
      await mkdir(dirname(join(root, p)), { recursive: true });
      await writeFile(join(root, p), typeof content === 'string' ? content : JSON.stringify(content, null, 1) + '\n', 'utf8');
    },
    text: (p) => readFile(join(root, p), 'utf8'),
    json: async (p) => JSON.parse(await readFile(join(root, p), 'utf8'))
  };
  const defaults = {
    'src/data/site.ts': SITE_TS,
    'data/editorial/themes.json': { themes: [{ id: 'topic-a', label: 'Topic A', area: 'area-one' }, { id: 'topic-b', label: 'Topic B', area: 'area-one' }] },
    'data/editorial/curation.json': { items: {} },
    'data/editorial/oa-manual.json': { items: {} }
  };
  for (const [p, c] of Object.entries({ ...defaults, ...files })) await site.write(p, c);
  return site;
}

/** Run one of the repository scripts against a fixture tree, with a clean environment. */
export function run(script, { site, args = [], env = {} }) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ORCID_|UNPAYWALL_|GITHUB_|SITE_ROOT)/.test(k)));
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [join(REPO, script), ...args], {
      env: { ...clean, SITE_ROOT: site.root, ORCID_RETRY_MS: '1', UNPAYWALL_RETRY_MS: '1', ...env }
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', fail);
    child.on('close', (code) => done({ code, out }));
  });
}

/** Local HTTP server; `handler(url)` returns [status, body] where a string body is sent unchanged. */
export async function mock(t, handler) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    const [status, body, headers = {}] = handler(new URL(req.url, 'http://mock'));
    res.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close', ...headers });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { server.closeAllConnections(); server.close(r); }));
  return { url: `http://127.0.0.1:${server.address().port}`, requests };
}

/* ORCID ------------------------------------------------------------------------------ */
export function orcidWork(putCode, { title = `Work ${putCode}`, year = 2020, type = 'journal-article', doi, modified = 1, displayIndex = 1, extra = [] } = {}) {
  const external = [...(doi ? [{ 'external-id-type': 'doi', 'external-id-value': doi, 'external-id-relationship': 'self' }] : []), ...extra];
  return {
    'put-code': putCode,
    type,
    title: { title: { value: title } },
    'publication-date': year ? { year: { value: String(year) } } : null,
    'external-ids': { 'external-id': external },
    contributors: { contributor: [{ 'credit-name': { value: 'Tacke, Felix' }, 'contributor-attributes': { 'contributor-role': 'author' } }] },
    source: { 'source-name': { value: 'Felix Tacke' } },
    'last-modified-date': { value: modified },
    'display-index': String(displayIndex)
  };
}

/** `groups`: array of works or of arrays of works (versions of one work, first = preferred). */
export function orcidApi(groups) {
  const all = groups.map((g) => [g].flat());
  const works = new Map(all.flat().map((w) => [w['put-code'], w]));
  const list = {
    'last-modified-date': { value: Math.max(0, ...all.flat().map((w) => w['last-modified-date'].value)) },
    group: all.map((versions) => ({
      'external-ids': versions[0]['external-ids'],
      'work-summary': versions.map(({ contributors, citation, ...summary }) => summary)
    }))
  };
  return (url) => {
    const bulk = /\/works\/([\d,]+)$/.exec(url.pathname);
    if (bulk) return [200, { bulk: bulk[1].split(',').map((c) => (works.has(Number(c)) ? { work: works.get(Number(c)) } : { error: { 'developer-message': 'not available' } })) }];
    if (url.pathname.endsWith('/works')) return [200, list];
    return [404, {}];
  };
}

/** Synchronise the fixture tree against a mock record. */
export async function sync(t, site, record, { args = [], env = {} } = {}) {
  const api = await mock(t, typeof record === 'function' ? record : orcidApi(record));
  return run('scripts/orcid/sync.mjs', { site, args, env: { ORCID_API_BASE: api.url, ...env } });
}

/* minimal snapshot entry for the offline checks */
export const snapshotWork = (id, over = {}) => ({
  id, doi: id.startsWith('10.') ? id : null, type: 'article', title: `Title of ${id}`, authors: ['Tacke, Felix'], editors: [], year: 2020, url: null, ...over
});
export const snapshot = (works, fetchedAt = daysAgo(1)) => ({ meta: { orcid: ORCID, fetchedAt, works: works.length }, works });
