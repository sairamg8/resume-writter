// A résumé downloads as Firstname_Lastname_Designation_resume (owner, 2026-12-24).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as names from '../../src/utils/exportFilename.js';

const name = (personal) => names.buildResumeFilename({ personal });

test('name, designation, then "resume"', () => {
  assert.equal(name({ name: 'Jane Doe', title: 'Data Engineer' }), 'Jane_Doe_Data_Engineer_resume');
  assert.equal(name({ name: 'Jane Doe', title: 'UI/UX Designer' }), 'Jane_Doe_UI-UX_Designer_resume');
});

test('a blank name or designation is left out', () => {
  assert.equal(name({ name: 'Jane Doe', title: ' ' }), 'Jane_Doe_resume');
  assert.equal(name({ name: '', title: 'Data Engineer' }), 'Data_Engineer_resume');
  assert.equal(name({}), 'resume');
  assert.equal(names.buildResumeFilename(null), 'resume');
});

test('a Windows device name is no file name', () => {
  assert.equal(name({ name: 'Con' }), 'Con_resume');
  assert.equal(name({ name: 'Nul.x' }), 'Nul_resume.x_resume');
});
