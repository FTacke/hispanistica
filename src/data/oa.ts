/**
 * Open-access information per work. Sources kept apart on disk and merged only here (rule: lib/oa-rules.ts):
 *   data/oa/unpaywall.json        automatic lookup (scripts/oa/unpaywall.mjs), keyed by work id, DOI-based
 *   data/editorial/oa-manual.json manual additions and corrections (also for works without DOI, repository copies)
 *   the "Open Access" marker in the note of the ORCID record (lib/bibnote.ts)
 * Semantics: "unknown" is NOT "closed". Only links are kept; no PDF is mirrored.
 */
import unpaywall from '../../data/oa/unpaywall.json';
import manual from '../../data/editorial/oa-manual.json';
import { resolveOa, type OaInfo, type OaState } from '../lib/oa-rules';

export type { OaInfo, OaState };

const upItems = (unpaywall as any).items as Record<string, any>;
const manItems = (manual as any).items as Record<string, any>;

export const versionLabel: Record<string, string> = {
  publishedVersion: 'published version',
  acceptedVersion: 'accepted manuscript',
  submittedVersion: 'preprint'
};

/** A stored lookup counts only for the DOI it was made for. */
export const oaFor = (id: string, doi: string | null, noteSaysOpen = false): OaInfo =>
  resolveOa(manItems[id], upItems[id]?.doi === doi ? upItems[id] : undefined, noteSaysOpen);

/** Human-readable detail for the title attribute / screen readers. */
export function oaDetail(o: OaInfo): string {
  if (o.state !== 'open') return '';
  const parts = ['Open access'];
  if (o.status && o.status !== 'manual') parts.push(o.status);
  if (o.license) parts.push(o.license.toUpperCase().replace(/-/g, ' '));
  if (o.version) parts.push(versionLabel[o.version] ?? o.version);
  if (o.source === 'orcid-note') parts.push('stated in the ORCID record, not yet verified');
  else parts.push(o.source === 'manual' ? (o.unverified ? 'author information, not yet verified' : 'manually verified') : 'via Unpaywall');
  return parts.join(' · ');
}
