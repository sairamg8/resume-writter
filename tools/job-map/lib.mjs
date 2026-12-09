// Shared by crawl.mjs (batch) and jobs.mjs (single company / preset).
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

/** Extracts normalized skill and language tags from title, URL slug, team and description. */
export function extractTags(j, slug = safeDecode(j.url ?? '').replace(/[-_+]+/g, ' ')) {
  const hay = `${j.title ?? ''} ${slug} ${j.team ?? ''} ${j.desc ?? ''}`;
  const skills = TAG_SKILLS.filter(([, rx]) => rx.test(hay)).map(([label]) => label);
  const langs = TAG_LANGS.filter(([, rx]) => rx.test(hay)).map(([label]) => label);
  return { skills, langs };
}
const ENG = /\b(engineer|developer|sde|programmer|architect|software|swe)\b/i;
const NOISE = /\b(intern|recruit|sales|marketing|designer|analyst|support|qa\b|sdet|data scientist|devops|sre|ios|android|manager of|director|vp\b)/i;
const level = (t) => /\b(intern|internship|stagiaire|apprenti|apprentice|werkstudent|trainee|vie\b|graduate programme)\b/i.test(t) ? 'intern' : /\b(staff|principal|architect)\b/i.test(t) ? 'staff+' : /\b(sr|senior|lead)\b/i.test(t) ? 'senior' : /\b(sde[- ]?1|junior|associate|graduate|fresher|entry)\b/i.test(t) ? 'junior' : /\b(sde[- ]?(2|ii)|engineer ii|developer ii)\b/i.test(t) ? 'mid' : 'unspecified';

const FUNCTIONS = [
  ['compliance', /\b(aml|kyc|kyb|cft|ctf|anti[- ]?money|financial crime|fin(ancial)? crime|sanctions?|compliance|mlro|know your|conformit|due diligence)\b/i],
  ['legal', /\b(legal|counsel|attorney|lawyer|paralegal|juriste|regulatory affairs|company secretary)\b/i],
  ['data', /\b(data (scientist|analyst|engineer|science|architect|steward|governance)|analytics|machine learning|\bml\b|\bai\b|\bbi\b|quant|statistic|business intelligence)\b/i],
  ['engineering', /\b(engineer|developer|sde|software|devops|sre|architect|programmer|qa\b|sdet|ios|android|full[- ]?stack|front[- ]?end|back[- ]?end|cyber|infosec|security analyst|sysadmin|network admin|dba|technical lead|tech lead)\b/i],
  ['design', /\b(designer|ux|ui\/ux|creative director|illustrator|art director|brand design)\b/i],
  ['product', /\b(product (manager|owner|lead|analyst)|program(me)? manager|project manager|project coordinator|scrum|business analyst|delivery manager|pmo|transformation)\b/i],
  ['risk', /\b(risk|credit (analyst|officer|manager)|audit|auditor|internal control|controls?|fraud|assurance|underwrit|actuar|claims)\b/i],
  ['finance', /\b(financ|account(ant|ing| payable| receivable)|treasury|controller|tax|payroll|fp&a|billing|bookkeep|investor relations|equity research|analyst.*(bank|invest)|investment|trader|trading|portfolio|asset manage|wealth)\b/i],
  ['hr', /\b(recruit|talent|human resources|\bhr\b|people (partner|operations|business)|learning and development|l&d|compensation|benefits|onboarding|employer brand)\b/i],
  ['sales', /\b(sales|account (executive|manager)|business development|relationship manager|customer success|partnership|bd\b|client (partner|advisor|manager)|pre-?sales|solutions consultant|banker)\b/i],
  ['marketing', /\b(marketing|brand|content|seo|communications?|\bpr\b|social media|community manager|growth|copywriter|campaign)\b/i],
  ['support', /\b(support|service desk|customer (service|care|experience)|helpdesk|help desk|contact cent|call cent|agent)\b/i],
  ['ops', /\b(operations?|logistics|supply chain|procurement|facilities|administrat|assistant|coordinator|warehouse|driver|technician|office manager|executive assistant|back office|middle office|settlement|processing)\b/i],
];
export const FUNCTION_LABELS = { compliance: 'Compliance / AML / KYC', legal: 'Legal', data: 'Data & analytics', engineering: 'Engineering', design: 'Design', product: 'Product & projects', risk: 'Risk, audit & insurance', finance: 'Finance & banking', hr: 'HR & recruiting', sales: 'Sales & business development', marketing: 'Marketing & comms', support: 'Customer support', ops: 'Operations & admin', other: 'Other' };
const functionOf = (t) => FUNCTIONS.find(([, rx]) => rx.test(t))?.[0] ?? 'other';

