/**
 * Open-access information per work. Three sources, kept apart on disk and merged only here:
 *   data/oa/unpaywall.json        automatic lookup (scripts/oa/unpaywall.mjs), keyed by work id, DOI-based
 *   data/editorial/oa-manual.json manual additions and corrections (also for works without DOI, repository copies)
 * Semantics: "unknown" is NOT "closed". Only links are kept; no PDF is mirrored.
 */
import unpaywall from '../../data/oa/unpaywall.json';
import manual from '../../data/editorial/oa-manual.json';

export type OaState = 'open' | 'no-open-copy' | 'unknown';
export interface OaInfo {
  state: OaState;
  source?: 'unpaywall' | 'manual';
  /** gold | hybrid | bronze | green | diamond | manual */
  status?: string;
  license?: string | null;
  /** publishedVersion | acceptedVersion | submittedVersion */
  version?: string | null;
  landingPage?: string | null;
  pdf?: string | null;
  host?: string | null;
  /** manual entry not yet confirmed by a human */
  unverified?: boolean;
  checkedAt?: string;
}

const upItems = (unpaywall as any).items as Record<string, any>;
const manItems = (manual as any).items as Record<string, any>;

export const oaChecked: string | null = (unpaywall as any).meta?.fetchedAt ?? null;

export const versionLabel: Record<string, string> = {
  publishedVersion: 'published version',
  acceptedVersion: 'accepted manuscript',
  submittedVersion: 'preprint'
};

export function oaFor(id: string): OaInfo {
  const m = manItems[id];
  const u = upItems[id];
  const fromManual = (): OaInfo => ({
    state: 'open', source: 'manual', status: 'manual', license: m.license ?? null, version: m.version ?? null,
    landingPage: m.landingPage ?? null, pdf: m.pdf ?? null, host: m.host ?? null, unverified: !m.verified
  });
  if (m?.override && m.status === 'open') return fromManual();
  if (u?.status === 'ok' && u.is_oa) {
    const b = u.best ?? u.locations?.[0] ?? {};
    return {
      state: 'open', source: 'unpaywall', status: u.oa_status, license: b.license ?? null, version: b.version ?? null,
      landingPage: b.landingPage ?? b.url ?? null, pdf: b.pdf ?? null, host: b.host ?? null, checkedAt: u.checkedAt
    };
  }
  if (m && m.status === 'open') return fromManual();
  if (u?.status === 'ok') return { state: 'no-open-copy', source: 'unpaywall', checkedAt: u.checkedAt };
  return { state: 'unknown' };
}

/** Human-readable detail for the title attribute / screen readers. */
export function oaDetail(o: OaInfo): string {
  if (o.state !== 'open') return '';
  const parts = ['Open access'];
  if (o.status && o.status !== 'manual') parts.push(o.status);
  if (o.license) parts.push(o.license.toUpperCase().replace(/-/g, ' '));
  if (o.version) parts.push(versionLabel[o.version] ?? o.version);
  parts.push(o.source === 'manual' ? (o.unverified ? 'author information, not yet verified' : 'manually verified') : 'via Unpaywall');
  return parts.join(' · ');
}
