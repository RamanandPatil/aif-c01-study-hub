// Sample AWS pages for the monitor tests. They have the same Markdown structure as
// the real pages (checked in a browser on 2026-12-25), but the wording is our own.
import { realFiles } from '../helpers.mjs';

export const syllabus = realFiles()['syllabus.json'];
const BASE = 'https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/';
const anchor = (name) => `<a name="${name}"></a>`;
const filler = 'This sample paragraph stands in for the introduction of the real page. '.repeat(8).trim();

const revisions = `
# Revisions

${filler}

**Topics**
+ [Change History](#aif-01-change-history)

## Change History
${anchor('aif-01-change-history')}

| Version | Publication date | 
| --- | --- | 
| 1.0 | March 26, 2026 | 
| 1.1 | April 30, 2026 | 
| 1.2 | October 29, 2026 | 

## Changes to in- and out-of-scope services

### Services removed from the out-of-scope list
+ Amazon Elastic Transcoder
`;

const guide = `
# AWS Certified AI Practitioner (AIF-C01)

${filler} ${filler} ${filler} ${filler} ${filler}

**Topics**
+ [Introduction](#ai-practitioner-01-intro)

## Exam content
${anchor('ai-practitioner-01-exam-content')}

### Response types

There are two types of questions on the exam:
+ **Multiple choice:** One correct response and three incorrect responses
+ **Multiple response:** Two or more correct responses out of five or more options

A blank answer is wrong. The exam includes 50 questions that affect your score.

### Unscored content

The exam includes 15 unscored questions that do not affect your score.

### Exam results

Your results are reported as a scaled score of 100–1,000. The minimum passing score is 700.

## Content outline

${syllabus.domains.map((d, i) => `+ [Content Domain ${i + 1}: ${d.title} (${d.weight}% of scored content)](ai-practitioner-01-domain${i + 1}.md)`).join('\n')}
`;

const domain = (d, i) => `
# Content Domain ${i + 1}: ${d.title}

Domain ${i + 1} covers this area and represents ${d.weight}% of the scored content on the exam. ${filler}

**Topics**
${d.tasks.map((t) => `+ [Task Statement ${t.id}: ${t.title}.](#ai-practitioner-01-task${t.id})`).join('\n')}

${d.tasks.map((t) => `## Task Statement ${t.id}: ${t.title}.
${anchor(`ai-practitioner-01-task${t.id}`)}

Objectives:
${t.objectives.map((o) => `+ ${o.title} (for example, ${o.terms.slice(0, 5).join(', ')}).`).join('\n')}
`).join('\n')}`;

const services = (title, groups) => `
# ${title}

${filler} ${filler}

**Topics**
${Object.keys(groups).map((g) => `+ [${g}](#x)`).join('\n')}

${Object.entries(groups).map(([g, names]) => `## ${g}\n${anchor(g)}\n${names.map((n) => `+ ${n}`).join('\n')}`).join('\n\n')}
`;

const page = (body) => `<!DOCTYPE html><html><head><title>Coming Soon to AWS Certification: Exam</title>
<script>var tracking = "AI Practitioner ${'x'.repeat(5000)}";</script></head><body>${body}<p>${filler}</p></body></html>`;

export const blogItem = (title, slug, body) => `<item><title>${title}</title><link>https://aws.amazon.com/blogs/training-and-certification/${slug}/</link>
<pubDate>Mon, 09 Nov 2026 21:10:30 +0000</pubDate><description>${body}</description></item>`;
export const feed = (...items) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Blog</title><description>${filler} ${filler}</description>${items.join('\n')}</channel></rss>`;

/** A fresh set of sample pages: { url: text }. */
export function samplePages() {
  const pages = {
    [`${BASE}aif-01-revisions.md`]: revisions,
    [`${BASE}ai-practitioner-01.md`]: guide,
    [`${BASE}aif-01-in-scope-services.md`]: services('In-Scope AWS Services', {
      'Machine Learning': ['Amazon Bedrock', 'Amazon Comprehend', 'Amazon SageMaker AI'],
      Storage: ['Amazon S3', 'Amazon S3 Glacier'],
      Containers: ['Amazon Elastic Container Service (Amazon ECS)'],
    }),
    [`${BASE}aif-01-out-of-scope-services.md`]: services('Out-of-Scope AWS Services', {
      Analytics: ['AWS Clean Rooms', 'Amazon Kinesis'], Compute: ['AWS Batch', 'AWS Outposts'],
    }),
    'https://aws.amazon.com/certification/certified-ai-practitioner/':
      page('<h1>AWS Certified AI Practitioner</h1><p>AWS Certified AI&nbsp;Practitioner checks <b>basic</b> knowledge.</p><p>Exam price: 100 USD</p>'),
    'https://aws.amazon.com/certification/coming-soon/': page('<h1>News</h1><p>AWS Certified CloudOps Engineer is updated.</p>'),
    'https://aws.amazon.com/blogs/training-and-certification/feed/': feed(
      blogItem('New courses', 'new-courses', '&lt;p&gt;Nothing about that exam.&lt;/p&gt;'),
      blogItem('A learning path', 'learning-path', '&lt;p&gt;Then take the AI&amp;nbsp;Practitioner exam.&lt;/p&gt;')),
  };
  syllabus.domains.forEach((d, i) => { pages[`${BASE}ai-practitioner-01-domain${i + 1}.md`] = domain(d, i); });
  return pages;
}

export const url = (name) => (name.startsWith('https') ? name : `${BASE}${name}.md`);

/** The page AWS shows for an address that does not exist. */
export const errorPage = `<!DOCTYPE html><html><head><title>404</title></head><body><h1>Page not found</h1><p>${filler}</p></body></html>`;
