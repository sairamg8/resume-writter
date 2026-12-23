// How the Job Map reads a role from its title and address (tools/job-map/lib.mjs): the function it is filed under,
// its level, the kind of engineering job, and that none of it comes from the employer's name or web address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, extractTags, position, roleWords } from '../../tools/job-map/lib.mjs';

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

test('function: a seller and a product manager are that, whatever they sell or build', () => {
  check('fn', {
    sales: ['Enterprise Account Executive, Legal', 'Account Executive, Billing', 'Account Executive, Fraud & Risk', 'Technical Account Manager Architect', 'Key Account Manager (Talent Pool)'],
    product: ['Senior Product Manager, Compliance', 'Senior Software Product Manager', 'Product Owner, Data Governance', 'Product Manager, Developer Experience'],
    hr: ['Recruiter, Account Executive Hiring'],
    marketing: ['Product Marketing Manager'],
  });
});

test('function: who runs products, programs or projects is in product, however the title puts it', () => {
  check('fn', {
    product: ['Director of Product Management, Security', 'Product Management Intern', 'Head of Product', 'VP, Product', 'VP of Product, Cloud', 'Chief Product Officer', 'Senior Product Director', 'Senior Manager, Program Management', 'Project Management Specialist'],
    marketing: ['Director of Product Marketing'],
    engineering: ['Head of Product Engineering'],
    other: ['Director of Product Security'],
  });
});

test('function: an AI trainer is no data role, a member of technical staff is an engineer unless the title says more', () => {
  check('fn', {
    other: ['Hindi Language Specialist - Freelance AI Trainer Project', 'AI Training Generalist', 'AI Tutor'],
    engineering: ['Member of Technical Staff', 'Sr. Member of Technical Staff - Platform', 'AI Training Infrastructure Engineer'],
    data: ['Member of Technical Staff (Data Scientist)', 'Member of Technical Staff (AI Researcher)'],
  });
});

// ---- level ------------------------------------------------------------------------------------------------------

test('level: directors, vice presidents, heads and officers are above staff, whatever stands before the word', () => {
  check('level', {
    'director+': ['Associate Director, Global Partnerships', 'Senior Director of Engineering', 'Vice President, Sales', 'SVP Marketing', 'Head of Design', 'Associate General Counsel', 'Managing Director', 'Chief Financial Officer', 'Chief Information Security Officer'],
    unspecified: ['Executive Assistant to the VP', 'Engineer, Office of the VP', 'Chief of Staff', 'Chief of Staff to the General Counsel'],
  });
});

test('level: "staff" before the job is a rank, someone on the staff has none', () => {
  check('level', {
    'staff+': ['Staff Software Engineer', 'Senior Staff Data Scientist', 'Staff Product Designer', 'Staff Product Manager', 'Principal Recruiter', 'Solutions Architect',
      'Platform Staff Engineer', 'Staff Recruiter', 'Senior Staff Product Marketing Manager', 'Staff, Fraud Risk Strategy', ' Staff Technical Writer', 'Social Media Specialist (Senior/Staff)', 'Staff Security Compliance Analyst'],
    unspecified: ['Staff Nurse', 'Staff Psychiatrist', 'Staff Accountant', 'Member of Technical Staff (Software Engineer)', 'Production Staff',
      'Staff Property Accountant', 'Event Marketing Staff', 'Member of Operations Staff', 'Member of Data Staff (Data Scientist)', 'Chief-of-Staff'],
    senior: ['Senior Member of Technical Staff'],
  });
});

test('level: students and first jobs', () => {
  check('level', {
    intern: ['Working Student - Marketing', 'Werkstudent (m/w/d) IT', 'Praktikum Maschinenbau', 'Praktikantin Marketing', 'Pflichtpraktikum HR', 'Berufsausbildung Kaufmann (m/w/d)', 'Stage - Account Manager', 'Software Engineer Intern'],
    junior: ['Entry Level Analyst', 'Jr. Developer', 'Analista de Compras Jr', 'Software Engineer, New Grad', 'Graduate Analyst', 'Engineer, Early Career', 'Sales Associate'],
    senior: ['Senior Associate, Audit', 'Early Stage Lead Engineer'],
    unspecified: ['Internal Auditor', 'Early Stage Histopathology Manager', 'Data Entry Clerk'],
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

// ---- the words of the address -------------------------------------------------------------------------------------

test('roleWords: only the part of the address that describes the role', () => {
  const table = {
    'https://www.example.ai/careers/senior-react-developer?gh_jid=12&team=python#apply': 'careers senior react developer',
    'https://boards.greenhouse.io/databricks/jobs/123': 'jobs 123',
    'https://job-boards.eu.greenhouse.io/figma/jobs/123': 'jobs 123',
    'https://jobs.lever.co/mongodb/77': '77',
    'https://jobs.smartrecruiters.com/Figma/99-java-developer': '99 java developer',
    'https://www.example.com/jobs/companies/kafka-gmbh/linux-admin-1': 'jobs companies linux admin 1',
    'https://acme.wd5.myworkdayjobs.com/en-US/Docker_Careers/job/Berlin/Data-Engineer_R1': 'Data Engineer R1',
    'https://example.com/100%-remote/java%20dev': '100% remote java dev',
  };
  for (const [url, words] of Object.entries(table)) assert.equal(roleWords(url), words, url);
  for (const bad of ['', null, undefined, 'no address']) assert.equal(roleWords(bad), '', String(bad));
});

test('the employer\'s web address does not decide the function, the tags or the position', () => {
  assert.equal(read('Vehicle Operator', { url: 'https://nuro-example.ai/careers/42' }).fn, 'other');
  assert.deepEqual(read('Account Executive', { url: 'https://boards.greenhouse.io/databricks/jobs/1' }).skills, []);
  assert.deepEqual(extractTags({ title: 'Recruiter', url: 'https://jobs.lever.co/mongodb/2' }).skills, []);
  assert.equal(position({ title: 'Software Engineer', url: 'https://example.com/companies/acme-services/jobs/software-engineer?utm_source=api' }), 'software');
  assert.equal(read('Engineer', { url: 'https://boards.greenhouse.io/java/jobs/1' }).track, 'other-eng');
});

test('the role\'s own words in the address still count', () => {
  assert.equal(read('Join us', { url: 'https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Berlin/Data-Engineer_R1' }).fn, 'data');
  assert.equal(read('Engineer', { url: 'https://example.com/jobs/java-engineer-4' }).track, 'java');
  assert.equal(position({ title: 'Engineer', url: 'https://example.com/jobs/front-end-engineer' }), 'frontend');
});

test('tags: the employer\'s name in its own description is not a skill, the same word in a title or at another company is', () => {
  const desc = 'At Databricks, we use Python. Databricks is hiring.';
  assert.deepEqual(extractTags({ title: 'Account Executive', desc, employer: 'Databricks' }), { skills: [], langs: ['Python'] });
  assert.deepEqual(extractTags({ title: 'Databricks Architect', desc, employer: 'Databricks' }).skills, ['Databricks']);
  assert.deepEqual(extractTags({ title: 'Data Lead', desc, employer: 'Acme (Labs)' }).skills, ['Databricks']);
});
