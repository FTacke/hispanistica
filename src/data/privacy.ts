/**
 * Visit statistics and the release state of the privacy statement. Details and backend settings: docs/privacy.md.
 */
export const statistics: {
  /**
   * 'consent': counted only after the visitor allows it (the cautious default until the legal question is settled).
   * 'direct': counted without asking; needs that legal assessment first. 'off': nothing is sent.
   */
  mode: 'consent' | 'direct' | 'off';
  endpoint: string;
  /** the only host names on which anything is ever sent */
  hosts: string[];
} = {
  mode: 'consent',
  endpoint: 'https://hispanistica.goatcounter.com/count',
  hosts: ['hispanistica.com', 'www.hispanistica.com']
};

/**
 * Set to true only after the privacy statement (src/pages/datenschutz.astro) has been reviewed and released by the
 * owner. While false, the page carries a draft notice in development and the deployment is blocked
 * (scripts/check-release-approval.mjs).
 */
export const privacyReviewed = false;
