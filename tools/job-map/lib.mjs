// Shared by crawl.mjs (batch) and jobs.mjs (single company / preset).
export { countryOf, isoOf, EUROPE } from './places.mjs';
/** decodeURIComponent that leaves the text alone when it has a stray "%" (a job URL like ".../100%-remote" must not stop the build). */
export const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export const REGIONS = {
  india: /india|bengaluru|bangalore|hyderabad|pune|mumbai|gurgaon|gurugram|noida|delhi|chennai|kolkata|ahmedabad|kochi|coimbatore|remote.*india/i,
  us: /\b(usa?|united states)\b|, (ca|ny|wa|tx|ma|il)\b|san francisco|new york|seattle|austin|boston|remote.*(us|united states)/i,
  canada: /canada|toronto|vancouver|montreal|ottawa|calgary/i,
  europe: /europe|london|uk\b|united kingdom|berlin|germany|amsterdam|netherlands|dublin|ireland|paris|france|spain|poland|sweden|zurich|switzerland/i,
  any: /./,
};
const TRACKS = [
  ['java', /\b(java|spring ?boot|spring)\b(?!script)/i],
  ['node', /\b(node(\.?js)?|mern|pern|express)\b/i],
  ['ui', /\b(front[- ]?end|ui (engineer|developer)|ui\/ux engineer|react|angular|web (ui )?developer|javascript|typescript)\b/i],
  ['fullstack', /\bfull[- ]?stack\b/i],
];
const DESC_TRACKS = [
  ['java', /\b(java|spring ?boot|hibernate)\b/gi],
  ['node', /\b(node\.?js|express\.?js|nestjs|mern|pern)\b/gi],
  ['ui', /\b(react(\.?js)?|angular|vue|next\.?js|css3?|front[- ]?end)\b/gi],
];
const TAG_LANGS = [
  ['Python', /\bpython\b/i],
  ['Java', /\bjava\b(?!script)/i],
  ['TypeScript', /\btypescript\b/i],
  ['JavaScript', /\bjavascript\b|\becmascript\b/i],
  ['Go', /\bgolang\b|\bgo\b(?=\s*(?:developer|engineer|backend|services|microservices|lang|programming)|\s*[,/|&])|(?:java|python|rust|node(?:\.?js)?|c\+\+|typescript|c#|scala|ruby|kotlin)\s*(?:[,/|&]|\band\b|\bor\b)\s*go\b|\bgo\s+(?:and|or)\s+(?:python|java|rust|typescript|javascript|node(?:\.?js)?|c\+\+|c#|scala|ruby|kotlin)\b|\b(?:in|with|using)\s+go\b(?=$|[\s,./|&)])/i],
  ['Rust', /\brust\b(?=\s*(?:developer|engineer|systems|backend|lang|programming)|\s*[,/|&])|(?:c\+\+|go|golang|python)\s*[,/|&]\s*rust\b/i],
  ['C++', /(?:^|[\s,/|&(])c\+\+(?=$|[\s,/|&)])/i],
  ['C#', /(?:^|[\s,/|&(])c#(?=$|[\s,/|&)])/i],
  ['.NET', /(?:^|[\s,/|&(])(?:\.net|dotnet)(?:\s*core)?(?=$|[\s,/|&)])/i],
  ['Kotlin', /\bkotlin\b/i],
  ['Swift', /\bswift\b(?=\s*(?:ios|developer|engineer|ui|swiftui)|\s*[,/|&])|\bswiftui\b/i],
  ['Ruby', /\bruby\b(?=\s*(?:on\s+rails|developer|engineer|rails)|\s*[,/|&])|\brails\b/i],
  ['Scala', /\bscala\b/i],
  ['PHP', /\bphp\b/i],
  ['SQL', /\b(sql|pl\/sql|t-sql|postgresql|mysql)\b/i],
  ['R', /\br\s+programming\b|\b(?:python|sql|sas|stata)\s*[,/|&]\s*r\b|\br\s*[,/|&]\s*(?:python|sql|sas|stata)\b/i],
  ['Dart', /\bdart\b(?=\s*(?:flutter|developer|engineer)|\s*[,/|&])/i],
  ['Elixir', /\belixir\b/i],
  ['Solidity', /\bsolidity\b/i],
  ['Bash / Shell', /\b(bash|shell\s+script(?:ing)?|powershell)\b/i],
  ['German', /\bgerman\b/i],
  ['French', /\bfrench\b/i],
  ['Spanish', /\bspanish\b/i],
  ['Japanese', /\bjapanese\b/i],
  ['Mandarin', /\bmandarin\b/i],
  ['Chinese', /\bchinese\b/i],
  ['Portuguese', /\bportuguese\b/i],
  ['Italian', /\bitalian\b/i],
  ['Dutch', /\bdutch\b/i],
  ['Korean', /\bkorean\b/i],
  ['Arabic', /\barabic\b/i],
  ['Hindi', /\bhindi\b/i],
  ['Polish', /\bpolish\b/i],
  ['Swedish', /\bswedish\b/i],
  ['Turkish', /\bturkish\b/i],
  ['Bilingual', /\bbilingual\b|\bmultilingual\b/i],
];
const TAG_SKILLS = [
  ['React', /\breact(?:\.?js)?\b(?!\s*native)/i],
  ['React Native', /\breact\s*native\b/i],
  ['Angular', /\bangular\b/i],
  ['Vue', /\bvue(?:\.?js)?\b/i],
  ['Next.js', /\bnext\.?js\b/i],
  ['Node.js', /\bnode(?:\.?js)?\b|\bexpress(?:\.?js)?\b|\bnestjs\b/i],
  ['Spring Boot', /\bspring\s*boot\b|\bspring\s+framework\b|\bspring\b(?=\s*(?:java|mvc|cloud|security))/i],
  ['Django', /\bdjango\b/i],
  ['FastAPI', /\bfastapi\b/i],
  ['GraphQL', /\bgraphql\b/i],
  ['Microservices', /\bmicroservices?\b/i],
  ['AWS', /\baws\b|\bamazon web services\b/i],
  ['GCP', /\bgcp\b|\bgoogle cloud\b/i],
  ['Azure', /\bazure\b/i],
  ['Kubernetes', /\bkubernetes\b|\bk8s\b/i],
  ['Docker', /\bdocker\b/i],
  ['Terraform', /\bterraform\b/i],
  ['CI/CD', /\bci\s*\/\s*cd\b|\bjenkins\b|\bgithub actions\b|\bgitlab ci\b/i],
  ['Linux', /\blinux\b/i],
  ['DevOps', /\bdevops\b/i],
  ['SRE', /\bsre\b|\bsite reliability\b/i],
  ['AI / ML', /\b(artificial intelligence|machine learning|deep learning|ai\/ml|\bai\b|\bml\b|mlops|computer vision|\bnlp\b)\b/i],
  ['LLM / GenAI', /\b(llm|llms|large language models?|genai|generative ai|rag|langchain)\b/i],
  ['PyTorch', /\bpytorch\b/i],
  ['TensorFlow', /\btensorflow\b/i],
  ['Data Engineering', /\bdata\s+engineer(?:ing)?\b|\betl\b|\belt\b/i],
  ['Spark', /\b(?:apache\s+)?spark\b|\bpyspark\b/i],
  ['Kafka', /\bkafka\b/i],
  ['Snowflake', /\bsnowflake\b/i],
  ['Databricks', /\bdatabricks\b/i],
  ['Airflow', /\bairflow\b/i],
  ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
  ['MongoDB', /\bmongodb\b/i],
  ['Redis', /\bredis\b/i],
  ['Frontend', /\bfront[- ]?end\b|\bui\s+(?:engineer|developer)\b/i],
  ['Backend', /\bback[- ]?end\b|\bserver[- ]?side\b/i],
  ['Full-stack', /\bfull[- ]?stack\b|\bmern\b|\bpern\b/i],
  ['iOS', /\bios\b/i],
  ['Android', /\bandroid\b/i],
  ['Flutter', /\bflutter\b/i],
  ['UI / UX', /\bui\/ux\b|\bux\/ui\b|\bproduct design(?:er)?\b|\bux\s+(?:designer|researcher|engineer)\b/i],
  ['Figma', /\bfigma\b/i],
  ['QA / Testing', /\bqa\b|\bsdet\b|\bquality assurance\b|\btest automation\b/i],
  ['Playwright', /\bplaywright\b/i],
  ['Selenium', /\bselenium\b/i],
  ['Cybersecurity', /\bcyber\s*security\b|\binfosec\b|\bappsec\b|\bcloud security\b|\bsoc analyst\b|\bpenetration test/i],
  ['Embedded', /\bembedded\b|\bfirmware\b|\brtos\b/i],
  ['Salesforce', /\bsalesforce\b|\bapex\b/i],
  ['SAP', /\bsap\b/i],
  ['AML / KYC', /\b(aml|kyc|kyb|anti[- ]?money laundering|sanctions|financial crime)\b/i],
  ['Analytics / BI', /\b(power\s*bi|tableau|looker|business intelligence|data analyst)\b/i],
];

// Job boards that put the employer's own board name first in the path: "greenhouse.io/databricks/jobs/1".
const BOARD_HOST = /(?:^|\.)(?:greenhouse\.io|ashbyhq\.com|lever\.co|smartrecruiters\.com|workable\.com)$/i;
const WORKDAY_HOST = /(?:^|\.)myworkdayjobs\.com$/i;

/**
 * The words of a posting's address that describe the role: its path, decoded, with spaces for separators. The host, the
 * query and the parts that name the employer (a job board's first part, the one after "companies", all but the last on
 * Workday) are left out: read whole, a ".ai" site made every role a data role. '' for no address. The Job Map page reads
 * an address by the same rule (roleWords in src/utils/jobMapData.js), which this tool cannot import.
 */
export function roleWords(url) {
  let address;
  try { address = new URL(String(url ?? '').trim()); } catch { return ''; }
  let parts = address.pathname.split('/').filter(Boolean);
  if (WORKDAY_HOST.test(address.hostname)) parts = parts.slice(-1);
  else {
    if (BOARD_HOST.test(address.hostname)) parts = parts.slice(1);
    const at = parts.indexOf('companies');
    if (at >= 0) parts.splice(at + 1, 1);
  }
  return parts.map(safeDecode).join(' ').replace(/[-_/+\s]+/g, ' ').trim();
}

/** The description without the employer's own name: "At Databricks, we ..." does not make Databricks a skill of the job. */
function descOf({ desc, employer }) {
  if (!desc || !employer) return desc ?? '';
  return desc.replace(new RegExp(`(?<!\\w)${employer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`, 'gi'), ' ');
}

/** Extracts normalized skill and language tags from the title, the role's words in the address, the team and the description. */
export function extractTags(j, slug = roleWords(j.url)) {
  const hay = `${j.title ?? ''} ${slug} ${j.team ?? ''} ${descOf(j)}`;
  const skills = TAG_SKILLS.filter(([, rx]) => rx.test(hay)).map(([label]) => label);
  const langs = TAG_LANGS.filter(([, rx]) => rx.test(hay)).map(([label]) => label);
  return { skills, langs };
}
const ENG = /\b(engineer|developer|sde|programmer|architect|software|swe)\b/i;
const NOISE = /\b(intern|recruit|sales|marketing|designer|analyst|support|qa\b|sdet|data scientist|devops|sre|ios|android|manager of|director|vp\b)/i;

// First match wins. A stem needs its ending (`\w*`): with the closing `\b` alone "recruit" never matched "Recruiter".
const FUNCTIONS = [
  // a recruiter is HR whatever they hire for: "Engineering Recruiter", "Recruiter, Machine Learning"
  ['hr', /\b(recruiters?|talent acquisition|talent (partner|sourcer|scout)|sourcer|recruit(ing|ment) (coordinator|manager|partner|lead|specialist|operations))\b/i],
  // and so are these two, whatever they sell or build: "Account Executive, Legal", "Product Manager, Compliance"
  ['sales', /\baccount (executive|manager|director)\b/i],
  ['product', /\bproduct (manager|owner)\b/i],
  ['compliance', /\b(aml|kyc|kyb|cft|ctf|anti[- ]?money|financial crime|fin(ancial)? crime|sanctions?|compliance|mlro|know your|conformit\w*|due diligence)\b/i],
  ['legal', /\b(legal|counsel|attorney|lawyer|paralegal|juriste|regulatory affairs|company secretary)\b/i],
  ['data', /\b(data (scientist|analyst|engineer(ing)?|science|architect|steward|governance)|(machine learning|ml) (engineer(ing)?|scientist|researcher|ops)|(analytics|bi) (engineer|developer|analyst)|quant(s|itative)?|\w*statisti\w*|business intelligence)\b/i],
  ['engineering', /\b(engineer|developer|sde|software|devops|sre|architect|programmer|qa\b|sdet|ios|android|full[- ]?stack|front[- ]?end|back[- ]?end|cyber|infosec|security analyst|sysadmin|network admin|dba|technical lead|tech lead|engineering (manager|lead|leader|director|intern)|(head|director|vp|vice president|manager) ?(of|,)? (\w+ )?engineering|(systems?|network|database|linux|cloud|it|salesforce)[ -]administrator)\b/i],
  ['design', /\b(designer|product design|ux|ui\/ux|creative director|illustrator|art director|brand design)\b/i],
  ['product', /\b(product (lead|director|analyst)|(product|program(me)?|project) management|(head|director|vp|vice president|chief)(,| -| of)? product( officer)?(?! \w)|program(me)? manager|project manager|project coordinator|scrum|business analyst|delivery manager|pmo|transformation)\b/i],
  ['risk', /\b(risk|credit (analyst|officer|manager)|audit|auditor|internal control|controls?|fraud|assurance|underwrit\w*|actuar\w*|claims)\b/i],
  ['finance', /\b(financ(?!ial services)\w*|account(ant|ing)|accounts? (payable|receivable)|treasury|controller|tax|payroll|fp&a|billing|bookkeep\w*|investor relations|equity research|analyst.*(bank|invest)|investment|trader|trading|portfolio|asset manage\w*|wealth)\b/i],
  ['hr', /\b(recruit\w*|talent|human resources|\bhr\b|people (partner|operations|business)|learning and development|l&d|compensation|benefits|onboarding|employer brand)\b/i],
  ['sales', /\b(sales|business development|relationship manager|customer success|partnerships?|bd\b|client (partner|advisor|manager)|pre-?sales|solutions consultant|banker)\b/i],
  ['marketing', /\b(market(ing|er|eer)|brand|content|seo|communications?|\bpr\b|social media|community manager|growth|copywriter|campaign)\b/i],
  ['support', /\b(support|service desk|customer (service|care|experience)|helpdesk|help desk|contact cent(er|re)|call cent(er|re)|agent)\b/i],
  ['ops', /\b(operations?|logistics|supply chain|procurement|facilities|administrat\w*|assistant|coordinator|warehouse|driver|technician|office manager|executive assistant|back office|middle office|settlement|processing)\b/i],
  // a word on its own says what the role works on, not what it is ("Account Executive, AI"), so these come last; an "AI Trainer" can be
  // anyone who writes or checks answers for a model ("Hindi Language Specialist - Freelance AI Trainer")
  ['engineering', /\bengineering\b/i],
  ['data', /\b(analytics|machine learning|ml|ai(?! (trainer|training|tutor))|bi)\b/i],
  ['engineering', /\btechnical staff\b/i],
];
export const FUNCTION_LABELS = { compliance: 'Compliance / AML / KYC', legal: 'Legal', data: 'Data & analytics', engineering: 'Engineering', design: 'Design', product: 'Product & projects', risk: 'Risk, audit & insurance', finance: 'Finance & banking', hr: 'HR & recruiting', sales: 'Sales & business development', marketing: 'Marketing & comms', support: 'Customer support', ops: 'Operations & admin', other: 'Other' };
const functionOf = (t) => FUNCTIONS.find(([, rx]) => rx.test(t))?.[0] ?? 'other';

// First match wins, so "Associate Director" is a director and "Senior Associate" a senior.
const INTERN = /\b(interns?|internship|stagiaire|apprenti|apprentice|apprenticeship|working student|werkstudent\w*|\w*praktik(um|a|ant\w*)|(berufs)?ausbildung|trainee|vie|graduate programme)\b|^\W*stage\b/i;
const DIRECTOR = /\b(director|[aers]?vp|vice[- ]president|head of|general counsel|chief( [\w&,]+){1,4} officer)\b/i;
const NOT_THE_JOB = /\b(assistant to|office of|chief of staff)\b.*/i; // "Executive Assistant to the VP", "Engineer, Office of the VP"
// "Staff" is a rank above senior, but not for these, who are on the staff
const ON_THE_STAFF = /\b(chief[- ]of|member of( \w+)+)[- ]staff\b|\bstaff( \w+)? (psychiatr\w*|nurse|physician|therapist|pharmacist|accountant|auditor|attorney)\b/gi;
const STAFF_FN = new Set(['engineering', 'data', 'design', 'product']); // elsewhere it must stand before the job: "Staff Recruiter", not "Event Staff"
const JUNIOR = /\b(sde[- ]?1|junior|jr|jnr|associates?|graduates?|new grads?|early career|fresher|(?<!data )entry)\b/i;
// "Engineer II": upper case, after a word. A lone I or V must end its phrase: "I" and "V" are also Slavic words ("PRODEJE V PRODEJNE").
const NUMERAL = / (?:(II|III|IV)(?=$|[\s,)/:-])|(I|V)(?= ?(?:$|[,)/:(-])))/;
const BY_NUMERAL = { I: 'junior', II: 'mid', III: 'senior', IV: 'senior', V: 'senior' };

/** The level a title states; `fn` is the role's function. */
function level(t, fn) {
  if (INTERN.test(t)) return 'intern';
  if (DIRECTOR.test(t.replace(NOT_THE_JOB, ''))) return 'director+';
  if (/\b(principal|architect)\b/i.test(t)) return 'staff+';
  if ((STAFF_FN.has(fn) ? /\bstaff\b/i : /(^\s*|[^\w\s] ?|\b(sr|senior) )staff\b/i).test(t.replace(ON_THE_STAFF, ''))) return 'staff+';
  if (/\b(sr|senior|lead)\b(?! gen(eration)?\b)/i.test(t)) return 'senior';
  const [, many, one] = NUMERAL.exec(t) ?? [];
  if (many || one) return BY_NUMERAL[many || one];
  if (JUNIOR.test(t)) return 'junior';
  return /\b(sde[- ]?2|intermediate|mid[- ]level)\b/i.test(t) ? 'mid' : 'unspecified';
}

/** raw ATS job -> classified job (every role is kept; the region filter only applies when asked). */
export function classify(j, region = 'any') {
  const loc = j.location ?? '';
  if (!(REGIONS[region].test(loc) || /^\d+ locations?$/i.test(loc) || !loc)) return null;
  const slug = roleWords(j.url);
  const fn = functionOf(j.title) !== 'other' ? functionOf(j.title) : functionOf(slug);
  const byTitle = TRACKS.find(([, rx]) => rx.test(j.title)) ?? TRACKS.find(([, rx]) => rx.test(slug));
  const byDesc = !byTitle && fn === 'engineering' && DESC_TRACKS.map(([t, rx]) => [t, (j.desc ?? '').match(rx)?.length ?? 0]).sort((a, b) => b[1] - a[1])[0];
  const track = byTitle ? byTitle[0] : byDesc && byDesc[1] >= 2 ? byDesc[0] : 'other-eng';
  const { skills, langs } = extractTags(j, slug);
  const { desc, ...rest } = j;
  return { fn, track, how: byTitle ? 'title' : track === 'other-eng' ? '-' : 'jd', level: level(j.title ?? '', fn), skills, langs, ...rest };
}

/** Position (what an engineering job is) from the title plus the role's words in the address, which on Workday often carry the real title. */
export function position(j) {
  const t = `${j.title} ${roleWords(j.url)}`;
  if (/full[- ]?stack/i.test(t)) return 'fullstack';
  if (/front[- ]?end|\bui\b|\bux\b|web (developer|engineer)|\breact|angular|\bvue\b|design systems?/i.test(t)) return 'frontend';
  if (/back[- ]?end|server[- ]?side|\bapi\b|\bjava\b|spring|node|golang|\bgo\b|distributed|platform|infrastructure|payments?|services?/i.test(t)) return 'backend';
  return 'software';
}
