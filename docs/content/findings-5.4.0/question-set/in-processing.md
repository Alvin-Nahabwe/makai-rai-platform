# Question set 5.4.0, in-processing: proposed revision

Proposal status: checked. Base: d13be0c data/questionBank.json (sha256 18e39eb8f4e0cbfbffb79bd4da15fb38ccc0ac704b70fa13f3bb14813e66b009).

26 questions in v0.5.0, 22 proposed: keep 0, reword 22, merge 4, cut 0, replace 0.

| Id | Kind | Action | Reason | New stem or survivor | Practice same as |
|---|---|---|---|---|---|
| Q-IP-01 | practice | reword | Why this architecture fits the problem and the data; feeds MC-04. Absorbing Q-IP-09 and Q-IP-23 was considered and rejected: its stem does not ask whether a simpler model is enough. | Have you written down why you chose this type of model for your problem and your data? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-02 | practice | reword | Whether training, validation and test data come from the same population is a distinct check; feeds MC-17. | Have you checked that your training, validation and test sets come from the same population? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-03 | practice | reword | Overall measures from the confusion matrix; feeds MC-18. | Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-04 | practice | reword | Survivor of Q-IP-EXTRA-01: performance per subgroup is the same analysis (worked example 5). Gains IP-04; feeds MC-19. | Have you measured your model's performance separately for each group that matters, such as age, gender or ethnicity? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-05 | practice | merge | Q-IP-06 asks which fairness measures were computed, and a checklist is done only when every option relevant to the project is ticked and every unticked one is explained (10.1.3): that is the choice of measures Q-IP-05 asks for. MC-20 is re-pointed to Q-IP-06's reason. | Merged into Q-IP-06 | - |
| Q-IP-06 | checklist | reword | Checklist kept and now shown to everyone (OD-08, OD-09). Survivor of Q-IP-05, so its reason carries why these measures and the team's own thresholds. Gains IP-01 in gaps, the literal union; a checklist with gaps is new in 5.0.0 (every v0.5.0 checklist maps only through its options, CG-02), and the pairs are unchanged because every option already maps IP-01. Feeds MC-20. | Which fairness measures have you computed? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-07 | practice | reword | Explainability methods used by the team; a different practice from end-users understanding outputs (Q-PO-07). | Have you used feature importance, SHAP, LIME or a similar method to explain your model's decisions? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-08 | practice | reword | Survivor of Q-IP-EXTRA-02: sensitivity to faults in the input data is robustness to noise. Gains IP-03 and IP-06; feeds MC-26; its expected practice names robustness methods (CG-03). | Have you tested your model on data that differs from its training data, such as noisy, incomplete or unusual inputs? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-16 | practice | reword | A simple baseline is the concrete comparison that makes a reported measure meaningful; a different practice from choosing the model (Q-IP-09). | Have you compared your model with a simple baseline, such as always predicting the most common class? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-17 | practice | reword | Reliance on spurious correlations is a distinct check. | Have you checked whether your model relies on shortcuts in the data that will not hold in use? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-18 | practice | reword | Uncertainty and calibration as a practice; Q-IP-13 lists calibration only as one method. Its help text needs rewriting (FR-PUB-01). | Have you checked whether your model's confidence matches how often it is right? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-09 | practice | reword | Survivor of Q-IP-23: seeking the simplest model that performs well enough is the performance and interpretability trade-off (10.1.9). | Have you chosen the simplest model that performs well enough? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-10 | practice | reword | Recording hyperparameters, seeds and settings. Merging with Q-IP-21 was considered and rejected: writing settings down and keeping versions are checked differently. | Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-11 | practice | reword | Integrity checks through the data pipeline; one of three questions on IP-07, a thin area. | Have you checked that no records are lost or changed as you move and process your data? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-12 | practice | reword | The only question on the model card itself; feeds MC-29. | Have you written or updated a model card for your model? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-13 | checklist | reword | Checklist kept (OD-09); feeds MC-18. | Which other evaluation methods have you used? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-14 | practice | reword | Aggregation bias, whether one model hides differences between populations, is a different question from measuring results per group (Q-IP-04). | Have you checked whether pooling data across populations hides important differences between them? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-15 | practice | reword | Bias introduced by tuning; feeds MC-24. | Have you checked that tuning your model's settings, such as the decision threshold, does not make results worse for some groups? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-19 | practice | reword | How the model's errors fall on different groups, the consequence rather than the measure (Q-IP-04); feeds MC-22. | Have you assessed whether your model's errors harm some groups more than others? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-20 | practice | reword | Written limits and failure modes; feeds MC-11 and MC-26. | Have you written down your model's known limits, the errors it makes and when it should not be used? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-21 | practice | reword | Version control for code, pipelines and models; see Q-IP-10. | Have you used version control for your code, data processing and trained models? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-22 | practice | reword | Adversarial weaknesses; one of three questions on IP-07; its expected practice names robustness methods (CG-03). | Have you checked whether someone could trick or manipulate your model? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-23 | practice | merge | Near-duplicate of Q-IP-09 (10.1.9): weighing performance against interpretability is how the simplest model that performs well enough is chosen. Both map IP-03 only. | Merged into Q-IP-09 | - |
| Q-IP-24 | practice | reword | Whether the model holds up on data from other periods; a different check from whether the training data is current (Q-PP-20). | Have you tested your model on data from a later time than its training data? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-IP-EXTRA-01 | follow-up | merge | Follow-up asking for the same per-subgroup evaluation as Q-IP-04 (worked example 5: one analysis answers both). MC-19 keeps Q-IP-04 and its typed table; the second source is dropped. | Merged into Q-IP-04 | - |
| Q-IP-EXTRA-02 | follow-up | merge | Follow-up whose sensitivity analysis, adding noise or quality faults to inputs and measuring the change, is a robustness test of the kind Q-IP-08 already asks for (noise). Q-IP-08 gains IP-03 and IP-06. | Merged into Q-IP-08 | - |

