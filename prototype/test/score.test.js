import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreLead, band, statusOf, titleSimilarity, companyMatches } from '../src/score.js';

test('verification drives the score', () => {
  assert.equal(scoreLead({ emailScore: 70, verification: { status: 'valid', score: 96 } }), 96);
  assert.equal(scoreLead({ emailScore: 95, verification: { status: 'invalid', score: 0 } }), 0);
  assert.ok(scoreLead({ emailScore: 95, verification: { status: 'accept_all' } }) <= 75);
  assert.equal(scoreLead({ emailScore: 80, verification: { status: 'unknown' } }), 56);
  assert.equal(scoreLead({ emailScore: 72 }), 72);
  assert.equal(scoreLead({ emailScore: 90, verification: { status: 'valid' }, identityPenalty: 15 }), 75);
  assert.equal(scoreLead({}), 0);
});

test('bands and status', () => {
  assert.deepEqual([band(80), band(79), band(1), band(0)], ['high', 'medium', 'low', 'none']);
  assert.equal(statusOf({ email: 'a@b.c', verification: { status: 'valid' } }), 'verified');
  assert.equal(statusOf({ email: 'a@b.c', verification: { status: 'accept_all' } }), 'risky');
  assert.equal(statusOf({ email: 'a@b.c' }), 'unverified');
  assert.equal(statusOf({ email: '' }), 'not_found');
});

test('title similarity understands abbreviations and ignores rank words', () => {
  assert.equal(titleSimilarity('CTO', 'Chief Technology Officer'), 1);
  assert.equal(titleSimilarity('VP Sales', 'Head of Sales'), 1);
  assert.ok(titleSimilarity('Engineering Manager', 'Director of Engineering') >= 0.5);
  assert.ok(titleSimilarity('CTO', 'Chief Financial Officer') < 0.5);
  assert.ok(titleSimilarity('VP Sales', 'VP Marketing') < 0.5);
});

test('company match ignores legal suffixes', () => {
  assert.equal(companyMatches('Acme, Inc.', 'ACME'), true);
  assert.equal(companyMatches('Acme', 'Globex'), false);
  assert.equal(companyMatches('', 'Globex'), null);
});
