// A job's salary is free text, and the list's Salary sort reads a number out of it (src/utils/jobSalary.js). Pinned here:
// letters that touch the number ('£40,000pa', '120000USD', '$45hr') do not cut it short.
// The other shapes (units, ranges, grouping) are in job-query.unit.mjs and r5-hunt6-salary-range-thousands.unit.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { salaryValue } from '../../src/utils/jobSalary.js';
import { sortJobs } from '../../src/utils/jobQuery.js';

const read = (cases) => assert.deepEqual(Object.keys(cases).map((text) => [text, salaryValue(text)]), Object.entries(cases));

test('letters that touch the number do not cut it short: how it is paid, a currency, brutto or netto', () => {
  read({
    '£40,000pa': 40000, // read as 40
    '120000USD': 120000, // read as 12,000
    '85.000PLN': 85000,
    '40,000p.a.': 40000,
    '€60kbrutto': 60000, // read as 60: the k counted only when nothing followed it
    '80keur': 80000,
    '60k-70kpa': 60000,
    '40,000pa - 50,000pa': 40000,
  });
});

test('a short number with other letters on it is still not an amount: the salary comes after it', () => {
  read({ '3rd party, $90,000': 90000, '1st year $100k': 100000, '50km from home, 60k': 60000, '5 months notice': 5, Competitive: null });
});

test('the Salary sort puts them among the others', () => {
  const jobs = ['£40,000pa', '$50,000', '120000USD', '$90k'].map((salary, n) => ({ id: String(n), salary }));
  assert.deepEqual(sortJobs(jobs, 'salary', 'asc').map((j) => j.salary), ['£40,000pa', '$50,000', '$90k', '120000USD']);
});
