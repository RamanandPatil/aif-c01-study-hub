import test from 'node:test';
import assert from 'node:assert/strict';
import { realFiles } from '../helpers.mjs';
import { describe, examGuideUrl, matchReferences, termReferences } from '../../site/js/core/references.js';

const files = realFiles();
const contentUrls = new Set();
(function collect(value) {
  if (Array.isArray(value)) value.forEach(collect);
  else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'sourceUrls') inner.forEach((url) => contentUrls.add(url));
      else collect(inner);
    }
  }
})(files);

const nameOf = (url) => { const { name, from } = describe(url); return `${name} | ${from}`; };

test('a link says which guide and which topic it opens', () => {
  const docs = 'https://docs.aws.amazon.com/';
  for (const [url, expected] of [
    [`${docs}bedrock/latest/userguide/kb-how-it-works.html`, 'Knowledge base how it works | Amazon Bedrock User Guide'],
    [`${docs}bedrock-agentcore/latest/devguide/browser-tool.html`, 'Browser tool | Amazon Bedrock AgentCore Developer Guide'],
    [`${docs}comprehend/latest/dg/what-is.html`, 'What is Amazon Comprehend? | Amazon Comprehend Developer Guide'],
    [`${docs}securityhub/latest/userguide/what-is-securityhub.html`, 'What is AWS Security Hub CSPM? | AWS Security Hub User Guide'],
    [`${docs}wellarchitected/latest/machine-learning-lens/mlcost01-bp01.html`, 'Define overall return on investment (ROI) and opportunity cost | AWS Well-Architected: Machine learning lens'],
    [`${docs}wellarchitected/latest/machine-learning-lens/mlcost99-bp01.html`, 'Best practice MLCOST99-BP01 | AWS Well-Architected: Machine learning lens'],
    [`${docs}aws-certification/latest/ai-practitioner-01/ai-practitioner-01-domain3.html`, 'Exam guide, domain 3 | AWS Certification'],
    [`${docs}some-new-service/latest/ug/first-steps.html`, 'First steps | AWS documentation'],
    ['https://aws.amazon.com/what-is/overfitting/', 'What is: Overfitting | AWS explained'],
    ['https://aws.amazon.com/ai/machine-learning/trainium/', 'AI: Machine learning: Trainium | AWS website'],
    ['https://aws.amazon.com/cn/blogs/machine-learning/secure-a-generative-ai-assistant-with-owasp-top-10-mitigation/', 'Secure a generative AI assistant with OWASP top 10 mitigation | AWS blog'],
    ['https://kiro.dev/', 'Home page | Kiro website'],
  ]) assert.equal(nameOf(url), expected);
});

test('only pages of AWS count as official', () => {
  for (const url of ['https://docs.aws.amazon.com/x', 'https://aws.amazon.com/polly/', 'https://kiro.dev/docs/specs/', 'https://strandsagents.com/docs/']) assert.equal(describe(url).aws, true, url);
  for (const url of ['https://www.nist.gov/a', 'https://advertising.amazon.com/blog/x', 'https://aws.amazon.com.example.org/a', 'https://example.org/docs.aws.amazon.com/', 'https://constructor/a']) assert.equal(describe(url).aws, false, url);
});

test('every source link in the content gets a name', () => {
  assert.ok(contentUrls.size > 400);
  for (const url of contentUrls) {
    const { name, from } = describe(url);
    assert.ok(name.length > 1 && from.length > 3, `${url}: ${name} | ${from}`);
    assert.doesNotMatch(`${name} ${from}`, /undefined|\.html|%|_|^\d+$/, url);
  }
});

test('the exam guide page fits the domain, and the content uses the same address', () => {
  assert.match(examGuideUrl('4.2.1'), /ai-practitioner-01-domain4\.html$/);
  for (const domain of [1, 2, 3, 4, 5]) assert.ok(contentUrls.has(examGuideUrl(`${domain}.1.1`)), domain);
});

test('a section links a name only to the item that means exactly this', () => {
  const page = (slug) => `https://aws.amazon.com/what-is/${slug}/`;
  const items = [
    { term: 'Retrieval Augmented Generation (RAG)', sourceUrls: [page('rag')] },
    { term: 'Bias (statistical)', sourceUrls: [page('bias')] },
    { term: 'Legacy model (Amazon Bedrock)', sourceUrls: [page('legacy')] },
    { term: 'Recall', sourceUrls: ['https://www.nist.gov/recall', page('metrics')] },
    { term: 'Precision', sourceUrls: [page('metrics')] },
    { term: 'ARPU', sourceUrls: ['https://www.appsflyer.com/glossary/arpu/'] },
    { term: 'AWS Key Management Service (AWS KMS)', sourceUrls: ['https://docs.aws.amazon.com/whitepapers/latest/aws-overview/security-services.html', page('kms')] },
  ];
  const match = (...names) => matchReferences(names, items, (item) => item.term);
  assert.deepEqual(match('RAG', 'Recall', 'Precision'), [{ url: page('rag'), names: ['RAG'] }, { url: page('metrics'), names: ['Recall', 'Precision'] }]);
  assert.deepEqual(match('Bias', 'Amazon Bedrock', 'ARPU', 'Unknown'), [], 'another meaning, no AWS page, or not known');
  assert.deepEqual(match('AWS KMS'), [{ url: page('kms'), names: ['AWS KMS'] }], 'a page about the service beats an overview');
  assert.deepEqual(match('Precision [BEYOND EXAM]')[0].url, page('metrics'));
});

test('a term gets the page of its service, then a page about the term, then the main page of the term', () => {
  const docs = 'https://docs.aws.amazon.com/';
  const services = [{ name: 'Amazon Comprehend', sourceUrls: [`${docs}comprehend/latest/dg/what-is.html`] }];
  const glossary = [
    { term: 'Amazon Comprehend', sourceUrls: [`${docs}lexv2/latest/dg/what-is.html`] },
    { term: 'Data quality', sourceUrls: [`${docs}databrew/latest/dg/what-is.html`, `${docs}glue/latest/dg/data-quality.html`] },
    { term: 'Temperature', sourceUrls: [`${docs}bedrock/latest/userguide/inference-parameters.html`] },
  ];
  assert.deepEqual(termReferences(['Amazon Comprehend', 'Data quality', 'Temperature'], glossary, services), [
    { url: services[0].sourceUrls[0], names: ['Amazon Comprehend'] },
    { url: glossary[1].sourceUrls[1], names: ['Data quality'] },
    { url: glossary[2].sourceUrls[0], names: ['Temperature'] },
  ]);
});
