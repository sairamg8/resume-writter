// The Job Map by the day a role was posted (src/utils/jobMapData.js): the "Past week / Past month" filter and the
// "Newest first" order. A role with no date is in neither filter and comes last; data of an earlier crawl has none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkData, filterRows, filtersFor, newestFirst } from '../../src/utils/jobMapData.js';

const TODAY = '2026-12-23';
const role = (title, posted) => [0, 'engineering', 'ui', 'senior', title, 'Springfield', `https://acme.example/${title}`, '', 0, ...(posted === undefined ? [] : [[], [], posted])];
const rows = [role('Undated', ''), role('Old', '2026-10-01'), role('Week', '2026-12-16'), role('Earlier'), role('Month', '2026-11-23'), role('Day after', '2026-12-15'), role('New', '2026-12-23')];
const titles = (list) => list.map((r) => r[4]);
const within = (posted) => titles(filterRows(rows, [['Acme']], { posted, today: TODAY }));

test('past week and past month keep the roles posted 7 and 30 days ago or later', () => {
  assert.deepEqual(within('week'), ['Week', 'New']);
  assert.deepEqual(within('month'), ['Week', 'Month', 'Day after', 'New']);
  assert.equal(within('').length, rows.length);
});

test('newest first, the ones with no date last and in their order', () => {
  assert.deepEqual(titles(newestFirst(rows)), ['New', 'Week', 'Day after', 'Month', 'Old', 'Undated', 'Earlier']);
  assert.equal(rows[0][4], 'Undated', 'the list it was given stays as it was');
});

test('a posted filter picked in a country with dates is dropped for one that has none', () => {
  assert.equal(filtersFor(rows, { posted: 'week' }).posted, 'week');
  assert.equal(filtersFor([role('Undated', ''), role('Earlier')], { posted: 'week' }).posted, '');
});

test('a data file with the date in its rows is taken', () => {
  assert.equal(checkData({ meta: { counts: { US: 7 }, companies: [] }, chunks: { 'US-0': rows } }), '');
});
