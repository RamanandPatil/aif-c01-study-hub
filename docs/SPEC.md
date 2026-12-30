# AIF-C01 STUDY HUB: SPECIFICATION

The full requirement for a study website for the **AWS Certified AI Practitioner (AIF-C01)** exam, built as a static site on GitHub Pages.

- In this file, "I" and "me" mean the owner of the repo, who is also the learner.
- Once this file is in the repo as `docs/SPEC.md`, the repo copy is the one that counts.
- Who builds what is in `docs/WORK_PLAN.md`.

# EXAM FACTS (AWS exam guide v1.2, published 29 October 2026)

- 65 questions in 90 minutes: 50 scored and 15 unscored. The unscored ones are not identified.
- Scaled score from 100 to 1,000. The pass mark is 700.
- Only the overall score has to pass. There is no minimum per domain.
- No penalty for guessing, and a blank counts as wrong.
- Question types: multiple choice (1 correct of 4) and multiple response (2 or more correct of 5 or more).
- Foundational level. Coding models, tuning hyperparameters, building pipelines and doing the mathematics are out of scope as job tasks.
- AWS publishes guide changes about one month before they appear in the exam.

| Domain | Weight | Scored questions (approx.) | In a 65-question mock |
|---|---|---|---|
| D1 Fundamentals of AI and ML | 20% | 10 | 13 |
| D2 Fundamentals of GenAI | 24% | 12 | 16 |
| D3 Applications of Foundation Models | 28% | 14 | 18 |
| D4 Guidelines for Responsible AI | 14% | 7 | 9 |
| D5 Security, Compliance, and Governance | 14% | 7 | 9 |

# ACCURACY RULES

1. The official AWS pages (listed in the EXAM UPDATE MONITOR section) beat your own memory. If you can browse, open the revisions page first. If the version is newer than 1.2, tell me what changed and update the syllabus before building.
2. AWS services change often. Check features, names, limits and prices in AWS documentation before you write them. If you cannot check something, mark it `needs-review` in the data, and the site must show a visible "Verify" badge on it. Never guess silently.
3. Never invent a service, feature, limit, price or link.
4. Much older study material is out of date. Teach from the in-scope list below. If a service is not on it (for example Amazon Kendra, Amazon Q, Amazon A2I, AWS Audit Manager), label it **Legacy or unlisted** and give it one line. The official list is not exhaustive, so do not claim such a service can never appear.
5. Every question must be original. Never claim a question is from the real exam, and never use exam dumps.
6. Write all lessons and notes in your own words. Link to AWS pages instead of copying them.
7. If I challenge an answer, re-check it honestly. Fix the site if it was wrong. Hold your position, with reasons, if it was right.

# SYLLABUS

There are 69 objectives. The IDs are for tracking only and are not official AWS numbers. Cover every line. Teach every term, not only the headline.

## D1 Fundamentals of AI and ML (20%)

**Task 1.1 Concepts and terms**
- 1.1.1 Core terms: AI, ML, deep learning, neural network, computer vision, NLP, model, algorithm, training, inferencing, bias, fairness, fit, LLM, GenAI, agentic AI
- 1.1.2 How AI, ML, deep learning, GenAI and agentic AI are alike and different
- 1.1.3 Inference types: batch, real-time, asynchronous, serverless
- 1.1.4 Data types: labeled, unlabeled, tabular, time-series, image, text, structured, unstructured
- 1.1.5 Learning types: supervised, unsupervised, reinforcement

**Task 1.2 Use cases**
- 1.2.1 Where AI adds value: decision support, scale, automation
- 1.2.2 When NOT to use AI: poor cost-benefit, or a specific guaranteed outcome is needed
- 1.2.3 Matching technique to problem: regression, classification, clustering
- 1.2.4 Real applications: vision, NLP, speech, recommendations, fraud detection, forecasting, knowledge bases, agents
- 1.2.5 AWS managed AI services: SageMaker AI, Transcribe, Translate, Comprehend, Lex, Polly
- 1.2.6 Traditional ML or a foundation model: regulation, explainability, operational limits

