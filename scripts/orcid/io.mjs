/**
 * Small I/O helpers shared by the data scripts (sync, open access, checks, export).
 * SITE_ROOT points all of them at another project tree; the tests use it so that they never touch the real data/.
 */
import { readFile, writeFile, rename, mkdir, appendFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(process.env.SITE_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'));

/** Parsed JSON file, or `fallback` if it does not exist. A file that exists but cannot be parsed throws. */
export async function readJson(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Error(`Cannot read ${path}: ${e.message}`);
  }
}

/** Keys given twice in one object of a JSON text. JSON.parse keeps the last one and drops the others silently. */
export function duplicateKeys(text) {
  const open = [], twice = [];
  let last = null;
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}[\]:]/g)) {
    if (token === '{' || token === '[') open.push(new Set());
    else if (token === '}' || token === ']') open.pop();
    else if (token === ':') {
      if (open.at(-1)?.has(last)) twice.push(JSON.parse(last));
      open.at(-1)?.add(last);
    }
    last = token;
  }
  return twice;
}

export async function writeJsonAtomic(path, data) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 1) + '\n', 'utf8');
  await rename(tmp, path);
}

/** Append a Markdown block to the GitHub Actions job summary, if there is one. Never fails the caller. */
export async function jobSummary(markdown) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) await appendFile(file, markdown + '\n\n', 'utf8').catch(() => {});
}

export const DAY = 864e5;
/** A stored result is re-dated after this many days although nothing changed (monthly heartbeat of weekly runs). */
export const HEARTBEAT_DAYS = 27.5;
export const olderThan = (iso, days, now = Date.now()) => {
  const t = Date.parse(iso ?? '');
  return Number.isNaN(t) || now - t >= days * DAY;
};

/* built site (used by check-links and check-dist) */
export async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}
export const unescapeHtml = (s) =>
  String(s).replace(/&(amp|#38|quot|#34|#39|apos|lt|gt|#x26|#x27);/g, (_, e) => ({ amp: '&', '#38': '&', '#x26': '&', quot: '"', '#34': '"', '#39': "'", '#x27': "'", apos: "'", lt: '<', gt: '>' })[e]);
/** Markup without the contents of <script> and <style>, so that code is not read as links. */
export const markupOnly = (html) => html.replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, '$1$3');
/** All start tags of one element with their (unescaped) attributes. */
export function tags(html, name) {
  return [...markupOnly(html).matchAll(new RegExp(`<${name}(?=[\\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>`, 'gi'))].map((m) =>
    Object.fromEntries([...m[1].matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1].toLowerCase(), unescapeHtml(a[2] ?? a[3] ?? a[4] ?? '')])));
}
