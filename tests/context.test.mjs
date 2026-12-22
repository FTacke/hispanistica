/** Bibliographic context on the home page. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bibContext } from '../src/lib/context.ts';

const work = (type, extra = {}) => ({ type, container: null, publisher: null, doi: null, ...extra });

test('context depends on the type', () => {
  assert.deepEqual(bibContext(work('edited', { publisher: 'P', container: 'J' })), { text: 'P', italic: false });
  assert.deepEqual(bibContext(work('article', { container: 'Journal', publisher: 'P' })), { text: 'Journal', italic: true });
  assert.deepEqual(bibContext(work('chapter', { container: 'Volume' })), { text: 'Volume', italic: true });
  assert.deepEqual(bibContext(work('dataset', { doi: '10.5281/zenodo.1' })), { text: 'Zenodo', italic: false });
});

test('nothing is invented', () => {
  assert.equal(bibContext(work('monograph')), null);
  assert.equal(bibContext(work('dataset', { doi: '10.1000/x' })), null);
  assert.equal(bibContext(work('article')), null);
});