**Task 1.3 ML lifecycle**
- 1.3.1 Pipeline components and how they differ
- 1.3.2 Model sources: open source pre-trained, custom trained
- 1.3.3 Production methods: managed API, self-hosted API
- 1.3.4 AWS services for each stage: Bedrock, Quick, Kiro, SageMaker AI
- 1.3.5 MLOps: experimentation, repeatability, scale, technical debt, production readiness, monitoring, re-training
- 1.3.6 Model metrics (accuracy, precision, recall, F1) and business metrics (cost per user, development cost, customer feedback, ROI)

## D2 Fundamentals of GenAI (24%)

**Task 2.1 Concepts**
- 2.1.1 Tokens, chunking, embeddings, vectors, prompt engineering, transformers, FMs, multi-modal models, diffusion models
- 2.1.2 Use cases: image, video and audio generation, summarization, assistants, translation, code, customer service, search, recommendations
- 2.1.3 FM lifecycle: data selection, model selection, pre-training, fine-tuning, evaluation, deployment, feedback
- 2.1.4 Token-based pricing and its effect on cost and performance
- 2.1.5 Context engineering
- 2.1.6 Agentic AI: multi-agent patterns, MCP, agent communication, memory, tool use, workflow orchestration

**Task 2.2 Capabilities and limits**
- 2.2.1 Advantages: adaptability, responsiveness, conversation, content generation
- 2.2.2 Disadvantages: hallucination, low interpretability, inaccuracy, nondeterminism
- 2.2.3 Model selection factors: type, performance, capability, constraints, compliance, cost, latency, complexity
- 2.2.4 Business value: cross-domain performance, ROI, efficiency, conversion rate, average revenue per user, accuracy, customer lifetime value

**Task 2.3 AWS for GenAI**
- 2.3.1 Services: Bedrock, SageMaker AI, SageMaker JumpStart, Quick, Kiro, Strands Agents, Bedrock AgentCore
- 2.3.2 Why use them: accessibility, low entry barrier, efficiency, cost, speed to market, meeting business goals
- 2.3.3 Infrastructure benefits: security, compliance, responsibility, safety
- 2.3.4 Cost tradeoffs: responsiveness, availability, redundancy, performance, regional coverage, token pricing, provisioned throughput, custom models

## D3 Applications of Foundation Models (28%, the largest domain)

**Task 3.1 Design**
- 3.1.1 FM selection: cost, modality, latency, languages, size, complexity, customization, input/output length, prompt caching
- 3.1.2 Inference parameters: temperature, input/output length (also teach top-p and top-k)
- 3.1.3 RAG and its business uses, including Bedrock Knowledge Bases
- 3.1.4 Vector storage: OpenSearch Service, Aurora, Neptune, RDS for PostgreSQL
- 3.1.5 Customization cost tradeoffs: pre-training, fine-tuning, in-context learning, RAG, distillation
- 3.1.6 AI agents: role and business uses

**Task 3.2 Prompt engineering**
- 3.2.1 Constructs: context, instruction, negative prompts
- 3.2.2 Techniques: zero-shot, single-shot, few-shot, chain-of-thought, templates
- 3.2.3 Benefits and best practices: quality, experimentation, guardrails, discovery, being specific and concise, using multiple comments
- 3.2.4 Risks: exposure, poisoning, hijacking, jailbreaking
- 3.2.5 Versioning and management with Bedrock Prompt Management

**Task 3.3 Training and fine-tuning**
- 3.3.1 Pre-training, fine-tuning, continuous pre-training, distillation
- 3.3.2 Fine-tuning methods: instruction tuning, domain adaptation, transfer learning, continuous pre-training
- 3.3.3 Data preparation: curation, governance, size, labeling, representativeness, RLHF

**Task 3.4 Evaluation**
- 3.4.1 Approaches: human-in-the-loop, benchmark datasets, Bedrock Model Evaluation
- 3.4.2 Metrics: ROUGE, BLEU, BERTScore, LLM-as-a-judge
- 3.4.3 Meeting business goals: productivity, engagement, task engineering
- 3.4.4 Evaluating applications: RAG, agents, workflows
- 3.4.5 Alignment metrics: task completion rate, user satisfaction, cost per interaction

