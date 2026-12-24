// A certificate whose own name holds a spaced dash ("Cloud Foundations — Data Track", issued by Northwind
// Academy) exports as "Cloud Foundations — Data Track — Northwind Academy". The import split it at the first
// dash: the name lost "Data Track", which became the issuer, and the real issuer went to "Additional
// Information". The last field is the issuer now. All records here are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumeFromText } from '../../src/utils/importText.js';

/** The one certificate read from `line`, and whether anything was set aside. */
function read(line) {
  const r = resumeFromText(`Ana Ruiz\nana@example.com\n\nCERTIFICATIONS\n${line}\n`);
  const items = r.sections.filter((s) => s.type === 'certifications').flatMap((s) => s.items);
  assert.equal(items.length, 1, line);
  const aside = r.sections.filter((s) => s.title === 'Additional Information').flatMap((s) => s.items);
  return { ...items[0], aside: aside.map((i) => i.description).join('') };
}

test('a dash in the name stays in the name, and the last field is the issuer', () => {
  for (const [line, name] of [
    ['Cloud Foundations — Data Track — Northwind Academy\t2023', 'Cloud Foundations — Data Track'], // PDF and Word
    ['Cloud Foundations — Data Track — Northwind Academy · ID: NW-1042\t2023', 'Cloud Foundations — Data Track'],
    ['Cloud Foundations — Data Track - Northwind Academy - 2023', 'Cloud Foundations — Data Track'], // ATS text
    ['Cloud Foundations - Data Track — Northwind Academy\t2023', 'Cloud Foundations - Data Track'],
    ['Cloud — Data — Track Two — Northwind Academy\t2023', 'Cloud — Data — Track Two'],
  ]) {
    const c = read(line);
    assert.deepEqual([c.name, c.issuer, c.date, c.aside], [name, 'Northwind Academy', '2023', ''], line);
  }
  assert.equal(read('Cloud Foundations — Data Track — Northwind Academy · ID: NW-1042\t2023').credentialId, 'NW-1042');
});

test('name, issuer and date a line each (the Sidebar): the dash is the name\'s, the issuer is the line under it', () => {
  for (const [lines, id] of [['Cloud Foundations — Data Track\nNorthwind Academy\nJun 2022', ''],
    ['Cloud Foundations — Data Track\nNorthwind Academy\nJun 2022 – Jun 2025\nID: NW-1042', 'NW-1042']]) {
    const c = read(lines);
    assert.deepEqual([c.name, c.issuer, c.date, c.credentialId, c.aside], ['Cloud Foundations — Data Track', 'Northwind Academy', 'Jun 2022', id, ''], lines);
  }
  // A dated line keeps its own reading: the issuer after its dash.
  const c = read('PMP – Project Management Institute, 2021');
  assert.deepEqual([c.name, c.issuer], ['PMP', 'Project Management Institute']);
});

test('a level that ends the name is no issuer', () => {
  const c = read('Cloud Foundations — Data Track — Associate\t2023');
  assert.deepEqual([c.name, c.issuer, c.aside], ['Cloud Foundations — Data Track — Associate', '', '']);
});

test('a number or an address after the issuer is not the issuer', () => {
  const numbered = read('PMP – Project Management Institute – Credential 1234567 (2021)');
  assert.deepEqual([numbered.name, numbered.issuer], ['PMP', 'Project Management Institute']);
  assert.match(numbered.aside, /Credential 1234567/);
  const linked = read('PMP — Project Management Institute — https://example.org/pmp\t2021');
  assert.deepEqual([linked.name, linked.issuer, linked.url], ['PMP', 'Project Management Institute', 'https://example.org/pmp']);
});
