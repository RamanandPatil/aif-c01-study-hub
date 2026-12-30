// The references of every page: readable names for source links, AWS pages apart from
// others, and the AWS page behind each term or service of a lesson. Content files hold
// only addresses, so a name comes from the address. It names the guide and the topic,
// and it is not always the exact title of the page.
import { domainOf } from './ids.js';
import { external, h } from './ui.js';

const GUIDE_URL = 'https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01';

/** Sites of AWS that are not under aws.amazon.com. */
const AWS_SITES = { 'kiro.dev': 'Kiro website', 'strandsagents.com': 'Strands Agents website', 'partyrock.aws': 'PartyRock', 'pages.awscloud.com': 'AWS paper' };

/** Pages whose address says too little, or says it badly. The key is the end of the address. */
const NAMES = {
  '/securityhub/latest/userguide/what-is-securityhub.html': 'What is AWS Security Hub CSPM?',
  '/nova/latest/nova2-userguide/what-is-nova-2.html': 'What is Amazon Nova 2?',
  '/sagemaker/latest/dg/whatis-features.html': 'Features of Amazon SageMaker AI',
  '/cost-management/latest/userguide/ce-what-is.html': 'What is AWS Cost Explorer?',
  '/glue/latest/dg/catalog-lineage-what-is.html': 'What is lineage in the Data Catalog?',
  '/IAM/latest/UserGuide/id_roles.html': 'IAM roles',
  '/comprehend/latest/dg/how-entities.html': 'How entity detection works',
  '/comprehend/latest/dg/how-pii.html': 'How PII detection works',
  '/bedrock/latest/userguide/guardrails-how.html': 'How Guardrails works',
  '/bedrock/latest/userguide/kb-how-data.html': 'How a knowledge base prepares data',
  '/translate/latest/dg/what-is-languages.html': 'Supported languages',
  '/framework/sus_sus_region_a2.html': 'Choosing a Region for sustainability',
  'airc.nist.gov/airmf-resources/airmf/0-ai-rmf-1-0/': 'AI Risk Management Framework 1.0',
  'airc.nist.gov/airmf-resources/airmf/5-sec-core/': 'AI Risk Management Framework: the core',
  'artificialintelligenceact.eu/article/14/': 'EU AI Act, article 14: human oversight',
  'strandsagents.com/docs/user-guide/sdk/quickstart/python/': 'Quickstart for Python',
  'partyrock.aws/new': 'Create an app',
};

// AWS Well-Architected addresses are only codes. These are the titles that AWS shows, read on
// 27 December 2026. A page that is not in this list shows its code.
const PRACTICES = {
  'mlcost01-bp01': 'Define overall return on investment (ROI) and opportunity cost',
  'mlcost02-bp01': 'Identify if machine learning is the right solution',
  'mlcost04-bp14': 'Select optimal algorithms',
  'mlcost06-bp02': 'Monitor return on investment for ML models',
  'mlops01-bp02': 'Discuss and agree on the level of model explainability',
  'mlops02-bp05': 'Establish feedback loops across ML lifecycle phases',
  'mlperf02-bp01': 'Define relevant evaluation metrics',
  'mlperf06-bp01': 'Include human-in-the-loop monitoring',
  'mlperf06-bp02': 'Evaluate model explainability',
  'mlrel03-bp02': 'Verify feature consistency across training and inference',
  'mlrel03-bp04': 'Establish data bias detection and mitigation',
  'mlrel04-bp02': 'Use an appropriate deployment and testing strategy',
  'mlsec03-bp03': 'Protect sensitive data privacy',
  'mlsec03-bp04': 'Enforce data lineage',
  'mlsec04-bp03': 'Protect against data poisoning threats',
  'mlsus01-bp01': 'Define the overall environmental impact or benefit',
  'mlsus05-bp02': 'Use efficient silicon',
  'raidp02': 'Dataset quality',
  'raidp02-bp03': 'Validate the quality of human and generated labels and features in your dataset',
  'raidp03-bp02': 'Minimize unwanted bias in your datasets',
  'raidp03-bp05': 'Review the correctness of the content of your datasets',
  'raigt01': 'Guiding',
  'raigt01-bp02': 'Create a system card that communicates intended usage and limitations',
  'rairc03-bp02': 'Measure fairness as unwanted bias across stakeholder groups',
  'rairc03-bp10': 'Measure transparency quality',
  'raisp02-bp03': 'Mitigate unwanted bias directly in the core AI system design',
  'raisp02-bp05': 'Embed provenance indicators into core AI system outputs',
  'raisp02-bp07': 'Incorporate explainability mechanisms into the core AI system',
  'gencost01-bp01': 'Right-size model selection to optimize inference costs',
  'genops03-bp01': 'Implement prompt template management',
  'genops05-bp01': 'Learn when to customize models',
  'genperf02-bp03': 'Select and customize the appropriate model for your use case',
  'gensec05-bp01': 'Implement least privilege access and permissions boundaries for agentic workflows',
  'gensec06-bp01': 'Implement data purification filters for model training workflows',
  'gensus01': 'Energy-efficient infrastructure and services',
  'gensus03-bp01': 'Leverage smaller models and optimized inference techniques to reduce carbon footprint',
  'agentops04-bp02': 'Establish standardized tool integration protocols (MCP, A2A)',
  'agentperf01-bp01': 'Define performance-aligned success criteria for agent workloads',
  'agentperf03-bp03': 'Optimize RAG retrieval pipelines for latency and precision',
  'agentperf04-bp02': 'Implement efficient protocol-based agent communications',
  'agentperf06-bp01': 'Design optimized tool integration strategies',
  'agentsec01-bp03': 'Monitor for hallucination propagation',
  'agentsec07': 'Human oversight protection and agent containment',
  'dssec07-bp02': 'Provide technical options to enhance privacy',
};