/** raw ATS job -> classified job (every role is kept; the region filter only applies when asked). */
export function classify(j, region = 'any') {
  const loc = j.location ?? '';
  if (!(REGIONS[region].test(loc) || /^\d+ locations?$/i.test(loc) || !loc)) return null;
  const slug = safeDecode(j.url ?? '').replace(/[-_]+/g, ' ');
  const fn = functionOf(j.title) !== 'other' ? functionOf(j.title) : functionOf(slug);
  const byTitle = TRACKS.find(([, rx]) => rx.test(j.title)) ?? TRACKS.find(([, rx]) => rx.test(slug));
  const byDesc = !byTitle && fn === 'engineering' && DESC_TRACKS.map(([t, rx]) => [t, (j.desc ?? '').match(rx)?.length ?? 0]).sort((a, b) => b[1] - a[1])[0];
  const track = byTitle ? byTitle[0] : byDesc && byDesc[1] >= 2 ? byDesc[0] : 'other-eng';
  const { skills, langs } = extractTags(j, slug);
  const { desc, ...rest } = j;
  return { fn, track, how: byTitle ? 'title' : track === 'other-eng' ? '-' : 'jd', level: level(j.title), skills, langs, ...rest };
}

// ISO-2 country detection from a free-text job location. Order matters (specific before generic).
const C2 = (code, rx) => [code, new RegExp(rx, 'i')];
const COUNTRIES = [
  C2('IN', 'india|bengaluru|bangalore|hyderabad|pune|mumbai|gurgaon|gurugram|noida|delhi|chennai|kolkata|ahmedabad|kochi|coimbatore|lucknow|jaipur|indore|chandigarh|thiruvananthapuram'),
  C2('CA', 'canada|toronto|vancouver|montreal|montréal|ottawa|calgary|waterloo|edmonton|, ?(ON|BC|AB|QC)\\b'),
  C2('DE', 'germany|deutschland|berlin|munich|münchen|hamburg|frankfurt|cologne|köln|stuttgart|düsseldorf|leipzig|nuremberg'),
  C2('GB', 'united kingdom|\\buk\\b|england|scotland|wales|london|manchester|edinburgh|glasgow|birmingham|bristol|leeds|cambridge, uk|belfast|cardiff'),
  C2('FR', 'france|paris|lyon|marseille|toulouse|lille|nantes|bordeaux|sophia antipolis|île-de-france|ile-de-france'),
  C2('NL', 'netherlands|nederland|amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag'),
  C2('IE', 'ireland|dublin|cork|galway|limerick'),
  C2('ES', 'spain|españa|madrid|barcelona|valencia|seville|malaga|bilbao'),
  C2('IT', 'italy|italia|milan|milano|rome|roma|turin|torino|bologna'),
  C2('PT', 'portugal|lisbon|lisboa|porto'),
  C2('PL', 'poland|polska|warsaw|krakow|kraków|wroclaw|wrocław|gdansk|poznan'),
  C2('SE', 'sweden|stockholm|gothenburg|göteborg|malmö|malmo'),
  C2('DK', 'denmark|copenhagen|københavn|aarhus'),
  C2('NO', 'norway|oslo|bergen'),
  C2('FI', 'finland|helsinki|espoo|tampere'),
  C2('CH', 'switzerland|schweiz|suisse|zurich|zürich|geneva|genève|basel|lausanne|zug'),
  C2('AT', 'austria|österreich|vienna|wien|graz'),
  C2('BE', 'belgium|belgique|brussels|bruxelles|antwerp|ghent'),
  C2('LU', 'luxembourg'),
  C2('EE', 'estonia|tallinn'), C2('LT', 'lithuania|vilnius'), C2('LV', 'latvia|riga'),
  C2('CZ', 'czech|prague|praha|brno'), C2('RO', 'romania|bucharest|cluj'), C2('HU', 'hungary|budapest'), C2('GR', 'greece|athens'), C2('BG', 'bulgaria|sofia'), C2('UA', 'ukraine|kyiv|kiev'), C2('RS', 'serbia|belgrade'), C2('HR', 'croatia|zagreb'),
  C2('TR', 'turkey|türkiye|istanbul|ankara'),
  C2('AE', 'united arab emirates|\\buae\\b|dubai|abu dhabi'), C2('SA', 'saudi|riyadh|jeddah'), C2('QA', 'qatar|doha'), C2('IL', 'israel|tel aviv|jerusalem|haifa'), C2('EG', 'egypt|cairo'),
  C2('SG', 'singapore'), C2('MY', 'malaysia|kuala lumpur'), C2('ID', 'indonesia|jakarta'), C2('PH', 'philippines|manila|cebu'), C2('TH', 'thailand|bangkok'), C2('VN', 'vietnam|hanoi|ho chi minh'),
  C2('JP', 'japan|tokyo|osaka'), C2('KR', 'korea|seoul'), C2('CN', 'china|beijing|shanghai|shenzhen|hong kong|guangzhou'), C2('TW', 'taiwan|taipei'),
  C2('AU', 'australia|sydney|melbourne|brisbane|perth|canberra'), C2('NZ', 'new zealand|auckland|wellington'),
  C2('BR', 'brazil|brasil|são paulo|sao paulo|rio de janeiro'), C2('MX', 'mexico|méxico|mexico city|guadalajara|monterrey'), C2('AR', 'argentina|buenos aires'), C2('CO', 'colombia|bogot'), C2('CL', 'chile|santiago'),
  C2('ZA', 'south africa|johannesburg|cape town'), C2('NG', 'nigeria|lagos'), C2('KE', 'kenya|nairobi'),
  C2('PK', 'pakistan|karachi|lahore|islamabad'), C2('BD', 'bangladesh|dhaka'), C2('LK', 'sri lanka|colombo'),
  C2('US', '\\b(usa?|united states)\\b|, ?(AL|AK|AZ|AR|CA|CO|CT|DC|DE|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\\b|san francisco|new york|nyc|seattle|austin|boston|chicago|los angeles|denver|atlanta|bay area|mountain view|palo alto|sunnyvale|san jose|dallas|houston|miami|washington|philadelphia|phoenix|portland|san diego|remote.*(us|united states)'),
];
export const EUROPE = new Set(['GB', 'FR', 'NL', 'IE', 'ES', 'IT', 'PT', 'PL', 'SE', 'DK', 'NO', 'FI', 'CH', 'AT', 'BE', 'LU', 'EE', 'LT', 'LV', 'CZ', 'RO', 'HU', 'GR', 'BG', 'UA', 'RS', 'HR', 'DE']);
export const countryOf = (loc = '') => {
  if (/\b(europe|emea)\b/i.test(loc) && !COUNTRIES.some(([, rx]) => rx.test(loc))) return 'EUROPE';
  return COUNTRIES.find(([, rx]) => rx.test(loc))?.[0] ?? (/remote|anywhere|worldwide/i.test(loc) ? 'REMOTE' : 'OTHER');
};

/** Position (what an engineering job is) from the title plus the URL slug, which on Workday often carries the real title. */
export function position(j) {
  const t = `${j.title} ${safeDecode(j.url ?? '').replace(/[-_]+/g, ' ')}`;
  if (/full[- ]?stack/i.test(t)) return 'fullstack';
  if (/front[- ]?end|\bui\b|\bux\b|web (developer|engineer)|\breact|angular|\bvue\b|design systems?/i.test(t)) return 'frontend';
  if (/back[- ]?end|server[- ]?side|\bapi\b|\bjava\b|spring|node|golang|\bgo\b|distributed|platform|infrastructure|payments?|services?/i.test(t)) return 'backend';
  return 'software';
}
