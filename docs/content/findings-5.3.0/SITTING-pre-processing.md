# Sitting: content 5.3.0, pre-processing (draft of 30 Nov 2026, not yet decided)

This sitting decides, for the 21 non-gate pre-processing questions, the primary area, the tier, the gap sentence and `noControlCovers`, and for the seven pre-processing areas, whether each control fits. Nothing here is approved. The drafted values are in `data/content/5.3.0/questionBank.json`; control fits are only here until you decide, and `assessmentAreas.json` is unchanged. Two reviewers check this draft before you see it (Task 10).

Where the line comes from: the pilot asked "What is a must have? What is optional but good to have?" and said some mitigations "are wrongly attached to questions" (`Claude outputs/2026-11-19-audit-evidence/feedback.txt` line 5). Each tier below cites the content text it rests on; each control fit is judged on the card's name, description and link titles (the links were not opened).

## For your decision

1. **Tier rule: decided** (F15 and F16, 30 Nov 2026). Applied below: 10 must-have, 11 good practice; 20 rows decided, one proposal (Q-PP-05).
2. **Q-PP-07, mapping change.** "Add PP-01 and make it primary (Recommended)": PP-01 offers C-01 and C-02, the same two controls PO-05 offers now (C-02 links CodeCarbon), plus C-20, and PP-01's text names "cost-benefit evaluation". Cost: the question page, which shows the controls of every area a question maps to, adds C-20 (consultation), a loose fit for an energy estimate. Or name another pre-processing area.
3. **Q-PP-08, mapping change.** "Add PP-05 and make it primary (Recommended)": C-08 "Document how you will sample data" links NIST MAP 2.3, "data collection and selection". Cost: the question page adds C-03 and C-05, data audits rather than a record. Or "Add PP-02" (its text: the bias enters at "data collection"; C-04 covers "how it was collected").
4. **Q-PP-08, the datasheet, mapping change (not in the data).** C-19 Dataset Documentation (Datasheet) is the control Q-PP-08's good practice names, and no pre-processing area lists it. "Add C-19 to PP-05 (Recommended)": the line then offers the datasheet, which also records how a sample was drawn (Q-PP-18). Cost: the question pages of Q-PP-09, Q-PP-17, Q-PP-18 and Q-IP-02, which map to PP-05, also show C-19 (Q-PP-16 already does, through PO-07). Or "Leave PP-05's controls": the line offers C-03, C-05 and C-08 only.
5. **Q-PP-05 and Q-PP-24, primary area.** "PP-01 for both (Recommended)": the mapping added PP-01 to these two questions only to reach C-01 and C-02 (an impact assessment, linking the EU AI Act Art. 27 rights assessment) and C-20 (consultation); a line is offered only its primary area's controls. Or "PP-03, their first area": the lines then offer C-04 and C-06, data and group controls, and no impact assessment or consultation. Under PP-01, the area "Techno-solutionist Bias" holds five lines, two of them about rights and perspectives, which its name does not suggest.
6. **PP-02, mapping change.** "Decline C-04 (Recommended)": none of PP-02's three lines (quality checks, recency, rare cases) is about bias in how data was made; C-04 stays in PP-03 and PP-07. Cost: the question pages of Q-PP-09, Q-PP-18, Q-PP-20 and Q-PP-22 reach C-04 only through PP-02 and lose it, and for Q-PP-18 its "how it was collected" is the nearest control to the question. This is a close call. Or keep it.
7. **PP-03, mapping change.** "Decline C-03 (Recommended)": PP-03's text names contextual bias analysis and protected groups, not a completeness audit; C-03 stays in PP-02, PP-04, PP-05 and PP-07. Cost: Q-PP-17's line, whose unticked options can include population bias, loses a representativeness audit; on question pages only Q-PP-11 and Q-PP-19 lose it (the others reach it through PP-04 or PP-02), and it fits neither. Or keep it.
8. **Q-PP-20, `noControlCovers` (not in the data).** No PP-02 control covers checking that data is recent enough (C-21 drift detection is in PO-01). "Flag it (Recommended)": the line says "No control covers this practice yet." instead of offering C-03 and C-05. Or leave it. It is not among the six practices the mapping review listed, so the draft does not set it.

