# Question set 5.4.0, pre-processing: proposed revision

Proposal status: checked. Base: d13be0c data/questionBank.json (sha256 18e39eb8f4e0cbfbffb79bd4da15fb38ccc0ac704b70fa13f3bb14813e66b009).

24 questions in v0.5.0, 22 proposed: keep 0, reword 21, merge 2, cut 0, replace 1.

| Id | Kind | Action | Reason | New stem or survivor | Practice same as |
|---|---|---|---|---|---|
| Q-PP-01 | practice | reword | The only question on whether AI is needed at all; one of two questions on PP-01, the thinnest risk area (10.1.9). | Have you checked whether AI is the best approach, compared with simpler options such as a statistical model, a set of rules or a manual process? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-02 | practice | reword | Defining the problem and its success criteria is a distinct practice; PP-01 is thin, and it feeds DC-21 and MC-09. | Have you defined the problem your system will solve, with its objectives and success measures? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-03 | practice | reword | Identifying who is affected is the base the later questions on groups and consultation build on; feeds MC-10. | Have you listed the groups your system affects, directly or indirectly, and how it affects each of them? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-04 | practice | reword | Effects on protected or vulnerable groups. Merging Q-PP-05 into it was considered and rejected: a rights assessment covers more than group effects. | Have you assessed how your system might affect protected or vulnerable groups, for example by gender, age, ethnicity, disability or income? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-05 | practice | reword | A human rights impact assessment asks about the rights of everyone affected, not only groups (Q-PP-04); its expected practice will be scaled to the risk (W3). | Have you assessed how your system could affect human rights? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-06 | practice | replace | The stem describes the team's members, not a practice, so it cannot carry a status (OD-C3, 10.1.6). The practice question of worked example 2 changes what done means, so under R-61 it is a new id in the same series; the mapping stays PP-03, PP-04 (QC-02). | Q-PP-24: Have you checked which perspectives the problem needs (disciplines, lived experience, gender, language and culture of the people affected) and brought in the ones your team lacks? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-07 | practice | reword | One of two questions on PO-05 Environmental Impact, the thinnest area (10.1.9); feeds MC-33. | Have you estimated the energy your system needs, for training and for use? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-08 | practice | reword | Survivor of Q-PP-15: sources, collection methods and the reasons for choosing the data are what a datasheet records. Feeds DC-01, DC-11 and, after the re-point, MC-12. | Have you written down where your data comes from, how it was collected and why you chose it? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-09 | practice | reword | Survivor of Q-PP-10: judging representativeness needs the subgroup distribution Q-PP-10 asked for. Feeds DC-23, MC-16 and, after the re-point, MC-15. | Have you checked whether your data represents the people your system will serve? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-10 | practice | merge | Analysing the demographic distribution of the data is the first step of the representativeness check Q-PP-09 asks for, and Q-PP-16 also asks it as an option, so one analysis answers both. Q-PP-09 gains PP-05; MC-15 is re-pointed to Q-PP-09. | Merged into Q-PP-09 | - |
| Q-PP-11 | practice | reword | Proxy variables for protected attributes are a distinct check no other question asks; feeds MC-21. | Have you checked whether any input could stand in for a sensitive attribute, as village can for ethnicity, and decided what to do about it? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-12 | practice | reword | The only question whose stem asks about label quality; PP-07 is thin (3 questions); feeds DC-19 and DC-20. | Have you checked that the labels in your data are correct and consistent? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-GATE-SENSITIVE | gate | reword | The gate stays a scope answer that raises no finding (OD-09, FR-CNT-04); it decides whether Q-PP-13 and Q-PP-14 apply and feeds DC-16, DC-35 and MC-21. | Does your data contain information that could identify a person, or other sensitive personal information? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-13 | gate-dependent | reword | Consent, the first gate-dependent practice; feeds DC-16, and its evidence examples will include the ethics approval or waiver (CG-10). | Have you obtained informed consent to collect and use your data? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-14 | gate-dependent | reword | De-identification, the second gate-dependent practice; feeds DC-17 and DC-35. | Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-15 | practice | merge | A datasheet is the written record of what Q-PP-08 asks (sources, collection methods, reasons for choosing the data), and the platform now builds a data card from the record, so a team would answer the same thing twice. DC-31 becomes typed only; MC-12 reads Q-PP-08's evidence. Q-PP-08's evidence examples include the datasheet, which is where 10.1.4 rule 4 now attaches it, so MC-12 still finds the dataset's name. | Merged into Q-PP-08 | - |
| Q-PP-16 | checklist | reword | Checklist kept as one decision with options in place (OD-09, FR-CNT-03); its options reach IP-07 and PO-07 and feed DC-09, DC-17 and DC-29. | Which listed data quality checks have you run? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-17 | checklist | reword | Checklist kept (OD-09). Its options overlap Q-PP-09, Q-PP-18 and Q-PP-19, but survey, survivorship, measurement and exclusion bias are asked nowhere else; feeds DC-20 and DC-23. | Which listed bias types have you assessed your data for? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-18 | practice | reword | Selection bias in how the data was collected is a different check from whether the result is representative (Q-PP-09); feeds DC-07. | Have you checked whether the way your data was collected could leave some people out? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-19 | practice | reword | Past discrimination carried in historical data is a distinct check; feeds DC-23. | Have you checked whether past patterns in your data reflect discrimination or systemic inequity? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-20 | practice | reword | The only pre-processing question on whether the data is still current; feeds DC-13. | Have you checked whether your data is recent enough for the time your system will be used? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-21 | practice | reword | Data governance for access, sharing and retention; feeds DC-26 and DC-29. | Have you set rules for who can use your data, how it is shared and how long it is kept? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-22 | practice | reword | Edge cases and rare conditions are a different check from overall representativeness; feeds DC-23 and MC-16. | Have you checked whether your data has enough examples of rare cases and conditions? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Q-PP-23 | practice | reword | Review of the data by domain experts; one of three questions on PP-07, the thin labelling area; feeds DC-20. | Have domain experts reviewed the quality and relevance of your data? | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |

