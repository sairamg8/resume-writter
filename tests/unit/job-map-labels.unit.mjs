// The Job Map's words for countries and dates (src/components/jobmap/labels.js), the dates read on a fixed day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, countryName, postedLabel } from '../../src/components/jobmap/labels.js';

const TODAY = '2026-12-23';
const row = (posted) => [0, 'engineering', 'ui', 'senior', 'Engineer', 'Springfield', 'https://acme.example/1', '', 0, [], [], posted];

test('countryName: names for codes, words for the crawler\'s own groups, else the code itself', () => {
  assert.deepEqual(['DE', 'IN', 'US', 'GB'].map(countryName), ['Germany', 'India', 'United States', 'United Kingdom']);
  assert.deepEqual(['EUROPE', 'REMOTE', 'OTHER'].map(countryName), ['Europe (country not stated)', 'Remote (anywhere)', 'Other']);
  assert.deepEqual(['ATLANTIS', '', 'constructor'].map(countryName), ['ATLANTIS', '', 'constructor']);
});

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
