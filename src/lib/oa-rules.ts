/**
 * Which open-access statement counts. In this order: a manual entry with "override", an open copy found by Unpaywall,
 * a manual entry, the "Open Access" marker of the ORCID note (only where there is no manual entry at all), then
 * Unpaywall's "no open copy". "unknown" is not "closed".
 */
export interface OaManual { status?: string; override?: boolean; license?: string | null; version?: string | null; landingPage?: string | null; pdf?: string | null; host?: string | null; verified?: string | null }
export interface OaLookup { status?: string; is_oa?: boolean; oa_status?: string; checkedAt?: string; best?: Record<string, any>; locations?: Record<string, any>[] }
export type OaState = 'open' | 'no-open-copy' | 'unknown';
export interface OaInfo {
  state: OaState;
  source?: 'unpaywall' | 'manual' | 'orcid-note';
  /** gold | hybrid | bronze | green | diamond | manual */
  status?: string;
  license?: string | null;
  /** publishedVersion | acceptedVersion | submittedVersion */
  version?: string | null;
  landingPage?: string | null;
  pdf?: string | null;
  host?: string | null;
  /** not yet confirmed by a human: mark only, no full-text link */
  unverified?: boolean;
  checkedAt?: string;
}

export function resolveOa(m: OaManual | undefined, u: OaLookup | undefined, noteSaysOpen = false): OaInfo {
  const fromManual = (e: OaManual): OaInfo => ({
    state: 'open', source: 'manual', status: 'manual', license: e.license ?? null, version: e.version ?? null,
    landingPage: e.landingPage ?? null, pdf: e.pdf ?? null, host: e.host ?? null, unverified: !e.verified
  });
  if (m?.override && m.status === 'open') return fromManual(m);
  if (u?.status === 'ok' && u.is_oa) {
    const b = u.best ?? u.locations?.[0] ?? {};
    return {
      state: 'open', source: 'unpaywall', status: u.oa_status, license: b.license ?? null, version: b.version ?? null,
      landingPage: b.landingPage ?? b.url ?? null, pdf: b.pdf ?? null, host: b.host ?? null, checkedAt: u.checkedAt
    };
  }
  if (m?.status === 'open') return fromManual(m);
  if (!m && noteSaysOpen) return { state: 'open', source: 'orcid-note', status: 'manual', unverified: true };
  if (u?.status === 'ok') return { state: 'no-open-copy', source: 'unpaywall', checkedAt: u.checkedAt };
  return { state: 'unknown' };
}
