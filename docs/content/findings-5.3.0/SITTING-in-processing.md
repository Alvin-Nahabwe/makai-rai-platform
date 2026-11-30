# Sitting: content 5.3.0, in-processing (draft of 30 Nov 2026, not yet decided)

This sitting decides, for the 22 in-processing questions (this stage has no gate), the primary area, the tier, the gap sentence and `noControlCovers`, and for the seven in-processing areas, whether each control fits. Nothing here is approved. The drafted values are in `data/content/5.3.0/questionBank.json`. `assessmentAreas.json` holds the draft mapping's control lists (decision 9); the control fits proposed here are not applied to it until you decide. Each decision below says what the data holds. Two reviewers check this draft before you see it (Task 10).

Where the line comes from: the pilot asked "What is a must have? What is optional but good to have?" and said some mitigations "are wrongly attached to questions" (`Claude outputs/2026-11-19-audit-evidence/feedback.txt` line 5). Each tier below cites the content text it rests on; each control fit is judged on the card's name, description and link titles (the links were not opened).

## For your decision

1. **Tier rule: decided** (F15 and F16, 30 Nov 2026). Applied below: 5 must-have, 17 good practice; 20 rows decided, two proposals (Q-IP-08 and Q-IP-16, decisions 6 and 7).
2. **Q-IP-16, mapping change (in the data: IP-03 added and primary).** "Add IP-03 and make it primary (Recommended)": the question asks whether a complex model's gain over a simple baseline justifies its complexity, the trade-off IP-03 names ("selecting interpretable models where appropriate"), and its sibling Q-IP-09 (the simplest model that performs well enough) has IP-03 as primary. Cost: the question page adds C-17 and C-18, neither a baseline comparison, and under IP-03 the line is offered only those two, so decision 4 proposes the flag (decision 3 weighs C-01). Or "Add IP-04", 5.2.1's area, which the mapping removed because it offered fairness metrics, a model card and explainability (audit sample: wrong); the page then adds C-13, C-14 and C-17. Decide later: the data keeps IP-03.
3. **IP-03, C-01 Alternatives Analysis (not in the data; the data leaves IP-03 with C-17 and C-18).** Recommended: "Leave IP-03's controls". C-01 reads "Before building an AI system, ask whether a simpler approach (rules, heuristics, manual process) would work just as well." It asks that question before building; it does not compare a built model with a baseline on the same test data (Q-IP-16) or choose the simplest of several models (Q-IP-09), and its links (NIST MAP, Canada's impact assessment) are not model comparisons. So it does part of Q-IP-16, through the "current rule" baseline, and fits Q-IP-09 only loosely; under decision 4's test both lines stay flagged, and a flagged line is not shown the area's controls, so C-01 would reach neither line. IP-03's own text names "selecting interpretable models where appropriate", and neither of its controls is about that choice. Cost: Q-IP-09's and Q-IP-16's lines point to no control (their question pages still show C-01 through PP-01). Or "Add C-01 to IP-03", which fits decision 4's other option (part of a practice counts): Q-IP-16's line is then offered C-01 for its rule baseline. Cost: an IP-03 area finding lists C-01 with C-17 and C-18, and the question pages of Q-IP-01, Q-IP-07, Q-IP-17 and Q-IP-20 show it, a loose fit for all four. Decide later: the data leaves IP-03 as drafted.
4. **`noControlCovers`, one test for every line (in the data on Q-IP-03, 08, 11, 17, 18 and 24).** Recommended: "Apply the test", which keeps five of the data's flags, removes Q-IP-17's, and adds Q-IP-09's and Q-IP-16's. The test is the drafter's reading of the mapping review's note on robustness ("Partly: … test parts of it through their links. No control's name or description is robustness testing", REVIEW.md:293): a line is covered when one control of its primary area can do the practice's whole check by itself, by its name, its description or a link title naming the tool; a control that handles only some of the inputs or cases the practice lists does not cover it. Applied:
   - Q-IP-03 (IP-04), error types: no control names them. Flag (in the data).
   - Q-IP-08 (IP-05), inputs that differ from training: the practice lists noise, missing or wrong values, rare cases, lower quality, and other dialects, devices or sites. C-18's Adversarial Robustness Toolbox covers deliberate changes and C-16's GroupKFold covers held-out sites; neither covers the rest. Flag (in the data).
   - Q-IP-11 (IP-07), checks at each processing step: C-03's "complete, accurate" is a one-off audit of the training data, not a check at each step. Flag (in the data).
   - Q-IP-17 (IP-03), shortcuts: the practice checks "using explanations, tests on data from other sources or removing the suspect feature", so explanations alone can do the whole check, and C-18's description is explanations. No flag (the data has one).
   - Q-IP-18 (IP-04), calibration: no control names it. Flag (in the data).
   - Q-IP-24 (IP-05), a test on later data: C-21 describes monitoring in use ("Set up monitoring to catch performance drops and data drift"), and its two-sample test compares data, not the model's results over time. Flag (in the data).
   - Q-IP-22 (IP-05), tricking the model: the practice tests the likely attacks "for example with the Adversarial Robustness Toolbox or by hand", and C-18's link title is that tool, which does the whole test. No flag (as in the data), the same way C-17's Git, DVC and MLflow links cover Q-IP-21.
   - Q-IP-09 and Q-IP-16 (IP-03): C-17 and C-18 describe neither choosing the simplest model nor a baseline comparison, and C-01 (decision 3) asks its question before building. Flag both (not in the data; the mapping review did not list them, because under its mapping these questions reached C-01 through PP-01, and from 5.3.0 a line is offered only its primary area's controls).
   Cost, by ruling T9-R3 (see "How controls show" under Areas): an IP-07 area finding never shows its controls; IP-05's show only while Q-IP-22's line is open; IP-04's only while Q-IP-13's is; IP-03's are hidden while its only open lines are Q-IP-09 or Q-IP-16. The controls still show on question pages and in the mitigation form. Or "Count a control that does part of the practice": Q-IP-08, Q-IP-11, Q-IP-17 and Q-IP-24 carry no flag, Q-IP-09 keeps one, and Q-IP-16 keeps one unless decision 3 adds C-01. Cost: those lines are shown controls that do only part of the practice, with no note saying so; IP-05's and IP-07's controls then show on their area findings. Decide later: the data keeps its six flags, and Q-IP-09's and Q-IP-16's lines show C-17 and C-18 without a note.
5. **IP-06, C-19 Dataset Documentation (in the data: kept).** Recommended: "Keep C-19". IP-06's description names undocumented "data" among the causes of results nobody can reproduce, and its `mitigated` text names "documentation standards"; C-19 documents "how the data was collected … how it was processed", which is Q-IP-10's "data versions, the preprocessing steps". Cost: Q-IP-12's and Q-IP-21's lines are also offered a datasheet, a loose fit for a model card and for version control. Or "Decline C-19": none of IP-06's lines asks for a datasheet as such. Cost: Q-IP-10's line loses the one control that documents its preprocessing, and the question pages of Q-IP-10 and Q-IP-21, which reach C-19 only through IP-06, lose it (Q-IP-12 and Q-PO-11 keep it through PO-07). Decide later: the data keeps C-19.
6. **Q-IP-08, tier (proposal; in the data: good practice).** Recommended: "Good practice". The practice measures how far performance drops on worse or shifted inputs (`whyAsked`: "Field data is noisier than the data a model is built on"); "other dialects, devices or sites" is one kind of shift among several it lists, and the comparisons between groups are Q-IP-04's and Q-IP-14's must-haves. F16 does not plainly decide it, because by the test used for Q-IP-14 ("a type of facility stands for the people it serves") a result on another dialect or site is a result for a group. Cost: a team that never tested on another dialect sees that gap here as good practice, though Q-IP-04 and Q-IP-14 still raise must-have lines when results per group are missing. Or "Must-have". Cost: an IP-05 area finding becomes must-have whenever Q-IP-08 falls short (design §6.5) and is listed with the fairness findings, before good practice (S-14). Decide later: the data keeps good practice.
7. **Q-IP-16, tier (proposal; in the data: good practice).** Recommended: "Good practice". Whether to build AI at all is Q-PP-01's must-have, and Q-IP-16 compares a model already built with simple baselines and writes down whether the gain justifies the complexity. Cost: a model that barely beats a simple rule can leave this stage with only a good-practice line. Or "Must-have", reading the comparison as the release test of that choice. Cost: an IP-03 area finding becomes must-have whenever Q-IP-16 falls short and is listed before good practice. Decide later: the data keeps good practice.
8. **Q-IP-17, primary area (in the data: IP-03).** Recommended: "IP-03". The question maps to IP-03 and IP-05. Its principle, "Transparency & Explainability", is IP-03's, and explanations, the first method its practice names, are IP-03's `mitigated` text ("Explainability methods (SHAP, LIME, feature importance)"). Cost: the harm, a shortcut "that will not hold in use" (`whyAsked`), is IP-05's description ("Models that break when real-world data distribution shifts"), and the mapping note puts the risk in IP-05, so a team looking for it under robustness finds it under opacity. Or "IP-05": the line sits with Q-IP-08, Q-IP-22 and Q-IP-24, and, once unflagged as decision 4 recommends, is offered C-18, C-16 and C-21 instead of C-17 and C-18. C-18 is in both areas, so decision 4 does not change for it, and IP-05's controls then also show while Q-IP-17's line is open. Cost: IP-03 holds five lines and IP-05 four, and the line leaves the area its principle names. Decide later: the data keeps IP-03.
9. **The draft mapping's in-processing changes (in the data).** Recommended: "Accept them all". They fix the rows the mapping review's audit sample judged wrong (Q-IP-03, Q-IP-10, Q-IP-16, Q-IP-18, Q-IP-21, Q-IP-22) or weak (Q-IP-11), the "wrongly attached" mitigations the pilot named; each change's reason is under "Mapping notes from the proposal". Questions: Q-IP-02 swaps IP-01 for PP-05; Q-IP-08 drops IP-03 and IP-06; Q-IP-09 adds PP-01; Q-IP-16 swaps IP-04 for PP-01 (its IP-03 is decision 2); Q-IP-18 swaps IP-05 for IP-04; Q-IP-12 and Q-IP-20 put PO-07 first, which changes no control. Areas: IP-03 drops C-19; IP-04 swaps C-18 for C-14; IP-05 swaps C-13 and C-15 for C-16 and C-21; IP-06 swaps C-18 for C-28; IP-07 drops C-10. Each dropped control has a row with an answer cell in its area's table. Cost, the controls each question page loses: C-18 leaves Q-IP-03, 04, 10, 12, 15, 18 and 21 and Q-PO-11; C-13 leaves Q-IP-08, 16, 17, 22 and 24; C-15 leaves Q-IP-02, 08, 17, 18, 22 and 24; C-19 leaves Q-IP-01, 07, 08, 09 and 17; C-17 leaves Q-IP-08; C-10 leaves Q-IP-11, Q-IP-22 and Q-PP-16. (The C-26 that Q-IP-12 and Q-IP-20 lose comes from PO-07's change, in the post-processing sitting.) Or answer row by row in the question and area tables. Decide later: the data keeps the draft mapping.

No in-processing area name contains "finding", "version" or "accepted risk" (checked: IP-01 to IP-07), so no rename is proposed.

## The tier rule (the owner's, F15 and F16)

The owner's answers, as the decisions file records them (`Claude outputs/2026-11-29-findings-release-decisions.md`, F15 and F16, 30 November 2026):

> F15: "Duty or go/no-go only (Recommended)": must-have only where skipping it breaks a duty to the people in the data (consent, privacy, legal compliance, fairness to affected groups) or where it decides whether the system should be built or released; everything else good practice

> F16: "Direct checks only (Recommended)": must-have when the practice directly looks for unequal treatment or outcomes for a group (results per group, proxies of protected characteristics, whether the data represents the people the system will serve); general data-quality or bias hygiene that only might affect groups is good practice. (The option text estimated 8 must-have in pre-processing; that estimate came from the drafter's narrow reading and may not match the definition as written; the definition governs.)

Each row names the half that applies ("duty" or "go/no-go") or "neither", and says "decides" or "proposal". The `principle` field says what a practice protects, not how it ranks, so no tier rests on it.

Result: 5 must-have, 17 good practice; 20 rows decided, two proposals: Q-IP-08 (decision 6: its shifted inputs include other dialects and sites) and Q-IP-16 (decision 7: it chooses between a complex model and a simpler one, and whether to build AI at all is Q-PP-01's must-have; read as the release test of that choice, it would be must-have). All five must-haves are the fairness half; no in-processing practice is go/no-go under a plain reading. An area finding is must-have when any of its lines is (design §6.5). IP-01 can only ever be must-have; IP-02 can be either (Q-IP-14 must-have, Q-IP-02 good practice); IP-03 to IP-07 can only ever be good practice, unless decision 7 makes Q-IP-16 must-have (IP-03) or decision 6 makes Q-IP-08 must-have (IP-05).

## The gap sentence form (ruling T9-R2)

Every gap sentence names what is missing, in the design sketch's neutral form ("No results recorded per group yet", "Training data not checked against the people it serves"): no "your team", "your system" or "your data", because the sentences also print in sealed cards and the working report, read outside the team. Each reads true beside both "Partly" and "Not yet", and on its own after "Earlier finding: " or as a page heading. One full stop at the end, none inside; no dashes, abbreviations or hedges; at most 15 words (longest here: 14). The stems' tool names (SHAP, LIME, F1) stay in the stems.

- Likert questions: "No" + a word that keeps it true for "Partly" + the missing thing. The word follows the thing: **complete** for a list, record, account, results, history or model card; **full** for a check, comparison, test, explanation or review; **finished** for an assessment; **written** where the missing thing is a document. "The model", "the data" and "the team" replace "your".
- Checklists: the things, then "not all" and the verb ("Fairness measures that fit the model's use not all computed."), because the screen follows it with "Not ticked yet:" and the unticked options, some of which a team may have left out on purpose.

## Questions

"now" is 5.2.1; "proposed" is the draft mapping in `data/content/5.3.0`, first area first. Tiers follow the rule above. Gap sentences show their word count.

| Id | Stem | Areas now | Areas proposed (confidence) | Primary area | Tier and evidence | Gap sentence | noControlCovers | Owner's answer |
|---|---|---|---|---|---|---|---|---|
| Q-IP-01 | Have you written down why you chose this type of model for your problem and your data? | IP-03, IP-04 | IP-03, IP-04 (low) | IP-03 (first area; IP-03 `introduced`: "Model selection") | good practice, decides: neither half. A written choice helps later users; skipping it breaks no duty and decides no build. | No full, written account of why this type of model fits the problem. (13) | | |
| Q-IP-02 | Have you checked that your training, validation and test sets come from the same population? | IP-01, IP-02 | PP-05, IP-02 (medium, changed) | IP-02 (its only in-processing area; C-16's StratifiedKFold and GroupKFold links are the split methods; the line is not offered PP-05's C-08) | good practice, decides: neither half. Leaking or mismatched sets make reported results wrong for everyone alike; it compares the sets with each other, not with the people served (Q-PP-09). | No full check that the training, validation and test sets come from one population. (14) | | |
| Q-IP-03 | Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1? | IP-04 | IP-04 (medium) | IP-04 | good practice, decides: neither half. Error types are measured overall, not per group (F16); which groups bear the errors is Q-IP-19. | No complete account of the kinds of error the model makes. (11) | true: "Measuring error types" is one of the six practices no control covers | |
| Q-IP-04 | Have you measured your model's performance separately for each group that matters, such as age, gender or ethnicity? | IP-01, IP-02, IP-04 | IP-01, IP-02, IP-04 (high) | IP-01 (first area; C-14 Disaggregated Performance Analysis) | must-have, decides: duty, fairness (F16 names it: "results per group"). | No complete performance results for each group that matters. (9) | | |
| Q-IP-06 | Which fairness measures have you computed? | IP-01, IP-02 | IP-01, IP-02 (high, from options) | IP-01 (its `gaps` and every option) | must-have, decides: duty, fairness (F16). Every option compares outcomes or errors between groups; Q-PP-17's bias types, good practice, are hygiene instead. | Fairness measures that fit the model's use not all computed. (10) | | |
| Q-IP-07 | Have you used feature importance, SHAP, LIME or a similar method to explain your model's decisions? | IP-03 | IP-03 (high) | IP-03 | good practice, decides: neither half. Explanations show what drives the model; they look for no group. | No full explanation of what drives the model's predictions. (9) | | |
| Q-IP-08 | Have you tested your model on data that differs from its training data, such as noisy, incomplete or unusual inputs? | IP-05, IP-03, IP-06 | IP-05 (medium, changed) | IP-05 | good practice, proposal (decision 6): the fairness half is arguable. Its shifted inputs include "other dialects, devices or sites", results for a group by Q-IP-14's test; its `whyAsked` is input quality, and the comparisons between groups are Q-IP-04's and Q-IP-14's. The test informs a release without deciding one. | No full test of the model on noisy, incomplete or unusual inputs. (12) | true: "Robustness and stress testing" (decision 4: keep) | |
| Q-IP-16 | Have you compared your model with a simple baseline, such as always predicting the most common class? | IP-04 | PP-01 (medium, changed), **IP-03 added (decision 2)** | IP-03: no in-processing area was mapped; IP-03 names "selecting interpretable models where appropriate" and holds Q-IP-09 (decision 4 proposes the flag, not in the data) | good practice, proposal (decision 7): the go/no-go half is arguable. It chooses between a complex model and a simpler one, and Q-PP-01 already decides whether to build AI; read as the release test of that choice, it is must-have. | No full comparison of the model with a simple baseline. (10) | | |
| Q-IP-17 | Have you checked whether your model relies on shortcuts in the data that will not hold in use? | IP-03, IP-05 | IP-03, IP-05 (medium) | IP-03 (decision 8: the question's principle, "Transparency & Explainability", is IP-03's, and explanations, its first method, are IP-03's `mitigated` text; IP-05 is the alternative) | good practice, decides: neither half. A shortcut fails everyone once the model is in use; a stand-in for a sensitive attribute is Q-PP-11's must-have. | No full check of whether the model relies on shortcuts in the data. (13) | true: "Robustness and stress testing" (decision 4: remove) | |
| Q-IP-18 | Have you checked whether your model's confidence matches how often it is right? | IP-05 | IP-04 (low, changed) | IP-04 | good practice, decides: neither half. Calibration is checked overall, not per group (F16). | No full check that the model's confidence matches how often it is right. (13) | true: "Calibration" is one of the six practices no control covers | |
| Q-IP-09 | Have you chosen the simplest model that performs well enough? | IP-03 | IP-03, PP-01 (medium, changed) | IP-03 (its only in-processing area; the line is not offered PP-01's C-01, decision 3; decision 4 proposes the flag, not in the data) | good practice, decides: neither half. It chooses among models that already perform well enough; whether to build at all is Q-PP-01. | No full check that the model is the simplest one that performs well enough. (14) | | |
| Q-IP-10 | Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions? | IP-06 | IP-06 (high) | IP-06 | good practice, decides: neither half. The record lets others repeat the work. | No complete record of what is needed to train the same model again. (13) | | |
| Q-IP-11 | Have you checked that no records are lost or changed as you move and process your data? | IP-07 | IP-07 (medium) | IP-07 | good practice, decides: neither half. Pipeline checks are general data quality that only might affect groups (F16), local language encoding included. | No full check for lost, duplicated or changed records at each processing step. (13) | true: "Data-validation pipeline and audit log" is one of the six practices no control covers | |
| Q-IP-12 | Have you written or updated a model card for your model? | IP-06, PO-07 | PO-07, IP-06 (medium, changed) | IP-06 (its only in-processing area; the mapping put PO-07 first) | good practice, decides: neither half. The model card lets others judge the model. | No complete model card that matches the current model. (9) | | |
| Q-IP-13 | Which other evaluation methods have you used? | IP-04, IP-05, IP-01, IP-02 | IP-04, IP-05, IP-01, IP-02 (high, from options) | IP-04 (five of its eight options map to IP-04, and its principle, "Reproducibility & Accountability", is IP-04's) | good practice, decides: neither half. A checklist of evaluation methods (F16); its one direct group check, "Error analysis by subgroup", is Q-IP-19's must-have practice, as with Q-PP-16. | Evaluation methods the model needs not all used. (8) | | |
| Q-IP-14 | Have you checked whether pooling data across populations hides important differences between them? | IP-02 | IP-02 (high) | IP-02 | must-have, decides: duty, fairness (F16). It compares results for each pooled subpopulation ("regions, languages or types of facility", good practice) to find "a group for which the model works badly" (`whyAsked`). A type of facility stands for the people it serves, unlike Q-PP-22's rare cases, which are conditions. | No full check of whether pooling the data hides differences between populations. (12) | | |
| Q-IP-15 | Have you checked that tuning your model's settings, such as the decision threshold, does not make results worse for some groups? | IP-01, IP-04 | IP-01, IP-04 (high) | IP-01 (it compares results by group, IP-01's "different outcomes for protected groups"; IP-04 is only the measure tuned) | must-have, decides: duty, fairness (F16). It compares results by group before and after tuning. | No full comparison of results by group before and after tuning. (11) | | |
| Q-IP-19 | Have you assessed whether your model's errors harm some groups more than others? | IP-01, IP-02 | IP-01, IP-02 (high) | IP-01 (it compares error rates across groups and who bears the harm, IP-01's "disparate impact"; IP-02 is about pooling) | must-have, decides: duty, fairness (F16). It compares error rates across groups and names who bears more of the harm. | No finished assessment of whether the model's errors harm some groups more. (12) | | |
| Q-IP-20 | Have you written down your model's known limits, the errors it makes and when it should not be used? | IP-03, PO-07 | PO-07, IP-03 (medium, changed) | IP-03 (its only in-processing area; the mapping put PO-07 first) | good practice, decides: neither half. Written limits say where the model may be used, not whether it is released. | No complete record of the model's limits, errors and when not to use it. (14) | | |
| Q-IP-21 | Have you used version control for your code, data processing and trained models? | IP-06 | IP-06 (high) | IP-06 | good practice, decides: neither half. Versions let the team trace a model to its code and data. | No complete history of changes to the code, data processing and trained models. (13) | | |
| Q-IP-22 | Have you checked whether someone could trick or manipulate your model? | IP-05, IP-07 | IP-05, IP-07 (medium) | IP-05 (first area; C-18 links the Adversarial Robustness Toolbox it names) | good practice, decides: neither half. Security testing, done "in proportion to the risk of misuse" (good practice). | No full check of how someone could trick or manipulate the model. (12) | | |
| Q-IP-24 | Have you tested your model on data from a later time than its training data? | IP-05, PO-01 | IP-05, PO-01 (medium) | IP-05 (first area) | good practice, decides: neither half. Change over time weakens the model for everyone alike. | No full test of the model on data from a later time. (12) | true: "Robustness and stress testing" (decision 4: keep) | |

Every primary area is the first in-processing area in the question's list, and Q-IP-16's is added (decision 2); where a question has two in-processing areas, its row gives the reason. Q-IP-02, Q-IP-09, Q-IP-12 and Q-IP-20 have only one in-processing area, so their primary is forced. Lines per area: IP-01 four (Q-IP-04, 06, 15, 19), IP-02 two (Q-IP-02, 14), IP-03 six (Q-IP-01, 07, 16, 17, 09, 20), IP-04 three (Q-IP-03, 18, 13), IP-05 three (Q-IP-08, 22, 24), IP-06 three (Q-IP-10, 12, 21), IP-07 one (Q-IP-11).

## Checklist options

A checklist has one primary area whatever is left unticked, so its line sits under that area and names every unticked option, including options mapped to other areas.

### Q-IP-06 (line under IP-01; unticked IP-02 options sit there too)

| Option | Areas now (role) | Areas proposed (role) |
|---|---|---|
| Statistical Parity | IP-01 (supporting) | IP-01 (supporting) |
| Conditional Statistical Parity | IP-01 (supporting), IP-02 (primary) | IP-01 (supporting), IP-02 (primary) |
| Predictive Parity | IP-01 (supporting) | IP-01 (supporting) |
| False Positive Error Rate Balance | IP-01 (supporting) | IP-01 (supporting) |
| False Negative Error Rate Balance | IP-01 (supporting) | IP-01 (supporting) |
| Overall Accuracy Equality | IP-01 (supporting) | IP-01 (supporting) |
| Treatment Equality | IP-01 (supporting) | IP-01 (supporting) |
| Conditional Use Accuracy Equality | IP-01 (supporting), IP-02 (supporting) | IP-01 (supporting), IP-02 (supporting) |
| Test Fairness / Well-Calibration | IP-01 (supporting) | IP-01 (supporting) |

### Q-IP-13 (line under IP-04; unticked IP-05, IP-01 and IP-02 options sit there too)

| Option | Areas now (role) | Areas proposed (role) |
|---|---|---|
| Cross-validation (k-fold) | IP-04 (primary) | IP-04 (primary) |
| Bootstrapping | IP-04 (supporting) | IP-04 (supporting) |
| Nested cross-validation | IP-04 (supplementary) | IP-04 (supplementary) |
| Learning curves analysis | IP-05 (primary) | IP-05 (primary) |
| Calibration analysis | IP-04 (supporting) | IP-04 (supporting) |
| Error analysis by subgroup | IP-01 (supporting), IP-02 (primary) | IP-01 (supporting), IP-02 (primary) |
| Sensitivity/perturbation analysis | IP-05 (primary) | IP-05 (primary) |
| AUC-ROC curve analysis | IP-04 (supporting) | IP-04 (supporting) |

"Calibration analysis" is the mapping review's second place for calibration, which no control covers. `noControlCovers` is a question-level flag only (ruling PR-5), so Q-IP-13 carries none: when that option is unticked, the line names it beside IP-04's controls, none of which is about calibration.

## Mapping notes from the proposal

The proposal's reason for each question's rows, as written (it was drafted against 5.1.0; the 5.2.1 stems differ in wording, not in practice).

- **Q-IP-01** (keep, low): "why you chose this type of model" touches opacity (IP-03: "selecting interpretable models where appropriate") and IP-04. Unsure: IP-04 is about evaluation metrics, not model choice; C-17 (model card) is the useful control there.
  Proposal note: Experts: keep IP-04, or replace it with PP-01 so C-01 (alternatives) is suggested.
- **Q-IP-02** (change, medium): Swap IP-01 for PP-05 and lead with it. "training, validation, and test datasets are representative of the same underlying population" is generalisation (PP-05: "causing models to generalize poorly"). PP-05 brings C-08, one of whose links is scikit-learn's guide to cross-validation and stratified sampling, the usual way to keep splits representative, and C-05. Discrimination (IP-01) is not what this question checks.
  Proposal note: Unsure about the area: the split question has no exact one. PP-05 is a pre-processing area, so its controls show "Usually applied in Pre-processing".
- **Q-IP-03** (keep, medium): "different kinds of error your model makes" is metric choice (IP-04). Under the IP-04 row it suggests C-13, C-14 and C-17 instead of C-13, C-17 and C-18. C-14 is the nearest: its MetricFrame link can report error rates per group, though no title names error types.
  Proposal note: No control is about measuring error types; see the gaps list.
- **Q-IP-04** (keep, high): "performance metrics separately for each relevant subgroup" is C-14, reached through IP-01 and IP-02, and C-13.
- **Q-IP-06** (keep, high): Fairness metrics are IP-01 (C-13). Its `gaps` (IP-01) always shows; the options add IP-02 for the conditional metrics.
- **Q-IP-07** (keep, high): "explainability methods (e.g., SHAP, LIME …)" is C-18 under IP-03 word for word.
- **Q-IP-08** (change, medium): Drop IP-03 and IP-06. "tested the model on data that differs from its training data" is IP-05 (robustness). Under the IP-05 row it is offered C-18, whose links include the Adversarial Robustness Toolbox that its good practice names, and C-16, whose GroupKFold link holds out whole groups such as the "held-out sites" it names. IP-03 and IP-06 came only from the 5.0.0 merge rule (SITTING-1.md:422), not from the question.
- **Q-IP-16** (change, medium): Replace IP-04 with PP-01. "compared … against a simple baseline" tests whether the complexity is justified, which is PP-01 and C-01. Under IP-04 it was offered fairness metrics, a model card and explainability (audit sample: WRONG).
- **Q-IP-17** (keep, medium): "relies on shortcuts in the data" is IP-05 (breaks when data shifts), found with explanations (IP-03). C-18 (SHAP, permutation importance) sits under both areas.
- **Q-IP-18** (change, low): Replace IP-05 with IP-04. "confidence matches how often it is right" is calibration, which Q-IP-13 already maps to IP-04 ("Calibration analysis"); one area for one practice. Neither area has a calibration control.
  Proposal note: No calibration control exists; see the gaps list.
- **Q-IP-09** (change, medium): Add PP-01. "the simplest model that performs well enough" is IP-03 (interpretable models) and the same trade-off as C-01 (alternatives analysis); PP-01 brings C-01.
- **Q-IP-10** (keep, high): "recorded everything needed to train the same model again" is IP-06's definition. Under the IP-06 row it suggests C-17, C-19 and C-28 instead of C-17, C-18 and C-19. C-17 links MLflow (experiment and model tracking) and DVC (data and model versioning), and C-28 documents dependencies and configuration.
- **Q-IP-11** (keep, medium): "records are not lost or changed as your data is moved" is IP-07 (data integrity). Under the IP-07 row, anonymisation (C-10) drops out.
- **Q-IP-12** (change, medium): Same areas, new order. "created or updated a model card" is documentation (PO-07 lists model cards first), so PO-07 should head the report; C-17 is reached either way.
- **Q-IP-13** (keep, high): A checklist: its areas come from the options (see the option table). `gaps` stays empty.
- **Q-IP-14** (keep, high): "aggregating data across populations masks … subgroup differences" is IP-02's definition.
- **Q-IP-15** (keep, high): "tuned … results did not get worse for some groups" is IP-01 (different outcomes for groups) and IP-04 (the measure optimised).
- **Q-IP-19** (keep, high): "errors have differential impact across demographic groups" is IP-01 and IP-02.
- **Q-IP-20** (change, medium): Same areas, new order. "documented the model's known limitations" is documentation (PO-07; C-17 covers "where it fails"), so PO-07 should head the report.
- **Q-IP-21** (keep, high): Keep IP-06: "version control for your code, data processing and trained models" is IP-06's first named mitigation ("code versioning"). The fault was IP-06's control list, fixed in the IP-06 row: C-18 (explainability) goes, C-28 comes in. C-17 stays, and its links are the three tools the good practice names: Git, DVC and MLflow.
  Proposal note: C-17's name and description are about the model card; versioning is in its links only. The experts may want C-17's description to say so, a text change that keeps the count of 28.
- **Q-IP-22** (keep, medium): "trick or manipulate the model" is robustness (IP-05) and unauthorised modification (IP-07). Under the IP-05 row it is offered C-18 first, whose links include the Adversarial Robustness Toolbox that its good practice names.
  Proposal note: C-18's name and description are about explainability; the adversarial tool is in its links only. IP-07's controls (C-03, C-09) are not security tests.
- **Q-IP-24** (keep, medium): "data from a later time than its training data" is IP-05 (distribution shift) and PO-01 (drift). C-21's links (two-sample Kolmogorov-Smirnov test, Evidently) detect that shift.

The proposal's "report heading" reasons (PO-07 first for Q-IP-12 and Q-IP-20, PP-05 first for Q-IP-02) were written before primary areas existed. From 5.3.0 a question's line sits under its primary area, which must be of its own stage, and is offered only that area's controls (design G4, §7 S-15). So the PP-01 and PP-05 rows the mapping added for C-01 and C-08 reach the question pages of Q-IP-09, Q-IP-16 and Q-IP-02 but not their lines; decision 3 is the fix for C-01, and C-16 covers Q-IP-02's splits.

## Areas and their controls

One table per area of this stage. Controls are those the draft mapping lists for the area, in order. A fit is judged against the area's own text and the lines whose primary area it is (the controls a line is offered). A control you decline is removed from the area's list but stays in the 28-control catalogue. A dropped control has its own row, so you can keep it.

How controls show (design §5 and §7 S-15, ruling T9-R3; Task 13 builds it): a flagged line (`noControlCovers`) says "No control covers this practice yet." and is not shown the area's controls. On the area finding page and in documents, the area's controls show once for the area while at least one of its open lines is unflagged, and are hidden when every open line is flagged. Question pages show the controls of every area the question maps to, flags aside, and the mitigation form lists the controls of the finding's area (design §7).

### IP-01 Algorithmic Discrimination

Draft mapping: keep, high. C-13, C-14 and C-15 are IP-01's "fairness metrics evaluation, subgroup analysis, and bias mitigation techniques", in that order.
Questions reaching it in 5.3.0: Q-IP-04, Q-IP-06, Q-IP-13, Q-IP-15, Q-IP-19, Q-PO-17.
Primary area of: Q-IP-04, Q-IP-06, Q-IP-15, Q-IP-19 (none flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-13 | Subgroup Fairness Metrics | Measure fairness (statistical parity, predictive parity, etc.) for each subgroup. Numbers that look fine overall can hide disparities. | kept | accept | IP-01 names "fairness metrics evaluation"; it computes Q-IP-06's measures, through its MetricFrame link. | |
| C-14 | Disaggregated Performance Analysis | Break down model performance by subgroup. A model that works well on average can fail specific populations. | kept | accept | IP-01 names "subgroup analysis"; it is Q-IP-04's practice and Q-IP-19's error rates per group. | |
| C-15 | Bias Mitigation Techniques | Use techniques like reweighting, adversarial debiasing, or fairness constraints to reduce bias during model training. | kept | accept | IP-01 names "bias mitigation techniques"; its link names ThresholdOptimizer, a per-group threshold (Q-IP-15), and Q-IP-19 asks what the team will do. | |

### IP-02 Aggregation Bias

Draft mapping: keep, high. C-14 (disaggregated) and C-16 (stratified or separate models) are IP-02's "disaggregated analysis … separate models"; C-13 measures the subgroup gap.
Questions reaching it in 5.3.0: Q-IP-02, Q-IP-04, Q-IP-06, Q-IP-13, Q-IP-14, Q-IP-19, Q-PO-12.
Primary area of: Q-IP-02, Q-IP-14 (none flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-13 | Subgroup Fairness Metrics | Measure fairness (statistical parity, predictive parity, etc.) for each subgroup. Numbers that look fine overall can hide disparities. | kept | accept | "Numbers that look fine overall can hide disparities" is Q-IP-14's pooling check; it does nothing for Q-IP-02. | |
| C-14 | Disaggregated Performance Analysis | Break down model performance by subgroup. A model that works well on average can fail specific populations. | kept | accept | IP-02 names "disaggregated analysis"; Q-IP-14 compares results for each pooled subpopulation. | |
| C-16 | Stratified Model Evaluation | Sometimes one model cannot serve everyone well. Check whether separate models or stratified approaches would be fairer. | kept | accept | IP-02 names "separate models"; its StratifiedKFold and GroupKFold links keep Q-IP-02's sets apart by person or site. | |

### IP-03 Opacity & Unexplainability

Draft mapping: change, medium. Drop C-19. A datasheet documents the data, and IP-03 is about decisions nobody can explain; its `mitigated` text names explainability methods and model documentation (C-18, C-17). C-19 stays reached through IP-06 and PO-07.
Questions reaching it in 5.3.0: Q-IP-01, Q-IP-07, Q-IP-17, Q-IP-09, Q-IP-20, Q-IP-16 (added, decision 2).
Primary area of: Q-IP-01, Q-IP-07, Q-IP-16, Q-IP-17 (flagged in the data; decision 4 removes it), Q-IP-09, Q-IP-20. An IP-03 area finding hides these controls while its only open lines are flagged (T9-R3): Q-IP-17 under the data, Q-IP-09 and Q-IP-16 under decision 4.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-17 | Model Documentation (Model Card) | Write a model card: what the model does, how well it performs, where it fails, and who might be affected. | kept | accept | IP-03 names "model documentation"; it holds Q-IP-01's written choice and Q-IP-20's "where it fails". | |
| C-18 | Explainability Analysis | Use SHAP, LIME, or feature importance to understand why the model makes the decisions it does. | kept | accept | IP-03 names SHAP, LIME and feature importance; it is Q-IP-07's practice and Q-IP-17's method. | |
| C-19 | Dataset Documentation (Datasheet) | Write a datasheet: how the data was collected, what it contains, how it was processed, and what it should (and should not) be used for. | dropped by the proposal (decision 9) | decline | IP-03 is decisions nobody can explain, and its `mitigated` text names model documentation (C-17), not documentation of the data. | |

Not listed: C-01 Alternatives Analysis, the nearest control to Q-IP-09's and Q-IP-16's lines; see decision 3.

### IP-04 Metric Selection Bias

Draft mapping: change, medium. Swap C-18 for C-14. IP-04's `mitigated` text is "contextual metric selection, multi-metric evaluation". C-14 (Disaggregated Performance Analysis) links Fairlearn's MetricFrame, which reports several metrics side by side for each subgroup. C-18's links (SHAP, permutation feature importance, the Adversarial Robustness Toolbox) explain or attack a model; none is about which metric is used.
Questions reaching it in 5.3.0: Q-IP-01, Q-IP-03, Q-IP-04, Q-IP-18, Q-IP-13, Q-IP-15.
Primary area of: Q-IP-03 (flagged), Q-IP-18 (flagged), Q-IP-13. An IP-04 area finding shows these controls only while Q-IP-13's line is open (T9-R3).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-13 | Subgroup Fairness Metrics | Measure fairness (statistical parity, predictive parity, etc.) for each subgroup. Numbers that look fine overall can hide disparities. | kept | accept | IP-04 names "fairness-aware metric frameworks"; on Q-IP-13's line it covers "Error analysis by subgroup". | |
| C-14 | Disaggregated Performance Analysis | Break down model performance by subgroup. A model that works well on average can fail specific populations. | added by the proposal | accept | IP-04 names "multi-metric evaluation"; MetricFrame reports several measures side by side, and its resample link is Q-IP-13's bootstrapping. | |
| C-17 | Model Documentation (Model Card) | Write a model card: what the model does, how well it performs, where it fails, and who might be affected. | kept | accept | A weaker fit: IP-04's text names no documentation, but the card records which measures were chosen and why (Q-IP-03, Q-IP-13). | |
| C-18 | Explainability Analysis | Use SHAP, LIME, or feature importance to understand why the model makes the decisions it does. | dropped by the proposal (decision 9) | decline | IP-04 is about which measures are chosen; C-18 explains decisions, and its links explain or attack a model. | |

### IP-05 Model Robustness Failure

Draft mapping: change, medium. Replace C-13 and C-15 (fairness metrics, debiasing) with C-16 and C-21, and keep C-18, which now leads. IP-05's `mitigated` text is "robustness testing, cross-validation across diverse conditions, and sensitivity analysis". C-18's description is explainability, but its links include the Adversarial Robustness Toolbox, the tool Q-IP-08 and Q-IP-22 name, and permutation feature importance, which measures how far performance drops when one input is scrambled. C-16's links are scikit-learn's StratifiedKFold and GroupKFold; GroupKFold holds out whole groups, such as the "held-out sites" Q-IP-08 names. C-21 (drift detection) covers the shift in IP-05's own description. C-13 and C-15 stay reached through IP-01.
Questions reaching it in 5.3.0: Q-IP-08, Q-IP-17, Q-IP-13, Q-IP-22, Q-IP-24.
Primary area of: Q-IP-08 (flagged), Q-IP-22, Q-IP-24 (flagged, decision 4). An IP-05 area finding shows these controls only while Q-IP-22's line is open (T9-R3).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-18 | Explainability Analysis | Use SHAP, LIME, or feature importance to understand why the model makes the decisions it does. | kept | accept | Its links hold the Adversarial Robustness Toolbox that Q-IP-08 and Q-IP-22 name, and permutation importance, IP-05's "sensitivity analysis". | |
| C-16 | Stratified Model Evaluation | Sometimes one model cannot serve everyone well. Check whether separate models or stratified approaches would be fairer. | added by the proposal | accept | IP-05 names "cross-validation across diverse conditions"; GroupKFold holds out whole sites (Q-IP-08); a loose fit for Q-IP-22. | |
| C-21 | Monitoring & Drift Detection | Models degrade over time. Set up monitoring to catch performance drops and data drift before they cause harm. | added by the proposal | accept | IP-05's description is data shift; its two-sample test compares later data with training data (Q-IP-24). | |
| C-13 | Subgroup Fairness Metrics | Measure fairness (statistical parity, predictive parity, etc.) for each subgroup. Numbers that look fine overall can hide disparities. | dropped by the proposal (decision 9) | decline | It measures gaps between groups, not breakage under shift (IP-05's description); it stays in IP-01, IP-02 and IP-04. | |
| C-15 | Bias Mitigation Techniques | Use techniques like reweighting, adversarial debiasing, or fairness constraints to reduce bias during model training. | dropped by the proposal (decision 9) | decline | It reduces bias in training, which IP-05's text does not name; it stays in IP-01. | |

C-18's description says nothing of robustness; an edit to it is not proposed, because a control's text is shared by every area that lists it and sits in a signed batch.

### IP-06 Reproducibility Failure

Draft mapping: change, high. Swap C-18 for C-28. IP-06's `mitigated` text is "code versioning, experiment tracking, documentation standards, and model cards". C-17 is the model card, and its links include DVC (data and model versioning), MLflow (experiment and model tracking) and Git, so it also carries code versioning and experiment tracking. C-28 documents dependencies and configuration. Explainability (C-18) has nothing to do with reproducing a result.
Questions reaching it in 5.3.0: Q-IP-10, Q-IP-12, Q-IP-21, Q-PO-11.
Primary area of: Q-IP-10, Q-IP-12, Q-IP-21 (none flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-17 | Model Documentation (Model Card) | Write a model card: what the model does, how well it performs, where it fails, and who might be affected. | kept | accept | IP-06 names "model cards"; it is Q-IP-12's practice, and its DVC, MLflow and Git links are Q-IP-21's tools. | |
| C-19 | Dataset Documentation (Datasheet) | Write a datasheet: how the data was collected, what it contains, how it was processed, and what it should (and should not) be used for. | kept | accept (decision 5) | IP-06's description names undocumented "data"; "how it was processed" is Q-IP-10's preprocessing steps. A loose fit for Q-IP-12 and Q-IP-21. | |
| C-28 | Codebook & Deployment Documentation | Document the deployment: architecture, dependencies, configuration, and what to do when things break. | added by the proposal | accept | "Dependencies, configuration" are Q-IP-10's software versions and settings. | |
| C-18 | Explainability Analysis | Use SHAP, LIME, or feature importance to understand why the model makes the decisions it does. | dropped by the proposal (decision 9) | decline | Explaining a model does not let anyone reproduce it; IP-06's text names versioning, tracking and documentation. | |

C-17's description does not name versioning (only its links do); no edit is proposed, for the reason given for C-18 under IP-05.

### IP-07 Data Integrity Compromise

Draft mapping: change, medium. Drop C-10. IP-07 is "data corruption, unauthorized modification". C-10 removes personal identifiers. One of its links, Python's hmac ("keyed-hash message authentication"), reads like an integrity check, but C-10's notebook uses it to make keyed pseudonyms, not to catch changed records. C-03 (complete and accurate data; links pandas' missing-data guide) and C-09 (rules for how data is "collected, stored, accessed, and eventually retired") match "integrity checks, access controls". C-10 stays reached through PP-06.
Questions reaching it in 5.3.0: Q-PP-16, Q-IP-11, Q-IP-22, Q-PO-11.
Primary area of: Q-IP-11 (flagged). Its one line carries the note, so an IP-07 area finding never shows these controls (T9-R3). Accepting them decides the question pages of Q-PP-16, Q-IP-11, Q-IP-22 and Q-PO-11 and the mitigation form's list for an IP-07 finding.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-03 | Data Quality & Representativeness Audit | Check whether your training data is complete, accurate, and actually represents the people the model will affect. | kept | accept | IP-07 names "integrity checks", and checking that data is "complete, accurate" is one. For Q-IP-11 it is a one-off audit, not a check at each step, so that line keeps its flag (decision 4). | |
| C-09 | Data Governance Framework | Set clear rules for how data is collected, stored, accessed, and eventually retired. | kept | accept | IP-07 names "access controls"; rules for how data is stored and accessed guard against unauthorised change. | |
| C-10 | Privacy & Anonymisation Protocols | Remove or mask personal identifiers so individuals cannot be re-identified from the data. | dropped by the proposal (decision 9) | decline | Removing identifiers is privacy, not integrity; its hmac link makes pseudonyms. It stays in PP-06. | |
