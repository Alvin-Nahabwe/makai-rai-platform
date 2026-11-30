# Sitting: content 5.3.0, post-processing (draft of 30 Nov 2026, not yet decided)

This sitting decides, for the 23 post-processing questions (this stage has no gate), the primary area, the tier, the gap sentence and `noControlCovers`, and for the seven post-processing areas, whether each control fits. Nothing here is approved. The drafted values are in `data/content/5.3.0/questionBank.json`; control fits are only here until you decide, and `assessmentAreas.json` is unchanged. Two reviewers check this draft before you see it (Task 10).

Where the line comes from: the pilot asked "What is a must have? What is optional but good to have?" and said some mitigations "are wrongly attached to questions" (`Claude outputs/2026-11-19-audit-evidence/feedback.txt` line 5). Each tier below cites the content text it rests on; each control fit is judged on the card's name, description and link titles (the links were not opened).

## For your decision

1. **Tier rule: decided** (F15 and F16, 30 Nov 2026). Applied below: 5 must-have, 18 good practice; 20 rows decided, three proposals (Q-PO-13, Q-PO-18, Q-PO-23, decision 2).
2. **The go/no-go half for a system already in use.** F15 makes a practice must-have where it "decides whether the system should be built or released at all". "Release itself only (Recommended)": Q-PO-16 is must-have, because its staged introduction sets "the result needed to go further" before the system is used everywhere, as Q-PP-02 sets the bar a release decision uses (C-23 links NIST MANAGE 1.1, "whether deployment should proceed"). Q-PO-13 (when to retire the system), Q-PO-18 (thresholds to flag or stop it) and Q-PO-23 (a review of whether it is still needed) stay good practice, because they decide whether a system already released keeps running, and "at all" reads as the first decision. Cost: a system with no stop threshold ranks that gap as good practice. Or "Stopping counts too": the three become must-have (8 must-have, 15 good practice), PO-01 then holds five must-have lines of seven and PO-03 two of five, and the edge is unclear, because Q-PO-05's plan also says how the system is paused.
3. **PO-01, mapping change (not in the data).** "Add C-14 Disaggregated Performance Analysis to PO-01 (Recommended)": the lines of Q-PO-12 and Q-PO-17, both must-have, ask for results per group once the system is in use, and under PO-01 they are offered drift detection, retraining and a staged roll-out, none of them per group (a line is offered only its primary area's controls, and PO-01 is their only post-processing area). C-14 already reaches both question pages through IP-01 and IP-02. Cost, by script: the question pages of Q-PP-20, Q-IP-24, Q-PO-01, Q-PO-02, Q-PO-16, Q-PO-18, Q-PO-14 and Q-PO-23 also show C-14, a loose fit for all but Q-PO-23, whose review looks at "results by group". Or "Leave PO-01's controls".
4. **`noControlCovers` on Q-PO-22 and Q-PO-24 (not in the data).** Neither practice is among the six the mapping review listed, so the draft does not set the flag. Q-PO-22 (the data protection and ethics rules that apply, and their approvals) sits under PO-03, whose controls are an accountability matrix, deployment documentation and redress; none is about finding the rules or obtaining approvals (C-09 and C-11, the nearest, are in PP-06 and reach its question page). Q-PO-24 (who cannot reach or use the system) sits under PO-04, whose controls are human override, redress and user training; none checks access (C-07, which maps who is helped or harmed, reaches its question page through PP-04). "Flag both (Recommended)": each line says "No control covers this practice yet." Cost: the area finding page still lists the area's controls once for the area (`areaControls` in `lib/findings/lines.ts` reads no line's flag), above a line that says none covers it. Or leave either unflagged.
5. **C-25 Feedback & Redress Mechanisms in PO-02 and PO-04, mapping change.** "Decline it from both (Recommended)": C-25 gives the people affected a way to challenge a decision. None of PO-02's lines (a person overrules outputs, unusual inputs, changes to users' work) or PO-04's (training, reading outputs, intended use, access) asks for that. C-25 stays in PO-03 (Q-PO-05's "how the people affected are told and helped") and PO-06 (Q-PO-08, Q-PO-09). Cost, by script, both taken: the question pages of Q-PO-03, Q-PO-06, Q-PO-07, Q-PO-14, Q-PO-15, Q-PO-18, Q-PO-21 and Q-PO-24 lose C-25. PO-02 alone costs Q-PO-03, Q-PO-14 and Q-PO-18; PO-04 alone costs Q-PO-06, Q-PO-15 and Q-PO-24 (Q-PO-07 and Q-PO-21 map to both and lose it only if both are taken). PO-02 is the closer call: its text names "override or correction". Or keep it in either.
6. **Q-PO-13, primary area.** "PO-03 (Recommended)": retiring a system is a decision about who decides and how users and data are handled, the reason the mapping put PO-03 first. The line carries `noControlCovers` (in the data; "Retiring a system" is one of the six), so neither area offers it a control. Cost: PO-05 Environmental Impact is then the primary area of no question (Q-PP-07's primary is PP-01, pre-processing decision 2), so it can never hold an area finding; its controls still show on the question pages of Q-PP-07 and Q-PO-13. The content check accepts an area with no lines (run on this draft: no problems). Or "PO-05": the plan's energy count (its good practice: "the computing and energy the system uses while running") then falls short under Environmental Impact, and PO-03 keeps four lines.

No post-processing area name contains "finding", "version" or "accepted risk" (checked: PO-01 to PO-07), so no rename is proposed.

## The tier rule (the owner's, F15 and F16)

F15, 30 November 2026, "Duty or go/no-go only (Recommended)": must-have only where skipping the practice breaks a duty to the people in the data (consent, privacy, legal compliance, fairness to affected groups) or where it decides whether the system should be built or released at all; everything else is good practice, however useful.

F16, 30 November 2026, "Direct checks only (Recommended)", settles the fairness half: must-have when the practice directly looks for unequal treatment or outcomes for a group (measuring results per group, checking for proxies of protected characteristics, checking the data represents the people the system will serve); general data-quality or bias hygiene that only might affect groups is good practice.

Each row names the half that applies ("duty" or "go/no-go") or "neither", and says "decides" or "proposal". The `principle` field says what a practice protects, not how it ranks, so no tier rests on it.

Result: 5 must-have, 18 good practice; 20 rows decided, three proposals (Q-PO-13, Q-PO-18 and Q-PO-23, whose tier turns on decision 2). The must-haves are the fairness half for Q-PO-12, Q-PO-17 and Q-PO-24, the legal half for Q-PO-22, and go/no-go for Q-PO-16. Q-PO-03 (a person can overrule outputs) and Q-PO-09 (people can challenge a decision) protect the people affected, and some laws require them, but neither is on F15's list of duties nor a direct group check; finding and meeting the law that applies is Q-PO-22's must-have, so both are good practice. An area finding is must-have when any of its lines is (design §6.5). PO-01 (Q-PO-12, 16, 17), PO-03 (Q-PO-22) and PO-04 (Q-PO-24) can be either; PO-02, PO-06 and PO-07 can only ever be good practice; PO-05 holds no line (decision 6).

## The gap sentence form (ruling T9-R2)

Every gap sentence names what is missing, in the design sketch's neutral form ("No results recorded per group yet", "Training data not checked against the people it serves"): no "your team", "your system" or "your data", because the sentences also print in sealed cards and the working report, read outside the team. Each reads true beside both "Partly" and "Not yet", and on its own after "Earlier finding: " or as a page heading. One full stop at the end, none inside; no dashes, abbreviations or hedges; at most 15 words (longest here: 14).

- Likert questions: "No" + a word that keeps it true for "Partly" + the missing thing. The word follows the thing: **complete** for a record, plan, set of triggers or thresholds, channel, way, training or documentation; **full** for a check, comparison, review, introduction, handling or involvement; **written** where the missing thing is a document. "The system", "the model" and "the people affected" replace "your".
- Checklists: the things, then "not all" and the verb ("Governance measures the setting needs not all in place."), because the screen follows it with "Not ticked yet:" and the unticked options, some of which a team may have left out on purpose.

The two rulings, as given: T9-R2, "gap sentences in the neutral form ("No results recorded per group yet"), never "you" or "your"; one sentence, at most 15 words, no abbreviations, read aloud." T9-R4, "the "finding / version / accepted risk" ban applies only to AREA NAMES, not to gap sentences." None of this stage's sentences needs those words.

## Questions

"now" is 5.2.1; "proposed" is the draft mapping in `data/content/5.3.0`, first area first. Tiers follow the rule above. Gap sentences show their word count.

| Id | Stem | Areas now | Areas proposed (confidence) | Primary area | Tier and evidence | Gap sentence | noControlCovers | Owner's answer |
|---|---|---|---|---|---|---|---|---|
| Q-PO-01 | Once your system is in use, do you regularly check whether its performance or its input data have changed? | PO-01 | PO-01 (high) | PO-01 (C-21 is its practice) | good practice, decides: neither half. Drift weakens the system for everyone alike; results per group in use are Q-PO-17. | No full, scheduled check of whether the system's performance or input data have changed. (14) | | |
| Q-PO-02 | Have you set triggers for retraining your model, and written down the steps? | PO-01 | PO-01 (high) | PO-01 (C-22 is its practice) | good practice, decides: neither half. Retraining steps keep the model current for everyone alike, however useful. | No complete written triggers and steps for retraining the model. (10) | | |
| Q-PO-03 | Can a person review and overrule your system's outputs before they are acted on? | PO-02 | PO-02 (high) | PO-02 (C-24 is its practice) | good practice, decides: neither half. Human review protects the people affected but is not on F15's list of duties; where a law requires it, finding and meeting that law is Q-PO-22's must-have. | No complete, written way to review and overrule outputs before anyone acts on them. (14) | | |
| Q-PO-04 | Have you written down who is responsible for each part of your system's outcomes? | PO-03 | PO-03 (high) | PO-03 (C-26 is its practice) | good practice, decides: neither half. Named roles make clear who acts, however useful. | No complete record of who is responsible for each part of the system's outcomes. (14) | | |
| Q-PO-05 | Do you have a written plan for when your system causes or may cause harm? | PO-02, PO-03 | PO-03, PO-02 (high, changed) | PO-03 (first area; PO-03 `mitigated` names "incident response plans") | good practice, decides: neither half. The plan limits harm once it happens; it does not decide whether the system is released. | No complete written plan for when the system causes or may cause harm. (13) | | |
| Q-PO-06 | Have you trained the people who use your system, or given them guidance? | PO-04 | PO-04 (high) | PO-04 (C-27 is its practice) | good practice, decides: neither half. Training is "often the cheapest safeguard" (`whyAsked`), however useful. | No complete training or guidance for the people who use the system. (12) | | |
| Q-PO-07 | Can your users understand each output, how confident it is and its limits? | PO-04, PO-02 | PO-04, PO-02 (medium) | PO-04 (first area) | good practice, decides: neither half. Confidence and reasons help a user judge each output; the practice looks for no group. | No full check that users understand each output, its confidence and its limits. (13) | | |
| Q-PO-16 | Have you introduced your system in stages, for example at one site first, before using it everywhere? | PO-01 | PO-01 (high) | PO-01 (C-23 is its practice) | must-have, decides: go/no-go. It sets "the result needed to go further" before the system is used everywhere, as Q-PP-02 sets the bar a release uses; C-23 links "whether deployment should proceed". | No full, staged introduction with a set result to meet before wider use. (13) | | |
| Q-PO-17 | Once your system is in use, do you check results for each group as well as overall accuracy? | PO-01, PO-06 | PO-01, IP-01 (medium, changed) | PO-01 (its only post-processing area; the line is not offered IP-01's C-13 and C-14, decision 3) | must-have, decides: duty, fairness (F16 names it: "measuring results per group"). | No full check of results for each group while the system is in use. (14) | | |
| Q-PO-18 | Have you set thresholds at which your system is flagged for review or stopped? | PO-01, PO-02 | PO-01, PO-02 (high) | PO-01 (first area; C-21 and C-22 name thresholds; C-24, the way to stop, reaches the question page through PO-02) | good practice, proposal (decision 2): it decides whether a system in use keeps running, not whether it is released. | No complete thresholds for flagging the system for review or stopping it. (12) | | |
| Q-PO-08 | Can users and the people affected report problems to you? | PO-06 | PO-06 (high) | PO-06 (C-25 is its practice) | good practice, decides: neither half. A report channel keeps the system accountable, however useful. | No complete channel for users and the people affected to report problems. (12) | | |
| Q-PO-09 | Can people challenge a decision made with your system's help? | PO-06 | PO-06 (high) | PO-06 (C-25 is its practice) | good practice, decides: neither half. A review is a remedy for one person's error, not a check for unequal treatment of a group (F16), and is not on F15's list of duties; as with Q-PO-03, a law that requires it is Q-PO-22's. | No complete way for the people affected to challenge a decision the system supports. (14) | | |
| Q-PO-10 | Have you written documentation that someone else could run your system from? | PO-07 | PO-07 (high) | PO-07 (C-28 is its practice) | good practice, decides: neither half. Documentation keeps the system running after its builder leaves, however useful. | No complete documentation that someone else could run the system from. (11) | | |
| Q-PO-11 | Which of these governance measures do you have in place? | options: PO-03, PO-07, IP-06, PP-06, PO-06 | options: PP-06, PO-03, IP-07, IP-06, PO-07, PO-06 (high, changed, from options) | PO-03 (the first post-processing area of the first option, "Data governance committee", and an area of four of the eight options) | good practice, decides: neither half. A checklist of governance measures, as Q-PP-16 and Q-IP-13; its duty options are other questions' must-have practices ("Compliance with national data protection laws" is Q-PO-22's, "Access control policies" Q-PP-21's). | Governance measures the setting needs not all in place. (9) | | |
| Q-PO-12 | Have you compared your system's results across places, languages and kinds of user? | PO-01 | IP-02, PO-01 (medium, changed) | PO-01 (its only post-processing area; the line is not offered IP-02's C-14 and C-16, decision 3) | must-have, decides: duty, fairness (F16). It compares results for places, languages and kinds of user, such as dialects and literacy; a place stands for the people it serves, as Q-IP-14's facilities do. | No full comparison of results across places, languages and kinds of user. (12) | | |
| Q-PO-13 | Have you planned when and how your system will be retired or replaced? | PO-05 | PO-03, PO-05 (medium, changed) | PO-03 (first area, decision 6) | good practice, proposal (decision 2): it sets when a system in use is retired, not whether it is released. | No complete written plan for when and how the system will be retired. (13) | true: "Retiring a system" is one of the six practices no control covers | |
| Q-PO-14 | Does your system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer? | PO-02, PO-01, PO-03 | PO-02, PO-01 (medium, changed) | PO-02 (first area; C-24 lets a person decide) | good practice, decides: neither half. Unusual inputs reach every user alike; safe handling is a safeguard, however useful. | No full, tested handling that flags unusual inputs for a person. (11) | | |
| Q-PO-15 | Have you told the people who decide on, run or rely on your system its intended use and limits? | PO-04, PO-07 | PO-04, PO-07 (high) | PO-04 (first area; C-27 covers "capabilities and limitations") | good practice, decides: neither half. Telling people the limits lets them rely on the system safely; it decides no release. | No written statement of intended use and limits for everyone relying on the system. (14) | | |
| Q-PO-20 | Have you involved representatives of the communities affected in designing and evaluating your system? | PO-06, PO-02 | PO-06 (medium, changed) | PO-06 (C-20 is its practice) | good practice, decides: neither half. Community review is "an outside check" (`whyAsked`); it compares no group's results. | No full involvement of affected communities in designing and evaluating the system. (12) | | |
| Q-PO-21 | Have you checked how your system changes the work of its users? | PO-02, PO-04 | PO-02, PO-04 (medium) | PO-02 (first area) | good practice, decides: neither half. Workflow fit decides whether the system is used well, not whether it is released. | No full check of how the system changes the work of its users. (13) | | |
| Q-PO-22 | Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require? | PO-03 | PP-06, PO-03 (high, changed) | PO-03 (its only post-processing area; the line is not offered PP-06's C-09, C-10 and C-11, decision 4) | must-have, decides: duty, legal compliance. A missing approval "can stop a deployment and expose the people whose data is used" (`whyAsked`). | No complete record of the rules that apply and the approvals obtained under them. (14) | (decision 4: flag) | |
| Q-PO-23 | Do you regularly review whether your system works well and is still needed? | PO-01, PO-03 | PO-01, PO-03 (medium) | PO-01 (first area; C-21 for the performance part) | good practice, proposal (decision 2): it decides whether a system in use is still needed, not whether it is released; results by group feed it, and the direct check is Q-PO-17. | No full, scheduled review of whether the system works well and is still needed. (14) | | |
| Q-PO-24 | Have you checked who might be unable to reach or use your system? | PO-04 | PO-04, PP-04 (low, changed) | PO-04 (its only post-processing area) | must-have, decides: duty, fairness (F16). It looks directly for the groups the system leaves out, such as people with low literacy or another language; the closest call of the five. | No full check of who might be unable to reach or use the system. (14) | (decision 4: flag) | |

Every primary area is the first post-processing area in the question's list (for the checklist Q-PO-11, in its first option's list). Q-PO-12, Q-PO-17, Q-PO-22 and Q-PO-24 have one post-processing area each, so their primaries are forced. Lines per area: PO-01 seven (Q-PO-01, 02, 16, 17, 18, 12, 23), PO-02 three (Q-PO-03, 14, 21), PO-03 five (Q-PO-04, 05, 11, 13, 22), PO-04 four (Q-PO-06, 07, 15, 24), PO-05 none (decision 6), PO-06 three (Q-PO-08, 09, 20), PO-07 one (Q-PO-10).

## Checklist options

A checklist has one primary area whatever is left unticked, so its line sits under that area and names every unticked option, including options mapped to other areas.

### Q-PO-11 (line under PO-03; unticked PP-06, IP-07, IP-06, PO-07 and PO-06 options sit there too)

| Option | Areas now (role) | Areas proposed (role) |
|---|---|---|
| Data governance committee | PO-03 (primary) | PP-06 (primary), PO-03 (supporting) |
| Ethics review board/process | PO-03 (primary) | PO-03 (primary) |
| Audit trail/logging | PO-03 (supporting), PO-07 (primary) | IP-07 (primary), PO-03 (supporting) |
| Version control for models and data | IP-06 (primary), PO-07 (supporting) | IP-06 (primary), PO-07 (supporting) |
| Access control policies | PP-06 (primary) | PP-06 (primary) |
| Compliance with national data protection laws | PP-06 (primary) | PP-06 (primary) |
| Regular third-party audits | PO-03 (supporting) | PO-03 (supporting) |
| Community advisory board | PO-06 (primary) | PO-06 (primary) |

"Audit trail/logging" is the mapping review's second place for "Data-validation pipeline and audit log", which no control covers. `noControlCovers` is a question-level flag only (ruling PR-5), so Q-PO-11 carries none: when that option is unticked, the line names it beside PO-03's controls, none of which is a log.

## Mapping notes from the proposal

The proposal's reason for each question's rows, as written (it was drafted against 5.1.0; the 5.2.1 stems differ in wording, not in practice).

- **Q-PO-01** (keep, high): "check … whether its performance or its input data have changed" is PO-01 and C-21.
- **Q-PO-02** (keep, high): "triggers and procedures for model retraining" is C-22 under PO-01.
- **Q-PO-03** (keep, high): "a person review and overrule the system's outputs" is C-24 under PO-02.
- **Q-PO-04** (keep, high): "roles and responsibilities … (accountability matrix)" is C-26 under PO-03.
- **Q-PO-05** (change, high): Same areas, new order. "incident response plan" is named in PO-03's `mitigated` text, so PO-03 should head the report. Under the PO-03 row it is offered C-26 (who is alerted, by role), then C-28, whose description covers "what to do when things break" and whose link is NIST MANAGE 4.1 on incident response, then C-25 (telling and helping the people affected). PO-02 adds C-24 (pause or shut the system down).
- **Q-PO-06** (keep, high): "training or educational resources for end-users" is C-27 under PO-04.
- **Q-PO-07** (keep, medium): "end-users understand the AI system's outputs, confidence levels, and limitations" is PO-04 (user literacy), with PO-02 for acting on low confidence.
- **Q-PO-16** (keep, high): "introduced the system in stages" is C-23 (canary deployment) under PO-01.
- **Q-PO-17** (change, medium): Swap PO-06 for IP-01. "check results for each group as well as overall" is subgroup monitoring (C-13, C-14 under IP-01). Feedback loop absence (PO-06) is about people reporting problems, which this question does not ask.
- **Q-PO-18** (keep, high): "thresholds below which the system should be … disabled or flagged" is PO-01 (monitoring) and PO-02 (C-24: shut down).
- **Q-PO-08** (keep, high): "feedback channels for affected communities" is PO-06's definition and C-25.
- **Q-PO-09** (keep, high): "contest or appeal those decisions" is C-25 under PO-06.
- **Q-PO-10** (keep, high): "documentation for the deployed system (codebook, deployment specs)" is C-28 under PO-07.
- **Q-PO-11** (change, high): A checklist: its areas come from the options (see the option table). `gaps` stays empty.
- **Q-PO-12** (change, medium): Add IP-02 and lead with it. "performance across the deployment context's diversity (geographic, linguistic, cultural)" is results broken down by group (IP-02: works on average but fails for specific populations; C-14, C-16). PO-01 stays for checking in use.
- **Q-PO-13** (change, medium): Add PO-03 and lead with it. "planned when and how the AI system will be retired" is mainly a decision about who decides and how users and data are handled (PO-03). Under the PO-03 row the report leads with C-26 (who decides), then C-28 (its link covers change management). PO-05 stays second because the question's good practice counts "the computing and energy the system uses while running" (C-02 links CodeCarbon).
  Proposal note: No control's description or link title is about retiring a system. The nearest are C-09 (data "eventually retired") and C-24, whose link is NIST MANAGE 2.4 on how to "supersede, disengage or deactivate a system"; this proposal reaches neither. The experts may prefer adding PO-02 for C-24, or IP-07 or PP-06 for C-09.
- **Q-PO-14** (change, medium): Drop PO-03. "handle unusual inputs safely … flagging them for a person" is PO-02 (C-24) and PO-01 (detecting inputs unlike training). PO-03 came from the 5.0.0 merge rule (SITTING-1.md:422), not from the question.
- **Q-PO-15** (keep, high): "communicated the AI system's limitations and intended use to all stakeholders" is PO-04 (understanding limitations) and PO-07 (documentation).
- **Q-PO-20** (change, medium): Drop PO-02. "involved representatives of affected communities in the design and evaluation" is PO-06's "community engagement", which under the PO-06 row brings C-20. Human oversight of outputs (PO-02) is not asked.
- **Q-PO-21** (keep, medium): "impact on existing workflows and professional practices" is PO-02 (how people review outputs in their work) and PO-04 (what users understand).
- **Q-PO-22** (change, high): Add PP-06 and lead with it. "compliance with applicable data protection regulations" is PP-06, whose `mitigated` text ends "compliance with national data protection laws" (C-09, C-10, C-11). PO-03 stays for "ethical guidelines" approvals; under the PO-03 row, drift (C-21) drops out.
- **Q-PO-23** (keep, medium): "regular review cycles to reassess … appropriateness and performance" is PO-01 (performance) and PO-03 (who decides).
- **Q-PO-24** (change, low): Add PP-04. "impact on equity of access to services" is about who the system serves (PP-04: C-07 maps who is helped or harmed), as well as user literacy (PO-04).
  Proposal note: Unsure: equity of access has no exact area; the experts may prefer IP-01.

The proposal's "report heading" reasons (IP-02 first for Q-PO-12, PP-06 first for Q-PO-22) were written before primary areas existed. From 5.3.0 a question's line sits under its primary area, which must be of its own stage, and is offered only that area's controls (design G4, §7 S-15). So the IP-01, IP-02, PP-06 and PP-04 rows the mapping added reach the question pages of Q-PO-17, Q-PO-12, Q-PO-22 and Q-PO-24 but not their lines; decision 3 is the fix for C-14, and decision 4 says so on the lines of Q-PO-22 and Q-PO-24.

## Areas and their controls

One table per area of this stage. Controls are those the draft mapping lists for the area, in order. A fit is judged against the area's own text and the lines whose primary area it is (the controls a line is offered). A control you decline is removed from the area's list but stays in the 28-control catalogue. A flagged line (`noControlCovers`) carries "No control covers this practice yet." under it, and the area finding page still lists the area's controls once for the area (`areaControls` in `lib/findings/lines.ts` and `UseControlLinks` read no line's flag).