## D4 Guidelines for Responsible AI (14%)

**Task 4.1 Responsible systems**
- 4.1.1 Features: bias, fairness, inclusivity, robustness, safety, veracity
- 4.1.2 Tools, including Bedrock Guardrails
- 4.1.3 Responsible model choice: environment and sustainability
- 4.1.4 Legal risks: IP claims, biased output, lost trust, end-user risk, hallucination
- 4.1.5 Dataset qualities: inclusive, diverse, curated, balanced
- 4.1.6 Bias and variance: effects on groups, inaccuracy, overfitting, underfitting
- 4.1.7 Detection: label quality analysis, human audits, subgroup analysis

**Task 4.2 Transparency and explainability**
- 4.2.1 Transparent and explainable models compared with opaque ones
- 4.2.2 Tools: SageMaker Model Cards, Bedrock Model Evaluations, open source models, data, licensing
- 4.2.3 Tradeoffs between safety and transparency, and between interpretability and performance
- 4.2.4 Human-centered design: user feedback, transparent AI decisions

## D5 Security, Compliance, and Governance (14%)

**Task 5.1 Security**
- 5.1.1 IAM roles, policies and permissions, encryption, Macie, PrivateLink, shared responsibility model, AgentCore Identity, Policy in AgentCore, Bedrock Guardrails
- 5.1.2 Source citation and data origins: lineage, cataloging, Model Cards
- 5.1.3 Secure data engineering: quality, privacy-enhancing technologies, access control, integrity
- 5.1.4 Risks and controls: application security, threat detection, vulnerability management, infrastructure protection, prompt injection, encryption at rest and in transit, data leakage prevention, output filtering and validation, audit trails, toxicity
- 5.1.5 Hallucination detection and grounding: RAG grounding, output validation, confidence scoring

**Task 5.2 Governance**
- 5.2.1 AWS Config, Inspector, Artifact, CloudTrail, Trusted Advisor
- 5.2.2 Data governance: lifecycle, logging, residency, monitoring, observation, retention
- 5.2.3 Processes: policies, review cadence and strategy, Generative AI Security Scoping Matrix, transparency standards, team training

## In-scope AWS services

I must be able to say what each one does in one line, and when to choose it.

- **AI/ML:** Bedrock, Bedrock AgentCore, Comprehend, Lex, Nova, Personalize, Polly, Rekognition, SageMaker AI, SageMaker JumpStart, Textract, Transcribe, Translate, AWS Transform
- **Developer tools:** Kiro, Strands Agents
- **Analytics:** Data Exchange, EMR, Glue, Glue DataBrew, Lake Formation, OpenSearch Service, Quick, Redshift
- **Database:** Aurora, DocumentDB, DynamoDB, ElastiCache, Neptune, RDS
- **Compute and containers:** EC2, Lambda, ECS, EKS
- **Security:** Artifact, IAM, Inspector, KMS, Macie, Secrets Manager
- **Management:** CloudTrail, CloudWatch, Config, Trusted Advisor, Well-Architected Tool
- **Cost:** Budgets, Cost Explorer
- **Network and storage:** CloudFront, VPC, S3, S3 Glacier

## Commonly confused sets

Drill these often:

- AI / ML / deep learning / GenAI / agentic AI
- Precision / recall / accuracy / F1
- Overfitting / underfitting, and bias / variance
- Statistical bias / societal bias
- Batch / real-time / asynchronous / serverless inference
- Prompt engineering / RAG / fine-tuning / continuous pre-training / distillation
- Temperature / top-p / top-k
- ROUGE / BLEU / BERTScore / LLM-as-a-judge
- Prompt injection / hijacking / jailbreaking / poisoning / exposure
- Transparency / explainability / interpretability
- Bedrock / SageMaker AI / SageMaker JumpStart
- Bedrock Agents / AgentCore / Strands Agents / MCP
- Knowledge Bases / Guardrails / Prompt Management / Model Evaluation
- CloudTrail / CloudWatch / Config
- Artifact / Inspector / Macie / Trusted Advisor
- Comprehend / Textract / Transcribe / Translate / Lex / Polly / Rekognition
- On-demand / batch / provisioned throughput pricing

