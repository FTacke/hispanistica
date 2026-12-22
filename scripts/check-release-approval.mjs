#!/usr/bin/env node
/**
 * Gate of the deployment (deploy.yml), separate from the quality checks: publishing needs decisions that only the owner
 * can record. Exit 1 while the privacy statement has not been released (`privacyReviewed` in src/data/privacy.ts):
 * an unreviewed draft must not be published, with or without its draft notice.
 */
import { privacyReviewed } from '../src/data/privacy.ts';

if (!privacyReviewed) {
  console.error('Deployment blocked: the privacy statement is not released (src/data/privacy.ts, privacyReviewed).');
  process.exitCode = 1;
} else console.log('Privacy statement released.');
