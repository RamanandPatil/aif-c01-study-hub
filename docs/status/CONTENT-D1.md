# CONTENT-D1: status

Last updated: 2026-12-25

## Done

Tasks 1.1, 1.2 and 1.3 are `"complete": true`. Objective 1.1.1 came from FOUNDATION and was not changed.

| Content | Have | Minimum |
|---|---|---|
| Lessons | 17 | 17 |
| Flashcards | 84 | 68 |
| Practice questions | 85 | 85 |
| Lesson check questions | 51 | 51 |

- All 136 questions were solved again from a shuffled list without the saved answers: 0 mismatches. The same author wrote and solved them, so this does not replace AUDIT-A.
- Two options were rewritten because they could be argued (see Decisions).
- Exam guide: version 1.2 (29 October 2026) is still the newest.

## Next

Nothing in this package. AUDIT-A should start with the "Facts not verified" list.

## Decisions

| Decision | Reason |
|---|---|
| Content says "Amazon Quick" and explains the new name AWS Quick | The exam guide v1.2 still uses the old name |
| Sensor readings are not used as an example of unstructured data | AWS lists IoT data as unstructured on one page and as structured on another |
| No question depends on the maximum request size of real-time inference | AWS pages disagree: 25 MB on two pages, under 6 MB on the feature matrix |
| Amazon Forecast, Fraud Detector, SageMaker Model Monitor, Clarify and Ground Truth are labelled legacy | All are closed to new customers |
| Three tests in `tests/content/validate.test.mjs` now set their own starting state | They used the real files and assumed that tasks 1.1 and 1.2 are unfinished, so they failed when these became complete. The assertions are the same |

## AWS changes found

Found on 2026-12-25. Useful for later packages.

| Service | Change | Source |
|---|---|---|
| Amazon Quick | Renamed AWS Quick on 9 November 2026. Quick Sight is now AWS Quick Sight. No change in features | [Link](https://aws.amazon.com/about-aws/whats-new/2026/11/amazon-quick-aws-quick/) |
| SageMaker Model Monitor | Closed to new customers. AWS suggests open source monitoring with MLflow, and CloudWatch | [Link](https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor-availability-change.html) |
| Ground Truth, Augmented AI, Mechanical Turk, Studio Lab, Model Monitor, Clarify, Debugger, Role Manager, Geospatial, Profiler | Closed to new customers since 30 July 2026 | [Link](https://aws.amazon.com/sagemaker/ai/features/) |
| Amazon Fraud Detector | Closed to new customers since 7 November 2025 | [Link](https://docs.aws.amazon.com/frauddetector/latest/ug/frauddetector-availability-change.html) |
| Amazon Forecast | Closed to new customers. AWS points to SageMaker Canvas | [Link](https://docs.aws.amazon.com/forecast/latest/dg/doc-history.html) |

## Requests

- `syllabus.json` (shared): the service name is "Amazon Quick". Decide if the site should also show the new name "AWS Quick". REFERENCE should show both names on the service page.

## Facts not verified

| Item | Fact | Why |
|---|---|---|
| L-1.3.6, F-1.3.6-05 | ROI = (gain - cost) / cost | This is the usual finance formula, but no AWS page that was checked states it. Both items are `needs-review` |