# WEBSITE REQUIREMENTS

## Technology

- A static site only: HTML, CSS and plain JavaScript modules. No framework, no backend, no database, no login, no paid service.
- Content lives in JSON files, separate from the code, so content updates never touch the app code.
- Node.js is used only for scripts: validation, tests and the exam monitor. Avoid third-party packages unless there is a strong reason.
- The site runs under a sub-path (`/<repo-name>/`). Use relative URLs and hash routing (`#/learn/1.1.1`), so refreshing a page never gives a 404.
- Load content one task at a time, not all at once.
- Never put API keys, tokens or personal data in the repo or the site. A GitHub Pages site is public.
- Add a footer: "Independent study project. Not affiliated with or endorsed by AWS." Do not use AWS logos.

## Repo structure

```
/
├── README.md                     setup, how to use, how to update
├── CLAUDE.md                     short rules every thread loads automatically
├── package.json                  all commands: serve, test, validate, status, smoke, monitor
├── docs/
│   ├── SPEC.md                   this file
│   ├── WORK_PLAN.md              the work packages
│   ├── CONTENT_SCHEMA.md         exact data format, with one full example
│   └── status/<PACKAGE>.md       one progress file per work package
├── site/                         ONLY this folder is published
│   ├── index.html
│   ├── manifest.webmanifest   sw.js   icons/
│   ├── css/base.css              shared look (colours, type, buttons, cards)
│   ├── css/pages/<page>.css      one file per page
│   ├── js/core/                  router, data loader, progress store, UI helpers
│   ├── js/pages/<page>.js        one file per page
│   └── data/
│       ├── syllabus.json         domains, tasks, 69 objectives
│       ├── lessons/<task>.json       e.g. 1.1.json
│       ├── flashcards/<task>.json
│       ├── questions/<task>.json     practice questions only
│       ├── mocks/mock-1.json ... mock-6.json
│       ├── pretests/pretest-1.json, pretest-2.json
│       ├── domain-tests/domain-1.json ... domain-5.json
│       ├── diagnostic.json
│       ├── services.json  comparisons.json  glossary.json
│       ├── cheatsheets.json  mnemonics.json  labs.json  beyond.json
│       ├── changelog.json        exam and content changes, newest first
│       ├── review-flags.json     objectives affected by an exam change
│       └── monitor-status.json   written by the monitor
├── monitor/
│   ├── sources.json              pages to watch
│   ├── objective-map.json        objective IDs for the order on the AWS pages
│   ├── lib/                      parts of the monitor script
│   └── snapshots/                last known text of each page
├── scripts/
│   ├── check-exam-updates.mjs
│   ├── validate-content.mjs
│   ├── status.mjs                prints content counts against the minimum
│   ├── serve.mjs                 local web server
│   ├── smoke.mjs                 opens every page in a browser
│   └── lib/                      shared parts of the scripts
├── tests/<area>/
└── .github/workflows/
    ├── deploy.yml
    ├── validate.yml
    ├── exam-monitor.yml
    └── link-check.yml            monthly: opens every outside link
```

## Built for parallel work

Several threads work on this repo at the same time, so the structure must prevent merge conflicts:

- One task, one file. Content files are found by name (`lessons/1.1.json`), so no shared list has to be edited when content is added.
- The first thread registers **every** page in the router and menu, and creates a small working file for each page. Later threads only fill in their own page files.
- Pages load only when opened. A page with no content yet shows "Coming soon" and never breaks the site.
- Each lesson file has `"complete": true` or `false` for its task. Minimum amounts are enforced only when it is `true`.
- Fixed ID patterns: lesson `L-1.1.1`, lesson check `C-1.1.1-01`, card `F-1.1.1-01`, practice question `Q-1.1.1-01`, diagnostic `DG-01`, mock `M1-Q01`, free pretest `P1-Q01`, domain test `T1-Q01`.
- The offline cache version is created from the commit ID during deploy, so nobody edits it by hand.

## Pages and features