### PO-01 Deployment Drift

Draft mapping: keep, high. C-21 (drift detection), C-22 (retraining) and C-23 (staged rollout) are PO-01's "continuous monitoring … scheduled retraining … drift detection".
Questions reaching it in 5.3.0: Q-PP-20, Q-IP-24, Q-PO-01, Q-PO-02, Q-PO-16, Q-PO-17, Q-PO-18, Q-PO-12, Q-PO-14, Q-PO-23.
Primary area of: Q-PO-01, Q-PO-02, Q-PO-16, Q-PO-17, Q-PO-18, Q-PO-12, Q-PO-23 (none flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-21 | Monitoring & Drift Detection | Models degrade over time. Set up monitoring to catch performance drops and data drift before they cause harm. | kept | accept | PO-01 names "drift detection"; it is Q-PO-01's practice and the measure Q-PO-18's thresholds and Q-PO-23's review read. | |
| C-22 | Scheduled Retraining Protocols | Define when to retrain: what performance thresholds trigger it, who approves it, and how you validate the new version. | kept | accept | PO-01 names "scheduled retraining"; it is Q-PO-02's practice, and its "performance thresholds" are Q-PO-18's. | |
| C-23 | A/B Testing & Canary Deployment | Roll out gradually. Canary deployments and A/B tests catch problems before they reach everyone. | kept | accept | Its gradual roll-out is Q-PO-16's practice, and its first link is NIST MANAGE 1.1, "whether deployment should proceed". | |

Not listed: C-14 Disaggregated Performance Analysis, the control the lines of Q-PO-12 and Q-PO-17 need; see decision 3.

### PO-02 Lack of Human Oversight

Draft mapping: keep, medium. C-24 (a human can review, override or shut down) is PO-02's core; C-21 supports "validation" and C-25 the override route for people affected.
Questions reaching it in 5.3.0: Q-PO-03, Q-PO-05, Q-PO-07, Q-PO-18, Q-PO-14, Q-PO-21.
Primary area of: Q-PO-03, Q-PO-14, Q-PO-21 (none flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-21 | Monitoring & Drift Detection | Models degrade over time. Set up monitoring to catch performance drops and data drift before they cause harm. | kept | accept | A weaker fit: PO-02 names "validation", and comparing inputs with the training data is how Q-PO-14's system spots unusual inputs. | |
| C-24 | Human-in-the-Loop Design | Make sure a human can review, override, or shut down the AI when it gets things wrong. | kept | accept | PO-02 names "human-in-the-loop design" and "override mechanisms"; it is Q-PO-03's practice and Q-PO-14's "asks a person to decide". | |
| C-25 | Feedback & Redress Mechanisms | Give people a way to challenge AI decisions that affect them, and make the process accessible. | kept | decline (decision 5) | No PO-02 line asks for a way for the people affected to challenge a decision; Q-PO-03's override is by the system's users. The closer call of the two. | |

### PO-03 Accountability Gap

Draft mapping: change, high. Drop C-21, add C-28, and lead with C-26. PO-03's `mitigated` text is "governance frameworks, accountability matrices, incident response plans, and documentation". C-26 is the accountability matrix, and its links are NIST GOVERN 2.1 (roles and responsibilities) and ISO/IEC 42001 (AI management system). C-28's description ends "what to do when things break", and its one link is NIST MANAGE 4.1 (incident response, recovery and change management). C-25 (redress) stays third, for the part of an incident plan that tells and helps the people affected (Q-PO-05's good practice). Drift monitoring (C-21) is not ownership; it stays reached through PO-01, PO-02 and IP-05.
Questions reaching it in 5.3.0: Q-PP-21, Q-PO-04, Q-PO-05, Q-PO-11, Q-PO-13, Q-PO-22, Q-PO-23.
Primary area of: Q-PO-04, Q-PO-05, Q-PO-11, Q-PO-13 (flagged), Q-PO-22 (decision 4: flag).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-26 | Governance & Accountability Matrix | Who is responsible when something goes wrong? Assign roles, responsibilities, and accountability up front. | kept | accept | PO-03 names "accountability matrices"; it is Q-PO-04's practice and the "who decides" of Q-PO-13's plan. | |
| C-28 | Codebook & Deployment Documentation | Document the deployment: architecture, dependencies, configuration, and what to do when things break. | added by the proposal | accept | PO-03 names "incident response plans"; "what to do when things break" and its MANAGE 4.1 link are Q-PO-05's plan. | |
| C-25 | Feedback & Redress Mechanisms | Give people a way to challenge AI decisions that affect them, and make the process accessible. | kept | accept | Q-PO-05's plan says how "the people affected are told and helped"; PO-03's `exposed` text is that no one is "accountable for remediation". | |

Dropped by the proposal (in 5.2.1, not in the draft): C-21 Monitoring & Drift Detection. None of the three is a retirement plan (Q-PO-13, flagged), a log (Q-PO-11's "Audit trail/logging") or a list of the rules that apply (Q-PO-22, decision 4).

### PO-04 User Literacy Deficit

Draft mapping: keep, medium. C-27 (user training) is PO-04's "user training programs"; C-24 and C-25 cover knowing when to override and how to complain. C-25 is the weakest of the three.
Questions reaching it in 5.3.0: Q-PO-06, Q-PO-07, Q-PO-15, Q-PO-21, Q-PO-24.
Primary area of: Q-PO-06, Q-PO-07, Q-PO-15, Q-PO-24 (decision 4: flag).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-24 | Human-in-the-Loop Design | Make sure a human can review, override, or shut down the AI when it gets things wrong. | kept | accept | A weaker fit: PO-04's `exposed` text names over-reliance, and knowing when to override is Q-PO-07's "decide when to question the system". | |
| C-25 | Feedback & Redress Mechanisms | Give people a way to challenge AI decisions that affect them, and make the process accessible. | kept | decline (decision 5) | No PO-04 line asks for a way to challenge a decision; "make the process accessible" is about the appeal, not Q-PO-24's access to the service. | |
| C-27 | User Training & Literacy Programs | End-users need to understand what the AI does and does not do. Build training that covers both capabilities and limitations. | kept | accept | PO-04 names "user training programs"; it is Q-PO-06's practice and covers the limits Q-PO-07 and Q-PO-15 ask users to understand. | |

### PO-05 Environmental Impact

Draft mapping: change, medium. Swap C-26 for C-01. PO-05 is energy and carbon cost; C-26 (who is responsible) does not address it. C-02 lists CodeCarbon among its resources, and C-01 (would a simpler approach do) is PO-05's "efficient model architectures". C-26 stays reached through PO-03.
Questions reaching it in 5.3.0: Q-PP-07, Q-PO-13.
Primary area of: none (decision 6).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-02 | Cost-Benefit & Impact Assessment | Weigh the expected benefits of deploying AI against its costs and potential harms to affected people. | kept | accept | PO-05 names "environmental impact assessments"; its CodeCarbon link estimates the energy Q-PP-07 and Q-PO-13 count. | |
| C-01 | Alternatives Analysis | Before building an AI system, ask whether a simpler approach (rules, heuristics, manual process) would work just as well. | added by the proposal | accept | PO-05 names "efficient model architectures"; a simpler approach that works as well uses less energy. | |

Dropped by the proposal (in 5.2.1, not in the draft): C-26 Governance & Accountability Matrix.

### PO-06 Feedback Loop Absence

Draft mapping: change, medium. Swap C-27 for C-20. PO-06's `mitigated` text is "feedback platforms, appeal mechanisms, community engagement, and regular stakeholder consultations"; C-20 is multi-stakeholder consultation, while user training (C-27) belongs to PO-04, which still reaches it. This changes Q-PO-09, which the audit sample judged FITS with C-24, C-25 and C-27; it would get C-24, C-25 and C-20.
Questions reaching it in 5.3.0: Q-PO-08, Q-PO-09, Q-PO-11, Q-PO-20.
Primary area of: Q-PO-08, Q-PO-09, Q-PO-20 (none flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-24 | Human-in-the-Loop Design | Make sure a human can review, override, or shut down the AI when it gets things wrong. | kept | accept | A weaker fit: Q-PO-09's review by "a person in a set role" overrides one decision; PO-06's text names no human review. | |
| C-25 | Feedback & Redress Mechanisms | Give people a way to challenge AI decisions that affect them, and make the process accessible. | kept | accept | PO-06 names "feedback platforms, appeal mechanisms"; it is the practice of Q-PO-08 and Q-PO-09. | |
| C-20 | Multi-stakeholder Consultation | Bring affected communities and diverse voices into the design and evaluation process, not just at the end. | added by the proposal | accept | PO-06 names "community engagement"; it is Q-PO-20's practice. | |

Dropped by the proposal (in 5.2.1, not in the draft): C-27 User Training & Literacy Programs.

### PO-07 Documentation Deficit

Draft mapping: change, high. Drop C-26. PO-07's own description lists "model cards, datasheets, codebooks, and deployment specifications": exactly C-17, C-19 and C-28. An accountability matrix is not system documentation. C-26 stays reached through PO-03.
Questions reaching it in 5.3.0: Q-PP-08, Q-PP-16, Q-IP-12, Q-IP-20, Q-PO-10, Q-PO-11, Q-PO-15.
Primary area of: Q-PO-10 (not flagged).

| Control | Name | Description | Draft mapping | Fit (accept / edit / decline) | Reason | Owner's answer |
|---|---|---|---|---|---|---|
| C-17 | Model Documentation (Model Card) | Write a model card: what the model does, how well it performs, where it fails, and who might be affected. | kept | accept | PO-07 names model cards; it holds the "known limits" Q-PO-10's documentation names. | |
| C-19 | Dataset Documentation (Datasheet) | Write a datasheet: how the data was collected, what it contains, how it was processed, and what it should (and should not) be used for. | kept | accept | PO-07 names datasheets; it records Q-PO-10's data flows and is Q-PP-08's practice on its question page. | |
| C-28 | Codebook & Deployment Documentation | Document the deployment: architecture, dependencies, configuration, and what to do when things break. | kept | accept | PO-07 names codebooks and deployment specifications; it is Q-PO-10's practice. | |

Dropped by the proposal (in 5.2.1, not in the draft): C-26 Governance & Accountability Matrix.