In "Practice same as", `-` marks a question that leaves the set (merged or cut) and `none` a question that stays with no earlier version confirmed as the same practice.

## Document fields re-pointed in this stage

| Document | Field | Label | Old source | New source | Sources after the re-point |
|---|---|---|---|---|---|
| model_card | MC-19 | - | Q-IP-EXTRA-01 | typed only | field maps not given |
| model_card | MC-20 | - | Q-IP-05 | Q-IP-06 | field maps not given |

## Proposed decisions

**OD-08.** Settled by the owner, 5 Nov 2026 12:23 EAT (sitting 1, verbatim "Accept as proposed", D2 option A): none of the six follow-up questions stays a question of its own. Each is merged into the question of its stage that already asks the same practice, which takes the union of both mappings: Q-IP-EXTRA-01 into Q-IP-04, Q-IP-EXTRA-02 into Q-IP-08, Q-PO-EXTRA-01 into Q-PO-17, Q-PO-EXTRA-02 into Q-PO-20, Q-PO-EXTRA-03 into Q-PO-07, Q-PO-EXTRA-04 into Q-PO-14. The mechanism of FR-CNT-06 is built as written (OD-22 (a)): no unlock rules, every question shown to every team, Q-IP-06 always shown. With no follow-up kept, the QC-06 help-text rule applies to no question. This departs from revision 0.5's starting point (always show the follow-ups).

**OD-09.** Settled by the owner, 5 Nov 2026 12:23 EAT (sitting 1, verbatim "Accept as proposed", D3 option A): keep the gate and all five checklists, each recorded as one decision (FR-CNT-03, FR-CNT-04 as built, OD-22 (a)). The gate Q-PP-GATE-SENSITIVE stays a scope answer (yes, no, not sure) that raises no finding and decides whether Q-PP-13 and Q-PP-14 apply. The checklists Q-PP-16, Q-PP-17, Q-IP-06, Q-IP-13 and Q-PO-11 keep their stems and options; Q-IP-06 absorbs Q-IP-05, because a checklist's status already records which measures fit the project.

**OD-C3.** Settled by the owner, 5 Nov 2026 12:23 EAT (sitting 1, verbatim "Accept as proposed", D1 option A): Q-PP-06 is replaced by the practice question of worked example 2 under the new id Q-PP-24, mapped like Q-PP-06 (PP-03, PP-04), in Q-PP-06's place. Under R-61 a rewording that changes what done means takes a new id; R-61 is not set aside. Its why-this-is-asked text names C-20 Multi-stakeholder Consultation (CG-19).

Batch hash (question-set:in-processing, SHA-256 of the canonical JSON of its 22 approved stems and each one's "Practice same as" list): `b06b66fc21beadd520520242d2a4070fe72af3eeee7479aef8d8e21bfface4f9`