| Page | What it must do |
|---|---|
| **Today** (home) | Days to exam, reviews due now, next lesson, weakest objectives, readiness bar, date of the last AWS check. One big "Start today's session" button. |
| **Diagnostic** | 20 questions weighted like the exam. Gives a starting score per domain and builds the study plan. |
| **Plan** | Week-by-week plan from my start date, weekly hours and exam date. The start is the current date and 3 hours a week, and I can edit both. The site calculates the target date, or I turn that off and enter my booked date: then it calculates the weekly hours, and I can edit them. Switching never overwrites values that I entered. Rebuilds when I save a change. Warns me if it is not realistic. Besides lessons it has comparisons, a domain test after the last lesson of each domain, and a weekly mixed quiz. Every plan has 4 mocks, and mocks 5 and 6 are a reserve for a result that is too low for "Ready to book". The three official AWS tests are steps of the plan: the free question set after the last lesson, the paid pretest before the last mock and the paid practice exam after it. With the tick "I will not buy the subscription" the free versions of this site take the place of the two paid tests. Each week shows about one optional lab, which is not part of the hours. |
| **Learn** | Domain > task > objective. Full lessons in the LESSON FORMAT, with a 3-question check at the end. |
| **Notes** | Short revision notes per task, with my own notes box (saved on the device). |
| **Flashcards** | Flip cards with Again / Hard / Good / Easy. Filter by domain, task or weak areas. Export to Anki as CSV. |
| **Quiz** | Choose topic, number of questions, difficulty, and practice mode (feedback after each) or exam mode (feedback at the end). |
| **Mock exam** | 65 questions, 90-minute timer, flag for review, question navigator, answers can be changed, auto-submit at time out, safe if I refresh the page. Also two free pretests of 65 questions, for learners who do not want to pay for the official AWS tests. They carry a disclaimer and never count towards readiness. |
| **Compare** | Comparison tables for every set in "Commonly confused sets", each with the deciding clue and 3 test questions. |
| **Services** | Every in-scope service: one-line purpose, when to use, when not to use, similar services, exam clue words. Search and filter. |
| **Cheat sheets** | One printable page per domain, plus one for the whole exam. Print styles included. |
| **Memory** | Mnemonics, and a "clue word to answer" trainer. |
| **Mistakes** | Every wrong or guessed answer with its fix. Retest with a different question on the same objective. |
| **Labs** | Short hands-on exercises with a cost warning and clean-up steps. |
| **Beyond** | Deeper topics, labelled **[BEYOND EXAM]**. Never used in mocks or readiness scores. |
| **Progress** | Mastery map of all 69 objectives, scores over time, mock history, study streak, readiness gate checklist, and my results in the three official AWS tests. |
| **Updates** | Exam guide version, date of the last check, detected changes, affected objectives, link to the GitHub issue. |
| **Final 48 hours** | Top traps, all cheat sheets, my weakest cards, exam-day checklist. |
| **Settings** | Start date, weekly hours, exam date (the same form as Plan), theme, export / import / reset progress. |
| **Search** | One search box over lessons, services, glossary and cards. Without a search word, the page lists all glossary terms from A to Z. |

Every page must also have:

- A design that works first on a 380-pixel phone, then on tablet and desktop. Tap targets of at least 44 pixels.
- Light and dark theme, full keyboard use, visible focus, good contrast, and correct or wrong shown by text and icon as well as colour.
- Useful empty, loading and error states. A broken data file shows a clear message, never a blank page.
- A clean, calm study look. Readable body text of at least 16 pixels.

## Progress saving

- Save progress in the browser (`localStorage`), with a version number and safe upgrades when the format changes.
- Tell me clearly on the Settings page that progress stays on that one device and browser, and is lost if I clear browser data.
- **Export / Import** as a JSON file, so I can move between phone and laptop and keep backups. An import can combine the progress of both devices, or replace the progress on this one. Remind me to export every 7 days.
- Track progress by stable content ID, so content updates never wipe my history. Never reuse an ID for different content.

## Working with Claude from the site

A static site has no AI inside it. So add these buttons, which copy a ready-made prompt to the clipboard for me to paste into this project:

