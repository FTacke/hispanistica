/**
 * Minimal, dependency-free BibTeX reader. It handles what ORCID exports and the reference file contain:
 * brace- or quote-delimited values, nested braces ({{Title}}), bare numbers, multiple entries per string.
 * It deliberately does not interpret macros (@string) or cross-references.
 */

/** Parse a string with one or more BibTeX entries. Returns [{ type, key, fields, raw }]. */
export function parseBibtex(text) {
  const entries = [];
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf('@', i);
    if (at === -1) break;
    const head = /^@\s*([A-Za-z]+)\s*([{(])/.exec(text.slice(at, at + 64));
    if (!head) { i = at + 1; continue; }
    const open = head[2], close = open === '{' ? '}' : ')';
    const bodyStart = at + head[0].length;
    const end = matchClose(text, bodyStart - 1, open, close);
    const body = text.slice(bodyStart, end === -1 ? text.length : end);
    const type = head[1].toLowerCase();
    if (!['comment', 'string', 'preamble'].includes(type)) {
      const comma = body.indexOf(',');
      const key = (comma === -1 ? body : body.slice(0, comma)).trim();
      entries.push({ type, key, fields: comma === -1 ? {} : parseFields(body.slice(comma + 1)), raw: text.slice(at, (end === -1 ? text.length : end) + 1) });
    }
    i = end === -1 ? text.length : end + 1;
  }
  return entries;
}

/** Index of the delimiter closing the one at position `openIdx`; -1 if unbalanced. */
function matchClose(s, openIdx, open, close) {
  let depth = 0;
  for (let k = openIdx; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return k;
  }
  return -1;
}

function parseFields(s) {
  const fields = {};
  let i = 0;
  while (i < s.length) {
    const m = /\s*([A-Za-z][\w:-]*)\s*=\s*/y;
    m.lastIndex = i;
    const r = m.exec(s);
    if (!r) { i++; continue; }
    i = m.lastIndex;
    let value;
    if (s[i] === '{') {
      const end = matchClose(s, i, '{', '}');
      value = s.slice(i + 1, end === -1 ? s.length : end);
      i = end === -1 ? s.length : end + 1;
    } else if (s[i] === '"') {
      let k = i + 1;
      while (k < s.length && !(s[k] === '"' && s[k - 1] !== '\\')) k++;
      value = s.slice(i + 1, k);
      i = k + 1;
    } else {
      const k = s.slice(i).search(/[,\s}]/);
      const end = k === -1 ? s.length : i + k;
      value = s.slice(i, end);
      i = end;
    }
    fields[r[1].toLowerCase()] = value;
    const c = /\s*,?/y; c.lastIndex = i; c.exec(s); i = c.lastIndex;
  }
  return fields;
}

const ESC = { '\\&': '&', '\\%': '%', '\\_': '_', '\\#': '#', '\\$': '$' };

/** LaTeX accents as combining characters (\"u, \"{u}, \c{c}) and the letters that have a command of their own. */
const ACCENT = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a' };
const LETTER = { ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ' };
const decodeLatex = (s) => s
  // only where a letter with this accent exists: an escaped quotation mark (\"new\") or apostrophe (\'s) is not one and is reported
  .replace(/\\(?:(["'`^~=.])|([cvuHkr])(?=[\s{])\s*)(?:\{\\?([A-Za-z])\}|\\?([A-Za-z]))(?![\u0300-\u036f])/g, (all, mark, command, braced, bare, at, text) => {
    const letter = (braced ?? bare) + ACCENT[mark ?? command], one = letter.normalize('NFC');
    const genitive = mark === "'" && bare === 's' && !/[A-Za-z]/.test(text[at + all.length] ?? '');
    return [...one].length === 1 && !genitive ? one : all;
  })
  .replace(/\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i|j)(?![A-Za-z])\s*/g, (_, name) => LETTER[name]);

/** Unescape and strip braces, nothing else: for DOIs and addresses, in which every character counts. */
export const verbatim = (value) => String(value ?? '').replace(/\\[&%_#$]/g, (m) => ESC[m]).replace(/[{}]/g, '').trim();

/** Strip protective braces and resolve simple LaTeX so that a field can be shown or compared. Addresses stay as they are. */
export function clean(value) {
  if (value == null) return '';
  return String(value).split(/((?:https?:\/\/|doi:\s*10\.)\S+)/i)
    .map((part, i) => (i % 2 ? verbatim(part) : decodeLatex(part)
      .replace(/\\[&%_#$]/g, (m) => ESC[m]).replace(/[{}]/g, '')
      .replace(/\s*---\s*/g, ' — ').replace(/--/g, '–')))
    .join('').replace(/\s+/g, ' ').trim();
}

/** Split a BibTeX name list ("Family, Given and Family, Given") into trimmed strings. */
export function splitNames(value) {
  if (!value) return [];
  const out = [];
  let depth = 0, cur = '';
  const parts = String(value).split(/(\s+and\s+)/);
  for (const part of parts) {
    if (/^\s+and\s+$/.test(part) && depth === 0) { out.push(cur); cur = ''; continue; }
    for (const ch of part) { if (ch === '{') depth++; else if (ch === '}') depth--; }
    cur += part;
  }
  out.push(cur);
  return out.map(clean).filter(Boolean);
}

/** Heuristic for unresolved LaTeX commands, reported (not repaired) by the sync. */
export const hasLatexResidue = (s) => /\\[A-Za-z'"`^~]/.test(String(s ?? ''));