No pre-processing area name contains "finding", "version" or "accepted risk" (checked: PP-01 to PP-07), so no rename is proposed.

## The tier rule (the owner's, F15 and F16)

F15, 30 November 2026, "Duty or go/no-go only (Recommended)": must-have only where skipping the practice breaks a duty to the people in the data (consent, privacy, legal compliance, fairness to affected groups) or where it decides whether the system should be built or released at all; everything else is good practice, however useful.

F16, 30 November 2026, "Direct checks only (Recommended)", settles the fairness half: must-have when the practice directly looks for unequal treatment or outcomes for a group (measuring results per group, checking for proxies of protected characteristics, checking the data represents the people the system will serve); general data-quality or bias hygiene that only might affect groups is good practice.

Each row names the half that applies ("duty" or "go/no-go") or "neither", and says "decides" or "proposal". The `principle` field says what a practice protects, not how it ranks, so no tier rests on it.

Result: 10 must-have, 11 good practice; 20 rows decided, one proposal (Q-PP-05: a rights assessment covers fair treatment and privacy, but as a whole it is neither a direct group check nor one of the specific duties that Q-PP-04, 13, 14 and 21 carry). An area finding is must-have when any of its lines is (design §6.5). PP-06 can only ever be must-have (consent, privacy, data rules); PP-02 and PP-07 can only ever be good practice; PP-01, PP-03, PP-04 and PP-05 can be either, depending on which of their questions fall short.

## The gap sentence form (ruling T9-R2)

Every gap sentence names what is missing, in the design sketch's neutral form ("No results recorded per group yet", "Training data not checked against the people it serves"): no "your team", "your system" or "your data", because the sentences also print in sealed cards and the working report, read outside the team. Each reads true beside both "Partly" and "Not yet", and on its own after "Earlier finding: " or as a page heading. One full stop at the end, none inside; no dashes, abbreviations or hedges; at most 15 words (longest here: 14).

- Likert questions: "No" + a word that keeps it true for "Partly" + the missing thing. The word follows the thing: **complete** for a list, record, account, rules or removal; **full** for a check, comparison or review; **finished** for an assessment or estimate; **written** where the missing thing is a document. "The system", "the data" and "the team" replace "your".
- Checklists: the things, then "not all" and the verb ("Needed data quality checks not all run."), because the screen follows it with "Not ticked yet:" and the unticked options, some of which a team may have left out on purpose.

## Questions

"now" is 5.2.1; "proposed" is the draft mapping in `data/content/5.3.0`, first area first. Tiers follow the rule above. Gap sentences show their word count.