- **Explain differently** and **Go deeper** on every lesson
- **Grade my explanation** (teach-back): I type my explanation, and it copies my text plus the objective and marking rules
- **Challenge this answer** on every question
- **Copy progress for Claude**: scores by domain, weak objectives, mistakes, reviews due and mock history, as a short text block

## Offline use

Make it installable on a phone and usable offline after the first visit. Fetch content from the network first and fall back to the cache, so I never study old content when I am online. Change the cache version on each deploy.

# CONTENT REQUIREMENTS

## Minimum amounts

| Content | Minimum |
|---|---|
| Lessons | 69 (one per objective) |
| Flashcards | 4 per objective (276 or more) |
| Practice questions | 5 per objective (345 or more) |
| Mock exams | 6 x 65 = 390, never used anywhere else on the site |
| Free pretests | 2 x 65 = 130, never used anywhere else on the site |
| Domain tests | 5 x 20 = 100, never used anywhere else on the site |
| Diagnostic questions | 20 (4 / 5 / 5 / 3 / 3 by domain), never used anywhere else |
| Service pages | Every in-scope service |
| Comparisons | Every set in "Commonly confused sets" |
| Cheat sheets | 5 domain sheets and 1 full sheet |

Quality comes before quantity. Finish one task statement at a time. Do not lower the standard to finish faster.

## Data on every content item

`id`, `objectiveIds`, `status` (`verified` or `needs-review`), `sourceUrls`, `lastVerified` (date), `guideVersion`.

Questions also have: `type`, `difficulty`, `stem`, `options` (each with its own explanation), `correct`, `clue`.

## Lesson format

1. **In one sentence:** the idea in plain words
2. **Why it matters:** the business or engineering problem it solves
3. **How it works:** step by step, with a small diagram or example
4. **Analogy:** tied to backend or distributed systems when it genuinely helps
5. **On AWS:** which services apply, and when to choose each
6. **Tradeoffs:** cost, speed, accuracy, risk
7. **Exam lens:** clue words in questions, and the common traps
8. **Memory hook:** one mnemonic, image or short story
9. **Remember this:** at most 5 bullets
10. **Check:** 3 questions. The lesson is complete only at 80% or higher, which means all 3 correct. If I miss one, show a different explanation, then draw new questions from the practice set for the same objective.

## Flashcard rules

- One fact per card. Front: a question or a scenario. Back: 25 words or fewer.
- Mix definitions, "which service", "what is the difference" and scenarios.

## Question rules

- Mix: 30% recall, 50% short business scenario, 20% tricky comparison.
- About 80% multiple choice and 20% multiple response. State how many to choose.
- All options plausible and similar in length. The correct option must not be the longest one by habit.
- Shuffle options on screen. Explanations must never mention an option by its letter.
- Use exam-style qualifiers such as MOST cost-effective, LEAST operational overhead, BEST meets the requirement.
- Solve each question yourself before you save it. Rewrite it if more than one answer could be defended.
- After I answer, show: the correct answer, why it is right, why each other option is wrong, the clue in the question, and a link to the lesson.
- Ask how confident I was (Sure / Unsure / Guess). A correct guess counts as weak.
- Multiple response is all or nothing.

## Mock rules

- Each mock follows the mock column in the domain table: 13 / 16 / 18 / 9 / 9.
- Mixed order. Do not show the domain during the exam. No feedback until the end.
- Results: raw score, percentage by domain, time used, every question explained, my mistake pattern (knowledge gap, misread, confused services), next three actions.
- Raw percentages only. AWS does not publish how raw marks become the scaled score, so do not convert.
- Only the first attempt of each mock counts towards readiness.

## Memory system

- **Recall first:** each daily session starts with 5 questions on older topics.
- **Spaced review:** review after 1, 3, 7, 14 and 30 days. A wrong answer sends the item back to day 1. Shorten the gaps if the exam is close. "Hard" repeats the current gap, and "Easy" skips one step.
- **Mixing:** after the first week, mix topics in every quiz.
- **Mastery:** an objective is mastered when the lesson is complete, its last 5 answers are at least 90% correct with no guesses, and it has passed a review 7 or more days later.

