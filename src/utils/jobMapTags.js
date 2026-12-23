// Pure skill and language taxonomy & extraction for Job Map roles.
// No React and no path aliases so Node's test runner loads this directly.

/**
 * Each entry: [canonicalLabel, regex, opts?]
 * - `opts.textOnly`: true when the tag must only be matched in title/slug/team/desc (never location,
 *   so e.g. "Berlin, Germany" never tags spoken "German" — only "German speaking" / "German" in role text).
 */
export const PROGRAMMING_LANGUAGES = [
  ['Python', /\bpython\b/i],
  ['Java', /\bjava\b(?!script)/i],
  ['TypeScript', /\btypescript\b|\bts\b(?=\s*[/,|&]\s*js\b|\s+react)/i],
  ['JavaScript', /\bjavascript\b|\becmascript\b/i],
  ['Go', /\bgolang\b|\bgo\b(?=\s*(?:developer|engineer|backend|services|microservices|lang|programming)|\s*[,/|&])|(?:java|python|rust|node(?:\.?js)?|c\+\+|typescript|c#|scala|ruby|kotlin)\s*(?:[,/|&]|\band\b|\bor\b)\s*go\b|\bgo\s+(?:and|or)\s+(?:python|java|rust|typescript|javascript|node(?:\.?js)?|c\+\+|c#|scala|ruby|kotlin)\b|\b(?:in|with|using)\s+go\b(?=$|[\s,./|&)])/i],
  ['Rust', /\brust\b(?=\s*(?:developer|engineer|systems|backend|lang|programming)|\s*[,/|&])|(?:c\+\+|go|golang|python)\s*[,/|&]\s*rust\b|\brustacean\b/i],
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
];

export const SPOKEN_LANGUAGES = [
  ['English', /\benglish\b(?:\s*(?:speaking|speaker|fluent|bilingual|native|c1|c2|b2|proficiency|required))|\bbilingual\b.*\benglish\b/i],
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

export const SKILL_DEFS = [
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
  ['Platform Eng', /\bplatform\s+(?:engineer|engineering|infra)/i],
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

const TRACK_SKILL = {
  java: { lang: 'Java' },
  node: { skill: 'Node.js' },
  ui: { skill: 'Frontend' },
  fullstack: { skill: 'Full-stack' },
};

const POSITION_SKILL = {
  frontend: 'Frontend',
  backend: 'Backend',
  fullstack: 'Full-stack',
};

const SPOKEN_SET = new Set(SPOKEN_LANGUAGES.map(([label]) => label));

/** True when a language label is a spoken/human language (vs. a programming language). */
export const isSpokenLanguage = (label) => SPOKEN_SET.has(label);

const KNOWN = new Set([...PROGRAMMING_LANGUAGES, ...SPOKEN_LANGUAGES, ...SKILL_DEFS].map(([label]) => label.toLowerCase()));

/** True when `term` is a label of the three lists, in any case ("go", "Go"): a role has it as a tag or does not have it. */
export const isKnownTag = (term) => KNOWN.has(term.toLowerCase());

function matchList(text, defs, out) {
  for (const [label, rx] of defs) {
    if (rx.test(text)) out.add(label);
  }
}

/**
 * Extracts normalized `{ skills, langs }` from text fields of a job.
 * `title`, `slug` (decoded URL), `team`, `desc`, `track`, `position` are all optional.
 * Spoken languages are matched from `title`, `slug`, `team`, `desc` (never location).
 */
export function extractTagsFromText({ title = '', slug = '', team = '', desc = '', track = '', position = '' } = {}) {
  const skills = new Set();
  const langs = new Set();
  const hay = `${title} ${slug} ${team} ${desc}`.trim();

  if (hay) {
    matchList(hay, PROGRAMMING_LANGUAGES, langs);
    matchList(hay, SPOKEN_LANGUAGES, langs);
    matchList(hay, SKILL_DEFS, skills);
  }

  const fromTrack = TRACK_SKILL[track];
  if (fromTrack?.lang) langs.add(fromTrack.lang);
  if (fromTrack?.skill) skills.add(fromTrack.skill);
  if (POSITION_SKILL[position]) skills.add(POSITION_SKILL[position]);

  return { skills: [...skills], langs: [...langs] };
}
