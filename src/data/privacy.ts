/**
 * Visit statistics (switched off) and the release state of the privacy statement. Details and backend settings: docs/privacy.md.
 */
export const statistics: {
  /**
   * 'off' (current): nothing is counted and nothing is sent. 'direct': one count request per page view, without asking;
   * only after it has been established that this needs no consent (docs/privacy.md). There is no consent banner: the
   * owner does not want one.
   */
  mode: 'off' | 'direct';
  endpoint: string;
  /** the only host names on which anything is ever sent */
  hosts: string[];
} = {
  mode: 'off',
  endpoint: 'https://hispanistica.goatcounter.com/count',
  hosts: ['hispanistica.com', 'www.hispanistica.com']
};

/**
 * Set to true only after the privacy statement (src/pages/datenschutz.astro) has been reviewed and released by the
 * owner. While false, the page carries a draft notice in development and the deployment is blocked
 * (scripts/check-release-approval.mjs).
 * Released on 2026-12-22 by Felix Tacke as controller (statement without visit statistics).
 */
export const privacyReviewed = true;