In "Practice same as", `-` marks a question that leaves the set (merged or cut) and `none` a question that stays with no earlier version confirmed as the same practice.

## Document fields re-pointed in this stage

| Document | Field | Label | Old source | New source | Sources after the re-point |
|---|---|---|---|---|---|
| data_card | DC-31 | - | Q-PP-15 | typed only | field maps not given |
| model_card | MC-12 | - | Q-PP-15 | Q-PP-08 | field maps not given |
| model_card | MC-15 | - | Q-PP-10 | Q-PP-09 | field maps not given |

## Proposed decisions

**OD-08.** Settled by the owner, 5 Nov 2026 12:23 EAT (sitting 1, verbatim "Accept as proposed", D2 option A): none of the six follow-up questions stays a question of its own. Each is merged into the question of its stage that already asks the same practice, which takes the union of both mappings: Q-IP-EXTRA-01 into Q-IP-04, Q-IP-EXTRA-02 into Q-IP-08, Q-PO-EXTRA-01 into Q-PO-17, Q-PO-EXTRA-02 into Q-PO-20, Q-PO-EXTRA-03 into Q-PO-07, Q-PO-EXTRA-04 into Q-PO-14. The mechanism of FR-CNT-06 is built as written (OD-22 (a)): no unlock rules, every question shown to every team, Q-IP-06 always shown. With no follow-up kept, the QC-06 help-text rule applies to no question. This departs from revision 0.5's starting point (always show the follow-ups).

**OD-09.** Settled by the owner, 5 Nov 2026 12:23 EAT (sitting 1, verbatim "Accept as proposed", D3 option A): keep the gate and all five checklists, each recorded as one decision (FR-CNT-03, FR-CNT-04 as built, OD-22 (a)). The gate Q-PP-GATE-SENSITIVE stays a scope answer (yes, no, not sure) that raises no finding and decides whether Q-PP-13 and Q-PP-14 apply. The checklists Q-PP-16, Q-PP-17, Q-IP-06, Q-IP-13 and Q-PO-11 keep their stems and options; Q-IP-06 absorbs Q-IP-05, because a checklist's status already records which measures fit the project.

**OD-C3.** Settled by the owner, 5 Nov 2026 12:23 EAT (sitting 1, verbatim "Accept as proposed", D1 option A): Q-PP-06 is replaced by the practice question of worked example 2 under the new id Q-PP-24, mapped like Q-PP-06 (PP-03, PP-04), in Q-PP-06's place. Under R-61 a rewording that changes what done means takes a new id; R-61 is not set aside. Its why-this-is-asked text names C-20 Multi-stakeholder Consultation (CG-19).

Batch hash (question-set:pre-processing, SHA-256 of the canonical JSON of its 22 approved stems and each one's "Practice same as" list): `605dd7f26ab35cfbd0a11fa8112e1610c52491ba431af89545f646250b95de27`