## Confidence features

These show me what I can trust and what still needs work. None of them counts towards readiness. They work the same way in my CLF-C02 Study Hub.

- **New and repeated questions apart (Progress page and quiz results):** the first answer to a question is the main score. A repeat may only test the memory of the question. Answers of the short check inside a lesson do not count.
- **"Sure, but wrong" (Progress page):** topics with an answer that was sure and wrong come first, until a retest fixes it.
- **Confidence report (Progress page):** how often "Sure", "Unsure" and "Guess" were right, from first answers only. A verdict appears after 20 answers. "Sure" should be right 90% of the time.
- **Before and now (Progress page):** the diagnostic score of each domain next to the last 20 first answers after it.
- **Domain tests (page Domain tests):** 20 questions for each domain that are used nowhere else. Today suggests a test when all lessons of the domain are complete, and it can be opened earlier. No clock, answers at the end, and Sure, Unsure or Guess is asked. The first try is the score. 80% or more: solid, go on. Less: repeat the missed topics first.
- **Mini-mock (Mock exam page):** 20 practice questions in 28 minutes, split 4 / 5 / 5 / 3 / 3 by domain, never seen ones first. It never uses a question of a full mock. Only one exam can run at a time.
- **Pace (in every mock report):** the time on screen of each question, and the questions that took longer than 2 minutes. Time with the page hidden or the phone locked does not count, but the exam clock never stops.

## Readiness gate (shown on the Progress page)

Show "Ready to book" only when all of these are true:

- 3 new full mocks in a row at 90% or higher
- No domain below 85% when those 3 mocks are added together
- Every objective taught and tested at least once
- Every item in Mistakes answered correctly on a later retest
- I have ticked "Passed an outside practice exam", or entered a passed official practice exam in Progress. Our own free pretests never count here. So the plan asks for a full practice exam from another source when I do not buy the AWS subscription, or when I fail the official practice exam. Ideally it is the official one on AWS Skill Builder, because questions written by an AI can share its blind spots
- No unread exam change that affects my exam date

If something is missing, show exactly what.

**Level before it: "On track".** The page shows three levels: Learning, On track, Ready to book. "On track" needs:

- The last 2 new mocks at 80% or higher
- Every domain at 70% or higher in those two mocks together, because one mock has only 9 questions on Domain 4 and on Domain 5

These numbers are targets of this site. AWS does not publish how raw marks become the scaled score.

# EXAM UPDATE MONITOR

This has two layers. A script **detects** changes, for free and without AI. Claude then **updates** the content, and I approve it.

## Layer 1: the script (GitHub Actions)

**Schedule:** Monday, Wednesday and Friday at 09:13 India time. GitHub uses UTC, so the cron is `43 3 * * 1,3,5`. Also add `workflow_dispatch`, so I can run it by hand at any time.

**Main sources.** AWS publishes a clean Markdown version of each guide page, so use `.md` rather than `.html`. Base: `https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/`

- `aif-01-revisions.md` (version number and list of changes: the most important page)
- `ai-practitioner-01.md` (exam facts and weightings)
- `ai-practitioner-01-domain1.md` to `ai-practitioner-01-domain5.md` (objectives)
- `aif-01-in-scope-services.md` and `aif-01-out-of-scope-services.md`

**Extra sources.** These pages change often for unrelated reasons, so report only items that mention "AI Practitioner", "AIF-C01" or "AIF-C02":

- `https://aws.amazon.com/certification/certified-ai-practitioner/`
- `https://aws.amazon.com/certification/coming-soon/`
- `https://aws.amazon.com/blogs/training-and-certification/feed/` (RSS)

Test every URL on the first run and tell me if any of them fails.

**What `check-exam-updates.mjs` must do:**

1. Download each page with a timeout, 3 retries and a clear user agent.
2. Check the page is real before comparing: status 200, sensible length, and expected words present. An error page or an empty page is a **failed check**, never a "change" and never "no change".
3. Remove noise (extra spaces, anchor tags, tracking text), then compare with the saved snapshot.
4. If something changed, download it again after a short wait and confirm it.
5. Give the change a level:
   - **High:** new guide version, new exam code, changed weightings, changed objectives, exam format, pass mark or retirement date
   - **Medium:** service added to or removed from a list
   - **Low:** wording only
