/**
 * Cleaning of externally supplied text (Crossref puts HTML into titles). Only PAIRED, known tags are treated as markup:
 * angle brackets are also linguistic notation (graphemes such as <b>) and must survive. Nothing is ever rendered as HTML.
 */
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
export const decodeEntities = (s) => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? m;
  const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
});

const PAIR = /<(i|em|b|strong|u|sub|sup|span|small|sc|scp|title|(?:jats|mml):[a-z]+)(?:\s[^<>]*)?>([\s\S]*?)<\/\1\s*>/gi;
const eachPair = (value, replace) => {
  let out = decodeEntities(value), before;
  do { before = out; out = out.replace(PAIR, (_, tag, inner) => replace(tag.toLowerCase().replace(/^.*:/, ''), inner)); } while (out !== before);
  return out.replace(/<br\s*\/?>/gi, ' ');
};
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

/** Plain text for keys, search and metadata, and the same with italics as *…* (null if there are none). */
export function cleanText(value) {
  if (value == null) return { plain: value, markup: null };
  let italics = false;
  const marked = tidy(eachPair(value, (tag, inner) => {
    if (tag !== 'i' && tag !== 'em' && tag !== 'italic') return inner;
    italics = true;
    return `*${inner.replace(/\*/g, '')}*`;
  }));
  return italics ? { plain: marked.replace(/\*/g, ''), markup: marked } : { plain: marked, markup: null };
}

/** The same for a BibTeX record: HTML becomes the LaTeX command, everything else stays as it is. */
export function cleanBibtex(citation) {
  if (!citation || !/<\/?[a-z]|&[#a-z0-9]+;/i.test(citation)) return citation;
  const command = { i: 'textit', em: 'textit', italic: 'textit', b: 'textbf', strong: 'textbf', sup: 'textsuperscript', sub: 'textsubscript' };
  return eachPair(citation, (tag, inner) => (command[tag] ? `\\${command[tag]}{${inner}}` : inner)).replace(/(?<!\\)&/g, '\\&');
}
