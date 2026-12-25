# FOUNDATION: status

Last updated: 2026-12-25

## Done

- Checked the AWS revisions page: version 1.2 (29 October 2026) is the newest.
- `syllabus.json`: 5 domains, 14 tasks, 69 objectives, 51 in-scope services, 17 confused sets. Compared with the five AWS domain pages and the in-scope services page.
- Site shell: 20 pages, menu, search box, themes, loading, empty and error states, footer.
- `js/core/`: router, data loader, UI helpers, dates, IDs, and first versions of store, review, scoring and readiness.
- Sample objective 1.1.1: lesson, 4 cards, 5 questions. Task 1.1 is `"complete": false`.
- Validator, status script, local server, browser check, tests, `deploy.yml`, `validate.yml`.
- Starting versions of all other data files.

## Next

Nothing in this package. After the merge: `wave 2`.

## Decisions

| Decision | Reason |
|---|---|
| Every file has a `complete` flag, not only task files | "Service without an entry" and the mock split would fail from day one. They are warnings until the file is complete, then errors |
| Extra question field `style` (recall, scenario, comparison) | The spec asks for a 30 / 50 / 20 mix, and `difficulty` cannot measure it |
| Extra lesson fields `terms` and `altExplanation` | The spec asks to teach every term, and to show a different explanation after a missed check |
| Optional field `retired` | The spec asks to retire content and keep old IDs |
| ID patterns for services, comparisons and the other reference files | The spec does not define them. They are in `CONTENT_SCHEMA.md` |
| "3 mocks in a row" means the last 3 first attempts | A later bad mock should block "Ready to book" |
| A review gap is never more than half of the days left before the exam | The spec says to shorten gaps, but gives no rule |
| `sw.js` installs and does nothing yet | It cannot serve old files before EXTRAS-UI builds offline use |
| `npm run monitor` fails on purpose | MONITOR builds the script. A fake success would be worse |

## AWS changes that affect content

Found in AWS documentation on 2026-12-25. Check again before you write.

| Service | Change | Source |
|---|---|---|
| Bedrock Agents | Now "Bedrock Agents Classic", in maintenance mode. Closed to new customers since 30 July 2026. AWS recommends AgentCore | [Link](https://docs.aws.amazon.com/bedrock/latest/userguide/agents-classic-maintenance-mode.html) |
| SageMaker Clarify | Closed to new customers. Existing customers can continue. Not in the in-scope list, so label it Legacy or unlisted | [Link](https://docs.aws.amazon.com/sagemaker/latest/dg/clarify-availability-change.html) |
| Comprehend | Topic modeling, event detection and prompt safety classification are closed to new customers. Other features are not affected | [Link](https://docs.aws.amazon.com/comprehend/latest/dg/comprehend-availability-change.html) |
| Rekognition | Streaming Video and Bulk Image Analysis are closed to new customers since 30 April 2026. Other features are not affected | [Link](https://docs.aws.amazon.com/rekognition/latest/dg/rekognition-availability-changes.html) |
| Amazon Q Business | Closed to new customers since 31 July 2026. AWS calls Amazon Quick its next step | [Link](https://docs.aws.amazon.com/decision-guides/latest/decision-guides/genai-guide.html) |

## Requests

None.

## Facts not verified

None in the sample objective. In `CONTENT_SCHEMA.md`, the comparison and lab examples are marked `needs-review`. They only show the format.