6. List the affected objective IDs.
7. Open one GitHub issue with the label `exam-update`, assigned to me so GitHub notifies me. Include the level, a plain summary, the before and after text, the affected objectives, the source link, and the likely date it reaches the exam (about one month after publication). If an open issue already covers it, add a comment instead of a duplicate.
8. Only after the issue is saved: update the snapshot, `changelog.json` and `monitor-status.json`, and add the affected objectives to `review-flags.json`. The site shows a "Verify" badge on those objectives. The script never edits lesson or question files.
9. On every run, save the time of the last run and the last successful check, even when nothing changed.
10. If a main source fails 3 runs in a row, open one issue labelled `monitor-broken`.
11. Support `--dry-run`: show the results and change nothing.

On the first run, save the snapshots as the starting point and do not raise a change issue.

**Traps you must handle:**

- GitHub switches off scheduled workflows in a public repo after 60 days without activity. Saving the status file on each run creates a regular commit, which should prevent this. As a safety net, the site shows an amber warning if the last successful check is more than 7 days old.
- A commit made with the built-in `GITHUB_TOKEN` does **not** start the deploy workflow. After the monitor commits, it must start `deploy.yml` itself through `workflow_dispatch`.
- Give each workflow only the permissions it needs. The monitor needs `contents: write`, `issues: write` and `actions: write`.
- Use a concurrency group, so two runs cannot clash. Pull the latest changes before pushing.
- Create the labels if they do not exist.
- If I protect the `main` branch, the monitor's commit may be blocked. Explain this in the README.

## Layer 2: Claude updates the content

When I type `check-updates`:

1. Read the open `exam-update` issues, or open the official pages yourself if you cannot see the issues.
2. Tell me in plain words: what changed, whether it affects my exam date, and what I must study again.
3. Update the syllabus, lessons, cards, questions, services and cheat sheets that are affected. Keep old IDs and retire removed content, so my history stays safe.
4. If the exam code changes (for example to AIF-C02), stop and ask me before changing anything. Keep the current version available until I decide.
5. Clear the matching entries in `review-flags.json`.
6. Run the validation, open a PR, and link the issue. I review and merge.

The text for the optional weekly Claude check is in `WORK_PLAN.md`.

# DEPLOY AND QUALITY CHECKS

**`deploy.yml`:** runs on push to `main` and on `workflow_dispatch`. It validates first, then publishes only the `site/` folder with the official GitHub Pages actions. Look up the current major version of each action before you write it. As of December 2026 they are `checkout@v7`, `setup-node@v7`, `configure-pages@v6`, `upload-pages-artifact@v5` and `deploy-pages@v5`. If validation fails, nothing is published and the old site stays live.

**`validate.yml`:** runs on every PR. It also runs the browser tests, with Playwright installed only on GitHub. `validate-content.mjs` must fail when:

- A JSON file is broken or a required field is missing
- An ID is duplicated, or points to an objective that does not exist
- A task marked `"complete": true` is below the minimum amounts
- A question has the wrong number of correct answers, a missing explanation, or duplicate text
- A mock does not match 13 / 16 / 18 / 9 / 9, or reuses a question from elsewhere
- An in-scope service has no service entry

It must also print a table of content counts by domain, and warn when the correct option is too often the longest one.

**Tests** (built-in Node test runner): spaced-review dates, scoring, multiple-response marking, readiness gate, progress import and upgrade, and the monitor. Test the monitor with saved sample pages for: no change, new version, changed objective, service added, error page, empty page.

**Setup steps to put in the README, written for a first-time user:**

1. Create the repo and make it **public**. GitHub Pages needs a public repo on the free plan.
2. Settings > Pages > Source: **GitHub Actions**.
3. Merge the first PR and open the live URL.
4. Actions > Exam monitor > **Run workflow**, to save the starting snapshots.
5. Watch the repo, or check my GitHub notification settings, so I receive the issue alerts.
