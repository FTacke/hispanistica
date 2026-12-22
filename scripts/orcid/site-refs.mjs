/**
 * References from site content to data: work ids, topic ids and project slugs named in src/data/site.ts and in the
 * front matter of research notes. Read as text (no TypeScript toolchain, no dependencies). Only the named blocks
 * (`projects`, `umbrella`, `areas`, `recentPriority`, `recentExclude`) are evaluated, so additional fields in them do not matter.
 * A block that cannot be found is reported in `problems`, never silently treated as empty.
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Remove // and block comments, leaving string literals untouched. */
export function stripComments(src) {
  return src.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, str) => str ?? ' ');
}

/** The bracketed literal ([...] or {...}) assigned to `export const <name>`, or null. */
export function exportedLiteral(code, name) {
  const head = new RegExp(`export\\s+const\\s+${name}\\b[^=]*=\\s*(?=[\\[{])`).exec(code);
  if (!head) return null;
  const start = head.index + head[0].length;
  let depth = 0, quote = null;
  for (let i = start; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '{') depth++;
    else if ((c === ']' || c === '}') && --depth === 0) return code.slice(start, i + 1);
  }
  return null;
}

const strings = (s) => [...s.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]);
const keyValues = (block, key) => [...block.matchAll(new RegExp(`\\b${key}\\s*:\\s*(['"\`])([^'"\`]*)\\1`, 'g'))].map((m) => m[2]);
const keyLists = (block, key) => [...block.matchAll(new RegExp(`\\b${key}\\s*:\\s*\\[([^\\]]*)\\]`, 'g'))].flatMap((m) => strings(m[1]));

const WORK_ID = /^(10\.\d{4,9}\/\S+|nd-(\d{4}|xxxx)-\S+)$/;

export function parseSite(source) {
  const code = stripComments(source);
  const problems = [];
  const block = (name, required = true) => {
    const b = exportedLiteral(code, name);
    if (b === null && required) problems.push(`cannot find "export const ${name}" in src/data/site.ts (update scripts/orcid/site-refs.mjs)`);
    return b ?? '';
  };
  const projects = block('projects');
  const umbrella = block('umbrella', false);
  const areas = block('areas');
  // ids of research notes (notes/<name>) may be listed there too; only work ids refer to the snapshot
  const recentWorks = [...strings(block('recentPriority')), ...strings(block('recentExclude'))].filter((s) => WORK_ID.test(s));
  const slugs = new Set([...keyValues(projects, 'slug'), ...keyValues(umbrella, 'slug')]);
  if (projects && !slugs.size) problems.push('no project slugs found in src/data/site.ts');
  return {
    slugs,
    navIds: new Set(keyValues(block('nav', false), 'id')),
    areaIds: new Set(keyValues(areas, 'id')),
    areaTopics: keyLists(areas, 'topics'),
    areaProjects: keyLists(areas, 'projects'),
    recentWorks,
    /** ids steering "Recent" plus literal work ids elsewhere; not in the project registry, whose DOIs may name software etc. */
    workIds: [...new Set([...recentWorks, ...strings(projects ? code.replace(projects, '[]') : code).filter((s) => WORK_ID.test(s))])],
    problems
  };
}

export async function readSite(root) {
  const file = join(root, 'src', 'data', 'site.ts');
  if (!existsSync(file)) return { ...parseSite(''), problems: ['src/data/site.ts not found'] };
  return parseSite(await readFile(file, 'utf8'));
}

const unquote = (s) => s.trim().replace(/^(['"])([\s\S]*)\1$/, '$2');

/** The few YAML front matter fields the checks need: scalars and simple lists (inline or block). */
export function frontMatter(text) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return null;
  const out = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && key) { (Array.isArray(out[key]) ? out[key] : (out[key] = [])).push(unquote(item[1].replace(/\s+#.*$/, ''))); continue; }
    const kv = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1];
    let v = kv[2].trim();
    if (!/^["']/.test(v)) v = v.replace(/(^|\s+)#.*$/, '');
    if (v.startsWith('[')) out[key] = v.replace(/^\[|\][^\]]*$/g, '').split(',').map(unquote).filter(Boolean);
    else out[key] = v === 'true' ? true : v === 'false' ? false : unquote(v);
  }
  return out;
}

export const asList = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []);

/** All research notes (drafts included): [{ file, slug, data }]. */
export async function readNotes(root) {
  const dir = join(root, 'src', 'content', 'notes');
  if (!existsSync(dir)) return [];
  const out = [];
  async function walk(d) {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (/\.mdx?$/.test(e.name)) {
        const data = frontMatter(await readFile(p, 'utf8'));
        const rel = relative(dir, p).replace(/\\/g, '/');
        out.push({ file: rel, slug: (typeof data?.slug === 'string' && data.slug) || rel.replace(/\.mdx?$/, '').replace(/\/index$/, '').toLowerCase(), data });
      }
    }
  }
  await walk(dir);
  return out;
}
