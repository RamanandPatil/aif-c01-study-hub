# Content schema

The exact format of every file in `site/data/`. `npm run validate` checks it.
If you change this page, change `scripts/lib/validate.mjs` too, and ask first (see `CLAUDE.md`).

The examples below show the **format**. A test checks that each one is valid. Do not copy their
text into real content: services, comparisons, labs and exam questions must be written and
checked by the package that owns them. For the **quality** to match, read objective 1.1.1.

## Contents

1. [Rules for every file](#rules-for-every-file)
2. [ID patterns](#id-patterns)
3. [Fields on every item](#fields-on-every-item)
4. [Lessons](#lessons), [Flashcards](#flashcards), [Questions](#questions)
5. [Mocks](#mocks), [Free tests](#free-tests), [Domain tests](#domain-tests), [Diagnostic](#diagnostic)
6. [Services](#services), [Comparisons](#comparisons), [Glossary](#glossary), [Cheat sheets](#cheat-sheets), [Mnemonics](#mnemonics), [Labs](#labs), [Beyond](#beyond)
7. [Changelog](#changelog), [Review flags](#review-flags), [Monitor status](#monitor-status)
8. [Syllabus](#syllabus)

## Rules for every file

- `schemaVersion` is always `1`.
- `items` holds the content. Order in the file is the order on screen.
- `complete` is `false` while you work. Set it to `true` only when the minimum is met. The
  validator then enforces the minimum. For a task, set it in all three files: lessons,
  flashcards and questions.
- Text may use `**bold**`, `` `code` `` and `[link text](https://...)`. Nothing else, no HTML.
  A blank line (`\n\n`) starts a new paragraph in long texts.

## ID patterns

An ID is permanent, because saved progress uses it. Never rename one, and never use it for different content.

| Content | Pattern | Example |
|---|---|---|
| Lesson | `L-<objective>` | `L-1.1.1` |
| Lesson check | `C-<objective>-NN` | `C-1.1.1-01` |
| Flashcard | `F-<objective>-NN` | `F-1.1.1-01` |
| Practice question | `Q-<objective>-NN` | `Q-1.1.1-01` |
| Diagnostic | `DG-NN` | `DG-01` |
| Mock question | `M<mock>-QNN` | `M1-Q01` |
| Free test question | `P<test>-QNN` | `P1-Q01` |
| Domain test question | `T<domain>-QNN` | `T1-Q01` |
| Service | `S-<name>`, from `syllabus.json` | `S-bedrock` |
| Comparison | `CMP-<name>`, from `syllabus.json` | `CMP-inference-types` |
| Comparison question | `CQ-<comparison name>-NN` | `CQ-inference-types-01` |
| Glossary term | `G-<name>` | `G-overfitting` |
| Cheat sheet | `CS-D1` to `CS-D5`, `CS-ALL` | `CS-D1` |
| Mnemonic | `MN-<name>` | `MN-overfit-underfit` |
| Clue word | `CW-<name>` | `CW-poor-on-both` |
| Lab | `LAB-NN` | `LAB-01` |
| Beyond topic | `BX-<name>` | `BX-bias-variance-tradeoff` |
| Change | `CHG-YYYY-MM-DD-NN` | `CHG-2026-12-26-01` |

`<name>` uses small letters, digits and single hyphens.

## Fields on every item

| Field | Meaning |
|---|---|
| `id` | See the patterns above |
| `objectiveIds` | One or more objectives. The **first** is the main one: it decides the domain and the counts, and must match the ID. Beyond topics may use `[]` |
| `status` | `verified`: you checked every fact against the sources. `needs-review`: you could not. The site then shows a "Verify" badge |
| `sourceUrls` | `https` links, AWS pages first. A verified item needs at least one |
| `lastVerified` | The date you last checked, `YYYY-MM-DD` |
| `guideVersion` | The exam guide version you followed, `"1.2"` |
| `retired` | Optional. `true` hides the item and removes it from the counts. Use it instead of deleting, so old progress keeps its meaning |

## Lessons

File: `lessons/<task>.json`. One lesson for each objective.

| Field | Meaning |
|---|---|
| `title`, `minutes` | Title, and reading time in whole minutes |
| `oneSentence` | "In one sentence" |
| `whyItMatters` | The problem it solves. Paragraphs allowed |
| `howItWorks.steps` | List of `{ title, text }`, in order |
| `howItWorks.diagram` | Optional. `lines` of plain text, 38 characters or fewer each, so it fits on a phone. `alt` says the same in words |
| `terms` | List of `{ term, meaning }`. Every term of the objective in `syllabus.json` must be taught here or in the text. May be `[]` |
| `analogy` | Text, or `null` when no analogy really helps |
| `onAws` | List of `{ service, listStatus, what, chooseWhen }`. `listStatus`: `in-scope` or `legacy-or-unlisted`. May be `[]` |
| `tradeoffs` | List of `{ aspect, text }`. `aspect`: `cost`, `speed`, `accuracy` or `risk` |
| `examLens` | `clues`: list of `{ clue, pointsTo }`. `traps`: list of `{ trap, truth }` |
| `memoryHook` | One mnemonic, image or short story |
| `rememberThis` | 1 to 5 bullets. The Notes page also shows them |
| `altExplanation` | A different explanation, shown when the learner misses a check question |
| `check` | Exactly 3 [questions](#questions) with `C-` IDs. They do not count as practice questions |

<!-- example: lessons/1.1.json -->
```json
{
  "schemaVersion": 1,
  "taskId": "1.1",
  "complete": false,
  "items": [
    {
      "id": "L-1.1.1",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/artificial-intelligence/",
        "https://aws.amazon.com/compare/the-difference-between-artificial-intelligence-and-machine-learning/",
        "https://aws.amazon.com/what-is/neural-network/",
        "https://aws.amazon.com/what-is/large-language-model/",
        "https://aws.amazon.com/what-is/generative-ai/",
        "https://aws.amazon.com/what-is/agentic-ai/",
        "https://aws.amazon.com/what-is/overfitting/",
        "https://docs.aws.amazon.com/sagemaker/latest/dg/clarify-detect-data-bias.html",
        "https://docs.aws.amazon.com/sagemaker/latest/dg/clarify-availability-change.html",
        "https://docs.aws.amazon.com/prescriptive-guidance/latest/gen-ai-inference-architecture-and-best-practices-on-aws/challenges-of-inference-compared-to-training.html",
        "https://docs.aws.amazon.com/decision-guides/latest/decision-guides/bedrock-or-sagemaker.html",
        "https://docs.aws.amazon.com/whitepapers/latest/aws-overview/machine-learning.html",
        "https://docs.aws.amazon.com/decision-guides/latest/decision-guides/genai-guide.html",
        "https://docs.aws.amazon.com/rekognition/latest/dg/what-is.html",
        "https://docs.aws.amazon.com/comprehend/latest/dg/what-is.html"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "title": "Core AI terms",
      "minutes": 15,
      "oneSentence": "AI is software that does tasks we link with human thinking, and most AI today works by **learning a model from data** and then using that model on new input.",
      "whyItMatters": "With normal code, you write the rules. That fails when nobody can write them all, such as \"is this photo a damaged parcel?\" Machine learning finds the rules from examples instead.\n\nThe exam uses these words in almost every question. If you mix up **model** and **algorithm**, or **training** and **inferencing**, you can lose marks on topics you know well.",
      "howItWorks": {
        "steps": [
          {
            "title": "Collect data",
            "text": "Example: 50,000 parcel photos, each marked \"damaged\" or \"fine\"."
          },
          {
            "title": "Choose an algorithm",
            "text": "The algorithm is the learning method. A **neural network** is one family of methods. It passes data through layers of connected nodes."
          },
          {
            "title": "Train",
            "text": "The algorithm adjusts its internal numbers (called parameters) until its answers match the examples. This takes a lot of compute, and it runs from time to time."
          },
          {
            "title": "Get a model",
            "text": "The model is the **result** of training: the learned numbers, ready to use."
          },
          {
            "title": "Check the fit",
            "text": "Test the model on data it has not seen. Good results on training data but poor results on new data mean **overfitting**. Poor results on both mean **underfitting**."
          },
          {
            "title": "Check for bias",
            "text": "Compare results between groups. A model that works well for one group and badly for another is not **fair**, even when its average score is high."
          },
          {
            "title": "Run inference",
            "text": "Send new input to the model and get an output. This happens on every request in production."
          }
        ],
        "diagram": {
          "alt": "Training turns data and an algorithm into a model. Inference sends new input to the model and returns an output.",
          "lines": [
            "TRAINING (from time to time)",
            "data + algorithm --> model",
            "                       |",
            "                       v",
            "INFERENCE (every request)",
            "new input ---> model ---> output"
          ]
        }
      },
      "terms": [
        {
          "term": "Artificial intelligence (AI)",
          "meaning": "The widest term: machines doing tasks that normally need human thinking."
        },
        {
          "term": "Machine learning (ML)",
          "meaning": "A branch of AI. The system learns patterns from data instead of following rules written by hand."
        },
        {
          "term": "Deep learning",
          "meaning": "A type of ML that uses neural networks with many layers."
        },
        {
          "term": "Neural network",
          "meaning": "A method inspired by the brain: an input layer, one or more hidden layers, and an output layer."
        },
        {
          "term": "Computer vision",
          "meaning": "AI that gets information from images and video."
        },
        {
          "term": "Natural language processing (NLP)",
          "meaning": "AI that works with human language, such as finding the meaning or mood of a text."
        },
        {
          "term": "Algorithm",
          "meaning": "The method used to learn from data."
        },
        {
          "term": "Model",
          "meaning": "What training produces. You send it input and it returns an output."
        },
        {
          "term": "Training",
          "meaning": "Building the model by learning from data."
        },
        {
          "term": "Inferencing",
          "meaning": "Using the trained model on new input."
        },
        {
          "term": "Bias",
          "meaning": "An imbalance in the data or in the results between groups. It can come from the data or from the algorithm."
        },
        {
          "term": "Fairness",
          "meaning": "How the system affects different groups of people. There is more than one way to measure it."
        },
        {
          "term": "Fit",
          "meaning": "How well the model learned the real pattern. Overfit: it learned the training data too closely. Underfit: it learned too little."
        },
        {
          "term": "Large language model (LLM)",
          "meaning": "A very large deep learning model, trained on huge amounts of text, that understands and writes language."
        },
        {
          "term": "Generative AI (GenAI)",
          "meaning": "AI that creates new content, such as text, images, audio, video or code."
        },
        {
          "term": "Agentic AI",
          "meaning": "AI that works towards a goal with little supervision: it plans steps, uses tools and acts."
        }
      ],
      "analogy": "Think of a build pipeline. The **algorithm** is the compiler, the **data** is the source code, and **training** is the build job. The **model** is the artifact that comes out, and **inference** is serving requests with that artifact. Overfitting is like code that passes your unit tests only because it hard-codes the test values. The analogy stops in one place: a compiler gives exact results, while a model gives likely ones.",
      "onAws": [
        {
          "service": "Amazon Bedrock",
          "listStatus": "in-scope",
          "what": "A managed service that gives you foundation models through an API.",
          "chooseWhen": "You want GenAI without training a model or managing servers."
        },
        {
          "service": "Amazon SageMaker AI",
          "listStatus": "in-scope",
          "what": "Tools and managed infrastructure to build, train and deploy ML models.",
          "chooseWhen": "You need your own model, or full control of training and hosting."
        },
        {
          "service": "Amazon Rekognition",
          "listStatus": "in-scope",
          "what": "Ready-made computer vision for images and video.",
          "chooseWhen": "You need image or video analysis and have no ML team."
        },
        {
          "service": "Amazon Comprehend",
          "listStatus": "in-scope",
          "what": "Ready-made NLP that finds insights in text.",
          "chooseWhen": "You need facts such as sentiment or names from text."
        },
        {
          "service": "Amazon Bedrock AgentCore",
          "listStatus": "in-scope",
          "what": "A platform to build, deploy and run AI agents securely at scale.",
          "chooseWhen": "You are moving agentic AI to production."
        },
        {
          "service": "Amazon SageMaker Clarify",
          "listStatus": "legacy-or-unlisted",
          "what": "Measures bias in data and models. It is closed to new customers, but older study material still mentions it.",
          "chooseWhen": "Only if you already use it."
        }
      ],
      "tradeoffs": [
        {
          "aspect": "cost",
          "text": "Training is a large cost that comes from time to time. Inference costs less per call, but you pay for it as long as the product runs."
        },
        {
          "aspect": "speed",
          "text": "Training is planned for throughput. Inference must often answer a waiting user, so latency matters more."
        },
        {
          "aspect": "accuracy",
          "text": "More layers can learn harder patterns, but they need more data and compute, and they are harder to explain."
        },
        {
          "aspect": "risk",
          "text": "A model repeats the patterns in its data, including unfair ones. A high average score can hide a group that gets poor results."
        }
      ],
      "examLens": {
        "clues": [
          {
            "clue": "\"new, unseen data\" or \"in production, for each request\"",
            "pointsTo": "Inferencing"
          },
          {
            "clue": "\"learns from historical data\"",
            "pointsTo": "Training, and ML in general"
          },
          {
            "clue": "\"high accuracy in training, low accuracy on new data\"",
            "pointsTo": "Overfitting"
          },
          {
            "clue": "\"creates\", \"drafts\" or \"generates\"",
            "pointsTo": "Generative AI"
          },
          {
            "clue": "\"plans steps, calls tools and acts without supervision\"",
            "pointsTo": "Agentic AI"
          }
        ],
        "traps": [
          {
            "trap": "Treating AI and ML as the same thing.",
            "truth": "All ML is AI, but not all AI is ML. A system of hand-written rules can be AI with no learning."
          },
          {
            "trap": "Calling the algorithm the model.",
            "truth": "The algorithm is the method. The model is what you have after training."
          },
          {
            "trap": "Reading \"bias\" as always about people.",
            "truth": "It can also mean statistical bias: a model too simple for the data, which causes underfitting. Read the scenario."
          },
          {
            "trap": "Calling every chatbot agentic.",
            "truth": "A chatbot that only replies is GenAI. It becomes agentic when it plans and takes actions towards a goal."
          }
        ]
      },
      "memoryHook": "Picture four boxes, one inside the next: **AI > ML > deep learning > LLM**. For the workflow, think of school: **training** is studying, the **model** is what you now know, and **inference** is sitting the exam.",
      "rememberThis": [
        "AI contains ML, and ML contains deep learning. LLMs are deep learning models.",
        "Algorithm = the method. Model = the result of training.",
        "Training builds the model. Inferencing uses it.",
        "Good on training data but bad on new data = overfit. Bad on both = underfit.",
        "GenAI creates content. Agentic AI takes actions towards a goal."
      ],
      "altExplanation": "Think of a new employee in a support team. Reading 1,000 old tickets is **training**. The way they study, such as making notes or grouping similar tickets, is the **algorithm**. The knowledge in their head afterwards is the **model**. Answering a new ticket is **inference**.\n\nIf they memorise the old tickets word for word, they fail on new ones: **overfitting**. If they only skim them, they fail on all of them: **underfitting**. If the old tickets came from one country only, they may serve other customers badly: **bias**. If they write a reply, that is like **GenAI**. If they also issue the refund and book the courier, that is like **agentic AI**.",
      "check": [
        {
          "id": "C-1.1.1-01",
          "objectiveIds": [
            "1.1.1"
          ],
          "status": "verified",
          "sourceUrls": [
            "https://aws.amazon.com/what-is/artificial-intelligence/",
            "https://aws.amazon.com/compare/the-difference-between-artificial-intelligence-and-machine-learning/"
          ],
          "lastVerified": "2026-12-25",
          "guideVersion": "1.2",
          "type": "multiple-choice",
          "style": "recall",
          "difficulty": "easy",
          "stem": "Which term describes the result of the training process, which is then used to make predictions?",
          "options": [
            {
              "id": "a",
              "text": "Model",
              "explanation": "Training produces a model. The model then takes new input and returns predictions."
            },
            {
              "id": "b",
              "text": "Algorithm",
              "explanation": "The algorithm is the method that learns from the data. It exists before training starts."
            },
            {
              "id": "c",
              "text": "Dataset",
              "explanation": "The dataset is what goes into training. It does not make predictions."
            },
            {
              "id": "d",
              "text": "Inference",
              "explanation": "Inference is the activity of using the model. It is not a thing that training produces."
            }
          ],
          "correct": [
            "a"
          ],
          "clue": "\"The result of the training process\" asks for the thing that training produces, not for a method or an activity."
        },
        {
          "id": "C-1.1.1-02",
          "objectiveIds": [
            "1.1.1"
          ],
          "status": "verified",
          "sourceUrls": [
            "https://docs.aws.amazon.com/prescriptive-guidance/latest/gen-ai-inference-architecture-and-best-practices-on-aws/challenges-of-inference-compared-to-training.html",
            "https://aws.amazon.com/compare/the-difference-between-artificial-intelligence-and-machine-learning/"
          ],
          "lastVerified": "2026-12-25",
          "guideVersion": "1.2",
          "type": "multiple-choice",
          "style": "scenario",
          "difficulty": "medium",
          "stem": "A travel website trained a model last month. Now, each time a visitor opens a page, the site sends the visitor's details to the model and receives a predicted hotel price range. What is happening each time a page opens?",
          "options": [
            {
              "id": "a",
              "text": "Inferencing",
              "explanation": "An existing model receives new input and returns a prediction. That is inferencing."
            },
            {
              "id": "b",
              "text": "Training",
              "explanation": "Training happened last month. Nothing in the scenario changes the model when a page opens."
            },
            {
              "id": "c",
              "text": "Fine-tuning",
              "explanation": "Fine-tuning is more training on an existing model. Here the model only answers requests."
            },
            {
              "id": "d",
              "text": "Data labeling",
              "explanation": "Labeling adds correct answers to examples before training. No labels are added here."
            }
          ],
          "correct": [
            "a"
          ],
          "clue": "The model already exists (\"trained last month\"), and it is used \"each time\" with new input."
        },
        {
          "id": "C-1.1.1-03",
          "objectiveIds": [
            "1.1.1"
          ],
          "status": "verified",
          "sourceUrls": [
            "https://aws.amazon.com/what-is/overfitting/"
          ],
          "lastVerified": "2026-12-25",
          "guideVersion": "1.2",
          "type": "multiple-choice",
          "style": "comparison",
          "difficulty": "medium",
          "stem": "A model predicts loan defaults correctly for 98% of the training records, but for only 61% of new records. What does this show?",
          "options": [
            {
              "id": "a",
              "text": "Overfitting",
              "explanation": "The model learned the training records too closely, so it does not work well on new ones."
            },
            {
              "id": "b",
              "text": "Underfitting",
              "explanation": "An underfit model does poorly on the training records too. Here the training result is 98%."
            },
            {
              "id": "c",
              "text": "A fair model",
              "explanation": "Fairness compares results between groups of people. The question gives no results by group."
            },
            {
              "id": "d",
              "text": "A good fit",
              "explanation": "A model with a good fit gives similar results on training records and on new records."
            }
          ],
          "correct": [
            "a"
          ],
          "clue": "The large gap between training results and results on new records is the sign."
        }
      ]
    }
  ]
}
```

## Flashcards

File: `flashcards/<task>.json`. At least 4 for each objective. One fact per card.

| Field | Meaning |
|---|---|
| `kind` | `definition`, `which-service`, `difference` or `scenario`. Mix them |
| `front` | A question or a scenario. Must be unique on the whole site |
| `back` | 25 words or fewer |

<!-- example: flashcards/1.1.json -->
```json
{
  "schemaVersion": 1,
  "taskId": "1.1",
  "complete": false,
  "items": [
    {
      "id": "F-1.1.1-01",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/compare/the-difference-between-artificial-intelligence-and-machine-learning/",
        "https://docs.aws.amazon.com/prescriptive-guidance/latest/gen-ai-inference-architecture-and-best-practices-on-aws/challenges-of-inference-compared-to-training.html"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "kind": "definition",
      "front": "In machine learning, what is inferencing?",
      "back": "Using a trained model on new input to get an output, such as a prediction."
    }
  ]
}
```

## Questions

File: `questions/<task>.json`. At least 5 for each objective. Lesson checks, the diagnostic, mocks and comparisons use the same question format.

| Field | Meaning |
|---|---|
| `type` | `multiple-choice`: 4 options, 1 correct. `multiple-response`: 5 or more options, 2 or more correct, and the stem ends with `(Choose TWO.)` or `(Choose THREE.)` |
| `style` | `recall` (30%), `scenario` (50%) or `comparison` (20%, tricky) |
| `difficulty` | `easy`, `medium` or `hard` |
| `stem` | The question. Unique on the whole site |
| `options` | List of `{ id, text, explanation }`. The explanation says why this option is right or wrong. The site shuffles options, so never name one by its letter |
| `correct` | List of option IDs |
| `clue` | The words in the question that decide the answer |

<!-- example: questions/1.1.json -->
```json
{
  "schemaVersion": 1,
  "taskId": "1.1",
  "complete": false,
  "items": [
    {
      "id": "Q-1.1.1-01",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/artificial-intelligence/",
        "https://aws.amazon.com/compare/the-difference-between-artificial-intelligence-and-machine-learning/",
        "https://aws.amazon.com/what-is/neural-network/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "type": "multiple-choice",
      "style": "recall",
      "difficulty": "easy",
      "stem": "Which statement describes the relationship between AI, ML and deep learning?",
      "options": [
        {
          "id": "a",
          "text": "Deep learning is a type of ML, and ML is a branch of AI.",
          "explanation": "AI is the widest term. ML is one branch of it, and deep learning is ML that uses neural networks with many layers."
        },
        {
          "id": "b",
          "text": "ML is a type of deep learning, and deep learning is a branch of AI.",
          "explanation": "This reverses two terms. Some ML, such as a simple decision tree, uses no deep learning at all."
        },
        {
          "id": "c",
          "text": "AI is a type of ML, and deep learning is a separate field from both.",
          "explanation": "AI is wider than ML, not a part of it. Deep learning belongs inside ML."
        },
        {
          "id": "d",
          "text": "AI, ML and deep learning are three names for the same set of methods.",
          "explanation": "The terms are nested, not equal. A system of hand-written rules can be AI without being ML."
        }
      ],
      "correct": [
        "a"
      ],
      "clue": "The question asks which term contains which. Start from the widest term."
    },
    {
      "id": "Q-1.1.1-05",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/compare/the-difference-between-artificial-intelligence-and-machine-learning/",
        "https://docs.aws.amazon.com/prescriptive-guidance/latest/gen-ai-inference-architecture-and-best-practices-on-aws/challenges-of-inference-compared-to-training.html",
        "https://aws.amazon.com/what-is/large-language-model/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "type": "multiple-response",
      "style": "scenario",
      "difficulty": "medium",
      "stem": "A furniture maker is planning an ML project to predict which machines will fail. Which activities are part of training rather than inferencing? (Choose TWO.)",
      "options": [
        {
          "id": "a",
          "text": "Learning patterns from three years of machine records",
          "explanation": "Finding patterns in historical data is how the model is built, so it is training."
        },
        {
          "id": "b",
          "text": "Adjusting the parameters to reduce errors on known examples",
          "explanation": "Changing the parameters to match known answers is the core of training."
        },
        {
          "id": "c",
          "text": "Sending today's sensor readings to the model for a prediction",
          "explanation": "The model exists already and receives new input. That is inferencing."
        },
        {
          "id": "d",
          "text": "Returning a failure risk score to the maintenance app",
          "explanation": "A score is the output of a trained model, so it is part of inferencing."
        },
        {
          "id": "e",
          "text": "Scoring all 400 machines every night with the finished model",
          "explanation": "This is inferencing in a batch. A schedule does not turn it into training, because the model does not change."
        }
      ],
      "correct": [
        "a",
        "b"
      ],
      "clue": "Training builds or changes the model. Inferencing only uses it."
    }
  ]
}
```

## Mocks

File: `mocks/mock-<n>.json`. 65 questions split 13 / 16 / 18 / 9 / 9 by domain, in mixed order. Never reuse a question from anywhere else. The validator also rejects a question that is almost the same.

<!-- example: mocks/mock-1.json -->
```json
{
  "schemaVersion": 1,
  "id": "mock-1",
  "title": "Mock exam 1",
  "minutes": 90,
  "complete": false,
  "items": [
    {
      "id": "M1-Q01",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "type": "multiple-choice",
      "style": "scenario",
      "difficulty": "medium",
      "stem": "A grain exporter tests a new model. It gives poor predictions on the training records and on new records. What is the MOST likely cause?",
      "options": [
        {
          "id": "a",
          "text": "The model is underfitting.",
          "explanation": "Poor results on both sets show that the model did not learn the pattern."
        },
        {
          "id": "b",
          "text": "The model is overfitting.",
          "explanation": "An overfit model does well on its training records."
        },
        {
          "id": "c",
          "text": "The model has a good fit.",
          "explanation": "A good fit gives good results on both sets."
        },
        {
          "id": "d",
          "text": "The model has high latency.",
          "explanation": "Latency is about the time to answer, not the quality of the answer."
        }
      ],
      "correct": [
        "a"
      ],
      "clue": "The results are poor on the training records too."
    }
  ]
}
```

## Free tests

Files: `pretests/pretest-1.json` (our free version of the official AWS pretest) and `pretest-2.json` (of the official practice exam). Same format and same rules as a mock. The questions are our own and used nowhere else. They never count towards readiness, and the site always shows a disclaimer with them.

<!-- example: pretests/pretest-1.json -->
```json
{
  "schemaVersion": 1,
  "id": "pretest-1",
  "title": "Free pretest",
  "minutes": 90,
  "complete": false,
  "items": [
    {
      "id": "P1-Q01",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-30",
      "guideVersion": "1.2",
      "type": "multiple-choice",
      "style": "scenario",
      "difficulty": "easy",
      "stem": "A ferry company tests a model with last year's trips, which the training used, and it is nearly perfect. With this week's trips it is often wrong. What happened?",
      "options": [
        {
          "id": "a",
          "text": "The model has a good fit.",
          "explanation": "Then the new trips would also give good results."
        },
        {
          "id": "b",
          "text": "The model is overfitting.",
          "explanation": "It learned the old trips by heart and does not work on new ones."
        },
        {
          "id": "c",
          "text": "The model is underfitting.",
          "explanation": "Then the old trips would also give weak results."
        },
        {
          "id": "d",
          "text": "The model has low latency.",
          "explanation": "Latency is the time to answer. The story is about wrong answers."
        }
      ],
      "correct": [
        "b"
      ],
      "clue": "Nearly perfect on old data, weak on new data."
    }
  ]
}
```

## Domain tests

Files: `domain-tests/domain-1.json` to `domain-5.json`. 20 questions each, used nowhere else. The ID starts with the domain: `T1-Q01`. The main objective must belong to that domain. The first try is the score, so replace a wrong question with a new ID and set `"retired": true` on the old one.

<!-- example: domain-tests/domain-1.json -->
```json
{
  "schemaVersion": 1,
  "id": "domain-1",
  "complete": false,
  "items": [
    {
      "id": "T1-Q01",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-30",
      "guideVersion": "1.2",
      "type": "multiple-choice",
      "style": "scenario",
      "difficulty": "easy",
      "stem": "A beekeeper trains a model with photos of healthy hives and photos of sick hives. The model works on photos it has never seen before. What is this result called?",
      "options": [
        {
          "id": "a",
          "text": "A good fit",
          "explanation": "The model learned the general pattern and not only the examples."
        },
        {
          "id": "b",
          "text": "Overfitting",
          "explanation": "An overfit model is good only on the training photos."
        },
        {
          "id": "c",
          "text": "Underfitting",
          "explanation": "An underfit model is weak on all photos."
        },
        {
          "id": "d",
          "text": "Data leakage",
          "explanation": "Nothing in the story says that the model saw the new photos earlier."
        }
      ],
      "correct": [
        "a"
      ],
      "clue": "It also works on new photos."
    }
  ]
}
```

## Diagnostic

20 questions split 4 / 5 / 5 / 3 / 3 by domain.

<!-- example: diagnostic.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "DG-01",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/agentic-ai/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "type": "multiple-choice",
      "style": "recall",
      "difficulty": "easy",
      "stem": "What makes an AI system agentic?",
      "options": [
        {
          "id": "a",
          "text": "It plans and acts towards a goal",
          "explanation": "Working towards a goal with little supervision is what defines agentic AI."
        },
        {
          "id": "b",
          "text": "It answers in natural language",
          "explanation": "Many systems that are not agentic can also write or speak."
        },
        {
          "id": "c",
          "text": "It was trained on labeled data",
          "explanation": "This describes how a model was trained, not how the system behaves."
        },
        {
          "id": "d",
          "text": "It runs on a managed service",
          "explanation": "Hosting does not decide if a system is agentic."
        }
      ],
      "correct": [
        "a"
      ],
      "clue": "The question asks what defines the system, so look for its behavior."
    }
  ]
}
```

## Services

One entry for every service in `inScopeServices` in `syllabus.json`, with the same ID. Other services are allowed with `"listStatus": "legacy-or-unlisted"`. `similar` is a list of service IDs.

<!-- example: services.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "S-rekognition",
      "objectiveIds": [
        "1.2.5",
        "1.2.4"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://docs.aws.amazon.com/rekognition/latest/dg/what-is.html"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "name": "Amazon Rekognition",
      "category": "AI and ML",
      "listStatus": "in-scope",
      "purpose": "Finds objects, people, text and scenes in images and video.",
      "whenToUse": [
        "You need image or video analysis and have no ML team."
      ],
      "whenNotToUse": [
        "You need to pull forms and tables out of documents. Use Amazon Textract."
      ],
      "similar": [
        "S-textract"
      ],
      "clues": [
        "\"detect objects in photos\"",
        "\"analyze video\""
      ]
    }
  ]
}
```

## Comparisons

One entry for every set in `confusedSets` in `syllabus.json`, with the same ID. Each row has one value for each column. Exactly 3 questions.

<!-- example: comparisons.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "CMP-cloudtrail-cloudwatch-config",
      "objectiveIds": [
        "5.2.1"
      ],
      "status": "needs-review",
      "sourceUrls": [
        "https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html",
        "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html",
        "https://docs.aws.amazon.com/config/latest/developerguide/WhatIsConfig.html"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "title": "CloudTrail, CloudWatch, Config",
      "columns": [
        "AWS CloudTrail",
        "Amazon CloudWatch",
        "AWS Config"
      ],
      "rows": [
        {
          "aspect": "Main question it answers",
          "values": [
            "Who did what, and when?",
            "How is it performing now?",
            "How is it configured, and what changed?"
          ]
        },
        {
          "aspect": "What it records",
          "values": [
            "API calls",
            "Metrics, logs and alarms",
            "Resource settings over time"
          ]
        }
      ],
      "decidingClue": "\"Who\" points to CloudTrail, \"how is it performing\" to CloudWatch, and \"is it configured correctly\" to Config.",
      "questions": [
        {
          "id": "CQ-cloudtrail-cloudwatch-config-01",
          "objectiveIds": [
            "5.2.1"
          ],
          "status": "needs-review",
          "sourceUrls": [
            "https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html",
            "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html",
            "https://docs.aws.amazon.com/config/latest/developerguide/WhatIsConfig.html"
          ],
          "lastVerified": "2026-12-25",
          "guideVersion": "1.2",
          "type": "multiple-choice",
          "style": "comparison",
          "difficulty": "medium",
          "stem": "An auditor asks which user deleted a storage bucket last Tuesday. Which service gives the answer?",
          "options": [
            {
              "id": "a",
              "text": "AWS CloudTrail",
              "explanation": "It records who made which API call, and when."
            },
            {
              "id": "b",
              "text": "Amazon CloudWatch",
              "explanation": "It collects metrics and logs, and raises alarms."
            },
            {
              "id": "c",
              "text": "AWS Config",
              "explanation": "It records how resources are configured, and how that changes over time."
            },
            {
              "id": "d",
              "text": "AWS Artifact",
              "explanation": "It gives you AWS compliance reports. It does not watch your account."
            }
          ],
          "correct": [
            "a"
          ],
          "clue": "\"Which user\" asks who made a change."
        },
        {
          "id": "CQ-cloudtrail-cloudwatch-config-02",
          "objectiveIds": [
            "5.2.1"
          ],
          "status": "needs-review",
          "sourceUrls": [
            "https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html",
            "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html",
            "https://docs.aws.amazon.com/config/latest/developerguide/WhatIsConfig.html"
          ],
          "lastVerified": "2026-12-25",
          "guideVersion": "1.2",
          "type": "multiple-choice",
          "style": "comparison",
          "difficulty": "medium",
          "stem": "A team wants an alarm when the response time of a model endpoint is too high. Which service fits BEST?",
          "options": [
            {
              "id": "a",
              "text": "Amazon CloudWatch",
              "explanation": "It collects metrics and logs, and raises alarms."
            },
            {
              "id": "b",
              "text": "AWS CloudTrail",
              "explanation": "It records who made which API call, and when."
            },
            {
              "id": "c",
              "text": "AWS Config",
              "explanation": "It records how resources are configured, and how that changes over time."
            },
            {
              "id": "d",
              "text": "AWS Artifact",
              "explanation": "It gives you AWS compliance reports. It does not watch your account."
            }
          ],
          "correct": [
            "a"
          ],
          "clue": "\"An alarm\" on a measured value points to metrics."
        },
        {
          "id": "CQ-cloudtrail-cloudwatch-config-03",
          "objectiveIds": [
            "5.2.1"
          ],
          "status": "needs-review",
          "sourceUrls": [
            "https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html",
            "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html",
            "https://docs.aws.amazon.com/config/latest/developerguide/WhatIsConfig.html"
          ],
          "lastVerified": "2026-12-25",
          "guideVersion": "1.2",
          "type": "multiple-choice",
          "style": "comparison",
          "difficulty": "medium",
          "stem": "A company must show how the settings of a database changed during the last year. Which service fits BEST?",
          "options": [
            {
              "id": "a",
              "text": "AWS Config",
              "explanation": "It records how resources are configured, and how that changes over time."
            },
            {
              "id": "b",
              "text": "AWS CloudTrail",
              "explanation": "It records who made which API call, and when."
            },
            {
              "id": "c",
              "text": "Amazon CloudWatch",
              "explanation": "It collects metrics and logs, and raises alarms."
            },
            {
              "id": "d",
              "text": "AWS Artifact",
              "explanation": "It gives you AWS compliance reports. It does not watch your account."
            }
          ],
          "correct": [
            "a"
          ],
          "clue": "\"How the settings changed\" is about configuration history."
        }
      ]
    }
  ]
}
```

## Glossary

<!-- example: glossary.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "G-overfitting",
      "objectiveIds": [
        "1.1.1",
        "4.1.6"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "term": "Overfitting",
      "meaning": "The model learned its training data too closely, so it does poorly on new data."
    }
  ]
}
```

## Cheat sheets

`CS-D1` to `CS-D5` and `CS-ALL`. Each fits one printed page.

<!-- example: cheatsheets.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "CS-D1",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/artificial-intelligence/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "title": "Fundamentals of AI and ML",
      "sections": [
        {
          "heading": "Core terms",
          "points": [
            "**Training** builds the model. **Inferencing** uses it.",
            "AI contains ML, and ML contains deep learning."
          ]
        }
      ]
    }
  ]
}
```

## Mnemonics

`items` are mnemonics. `clueWords` feed the "clue word to answer" trainer.

<!-- example: mnemonics.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "MN-overfit-underfit",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "title": "Overfit and underfit",
      "hook": "**Over**fit = **over**-studied the old exam. **Under**fit = **under**-studied everything.",
      "explains": "Overfit fails only on new data. Underfit fails on training data too."
    }
  ],
  "clueWords": [
    {
      "id": "CW-poor-on-both",
      "objectiveIds": [
        "1.1.1"
      ],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "clue": "Poor results on training data and on new data",
      "answer": "Underfitting",
      "why": "The model did not learn the pattern at all."
    }
  ]
}
```

## Labs

<!-- example: labs.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "LAB-01",
      "objectiveIds": [
        "1.2.5"
      ],
      "status": "needs-review",
      "sourceUrls": [
        "https://docs.aws.amazon.com/whitepapers/latest/aws-overview/machine-learning.html"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "title": "Find objects in a photo",
      "goal": "See how a managed vision service returns labels with a confidence score.",
      "minutes": 15,
      "services": [
        "Amazon Rekognition"
      ],
      "costWarning": "Rekognition charges for each image. Check the current price and free tier before you start.",
      "steps": [
        "Open Amazon Rekognition in the AWS console.",
        "Choose the label detection demo.",
        "Upload a photo with no people in it.",
        "Read the labels and the confidence scores."
      ],
      "cleanUp": [
        "The demo creates no lasting resources. If you made an S3 bucket for your photos, empty it and delete it."
      ]
    }
  ]
}
```

## Beyond

`label` is always `[BEYOND EXAM]`. These topics never count in mocks or readiness.

<!-- example: beyond.json -->
```json
{
  "schemaVersion": 1,
  "complete": false,
  "items": [
    {
      "id": "BX-bias-variance-tradeoff",
      "objectiveIds": [],
      "status": "verified",
      "sourceUrls": [
        "https://aws.amazon.com/what-is/overfitting/"
      ],
      "lastVerified": "2026-12-25",
      "guideVersion": "1.2",
      "label": "[BEYOND EXAM]",
      "title": "The bias and variance tradeoff",
      "summary": "Why a more complex model is not always better.",
      "body": "A simple model has high **bias**: it misses the pattern. A very complex model has high **variance**: small changes in the training data change it a lot.\n\nThe aim is the point between the two where results on new data are best."
    }
  ]
}
```

## Changelog

Newest first. `kind` is `exam` (AWS changed something) or `content` (this site changed). `level` is `high`, `medium` or `low`. `effectiveDate` is the likely date the change reaches the exam, or `null` when unknown. An unread `exam` change blocks "Ready to book".

<!-- example: changelog.json -->
```json
{
  "schemaVersion": 1,
  "entries": [
    {
      "id": "CHG-2026-12-26-01",
      "date": "2026-12-26",
      "kind": "exam",
      "level": "medium",
      "title": "Example: one service added to the in-scope list",
      "summary": "What changed, in plain words.",
      "objectiveIds": [
        "1.2.5"
      ],
      "sourceUrl": "https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/aif-01-in-scope-services.html",
      "issueUrl": "https://github.com/RamanandPatil/aif-c01-study-hub/issues/1",
      "effectiveDate": "2027-01-26"
    }
  ]
}
```

## Review flags

One entry for each objective that an exam change touched. The site shows "Verify" on it until the entry is removed.

<!-- example: review-flags.json -->
```json
{
  "schemaVersion": 1,
  "flags": [
    {
      "objectiveId": "1.2.5",
      "reason": "one service was added to the in-scope list",
      "changeId": "CHG-2026-12-26-01",
      "flaggedAt": "2026-12-26"
    }
  ]
}
```

## Monitor status

Written by the exam monitor. `lastRun` and `lastSuccess` are `null` before the first run. `failedRuns` counts failures in a row. The MONITOR package may add fields.

<!-- example: monitor-status.json -->
```json
{
  "schemaVersion": 1,
  "guideVersion": "1.2",
  "guidePublished": "2026-10-29",
  "lastRun": "2026-12-26T03:43:10.000Z",
  "lastSuccess": "2026-12-26T03:43:10.000Z",
  "sources": [
    {
      "id": "revisions",
      "title": "Exam guide revisions",
      "url": "https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/aif-01-revisions.md",
      "page": "https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/aif-01-revisions.html",
      "main": true,
      "lastSuccess": "2026-12-26T03:43:10.000Z",
      "failedRuns": 0
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `lastRun`, `lastSuccess` | Time of the last run, and of the last run that read every main page. `null` before the first one |
| `sources[].title`, `page` | Name on the Updates page, and the address for a reader. `url` is the address that the script reads |
| `sources[].main` | `true` for the exam guide pages. Only these decide if a check was successful |
| `sources[].failedRuns` | Failed runs in a row. `0` means that the last run read the page |

## Syllabus

`syllabus.json` is the list that everything else points to. Do not edit it in a content package. Read the real file for a full example. Its parts:

| Field | Meaning |
|---|---|
| `examCode`, `guideVersion`, `guidePublished`, `exam` | Exam facts |
| `domains[]` | `id` (`D1`), `title`, `weight`, `mockQuestions`, `diagnosticQuestions`, `tasks` |
| `domains[].tasks[]` | `id` (`1.1`), `title`, `package` (who writes it), `objectives` |
| `tasks[].objectives[]` | `id` (`1.1.1`), `title`, `terms` (each one must be taught) |
| `inScopeServices[]` | `id`, `name`, `category` |
| `confusedSets[]` | `id`, `title` |
