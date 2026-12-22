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

/** Strip protective braces and unescape simple LaTeX so that a field can be shown or compared. */
export function clean(value) {
  if (value == null) return '';
  let v = String(value);
  v = v.replace(/\\[&%_#$]/g, (m) => ESC[m]);
  v = v.replace(/[{}]/g, '');
  v = v.replace(/\s*---\s*/g, ' — ').replace(/--/g, '–');
  return v.replace(/\s+/g, ' ').trim();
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
