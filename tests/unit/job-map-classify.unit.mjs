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

// ---- level ------------------------------------------------------------------------------------------------------

test('level: directors, vice presidents, heads and officers are above staff, whatever stands before the word', () => {
  check('level', {
    'director+': ['Associate Director, Global Partnerships', 'Senior Director of Engineering', 'Vice President, Sales', 'SVP Marketing', 'Head of Design', 'Associate General Counsel', 'Managing Director', 'Chief Financial Officer', 'Chief Information Security Officer'],
    unspecified: ['Executive Assistant to the VP', 'Engineer, Office of the VP', 'Chief of Staff', 'Chief of Staff to the General Counsel'],
  });
});

test('level: "staff" is a rank only in engineering, data, design and product', () => {
  check('level', {
    'staff+': ['Staff Software Engineer', 'Senior Staff Data Scientist', 'Staff Product Designer', 'Staff Product Manager', 'Principal Recruiter', 'Solutions Architect'],
    unspecified: ['Staff Nurse', 'Staff Psychiatrist', 'Staff Accountant', 'Member of Technical Staff (Software Engineer)', 'Production Staff'],
    senior: ['Senior Member of Technical Staff'],
  });
});

test('level: students and first jobs', () => {
  check('level', {
    intern: ['Working Student - Marketing', 'Werkstudent (m/w/d) IT', 'Praktikum Maschinenbau', 'Praktikantin Marketing', 'Pflichtpraktikum HR', 'Berufsausbildung Kaufmann (m/w/d)', 'Stage - Account Manager', 'Software Engineer Intern'],
    junior: ['Jr. Developer', 'Analista de Compras Jr', 'Software Engineer, New Grad', 'Graduate Analyst', 'Engineer, Early Career', 'Sales Associate'],
    senior: ['Senior Associate, Audit', 'Early Stage Lead Engineer'],
    unspecified: ['Internal Auditor', 'Early Stage Histopathology Manager'],
  });
});

test('level: a roman numeral after the job is its grade', () => {
  check('level', {
    junior: ['Software Engineer I', 'Engineer I, Field Service', 'Analyst I (Microbiology)', 'Scientist I/II'],
    mid: ['Software Engineer II', 'Clinical Research Associate II', 'Product Manager II, Payments', 'Backend Engineer (Mid-Level)'],
    senior: ['Software Engineer III', 'Equipment Technician IV', 'Senior Engineer II'],
    unspecified: ['Marketing Executive A&I Mexico', 'ASISTENT PRODEJE V PRODEJNE', 'Account Executive, Mid-Market'],
  });
});

test('level: finding leads is not leading', () => {
  check('level', { unspecified: ['Marketing Specialist, Lead Generation', 'Lead Gen Specialist'], senior: ['Lead Engineer', 'Team Lead, Support'] });
});