// Start of the address after docs.aws.amazon.com/ -> [service or subject, name of the guide].
const GUIDES = {
  'AmazonCloudWatch/': ['Amazon CloudWatch', 'User Guide'],
  'AmazonElastiCache/': ['Amazon ElastiCache', 'User Guide'],
  'AmazonS3/': ['Amazon S3', 'User Guide'],
  'IAM/': ['AWS IAM', 'User Guide'],
  'ai/responsible-ai/': ['AWS AI Service Card', ''],
  'artifact/': ['AWS Artifact', 'User Guide'],
  'aws-certification/': ['AIF-C01', 'exam guide'],
  'awscloudtrail/': ['AWS CloudTrail', 'User Guide'],
  'awssupport/': ['AWS Support', 'User Guide'],
  'bedrock-agentcore/': ['Amazon Bedrock AgentCore', 'Developer Guide'],
  'bedrock/': ['Amazon Bedrock', 'User Guide'],
  'clean-rooms/': ['AWS Clean Rooms', 'User Guide'],
  'comprehend/': ['Amazon Comprehend', 'Developer Guide'],
  'config/': ['AWS Config', 'Developer Guide'],
  'cost-management/': ['AWS Cost Management', 'User Guide'],
  'databrew/': ['AWS Glue DataBrew', 'Developer Guide'],
  'decision-guides/': ['AWS decision guide', ''],
  'forecast/': ['Amazon Forecast', 'Developer Guide'],
  'frauddetector/': ['Amazon Fraud Detector', 'User Guide'],
  'glue/': ['AWS Glue', 'Developer Guide'],
  'guardduty/': ['Amazon GuardDuty', 'User Guide'],
  'inspector/': ['Amazon Inspector', 'User Guide'],
  'kendra/': ['Amazon Kendra', 'Developer Guide'],
  'lake-formation/': ['AWS Lake Formation', 'Developer Guide'],
  'lambda/': ['AWS Lambda', 'Developer Guide'],
  'lexv2/': ['Amazon Lex V2', 'Developer Guide'],
  'machine-learning/': ['Amazon Machine Learning', 'Developer Guide'],
  'macie/': ['Amazon Macie', 'User Guide'],
  'neptune-analytics/': ['Neptune Analytics', 'User Guide'],
  'nova-act/': ['Amazon Nova Act', 'User Guide'],
  'nova/': ['Amazon Nova', 'User Guide'],
  'opensearch-service/': ['Amazon OpenSearch Service', 'Developer Guide'],
  'pdfs/whitepapers/': ['AWS whitepaper', '(PDF)'],
  'personalize/': ['Amazon Personalize', 'Developer Guide'],
  'polly/': ['Amazon Polly', 'Developer Guide'],
  'prescriptive-guidance/': ['AWS Prescriptive Guidance', ''],
  'quick/': ['Amazon Quick', 'User Guide'],
  'rekognition/': ['Amazon Rekognition', 'Developer Guide'],
  'sagemaker-unified-studio/': ['Amazon SageMaker Unified Studio', 'User Guide'],
  'sagemaker/': ['Amazon SageMaker AI', 'Developer Guide'],
  'securityhub/': ['AWS Security Hub', 'User Guide'],
  'textract/': ['Amazon Textract', 'Developer Guide'],
  'timestream/': ['Amazon Timestream', 'Developer Guide'],
  'transcribe/': ['Amazon Transcribe', 'Developer Guide'],
  'translate/': ['Amazon Translate', 'Developer Guide'],
  'vpc/': ['Amazon VPC', 'User Guide'],
  'wellarchitected/latest/userguide/': ['AWS Well-Architected Tool', 'User Guide'],
  'wellarchitected/': ['AWS Well-Architected', ''],
  'whitepapers/latest/aws-overview/': ['AWS services', 'overview'],
  'whitepapers/': ['AWS whitepaper', ''],
};
const GUIDE_STARTS = Object.keys(GUIDES).sort((a, b) => b.length - a.length); // the longest start wins

