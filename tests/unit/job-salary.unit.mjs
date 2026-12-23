// A job's salary is free text, and the list's Salary sort reads a number out of it (src/utils/jobSalary.js). Pinned here:
// letters that touch the number ('£40,000pa', '120000USD') do not cut it short, and pay by the hour, day, week or month
// counts for a year.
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
    '120kSEK': 120000, '150kPLN': 150000, '$90kyr': 90000, '$90kDOE': 90000, '£30kOTE': 30000,
  });
});

test('a short number with other letters on it is still not an amount: the salary comes after it', () => {
  read({ '3rd party, $90,000': 90000, '1st year $100k': 100000, '50km from home, 60k': 60000, '5 months notice': 5, Competitive: null });
});

test('the Salary sort puts them among the others', () => {
  const jobs = ['£40,000pa', '$50,000', '120000USD', '$90k'].map((salary, n) => ({ id: String(n), salary }));
  assert.deepEqual(sortJobs(jobs, 'salary', 'asc').map((j) => j.salary), ['£40,000pa', '$50,000', '$90k', '120000USD']);
});

test('pay by the hour, day, week or month counts for a year of it', () => {
  read({
    '$45/hr': 93600, '$45hr': 93600, '$45 an hour': 93600, '$40-50/hr': 83200, 'Hourly rate: $45': 93600, '£18.50 per hour': 38480,
    '£500 per day': 130000, '£500pd': 130000, '$1,000 weekly': 52000, '$1,000/week': 52000,
    '$6,000 / month': 72000, '₹80,000 pm': 960000, '£3000pcm': 36000, '€8k per month': 96000, '8kpm': 96000,
    '$45.00/hr - $55.00/hr': 93600, '$45/h-$60/h': 93600, '$50 (per hour)': 104000, '€5,000 (monthly)': 60000, 'Rs.50,000/- pm': 600000,
    '$5k/m': 60000, '£500 p/d': 130000, 'Day rate £550': 143000, '£550 day rate': 143000, 'Monthly salary: €5,000': 60000,
    '$2,000 bi-weekly': 52000, '$1,500 per fortnight': 39000, '$4,000 semi-monthly': 96000,
  });
});

test('and so does pay written in the words of the country it is in', () => {
  read({
    '4.500 €/Monat': 54000, '4.500 € monatlich': 54000, '€ 3.000 netto im Monat': 36000, '25 €/Std': 52000, '25 € pro Stunde': 52000,
    '60.000 €/a': 60000, '3 500 €/mois': 42000, '45 000 kr/mån': 540000, '180kr/h': 374400, '150zł/h': 312000,
  });
});

test('words that are not about this amount change nothing', () => {
  read({
    '$120,000 + $500 per month': 120000, '$90k, 3 days/week in the office': 90000, '£40,000 per annum': 40000, '£40,000 a year': 40000,
    '₹30 LPA': 3000000, 'PM role, $95k': 95000, '5 months notice': 5,
  });
});

// Any such word after the amount counted: '$95,000 plus hourly overtime' sorted as 197,600,000.
test('a yearly salary stays one when the rest of the text speaks of hours, days, weeks or months', () => {
  read({
    '£50,000 p.a. paid monthly': 50000, '$120,000/yr paid monthly': 120000, '$110,000 - $130,000 per year paid bi-weekly': 110000,
    '$120,000 paid monthly': 120000, 'Paid monthly, 90,000 EUR': 90000, 'Weekly pay: $90,000/yr': 90000, 'Monthly bonus; $90k': 90000,
    '$120k - 40 hours per week': 120000, '£30k - 37.5hrs/week': 30000, '£45k - 3 days per week in the office': 45000, '£45,000 (4 days per week)': 45000,
    '$90k plus monthly stipend': 90000, '$95,000 plus hourly overtime': 95000,
    '$140k / H1B sponsorship': 140000, '$140k / H-1B': 140000, '$120,000 / day shift': 120000, '$120k / M-F': 120000, '$90k / Hybrid': 90000, '$95k ad sales': 95000,
  });
});

test('a very long text is read as quickly as a short one, by its start', () => {
  const started = performance.now();
  assert.equal(salaryValue(`$90k ${'12,'.repeat(20000)}`), 90000);
  salaryValue('12,'.repeat(20000)); // took time by the square of its length
  assert.ok(performance.now() - started < 1000);
});

test('the Salary sort puts an hourly rate where its year belongs', () => {
  const jobs = ['$80,000', '$45/hr', '$100k', '$6,000/month'].map((salary, n) => ({ id: String(n), salary }));
  assert.deepEqual(sortJobs(jobs, 'salary', 'asc').map((j) => j.salary), ['$6,000/month', '$80,000', '$45/hr', '$100k']);
});
