// Whose job board is it (tools/job-map/employers.mjs)? Defect: boards were guessed from a company's name or website and believed, so a
// board another company runs under that name gave its roles to the wrong one, or to several at once. The companies here are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardEmployer, boardKey, cleanEmployer, isInternalBoard, namesOverlap, sameEmployer } from '../../tools/job-map/employers.mjs';

test('cleanEmployer: what a board adds to its company\'s name goes, the name stays', () => {
  for (const [raw, name] of [
    ['Fleetwise Jobs', 'Fleetwise'], ['Careers at Tidal', 'Tidal'], ['Rankhacker Careers', 'Rankhacker'], ['Interno Carreiras', 'Interno'], ['Werk Karriere', 'Werk'],
    ['Acme Job Board', 'Acme'], ['Acme - Careers', 'Acme'], ['Zeitig AI (YC S24) Jobs', 'Zeitig AI'], ['Pocketry (YC W26)', 'Pocketry'], ['Cobble Energy`', 'Cobble Energy'], ['  Two   Words ', 'Two Words'],
    ['Clipjob', 'Clipjob'], ['Job&Talente', 'Job&Talente'], ['Greenboard', 'Greenboard'], ['Careers', 'Careers'], ['', ''], [null, ''],
  ]) assert.equal(cleanEmployer(raw), name, String(raw));
});

test('sameEmployer: case, accents, punctuation and legal forms do not matter', () => {
  for (const [a, b] of [
    ['Acme', 'ACME, Inc.'], ['Würz GmbH', 'WURZ'], ['Acme Group', 'Acme Holdings'], ['Smith & Sons', 'Smith and Sons Ltd'], ["Miller's", 'Millers'], ['Acme S.A.', 'Acme'],
    ['PayDesk', 'Pay Desk'], ['Søren Łąka', 'Soren Laka'], ['株式会社', '株式会社'],
  ]) assert.equal(sameEmployer(a, b), true, `${a} / ${b}`);
});

test('sameEmployer: the board may add generic words, nothing else', () => {
  for (const b of ['Acme Technologies', 'Acme Bank', 'Acme Group', 'Acme.ai', 'Acme Ireland', 'Acme Financial, Inc']) assert.equal(sameEmployer('Acme', b), true, b);
  for (const [a, b] of [
    ['Avia India', 'Avia'], ['Avia Liquide', 'Avia'], ['TTS', 'Thornfield Trust Services'], ['AFC Ajaccio', 'Ajaccio Systems'], ['Capital Uno', 'capitaluno.com'],
    ['Krypton AG', 'Krypton.com'], ['Agency', 'Meridian'], ['Acme', 'Acme Skis'], ['Acme', 'Acmetrics'], ['Si Bank', 'Si LLC'], ['Acme', ''], ['', ''.padEnd(3, '-')],
  ]) assert.equal(sameEmployer(a, b), false, `${a} / ${b}`);
});

test('namesOverlap: a shorter form of the same name, never one shared everyday word', () => {
  for (const [a, b] of [['Figura AI', 'Figura'], ['Abbo (Ireland)', 'Abbo'], ['Vasto Data', 'Vasto'], ['Dowe Egbert', 'JACOB DOWE EGBERT'], ['Metal International', 'Metal']]) assert.equal(namesOverlap(a, b), true, `${a} / ${b}`);
  for (const [a, b] of [['Avia India', 'Avia'], ['AFC Ajaccio', 'Ajaccio Systems'], ['Si Bank', 'Si LLC'], ['Agency', 'Meridian'], ['', '']]) assert.equal(namesOverlap(a, b), false, `${a} / ${b}`);
});

test('boardEmployer: the name most rows carry, or none', () => {
  assert.equal(boardEmployer([{ employer: 'A' }, { employer: 'B ' }, { employer: 'B' }, {}]), 'B');
  assert.equal(boardEmployer([{}, { employer: '' }, { employer: null }]), '');
  assert.equal(boardEmployer(undefined), '');
});

test('isInternalBoard and boardKey', () => {
  assert.equal(isInternalBoard('Z - Acme Internal Job Board (Approval Needed for Use)'), true);
  assert.equal(isInternalBoard('Acme International Jobs'), false);
  assert.equal(isInternalBoard(undefined), false);
  assert.equal(boardKey({ ats: 'lever', slug: ' Acme ' }), boardKey({ ats: 'lever', slug: 'acme' }));
  assert.notEqual(boardKey({ ats: 'lever', slug: 'acme' }), boardKey({ ats: 'ashby', slug: 'acme' }));
});
