/**
 * The free-text `note` of an ORCID/BibTeX record, parts separated by ";". Only two kinds of parts have an effect:
 *  - the marker "Open Access" (author information; see oa-rules.ts),
 *  - statements about another publication of the same work (second publication, reprint, translation), which are
 *    shown below the metadata line.
 * Everything else (classification words, remarks on the volume, internal notes) is never shown as a note.
 */
export interface Hint { lead: string; venue: string; rest: string; href: string | null }

const RELATION = /^(?:also (?:published|appeared)(?: in| as)?|reprint(?:ed)?(?: in)?|translat(?:ed|ion)(?: (?:as|in|into))?|auch erschienen(?: in)?|zweitveröffentlich(?:ung|t)(?: in)?|nachdruck(?: in)?|wiederabdruck(?: in)?|también publicad[oa](?: en)?|reimpres(?:o|ión)(?: en)?|traducción(?: en| al)?|également publié(?: dans)?|réimpression(?: dans)?|traduction(?: en)?)(?![\p{L}])\s*:?\s*/iu;
const trim = (s: string) => s.replace(/[\s:,.]+$/, '').trim();

export function parseNote(note: string | null | undefined): { openAccess: boolean; hints: Hint[] } {
  const parts = String(note ?? '').split(/\s*;\s*/).map((p) => p.trim()).filter(Boolean);
  const hints = parts.flatMap((part): Hint[] => {
    if (!RELATION.test(part)) return [];
    const url = /https?:\/\/[^\s<>"]+/.exec(part)?.[0];
    const doi = /\bdoi:\s*(10\.\d{4,9}\/\S+)/i.exec(part)?.[1];
    const text = trim(part.replace(url ?? '', '').replace(/\bdoi:\s*10\.\d{4,9}\/\S+/i, ''));
    const lead = RELATION.exec(text)?.[0] ?? '';
    const body = text.slice(lead.length);
    if (!body) return [];
    // the name of the journal or volume, then numbers, year, editors
    const cut = body.search(/\s*(?:\d|\(|,)/);
    return [{
      lead: trim(lead),
      venue: cut > 0 ? body.slice(0, cut) : body,
      rest: cut > 0 ? body.slice(cut) : '',
      href: url ? url.replace(/[.,)]+$/, '') : doi ? `https://doi.org/${trim(doi)}` : null
    }];
  });
  return { openAccess: parts.some((p) => /^open access\.?$/i.test(p)), hints };
}

/**
 * The BibTeX record as offered on the site. The free-text `note` (or `annote`) of the ORCID entry holds working remarks; of it only
 * the statements about another publication are kept, the same ones the page shows.
 */
export function publicBibtex(citation: string): string {
  let out = citation;
  const kept: string[] = [];
  const field = /,\s*(?:note|annote|annotation)\s*=\s*/i;
  for (let m = field.exec(out); m; m = field.exec(out)) {
    let i = m.index + m[0].length;
    const open = out[i];
    let value = '';
    if (open === '{' || open === '"') {
      let depth = 0, k = i;
      for (; k < out.length; k++) {
        const c = out[k];
        if (c === '\\') { k++; continue; }
        if (open === '{') { if (c === '{') depth++; else if (c === '}' && --depth === 0) break; }
        else if (k > i && c === '"') break;
      }
      value = out.slice(i + 1, k);
      i = k + 1;
    } else {
      const end = out.slice(i).search(/[,}]/);
      value = out.slice(i, end < 0 ? out.length : i + end);
      i += value.length;
    }
    kept.push(...value.replace(/\s+/g, ' ').split(';').map((p) => p.trim()).filter((p) => RELATION.test(p)));
    out = out.slice(0, m.index) + out.slice(i);
  }
  return kept.length ? out.replace(/\s*\}\s*$/, `,\n  note={${kept.join('; ')}}\n}`) : out;
}