// --- Names -----------------------------------------------------------------------------

const WORDS = {
  a2a: 'A2A', ab: 'A/B', 420012023: '42001:2023', agentcore: 'AgentCore', ai: 'AI', algos: 'algorithms', amazon: 'Amazon', anthropics: 'Anthropic\'s', api: 'API', apn: 'APN', arpu: 'ARPU', aws: 'AWS',
  async: 'asynchronous', automl: 'AutoML', bda: 'Data Automation', bedrock: 'Bedrock', builtin: 'built-in', caf: 'CAF', canvas: 'Canvas', ce: 'Cost Explorer', claude: 'Claude', cloudtrail: 'CloudTrail', cloudwatch: 'CloudWatch',
  config: 'configuration', csv: 'CSV', cxos: 'CXOs', db: 'database', dev: 'development', ec2: 'EC2', eu: 'EU', faq: 'FAQ', faqs: 'FAQs', finetuning: 'fine-tuning', fm: 'FM', fms: 'FMs', forecast: 'Forecast', frauddetector: 'Fraud Detector', gettingstarted: 'getting started', genai: 'generative AI', guardduty: 'GuardDuty', healthscribe: 'HealthScribe', hnsw: 'HNSW',
  iam: 'IAM', iec: 'IEC', ip: 'IP', iso: 'ISO', ivfflat: 'IVFFlat', jumpstart: 'JumpStart', kb: 'knowledge base', kms: 'KMS', lf: 'Lake Formation', llm: 'LLM', llms: 'LLMs',
  mcp: 'MCP', ml: 'ML', mlflow: 'MLflow', mlops: 'MLOps', mtrl: 'multi-turn RL', nemotron: 'Nemotron', nist: 'NIST', nlp: 'NLP', nova: 'Nova', nvidia: 'NVIDIA', oauth: 'OAuth', ocr: 'OCR', owasp: 'OWASP',
  pgvector: 'pgvector', pii: 'PII', premiumsupport: 'Support', preprod: 'pre-production', prod: 'production', prov: 'provisioned', prereq: 'prerequisites', q: 'Q', quick: 'Quick', quicksuite: 'Quick', rag: 'RAG', rmf: 'RMF', roi: 'ROI', s3: 'S3', sagemaker: 'SageMaker', sdk: 'SDK', shapley: 'Shapley',
  smb: 'small businesses', strands: 'Strands', vpc: 'VPC', wrangler: 'Wrangler',
};

