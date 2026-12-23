// How the Job Map reads a role from its title and address (tools/job-map/lib.mjs): the function it is filed under,
// its level, the kind of engineering job, and that none of it comes from the employer's name or web address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../../tools/job-map/lib.mjs';

const read = (title, over = {}) => classify({ title, location: 'Oslo, Norway', url: '', ...over });
const check = (field, table) => { for (const [value, titles] of Object.entries(table)) for (const t of titles) assert.equal(read(t)[field], value, t); };

// ---- function ---------------------------------------------------------------------------------------------------

test('function: a word stem counts with its endings', () => {
  check('fn', {
    hr: ['Senior Recruiter', 'Technical Recruiter, EMEA', 'Technical Sourcer', 'Recruitment Coordinator'],
    finance: ['Finance Manager', 'Financial Analyst', 'Accounts Payable Specialist', 'Bookkeeper'],
    risk: ['Senior Underwriter', 'Actuarial Analyst'],
    data: ['Quantitative Researcher', 'Senior Research Statistician', 'Biostatistician'],
    ops: ['Contracts Administrator', 'Administrative Assistant'],
    sales: ['Partnerships Manager', 'Account Director'],
    marketing: ['Student Marketeer', 'Product Marketer'],
    engineering: ['Engineering Manager', 'Director of Engineering', 'Systems Administrator'],
  });
});

test('function: AI, ML, analytics and BI say what a role works on, not what it is', () => {
  check('fn', {
    engineering: ['Software Engineer, AI', 'Staff Software Engineer, Agentic Analytics', 'Applied AI Engineer', 'Senior Software Engineer, Machine Learning Platform'],
    sales: ['Account Executive, AI', 'Digital Native AI Account Executive'],
    marketing: ['AI Product Marketing Manager', 'Marketing Analytics Manager'],
    product: ['Senior Product Manager, AI Platform'],
    design: ['Staff Product Designer, AI Agents'],
    data: ['Machine Learning Engineer', 'ML Engineer', 'Analytics Engineer', 'Data Scientist', 'Manager, Data Engineering', 'Head of AI', 'AI Researcher', 'Director, Analytics'],
  });
});

test('function: a recruiter is HR whatever they hire for, and a look-alike word is no match', () => {
  check('fn', {
    hr: ['Recruiter, Machine Learning', 'Sales Recruiter', 'Engineering Recruiter', 'Technical Recruiter - Software Engineering'],
    engineering: ['Quantum Engineer', 'Senior Software Engineer, Recruiting'],
    sales: ['Account Executive, Financial Services'],
    other: ['Nurse', 'Chef de Partie'],
  });
});
