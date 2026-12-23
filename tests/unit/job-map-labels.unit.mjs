// The Job Map's words for dates (src/components/jobmap/labels.js), read on a fixed day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, postedLabel } from '../../src/components/jobmap/labels.js';

const TODAY = '2026-12-23';
const row = (posted) => [0, 'engineering', 'ui', 'senior', 'Engineer', 'Springfield', 'https://acme.example/1', '', 0, [], [], posted];

test('ago says days in words, and months past two of them', () => {
  assert.deepEqual([0, 1, 2, 14, 59, 60, 200].map(ago), ['today', 'yesterday', '2 days ago', '14 days ago', '59 days ago', '2 months ago', '6 months ago']);
});

test('postedLabel names the day a role was posted, across a month and a year', () => {
  assert.equal(postedLabel(row('2026-12-20'), TODAY), 'Posted 3 days ago');
  assert.equal(postedLabel(row('2026-12-23'), TODAY), 'Posted today');
  assert.equal(postedLabel(row('2026-12-24'), TODAY), 'Posted today', 'a board a time zone ahead');
  assert.equal(postedLabel(row('2025-12-30'), '2026-01-02'), 'Posted 3 days ago');
});

test('a role with no date, or one that is no date, says nothing', () => {
  for (const none of ['', undefined, null, 'yesterday', '2026-13-40', 20261220]) assert.equal(postedLabel(row(none), TODAY), '', String(none));
  assert.equal(postedLabel(row('2026-12-20').slice(0, 9), TODAY), '', 'a row of an earlier crawl');
});