| Id | Stem | Areas now | Areas proposed (confidence) | Primary area | Tier and evidence | Gap sentence | noControlCovers | Owner's answer |
|---|---|---|---|---|---|---|---|---|
| Q-PP-01 | Have you checked whether AI is the best approach, compared with simpler options such as a statistical model, a set of rules or a manual process? | PP-01 | PP-01 (high) | PP-01 | must-have, decides: go/no-go. It decides whether AI should be built at all (PP-01 `introduced`: "when the team assumes AI is the right approach without comparing alternatives"). | No full, written comparison of AI with simpler options. (9) | |  |
| Q-PP-02 | Have you defined the problem your system will solve, with its objectives and success measures? | PP-01 | PP-01 (medium) | PP-01 | must-have, decides: go/no-go. Its good practice sets "what would count as not good enough", the threshold a release decision uses. | No written problem statement that says what success looks like. (10) | true: "Problem statement and success criteria" is one of the six practices no control covers | |
| Q-PP-03 | Have you listed the groups your system affects, directly or indirectly? | PP-04 | PP-04 (medium) | PP-04 | good practice, decides: neither half. Listing the groups is groundwork; it does not itself look for unequal treatment or outcomes (F16), and that check is Q-PP-04. | No complete list of the groups the system affects and the effect on each. (14) | |  |
| Q-PP-04 | Have you assessed how your system might affect protected or vulnerable groups, for example by gender, age, ethnicity, disability or income? | PP-03, PP-04 | PP-03, PP-04 (high) | PP-03 (first area; C-06 Protected Group Identification) | must-have, decides: duty, fairness (F16). It directly looks for unequal effects on protected or vulnerable groups; "Harms from AI systems fall most often on groups already disadvantaged" (`whyAsked`). | No finished assessment of how the system could affect protected or vulnerable groups. (13) | |  |
| Q-PP-05 | Have you assessed how your system could affect human rights? | PP-03, PP-04 | PP-03, PP-04, PP-01 (medium, changed) | PP-01 (decision 5; PP-03 is the alternative) | good practice, proposal: the duty half is arguable. A rights assessment reviews duties that Q-PP-04, 13, 14 and 21 each carry as must-haves, and its good practice scales it "in proportion to the risk". | No finished rights assessment in proportion to the system's risk. (10) | |  |
| Q-PP-24 | Have you checked which perspectives the problem needs (disciplines, lived experience, gender, language and culture of the people affected) and brought in the ones your team lacks? | PP-03, PP-04 | PP-03, PP-04, PP-01 (medium, changed) | PP-01 (decision 5; C-20 Multi-stakeholder Consultation) | good practice, decides: neither half. Missing perspectives weaken the work but break no duty and decide no build. | No complete list of the perspectives the team lacks and who fills each. (13) | |  |
| Q-PP-07 | Have you estimated the energy use and carbon cost of your system? | PO-05 | PO-05 (high), **PP-01 added (decision 2)** | PP-01: no pre-processing area was mapped; PP-01 names "cost-benefit evaluation" and offers C-01 and C-02, PO-05's own two controls | good practice, decides: neither half. The carbon cost falls beyond the people in the data, and Q-PP-01 already decides whether to build. | No finished estimate of the system's energy use and carbon cost. (11) | |  |
| Q-PP-08 | Have you written down where your data comes from, how it was collected and why you chose it? | PO-07 | PO-07 (medium), **PP-05 added (decision 3)** | PP-05: no pre-processing area was mapped; C-08 documents how data is sampled and links "data collection and selection"; no pre-processing area offers C-19 (decision 4) | good practice, decides: neither half. The record lets others judge the data, however useful. | No complete record of where the data comes from and why it was chosen. (14) | |  |
| Q-PP-09 | Have you checked whether your data represents the people your system will serve? | PP-02, PP-04, PP-05 | PP-04, PP-05, PP-02 (medium, changed) | PP-04 | must-have, decides: duty, fairness (F16 names it: "checking the data represents the people the system will serve"). | No full comparison of the training data with the people the system serves. (13) | |  |
| Q-PP-11 | Have you checked whether any input could stand in for a sensitive attribute, as village can for ethnicity, and decided what to do about it? | PP-03 | PP-03 (medium) | PP-03 | must-have, decides: duty, fairness (F16 names it: "checking for proxies of protected characteristics"). | No full check of which inputs could stand in for a sensitive attribute. (13) | |  |
| Q-PP-12 | Have you checked that the labels in your data are correct and consistent? | PP-07 | PP-07 (high) | PP-07 | good practice, decides: neither half. Label checking is general data quality that only might affect groups (F16). | No full check that the data's labels are correct and consistent. (11) | |  |
| Q-PP-GATE-SENSITIVE | Does your data contain information that could identify a person, or other sensitive personal information? | (none) | (none) (high) | gate: no finding fields | | | | |
| Q-PP-13 | Have you obtained informed consent to collect and use your data? | PP-06 | PP-06 (high) | PP-06 | must-have, decides: duty, consent. | No consent or recorded waiver that covers every planned use of the data. (13) | |  |
| Q-PP-14 | Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation? | PP-06 | PP-06 (high) | PP-06 | must-have, decides: duty, privacy. | No complete removal of details in the data that could identify a person. (13) | |  |
| Q-PP-16 | Which listed data quality checks have you run? | PP-02, IP-07, PP-05, PP-03, PP-04, PO-07 | PP-02, IP-07, PP-05, PP-03, PP-04, PO-07 (high, from options) | PP-02 (first option's area; its evidence names the C-03 notebook) | good practice, decides: neither half. General data quality (F16); its one direct group check, "Distribution analysis across subgroups", is Q-PP-09's must-have practice. | Needed data quality checks not all run. (7) | |  |
| Q-PP-17 | Which listed bias types have you assessed your data for? | PP-03, PP-04, PP-05, PP-07, PP-02 | PP-03, PP-04, PP-05, PP-07, PP-02 (high, changed, from options) | PP-03 (first option's area; its evidence names the C-04 notebook, which PP-03 lists and PP-05 does not) | good practice, decides: neither half. A checklist of bias types is bias hygiene (F16); the direct group checks among its options are must-have questions of their own (Q-PP-09, 11, 18, 19). | Bias types that fit the data not all checked. (9) | |  |
| Q-PP-18 | Have you checked whether the way your data was collected could leave some people out? | PP-02, PP-05 | PP-05, PP-02 (medium, changed) | PP-05 | must-have, decides: duty, fairness (F16). It directly looks for which people the data leaves out, such as "people without phones" (good practice), the cause side of whether the data represents the people the system will serve. | No complete account of who the data collection could have left out. (12) | |  |
| Q-PP-19 | Have you checked whether past patterns in your data reflect discrimination or systemic inequity? | PP-03 | PP-03 (high) | PP-03 | must-have, decides: duty, fairness (F16). It directly looks for unfair treatment of groups in past decisions recorded in the data. | No full check of whether past decisions in the data treated some groups unfairly. (14) | |  |
| Q-PP-20 | Have you checked whether your data is recent enough for the time your system will be used? | PP-02, PO-01 | PP-02, PO-01 (medium) | PP-02 | good practice, decides: neither half. Old data weakens the model for everyone alike. | No full check that the data is still recent enough for its use. (13) | |  |
| Q-PP-21 | Have you set rules for who can use your data, how it is shared and how long it is kept? | PP-06, PO-03 | PP-06, PO-03 (medium) | PP-06 | must-have, decides: duty, privacy and legal compliance. Ungoverned data ends up "outside the protections the people in it were promised" (`whyAsked`). | No complete written rules for using, sharing and keeping the data. (11) | |  |
| Q-PP-22 | Have you checked whether your data has enough examples of rare cases and conditions? | PP-02, PP-04 | PP-02, PP-04 (high) | PP-02 | good practice, decides: neither half. Rare cases are conditions, not groups; data coverage only might affect groups (F16). | No full check that the data has enough examples of each rare case. (13) | |  |
| Q-PP-23 | Have domain experts reviewed the quality and relevance of your data? | PP-07, IP-02 | PP-07, PP-02 (medium, changed) | PP-07 | good practice, decides: neither half. Expert review is a way to do Q-PP-12 and Q-PP-16. | No full review of the data and its labels by domain experts. (12) | |  |

Every primary area is the first pre-processing area in the question's list, except Q-PP-05 and Q-PP-24 (decision 5) and the two added areas (decisions 2 and 3). Lines per area: PP-01 five (Q-PP-01, 02, 05, 24, 07), PP-02 three (Q-PP-16, 20, 22), PP-03 four (Q-PP-04, 11, 17, 19), PP-04 two (Q-PP-03, 09), PP-05 two (Q-PP-08, 18), PP-06 three (Q-PP-13, 14, 21), PP-07 two (Q-PP-12, 23).

## Checklist options

A checklist has one primary area whatever is left unticked, so its line sits under that area and names every unticked option, including options mapped to other areas.

### Q-PP-16 (line under PP-02; unticked IP-07 and PO-07 options sit there too)

| Option | Areas now (role) | Areas proposed (role) |
|---|---|---|
| Missing data analysis | PP-02 (primary) | PP-02 (primary) |
| Outlier detection | IP-07 (supporting) | IP-07 (supporting) |
| Duplicate detection | IP-07 (supporting) | IP-07 (supporting) |
| Class imbalance analysis | PP-02 (supporting), PP-05 (supporting) | PP-02 (supporting), PP-05 (supporting) |
| Correlation matrix analysis | PP-03 (supplementary) | PP-03 (supplementary) |
| Distribution analysis across subgroups | PP-04 (primary), PP-05 (supporting) | PP-04 (primary), PP-05 (supporting) |
| Data lineage/provenance tracking | PO-07 (primary) | PO-07 (primary) |
| Temporal consistency checks | IP-07 (supporting) | IP-07 (supporting) |

### Q-PP-17 (line under PP-03; unticked PP-02, PP-04, PP-05 and PP-07 options sit there too)

| Option | Areas now (role) | Areas proposed (role) |
|---|---|---|
| Historical bias | PP-03 (primary) | PP-03 (primary) |
| Population bias | PP-04 (primary) | PP-04 (primary) |
| Sampling/generalization bias | PP-05 (primary) | PP-05 (primary) |
| Labeling bias | PP-07 (primary) | PP-07 (primary) |
| Survey bias | PP-05 (supplementary) | PP-05 (supplementary) |
| Survivorship bias | PP-02 (supporting) | PP-05 (supporting) |
| Measurement bias | PP-02 (supporting) | PP-02 (supporting) |
| Exclusion bias | PP-04 (supporting) | PP-04 (supporting) |

## Mapping notes from the proposal

The proposal's reason for each question's rows, as written (it was drafted against 5.1.0; the 5.2.1 stems differ in wording, not in practice).

- **Q-PP-01** (keep, high): "checked whether AI is the best approach … simpler options" is PP-01 (techno-solutionist bias) and C-01 (alternatives analysis) word for word.
- **Q-PP-02** (keep, medium): "defined the problem … objectives and success criteria" belongs in problem formulation, where PP-01 says the bias is introduced. No control covers writing a problem statement or success measures; C-02 is the nearest.
  Proposal note: Needs a control the 28 do not have (problem statement and success criteria).
- **Q-PP-03** (keep, medium): "identified all stakeholders" is PP-04's first mitigation (stakeholder mapping) and C-07. The area also shows C-03 and C-05, which are data audits; that is the cost of controls attaching per area.
- **Q-PP-04** (keep, high): "affect protected or vulnerable groups" is C-06 (protected group identification) under PP-03 and C-07 under PP-04.
- **Q-PP-05** (change, medium): Add PP-01 last. A human rights impact assessment touches PP-03 (societal harm) and PP-04 (who is served), but neither area reaches an impact-assessment control. C-02 (Cost-Benefit & Impact Assessment) links the EU AI Act Art. 27 fundamental rights impact assessment, and C-01 links Canada's Algorithmic Impact Assessment tool; both sit under PP-01. PP-01 goes last so the report heading stays PP-03. C-07 (under PP-04) maps who is helped or harmed and links NIST MAP 5.1 on impacts, a partial fit already reached.
  Proposal note: Experts: the alternative is adding C-02 to PP-03, which would offer it to all seven questions that reach PP-03.
- **Q-PP-24** (change, medium): "checked which perspectives the problem needs … brought in the ones your team lacks" is C-20 (multi-stakeholder consultation), and PP-01's `mitigated` text names "stakeholder consultation during problem definition". This is CG-19, which the 5.0.0 sitting deferred as a mapping change (SITTING-1.md:424). PP-01 goes last so the report heading stays PP-03.
- **Q-PP-07** (keep, high): "energy use and carbon cost" is PO-05's definition, and C-02 lists CodeCarbon. Under the PO-05 row it suggests C-02 and C-01 instead of C-02 and C-26.
- **Q-PP-08** (keep, medium): "documented the data sources" is PO-07 (documentation deficit), and C-19 (datasheet) is the practice. Under the PO-07 row C-26 drops out; C-17 and C-28 remain as related documentation.
- **Q-PP-09** (change, medium): Same areas, new order. "representative of the target population" is PP-04's definition (design population does not match the population served), so PP-04 should head the report, not PP-02 (data too sparse).
- **Q-PP-11** (keep, medium): "input could stand in for a sensitive attribute" is a route for historical and societal bias (PP-03); C-04 and C-06 fit.
  Proposal note: IP-01 (algorithmic discrimination) would also fit; the experts may want it second.
- **Q-PP-12** (keep, high): "data labels are correct and consistent" is PP-07 and C-12 (labelling QA).
- **Q-PP-GATE-SENSITIVE** (keep, high): The gate decides whether Q-PP-13 and Q-PP-14 apply. A gate maps to no risk area (validate.ts, FR-CNT-04), so it stays empty.
- **Q-PP-13** (keep, high): "informed consent" is PP-06 and C-11.
- **Q-PP-14** (keep, high): "removed or replaced the details … that could identify a person" is PP-06 and C-10.
- **Q-PP-16** (keep, high): A checklist: its areas come from the options (see the option table). `gaps` stays empty.
- **Q-PP-17** (change, high): A checklist: its areas come from the options (see the option table). `gaps` stays empty.
- **Q-PP-18** (change, medium): Same areas, new order. "collection methods could introduce selection bias" is PP-05's definition (non-random or uneven sampling), so PP-05 should head the report.
- **Q-PP-19** (keep, high): "historical patterns … reflect past discrimination" is PP-03's definition.
- **Q-PP-20** (keep, medium): "recent enough for the time the system will be used" is data relevance (PP-02) and drift (PO-01). PO-01 also brings C-23 (canary rollout), which does not fit a pre-processing check; that is the cost of controls attaching per area.
- **Q-PP-21** (keep, medium): "data governance policies covering access, sharing, and retention" is C-09 under PP-06. Under the PO-03 row, drift (C-21) drops out, C-26 (who decides, by role) leads PO-03's list, and C-28 (incident response) comes in, a weak fit for this question.
- **Q-PP-22** (keep, high): "enough examples of rare cases" is data scarcity (PP-02) and the served population (PP-04).
- **Q-PP-23** (change, medium): Swap IP-02 for PP-02. "domain experts … reviewing data quality and relevance" is label checking (PP-07) and relevance (PP-02: data "not relevant to the problem"). Aggregation bias (IP-02) is about pooling groups in a model, not about expert review.

The proposal's "report heading" reasons (PP-01 last for Q-PP-05 and Q-PP-24) were written before primary areas existed. From 5.3.0 a question's line sits under its primary area and is offered only that area's controls (design G4, §7 S-15), which is why decision 5 matters.

## Areas and their controls

One table per area of this stage. Controls are those the draft mapping lists for the area, in order. A fit is judged against the area's own text and the lines whose primary area it is (the controls a line is offered). A control you decline is removed from the area's list but stays in the 28-control catalogue.

### PP-01 Techno-solutionist Bias

Draft mapping: keep, high. C-01, C-02 and C-20 are the three practices PP-01's own `mitigated` text names: alternatives analysis, cost-benefit evaluation, stakeholder consultation.
Questions reaching it in 5.3.0: Q-PP-01, Q-PP-02, Q-PP-05, Q-PP-24, Q-PP-07 (added, decision 2), Q-IP-16, Q-IP-09.
Primary area of: Q-PP-01, Q-PP-02 (no control covers it), Q-PP-05, Q-PP-24, Q-PP-07.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-01 | Alternatives Analysis | Before building an AI system, ask whether a simpler approach (rules, heuristics, manual process) would work just as well. | kept | accept | PP-01 names "structured alternatives analysis"; it is Q-PP-01's practice and Q-PP-07's lighter method. | |
| C-02 | Cost-Benefit & Impact Assessment | Weigh the expected benefits of deploying AI against its costs and potential harms to affected people. | kept | accept | PP-01 names "cost-benefit evaluation"; its links cover Q-PP-07 (CodeCarbon) and Q-PP-05 (EU AI Act Art. 27 rights assessment). | |
| C-20 | Multi-stakeholder Consultation | Bring affected communities and diverse voices into the design and evaluation process, not just at the end. | kept | accept | PP-01 names "stakeholder consultation during problem definition"; it is Q-PP-24's practice. | |

### PP-02 Data Scarcity & Availability Bias

Draft mapping: keep, medium. C-03 (completeness) and C-05 (who is missing) match PP-02's "completeness audits, representativeness analysis". C-04 (biases in how data was collected) is a weaker fit for data that is too sparse; kept because nothing closer exists.
Questions reaching it in 5.3.0: Q-PP-09, Q-PP-16, Q-PP-17, Q-PP-18, Q-PP-20, Q-PP-22, Q-PP-23.
Primary area of: Q-PP-16, Q-PP-20, Q-PP-22.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-03 | Data Quality & Representativeness Audit | Check whether your training data is complete, accurate, and actually represents the people the model will affect. | kept | accept | PP-02 names "data completeness audits"; Q-PP-16's evidence names the C-03 notebook. | |
| C-04 | Bias Detection in Data | Look for biases baked into the data: how it was collected, who labeled it, and what got measured. | kept | decline (decision 6) | No PP-02 line is about bias in how data was made; its links measure labeller agreement and feature links, not scarcity or recency. | |
| C-05 | Data Distribution Analysis | Compare how different groups are represented in your data. Who is overrepresented? Who is missing? | kept | accept | "Who is missing?" is PP-02's sparse data; its crosstab link counts cases per group for Q-PP-22. | |

No PP-02 control covers Q-PP-20 (recent enough data); see decision 8.

### PP-03 Historical & Societal Bias

Draft mapping: keep, high. C-04 (biases baked into the data) and C-06 (protected groups) are PP-03's "contextual bias analysis, protected group identification"; C-03 covers the representativeness side.
Questions reaching it in 5.3.0: Q-PP-04, Q-PP-05, Q-PP-24, Q-PP-11, Q-PP-16, Q-PP-17, Q-PP-19.
Primary area of: Q-PP-04, Q-PP-11, Q-PP-17, Q-PP-19.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-03 | Data Quality & Representativeness Audit | Check whether your training data is complete, accurate, and actually represents the people the model will affect. | kept | decline (decision 7) | PP-03's text names neither completeness nor representativeness; of its four lines only Q-PP-17 touches it. | |
| C-04 | Bias Detection in Data | Look for biases baked into the data: how it was collected, who labeled it, and what got measured. | kept | accept | PP-03 names "contextual bias analysis"; its mutual information link tests stand-in inputs (Q-PP-11). | |
| C-06 | Protected Group Identification | Who could be harmed by this system? Identify the protected and vulnerable groups in your specific deployment context. | kept | accept | PP-03 names "protected group identification"; it is Q-PP-04's practice. | |

### PP-04 Population Bias

Draft mapping: keep, high. C-07 (stakeholder mapping), C-05 (distribution) and C-03 (representativeness) are PP-04's "stakeholder mapping, deployment context analysis, and cross-population validation".
Questions reaching it in 5.3.0: Q-PP-03, Q-PP-04, Q-PP-05, Q-PP-24, Q-PP-09, Q-PP-16, Q-PP-17, Q-PP-22, Q-PO-24.
Primary area of: Q-PP-03, Q-PP-09.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-03 | Data Quality & Representativeness Audit | Check whether your training data is complete, accurate, and actually represents the people the model will affect. | kept | accept | "Represents the people the model will affect" is PP-04; its chi-square link compares data with census-style counts (Q-PP-09). | |
| C-05 | Data Distribution Analysis | Compare how different groups are represented in your data. Who is overrepresented? Who is missing? | kept | accept | Q-PP-09 compares the data group by group, which is this control. | |
| C-07 | Stakeholder Impact Mapping | Identify everyone affected by the AI system (direct users, subjects of decisions, and communities) then map how each group could be helped or harmed. | kept | accept | PP-04 names "stakeholder mapping"; it is Q-PP-03's practice. | |

### PP-05 Sampling & Generalization Bias

Draft mapping: keep, high. C-08 (sampling strategy), C-05 and C-03 are PP-05's "stratified sampling … balanced data collection".
Questions reaching it in 5.3.0: Q-PP-08 (added, decision 3), Q-PP-09, Q-PP-16, Q-PP-17, Q-PP-18, Q-IP-02.
Primary area of: Q-PP-08, Q-PP-18.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-03 | Data Quality & Representativeness Audit | Check whether your training data is complete, accurate, and actually represents the people the model will affect. | kept | accept | An uneven sample shows as data that does not represent the people affected (Q-PP-18). | |
| C-05 | Data Distribution Analysis | Compare how different groups are represented in your data. Who is overrepresented? Who is missing? | kept | accept | "Who is missing?" is Q-PP-18's question about who the collection left out. | |
| C-08 | Sampling Strategy Design | Document how you will sample data to avoid over- or under-representing any group. | kept | accept | PP-05 names "stratified sampling"; its NIST MAP 2.3 link, "data collection and selection", is Q-PP-08's record. | |

Not listed: C-19 Dataset Documentation (Datasheet), the control Q-PP-08's good practice names; see decision 4.

### PP-06 Privacy & Consent Violations

Draft mapping: keep, high. C-09, C-10 and C-11 are PP-06's "informed consent protocols, data anonymization techniques, access controls".
Questions reaching it in 5.3.0: Q-PP-13, Q-PP-14, Q-PP-21, Q-PO-11, Q-PO-22.
Primary area of: Q-PP-13, Q-PP-14, Q-PP-21.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-09 | Data Governance Framework | Set clear rules for how data is collected, stored, accessed, and eventually retired. | kept | accept | PP-06 names "access controls"; it is Q-PP-21's rules for use, sharing and keeping. | |
| C-10 | Privacy & Anonymisation Protocols | Remove or mask personal identifiers so individuals cannot be re-identified from the data. | kept | accept | PP-06 names "data anonymization techniques"; its pycanon link checks who could still be singled out (Q-PP-14). | |
| C-11 | Informed Consent Framework | People whose data you use should know what they are consenting to, in language they can understand. | kept | accept | PP-06 names "informed consent protocols"; it is Q-PP-13's practice. | |

### PP-07 Labeling Bias

Draft mapping: keep, high. C-12 (labelling QA) is PP-07's "inter-rater reliability … labeling guidelines"; C-04 covers "who labeled it" and C-03 label accuracy.
Questions reaching it in 5.3.0: Q-PP-12, Q-PP-17, Q-PP-23.
Primary area of: Q-PP-12, Q-PP-23.

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-03 | Data Quality & Representativeness Audit | Check whether your training data is complete, accurate, and actually represents the people the model will affect. | kept | accept | "Accurate" data is what Q-PP-23's expert review checks; a weaker fit for Q-PP-12, whose control is C-12. | |
| C-04 | Bias Detection in Data | Look for biases baked into the data: how it was collected, who labeled it, and what got measured. | kept | accept | "Who labeled it" is PP-07; its kappa links measure labeller agreement (Q-PP-12). | |
| C-12 | Labeling Quality Assurance | When humans label data, check that different labelers agree. Write clear guidelines and measure inter-rater reliability. | kept | accept | PP-07 names "inter-rater reliability" and "clear labeling guidelines"; it is Q-PP-12's practice. | |