/** 'kb-how-it-works.html' -> 'Knowledge base how it works' */
function words(slug) {
  const text = decodeURIComponent(slug).replace(/\.\w+$/, '').split(/[-_.]+/).filter(Boolean)
    .map((word) => (Object.hasOwn(WORDS, word.toLowerCase()) ? WORDS[word.toLowerCase()] : word)).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The parts of an address, without the language of a translated page such as /cn/. */
const partsOf = (url) => url.pathname.replace(/^\/(cn|de|es|fr|it|jp|ko|pt|tw)\//, '/').split('/').filter(Boolean);

function docsName(path) {
  const parts = path.split('/').filter(Boolean);
  const file = parts.at(-1) ?? '';
  const start = GUIDE_STARTS.find((entry) => path.startsWith(entry));
  if (!start) return { name: words(file), from: 'AWS documentation' };
  const [subject, guide] = GUIDES[start];
  // The third part is the name of one guide, lens or paper in a collection of them.
  const collection = ['prescriptive-guidance/', 'wellarchitected/', 'whitepapers/'].includes(start);
  const from = collection ? `${subject}: ${words(parts[2])}` : `${subject} ${guide}`.trim();
  if (start === 'aws-certification/') {
    const domain = file.match(/domain(\d)/)?.[1];
    const name = domain ? `Exam guide, domain ${domain}` : file.startsWith('aif-01') ? `Exam guide: ${words(file.replace('aif-01-', ''))}` : 'Exam guide';
    return { name, from: 'AWS Certification' };
  }
  if (start === 'ai/responsible-ai/') return { name: words(parts[2]), from };
  if (start === 'wellarchitected/') {
    const practice = file.match(/^([a-z]+\d+)(-bp\d+)?\.html$/);
    if (Object.hasOwn(PRACTICES, file.replace('.html', ''))) return { name: PRACTICES[file.replace('.html', '')], from };
    if (practice) return { name: `${practice[2] ? 'Best practice' : 'Question'} ${file.replace('.html', '').toUpperCase()}`, from };
  }
  if (/^(what-?is(-.*)?|WhatIs.*|well-architected|cloudtrail-user-guide)\.html$/.test(file) && file !== 'what-is-mcp.html') return { name: `What is ${subject}?`, from };
  return { name: words(file), from };
}

function siteName(parts) {
  const [first, second] = parts;
  const last = parts.at(-1);
  if (!first) return { name: 'AWS website', from: 'aws.amazon.com' };
  if (first === 'what-is') return { name: `What is: ${words(second)}`, from: 'AWS explained' };
  if (parts.includes('blogs')) return { name: words(last), from: 'AWS blog' };
  if (first === 'about-aws') return { name: words(last), from: `AWS news, ${parts.slice(-3, -1).reverse().join('/')}` };
  if (first === 'compare') return { name: words(last), from: 'AWS comparison' };
  if (first === 'certification') return { name: words(last), from: 'AWS Certification' };
  if (first === 'compliance' || first === 'legal') return { name: words(last), from: `AWS ${first}` };
  return { name: parts.map(words).join(': '), from: 'AWS website' };
}

/**
 * @param {string} address an https link
 * @returns {{ url: string, name: string, from: string, aws: boolean }}
 */
export function describe(address) {
  const known = Object.keys(NAMES).find((end) => address.endsWith(end));
  return known ? { ...fromAddress(address), name: NAMES[known] } : fromAddress(address);
}

function fromAddress(address) {
  const url = new URL(address);
  const parts = partsOf(url);
  if (url.hostname === 'docs.aws.amazon.com') return { url: address, aws: true, ...docsName(url.pathname.slice(1)) };
  if (url.hostname === 'aws.amazon.com') return { url: address, aws: true, ...siteName(parts) };
  const aws = Object.hasOwn(AWS_SITES, url.hostname);
  const from = aws ? AWS_SITES[url.hostname] : url.hostname.replace('www.', '');
  return { url: address, aws, name: parts.length ? words(parts.at(-1)) : 'Home page', from };
}

/** The page of the exam guide for the domain of an objective or task. */
export const examGuideUrl = (id) => `${GUIDE_URL}/ai-practitioner-01-domain${domainOf(id)}.html`;

// --- Page parts --------------------------------------------------------------------------

const entry = ({ url, name, from }, topics) => h('li', {},
  external(url, topics && h('strong', {}, `${topics}: `), name),
  h('small', {}, from));

/** The lists only, AWS pages first. */
export function sourceGroups(urls, level = 'h3') {
  const all = [...new Set(urls)].map(describe);
  const [aws, other] = [all.filter((source) => source.aws), all.filter((source) => !source.aws)];
  return [
    aws.length > 0 && h('ul', {}, aws.map((source) => entry(source))),
    other.length > 0 && [h(level, { class: 'sources-other' }, 'Other sources, not from AWS'), h('ul', {}, other.map((source) => entry(source)))],
  ].flat().filter(Boolean);
}

/** The closed list at the end of an item. Null when there is no source. */
export function sourceList(urls) {
  const count = new Set(urls).size;
  if (!count) return null;
  const allAws = urls.every((url) => describe(url).aws);
  return h('details', { class: 'sources' }, h('summary', {}, `${allAws ? 'Official AWS references' : 'References'} (${count})`), sourceGroups(urls, 'p'));
}

// --- References for one section of a lesson ------------------------------------------------

const plainName = (name) => name.replace(/\[.*?\]|\(.*?\)/g, '').toLowerCase().replace(/^\s*(aws|amazon) /, '').replace(/[^a-z0-9]+/g, ' ').trim();
const inBrackets = (name) => name.replace(/\[.*?\]/g, '').match(/\(([^)]*)\)/)?.[1] ?? '';
const isShortForm = (text) => /[A-Z]\S*[A-Z]/.test(text);

/**
 * The names that mean exactly this item: "RAG" for "Retrieval Augmented Generation (RAG)".
 * Other words in brackets limit the meaning, as in "Bias (statistical)", so such an item has
 * no plain name, and a lesson that says only "Bias" gets no link to it.
 */
function namesOf(name) {
  const extra = inBrackets(name);
  if (!extra) return [plainName(name)];
  return isShortForm(extra) ? [plainName(name), plainName(extra)] : [];
}

// These pages describe many services. A page about one service is a better reference.
const isGeneral = (url) => /\/aws-overview\/|\/decision-guides\/|\/whats-new\/|\/blogs\//.test(url);

const wordsOf = (text) => plainName(text).split(' ').map((word) => word.replace(/s$/, ''));
/** True when the name of the page, or of its guide, has every word of one of these names. */
function isAbout(url, names) {
  const { name, from } = describe(url);
  const page = new Set(wordsOf(`${name} ${from}`));
  return names.some((text) => wordsOf(text).every((word) => page.has(word)));
}

/**
 * AWS pages for the names in a section. A page about the name itself comes first. Without one it is the
 * main page of the item: AWS explains many AI terms on a page with another name, such as "Temperature"
 * on "Inference parameters". One entry for each page, with the names it is for.
 * @param names  what the lesson calls them
 * @param items  glossary terms or services with sourceUrls
 * @param nameOf (item) => its name
 * @returns {{ url: string, names: string[] }[]}
 */
export function matchReferences(names, items, nameOf) {
  const known = new Map();
  for (const item of items) for (const name of namesOf(nameOf(item))) if (!known.has(name)) known.set(name, item);
  const pages = new Map();
  for (const name of names) {
    const item = known.get(plainName(name));
    const urls = (item?.sourceUrls ?? []).filter((url) => describe(url).aws);
    const own = urls.filter((candidate) => !isGeneral(candidate));
    const about = (candidate) => isAbout(candidate, [name, ...namesOf(nameOf(item))]);
    const url = own.find(about) ?? own[0] ?? urls[0];
    if (url) pages.set(url, [...new Set([...(pages.get(url) ?? []), name])]);
  }
  return [...pages].map(([url, list]) => ({ url, names: list }));
}

/** The pages for the terms of a lesson: first the page of a service with this name, then the glossary. */
export function termReferences(names, glossary, services) {
  const found = matchReferences(names, services, (item) => item.name);
  const done = new Set(found.flatMap((match) => match.names));
  return [...found, ...matchReferences(names.filter((name) => !done.has(name)), glossary, (item) => item.term)];
}

/** The closed list under one section of a lesson. Null when no page fits. */
export const sectionReferences = (title, matches) => (matches.length ? h('details', { class: 'sources' },
  h('summary', {}, `${title} (${matches.length})`),
  h('ul', {}, matches.map(({ url, names }) => entry(describe(url), names.join(', '))))) : null);
