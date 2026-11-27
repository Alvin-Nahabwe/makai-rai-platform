# Sitting: content 5.2.1, post-processing (draft of 27 Nov 2026)

Each question's table shows 5.1.0, your approved 5.2.0 and the new 5.2.1 side by side, for stems, labels and prompts; 5.2.1 stays the default and you can take the 5.2.0 text on any row.

## Owner's decisions (sitting of …)

None yet: this sitting has not been held. The owner's answers go here, verbatim, with what each changed.

## What this sitting decides

The wording of the 23 post-processing questions of content 5.2.1, drafted from 5.1.0's text only (ruling P6: the 5.2.0 bank was not opened). For each question: the stem, good practice, why it is asked, the evidence examples, four answer labels and four answer prompts (this stage has no gate), and `practiceSameAs`. Every row below is pending. Signing comes after the sitting and is the owner's step.

The rows are in `docs/content/question-set-5.2.1/changes.json` (148 post-processing rows, all `pending`, after the 146 pre-processing and 141 in-processing rows; 435 in all); the bank is `data/content/5.2.1/questionBank.json`. With this stage drafted, all three stages of 5.2.1 carry labels, prompts and `practiceSameAs`, and the content check with completeness on finds nothing.

## Earlier decisions (5.2.0 sitting, 25 Nov 2026) and what this draft does

These are the owner's decisions on 5.2.0, shown again for the owner to confirm or change. They are inputs to this draft, not settled for 5.2.1.

| Earlier decision (verbatim) | What this draft does |
|---|---|
| Q-PO-22 "New stem (Recommended)" | Carried as a decision, in this draft's own words: Q-PO-22 gets a new stem, worded from 5.1.0's good practice (5.2.0's stem was not opened): "Have you identified the data protection and ethics rules that apply, and obtained the approvals they require?" 5.1.0's stem ("Have you ensured compliance with ...") uses a word the claim lint flags ("compliance"; the proposal notes Q-PO-22 is allow-listed by id, AL-7). The new stem asks what the team does and drops the word. Its Not applicable label is "No data or ethics rule applies", the wording the copy review recorded as the owner's candidate when 5.2.0's "No such rule applies" could not stand alone (copy review row 1). |
| Q-PO-01's Not applicable label "Keep as drafted (Recommended)" | Not carried word for word: the label you kept was in 5.2.0's draft, which was not opened (ruling P6). This draft words its own, "No monitoring in use applies", and moves 5.1.0's caution into the Not applicable prompt: "Explain why your system will never be used outside the study. If it is not in use yet, choose Not yet instead." Confirm, or ask for the 5.2.0 label. |
| Partly labels "\"Partly, some of it in place\" (Recommended)" | Carried on all 23 post-processing questions; no departures (see decision 2). |
| practiceSameAs "Keep D9 as is (Recommended)" | `practiceSameAs` follows D9 as stages a and b apply it: 5.0.0, 5.1.0 and 5.2.0 on 20 questions; 5.1.0 and 5.2.0 on Q-PO-07, Q-PO-15 and Q-PO-22, whose good practice changed in 5.1.0, so an answer saved under 5.0.0 still shows the "good practice changed" mark on them. What "as is" referred to in 5.2.0's draft was not opened (ruling P6); confirm that this is what you meant. |
| Stems "Accept all (Recommended)" (5.2.0's stems) | 5.2.0's stems were not opened (ruling P6). This draft words its own from 5.1.0: 22 stems change, 1 stays (see decision 3). |
| Filler "Accept the cuts (Recommended)" | Nothing was cut to meet a number. After the copy skills ran on all 23, the measure found four questions longer than 5.1.0 (Q-PO-05, 06, 09, 24); each was re-drafted from its 5.1.0 text through the copy skills again (controller ruling P95), two of them twice. What was worded after the measure is listed (decision 14). |
| "Accept all remaining (Recommended)" | Not carried: every row of this draft is new and pending. |
| The "No … applies" pattern for Not applicable labels (pre- and in-processing, owner) | Carried on all 23, each naming the practice, with "of" phrases over noun stacks ("No check of results by group applies"). |
| No hedged Done label (owner) | Carried: every Done label is "Yes, we" plus the practice. |
| "Keep the print notes (Recommended)" (in-processing, owner) | For post-processing the notes rest on the controller's rulings R25 and P13, not on an owner answer (decision 1). |

## For your decision

1. **Print notes (rulings R25 and P13).** Three post-processing questions print their text in the model card: Q-PO-01 and Q-PO-02 ("Monitoring requirements and retraining triggers") and Q-PO-15 ("Deployment recommendations"). Their Done, Partly and Not yet prompts end "This prints in the model card."; Q-PO-15's keep 5.1.0's instruction "so state the intended use and the main limits first". No Not applicable prompt carries a note. The notes name the document, not the field, as in pre- and in-processing. Confirm, or ask for field names.
2. **Partly label.** "Partly, some of it in place" on all 23. No question needed its own object. Confirm for post-processing.
3. **Stems.** 22 stems change; Q-PO-11 keeps its stem by your OD-09 ruling (5 Nov 2026) on checklists. The reasons:
   - "your system" for "the system" and "the AI system" in every stem (one voice; copy review pattern 3), "users" or "the people who use your system" for "end-users";
   - asides and jargon in parentheses removed: Q-PO-04 "(accountability matrix)", Q-PO-10 "(codebook, deployment specs)" (copy review row 13), Q-PO-12 "(geographic, linguistic, cultural)"; their content is in the good practice;
   - "assessed" and "considered" become "checked" or "compared" where the good practice already asks for a check (Q-PO-12, 21, 24; pilot: "Some questions ask if you have considered ... 'Yes' would be a more appropriate option"); this asks a little more of a Done answer;
   - Q-PO-22's new stem (earlier decision above).
   Nine stems open "Once", "Do", "Can" or "Does" rather than "Have you" (Q-PO-01, 03, 05, 07, 08, 09, 14, 17, 23), as five of 5.1.0's did where the practice is ongoing; each is still one yes or no question. Each changed stem is a reword in the proposal and changes the question-set batch hash.
4. **Q-PO-09 stem: "challenge" for "contest or appeal".** "Is there a mechanism for individuals affected by AI decisions to contest or appeal those decisions?" becomes "Can people challenge a decision made with your system's help?" The review the team offers is in the good practice and the prompts. Confirm.
5. **Where "choose Not yet" now sits (Q-PO-01, 02, 17).** 5.1.0's one reason prompt told a team whose system is not in use yet to choose "not yet" (and, on Q-PO-01, to choose "not applicable" only if the system will never be used outside the study). With a prompt per answer, that note now sits in the Not applicable prompt: "If it is not in use yet, choose Not yet instead." It names another answer inside a prompt. Confirm, or move it to the line under the box (Task 5).
6. **Q-PO-22 keeps "The platform records your statement and makes no judgement of it."** It is 5.1.0's sentence, now on the Done and Partly prompts, the two that list approvals. It names the product, which the voice rules otherwise keep out of question text, and says the statement is the team's own (the proposal's "stays the team's own statement"). Keep, or drop.
7. **Q-PO-24 good practice keeps four examples** ("older phones, poor connectivity, low literacy or another language"), against the voice profile's rule of at most three in a "such as" list, because each names a different barrier and your "Keep meaning" ruling outranks the profile. Confirm, or name the three to keep.
8. **Q-PO-14 why asked drops its last clause.** "... and a safe one flags them for a person to decide instead of giving a confident wrong answer" becomes "... and a safe one flags them for a person to decide", because the stem already says "instead of giving a confident answer" (copy review row 20). Confirm.
9. **Q-PO-05 why asked keeps "a written plan shows the people affected that you take problems seriously".** It argues from how the team looks, not from harm (copy review row 24, left to you). This draft keeps 5.1.0's meaning and makes it active. Keep, or drop the clause.
10. **Two words changed in why asked:** Q-PO-08 "keeps the system honest" becomes "keeps the system accountable" (copy review row 21: an idiom that personifies the system); Q-PO-13 "money and power" becomes "money and energy", the word its good practice uses (copy review row 5 on "power"). Confirm.
11. **Not applicable labels that may read thinly in the mitigation plan**, which prints them without the stem: Q-PO-01 "No monitoring in use applies", Q-PO-12 "No comparison of settings applies", Q-PO-15 "No briefing on use and limits applies". Confirm, or name better words.
12. **Not applicable prompts that share a shape.** Ten (Q-PO-01, 06, 08, 10, 11, 13, 15, 20, 23, 24) ask the team to explain why the system will not be used beyond the study or by anyone outside the team, and three more (Q-PO-04, 05, 18) why it will never be used where it could affect people (for example Q-PO-06 "Explain why only your own team uses the system's outputs."). That is the usual reason these practices do not apply, and each prompt says it in that question's terms; content-humanizer notes the repeated structure. Confirm.
13. **Q-PO-07 and Q-PO-15 now name each other by code** in their good practice ("a separate question (Q-PO-15)", "(Q-PO-07)"), words first. 5.1.0 said "a separate question" without saying which. Confirm.
14. **What was worded after the measure.** Each of these was re-drafted from 5.1.0 through the copy skills, not trimmed, and none drops a caution; they are listed because the never-longer rule was in view:
   - Q-PO-05 Done prompt: "harm", the good practice's own word, for "a harmful output";
   - Q-PO-05 why asked: back to 5.1.0's one sentence, active;
   - Q-PO-06 good practice: "trains or guides" for "gives training or guidance to";
   - Q-PO-09 good practice opens "When your system supports a decision, the people it affects are told ..."; its stem (decision 4) no longer says "ask for a review";
   - Q-PO-24 Partly prompt: "Name the groups checked so far and what you found, and those still to check."
   Confirm, or let a question run longer than its 5.1.0 text (which the never-longer rule forbids today).
15. Rows where you want your 5.2.0 text instead of 5.2.1: name them, or answer all at once.

## Medians (measured, not tested)

`node scripts/content/question-words.mjs data/content/5.2.1` (words of stem, good practice, why asked and the longest prompt):

| | 5.1.0 | 5.2.1 draft |
|---|---|---|
| Post-processing median | 112 | 109 |
| Whole version median (all three stages drafted) | 121 | 115 |

## Never longer, per question

No question is longer than its own 5.1.0 text: `longer than 5.1.0: none`. Words: stem + good practice + why asked + longest prompt.

| Question | 5.1.0 | 5.2.1 | Result |
|---|---|---|---|
| Q-PO-01 | 140 | 116 | not longer |
| Q-PO-02 | 119 | 108 | not longer |
| Q-PO-03 | 112 | 112 | not longer |
| Q-PO-04 | 100 | 98 | not longer |
| Q-PO-05 | 126 | 125 | not longer |
| Q-PO-06 | 99 | 99 | not longer |
| Q-PO-07 | 128 | 126 | not longer |
| Q-PO-16 | 98 | 98 | not longer |
| Q-PO-17 | 112 | 110 | not longer |
| Q-PO-18 | 104 | 102 | not longer |
| Q-PO-08 | 102 | 102 | not longer |
| Q-PO-09 | 112 | 108 | not longer |
| Q-PO-10 | 113 | 109 | not longer |
| Q-PO-11 | 119 | 115 | not longer |
| Q-PO-12 | 93 | 93 | not longer |
| Q-PO-13 | 129 | 127 | not longer |
| Q-PO-14 | 115 | 109 | not longer |
| Q-PO-15 | 126 | 124 | not longer |
| Q-PO-20 | 114 | 111 | not longer |
| Q-PO-21 | 100 | 99 | not longer |
| Q-PO-22 | 138 | 130 | not longer |
| Q-PO-23 | 95 | 94 | not longer |
| Q-PO-24 | 92 | 92 | not longer |

## Practice same as

20 post-processing questions list 5.0.0, 5.1.0 and 5.2.0: 5.1.0 kept 5.0.0's good practice for them, 5.2.0 kept 5.1.0's, and this draft changes the words, not the practice. Q-PO-07, Q-PO-15 and Q-PO-22 list 5.1.0 and 5.2.0 only: their good practice changed in 5.1.0, so an answer saved under 5.0.0 still shows the "good practice changed" mark, and one saved under 5.1.0 or 5.2.0 does not. The proposal gives each value (D-426), and the bank's values equal it.

## Questions

Each table shows the 5.1.0 text beside the draft. "(unchanged)" means the 5.1.0 text stays. Labels are bold.

### Q-PO-01

Never longer: 116 words, 5.1.0 140 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Do you regularly check, once the system is in use, whether its performance or its input data have changed? | Once your system is in use, do you regularly check whether its inputs or its performance have changed? | Once your system is in use, do you regularly check whether its performance or its input data have changed? |
| Good practice | Once the system is in use, a named person checks on a set schedule whether its inputs and its performance have moved away from what it was tested on. The checks, their thresholds and who acts when a threshold is crossed are written down. | — | Once your system is in use, a named person checks on a set schedule whether its inputs and its performance have moved away from what it was tested on. Your team writes down the checks, their thresholds and who acts when a threshold is crossed. |
| Why asked | Data changes with seasons, new clinics, new phones and new policies, and a model nobody watches gets worse unnoticed, often until it harms the people it serves. | — | Data changes with seasons, new clinics, new phones and new policies. A system nobody watches gets worse unnoticed, often until it harms the people it serves. |
| Evidence examples | the monitoring plan; a link to the dashboard or check script; the C-21 notebook summary used to set thresholds | — | the monitoring plan; a link to the dashboard or check script; the summary from the monitoring and drift detection notebook (C-21), used to set thresholds |
| Reason prompt | Say what is checked, how often, the thresholds, and who acts, by role. This text is printed in the model card under "Monitoring requirements and retraining triggers". If the system is not deployed yet, choose "not yet"; choose "not applicable" only if it will never be used outside the study. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, on a set schedule**: Say what is checked, how often, the thresholds, who acts, by role, and where the plan is kept; this prints in the model card. | **Yes, we check on a set schedule**: Say what is checked, how often, the thresholds and who acts, by role. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some checks in place**: Say which checks, thresholds and roles are set so far and which are still open; this prints in the model card. | **Partly, some of it in place**: Say which checks are set so far, with their thresholds and who acts, by role, and what is still missing. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: If the system is not in use yet, say so, then what you plan to check and when; this prints in the model card. | **Not yet checked in use**: Say what you will check, the thresholds and who will act, by role, and when the checks start. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **It will never be used outside the study**: Say why the system will never be used outside the study; this prints in the model card and mitigation plan. | **No monitoring in use applies**: Explain why your system will never be used outside the study. If it is not in use yet, choose Not yet instead. |

### Q-PO-02

Never longer: 108 words, 5.1.0 119 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you defined triggers and procedures for model retraining? | Have you written down when and how your model is retrained? | Have you set triggers for retraining your model, and written down the steps? |
| Good practice | The team wrote down what triggers retraining, such as a monitored measure crossing a threshold the team set, a change in the population served or a set date. It also wrote down the steps to retrain and check the new model, and who decides, by role. | — | Your team writes down what triggers retraining, such as a monitored measure crossing a threshold it set, a change in the people your system serves or a set date. It also writes down the steps to retrain and check the new model, and who decides, by role. |
| Why asked | Without agreed triggers and written steps, a model keeps running after it stops working well, or is retrained and put in use without checks. | — | (unchanged) |
| Evidence examples | the retraining procedure; the monitoring plan with its thresholds; the record of a past retraining | — | (unchanged) |
| Reason prompt | Name the triggers and the thresholds you set, then the steps and who decides, by role. This text is printed in the model card under "Monitoring requirements and retraining triggers". If the system is not deployed yet, choose "not yet". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we wrote it down**: Name the triggers and your thresholds, the steps, who decides, by role, and where it is recorded; this prints in the model card. | **Yes, we set triggers and steps**: Name the triggers and the thresholds you set, then the steps and who decides, by role. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some of it is written**: Name the triggers, steps and roles set so far and what is still open; this prints in the model card. | **Partly, some of it in place**: Name the triggers and steps set so far, who decides, by role, and what is still to set. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will set the triggers and steps, and whether the system is in use yet; this prints in the model card. | **Not yet set**: Name the triggers you expect to use, and when you will write down the steps. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No retraining procedure ever applies**: Say why no retraining procedure will ever apply to this project; this prints in the model card and mitigation plan. | **No retraining of the model applies**: Explain why your model will never be retrained. If your system is not in use yet, choose Not yet instead. |

### Q-PO-03

Never longer: 112 words, 5.1.0 112 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Can a person review and overrule the system's outputs before they are acted on? | Can a person review and override your system's outputs before they are acted on? | Can a person review and overrule your system's outputs before they are acted on? |
| Good practice | People who use the system can review each output before it is acted on, or a sample of outputs in proportion to the risk, and can override it. How to override, who may do it, by role, and how overrides are recorded are written down and in use. | — | People who use your system can review each output before anyone acts on it, or a sample in proportion to the risk, and can override it. Your team writes down how to override, who may do it, by role, and how overrides are recorded, and follows these steps. |
| Why asked | A person who can check and override the system catches errors before they harm someone, but only if the way to override is clear and people use it. | — | A person who can check and override your system catches errors before they harm someone, but only if the way to override is clear and people use it. |
| Evidence examples | the workflow showing the review step; a log or summary of overrides; the user guide section on overriding | — | (unchanged) |
| Reason prompt | Describe who reviews outputs, by role, when, and how they override them. Say how overrides are recorded and how often they happen. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, a person can override**: Say who reviews outputs, by role, when, how they override, how often overrides happen and where they are recorded. | **Yes, we can review and overrule outputs**: Say who reviews outputs, by role, when, and how they override them. Say how overrides are recorded and how often they happen. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which outputs a person can review and override so far, and which not. | **Partly, some of it in place**: Say who reviews outputs so far, by role, how they override them, and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to add review by a person, or what is blocking it. | **Not yet able to overrule**: Say who will review outputs, by role, and when the way to override will be in place. |
| Not applicable: label, prompt | (shared word) | **No review by a person applies**: Say why no review by a person applies to this project; this prints in the mitigation plan. | **No review of outputs applies**: Explain why no one acts on your system's outputs. |

### Q-PO-04

Never longer: 98 words, 5.1.0 100 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you defined clear roles and responsibilities for AI system outcomes (accountability matrix)? | Have you agreed who is responsible for each part of your system's outcomes (accountability matrix)? | Have you written down who is responsible for each part of your system's outcomes? |
| Good practice | The team wrote down who is responsible, by role and organisation, for each part of the system's outcomes. The parts include deciding to deploy it, monitoring it, responding to harm, fixing errors and deciding to stop it. The people in those roles have agreed. | — | Your team writes down who is responsible, by role and organisation, for each part of your system's outcomes, including deciding to deploy it, monitoring it, responding to harm, fixing errors and deciding to stop it. The people in those roles have agreed. |
| Why asked | When several organisations share a system, harms can go unaddressed because each thinks another is responsible, and named roles make clear who acts. | — | When several organisations share a system, harms can go unaddressed because each thinks another is responsible. Named roles make clear who acts. |
| Evidence examples | a governance and accountability matrix (C-26); a memorandum of understanding naming the roles; minutes of the meeting where the roles were agreed | — | (unchanged) |
| Reason prompt | List the responsibilities and who holds each, by role and organisation, never by name. Say how the roles were agreed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, roles are agreed**: List each responsibility's holder, by role and organisation, never by name, and how they agreed; link the matrix. | **Yes, we wrote down who is responsible**: List the responsibilities and who holds each, by role and organisation, never by name. Say how the roles were agreed. |
| Partly: label, prompt | (shared word) | **Partly, some roles agreed**: List the responsibilities agreed so far, by role and organisation, never by name, and those still open. | **Partly, some of it in place**: List the responsibilities assigned so far, by role and organisation, never by name, and those still open. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will agree the roles, and with which organisations. | **Not yet written down**: Say who will agree the roles, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No accountability matrix applies**: Say why no accountability matrix applies to this project; this prints in the mitigation plan. | **No record of responsibilities applies**: Explain why your system will never be used in a way that needs named roles. |

### Q-PO-05

Never longer: 125 words, 5.1.0 126 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you created an incident response plan for when the AI system produces harmful outputs? | Have you written an incident response plan for when your system causes or may cause harm? | Do you have a written plan for when your system causes or may cause harm? |
| Good practice | The team has a written plan for when the system causes or may cause harm. It says how a problem is reported, who is alerted, by role, and how the system is paused or limited. It also says how the people affected are told and helped, and how the cause is found and fixed. | — | Your team has a written plan for when your system causes or may cause harm. It says how a problem is reported, who is alerted, by role, and how the system is paused or limited. It also says how the people affected are told and helped, and how the cause is found and fixed. |
| Why asked | Harm from a system in use needs a fast response, which planning in the moment cannot give, and a written plan shows the people affected that problems are taken seriously. | — | Harm from a system in use needs a fast response that planning in the moment cannot give, and a written plan shows the people affected that you take problems seriously. |
| Evidence examples | the incident response plan; the record of an exercise or a real incident; the contact route shown to users | — | (unchanged) |
| Reason prompt | Describe how a harmful output is reported and what happens next, naming roles, not people. Say whether the plan has been tried in an exercise or used. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we wrote one**: Say how harm is reported and what happens next, naming roles, not people, whether the plan was tried in an exercise or used, and where it is kept. | **Yes, we have a written plan**: Describe how harm is reported and what happens next, naming roles, not people. Say whether you have used the plan or tried it in an exercise. |
| Partly: label, prompt | (shared word) | **Partly, some of the plan**: Say which parts of the plan exist, naming roles, not people, and which are missing. | **Partly, some of it in place**: Describe the parts of the plan written so far, naming roles, not people, and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will write the plan, or what is blocking it. | **Not yet written**: Say who will write the plan, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No incident plan applies**: Say why no incident plan applies to this project; this prints in the mitigation plan. | **No plan for responding to harm applies**: Explain why your system will never be used where it could affect people. |

### Q-PO-06

Never longer: 99 words, 5.1.0 99 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you provided training or educational resources for end-users of the AI system? | Have you given your system's users training or guidance? | Have you trained the people who use your system, or given them guidance? |
| Good practice | The people who use the system's outputs were given training or guidance, in a language and form that suits them. It covered what the outputs mean, how far to trust them, when not to rely on them and how to report a problem. | — | Your team trains or guides the people who use your system's outputs, in a language and form that suits them. It covers what the outputs mean, how far to trust them, when not to rely on them and how to report a problem. |
| Why asked | Users who do not understand a system either trust it too much or ignore it, and short, practical training is often the cheapest safeguard. | — | (unchanged) |
| Evidence examples | the training materials or user guide; a record of the training sessions, by role and number; feedback from trained users | — | (unchanged) |
| Reason prompt | Say who was trained, by role, how, and in which languages. Say how you checked that the training worked. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, training or guidance given**: Name who was trained, by role, how, in which languages and how you checked it worked; link the materials. | **Yes, we trained the users**: Say who was trained, by role, how, and in which languages. Say how you checked that the training worked. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Name who has been trained so far, by role, and who or what is still to cover. | **Partly, some of it in place**: Say who has been trained so far, by role, how, and who still needs training. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say who you plan to train, by role, how and when. | **Not yet trained**: Say who you will train, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No user training or guidance applies**: Say why no user training or guidance applies to this project; this prints in the mitigation plan. | **No training of users applies**: Explain why only your own team uses the system's outputs. |

### Q-PO-07

Never longer: 126 words, 5.1.0 128 (not longer). Practice same as: 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Can end-users understand the AI system's outputs, confidence levels, and limitations? | Can your users understand each output, how confident it is and its limits? | Can users understand your system's outputs, how confident they are and their limits? |
| Good practice | The system shows users each output with how confident it is and the main limits that apply, in words they understand, and the team checked that users read them correctly. In proportion to the risk, where an output is about a person, the user can see the main reasons for it. Telling stakeholders the limits in general is a separate question. | — | Your system shows users each output with how confident it is and its main limits, in words they understand, and your team checks that users read them correctly. In proportion to the risk, an output about a person shows the user the main reasons for it. Telling stakeholders the limits in general is a separate question (Q-PO-15). |
| Why asked | An output that users misread is as harmful as a wrong one, and seeing the confidence and the reasons lets a user decide when to question the system. | — | (unchanged) |
| Evidence examples | screenshots of the output screen; results of testing with users; the user guide section on reading outputs | — | (unchanged) |
| Reason prompt | Describe what users see with each output, and how you checked that they read it correctly. Say whether outputs about a person show the main reasons for them. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they can**: Say what users see with each output, how you checked they read it correctly, whether outputs about a person show the main reasons, and where this is recorded. | **Yes, we made outputs clear to users**: Describe what users see with each output, and how you checked that they read it correctly. Say whether outputs about a person show the main reasons for them. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say what users see so far and what is missing: confidence, limits, main reasons or a check with users. | **Partly, some of it in place**: Describe what users see with each output so far, and what is still missing or unchecked. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say what you plan to show users and when you will check they read it correctly. | **Not yet clear to users**: Say what users will see with each output, and when you will check that they read it correctly. |
| Not applicable: label, prompt | (shared word) | **No display of outputs applies**: Say why no display of outputs applies to this project; this prints in the mitigation plan. | **No output shown to users applies**: Explain why no user sees your system's outputs. |

### Q-PO-16

Never longer: 98 words, 5.1.0 98 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you introduced the system in stages, for example at one site first, before using it everywhere? | Have you introduced your system in stages, such as one site first, before using it everywhere? | Have you introduced your system in stages, for example at one site first, before using it everywhere? |
| Good practice | The team introduced the system in stages, for example at one site or with one group first, and compared outcomes with the existing practice before expanding. It wrote down the measures and the result needed to go further. | — | Your team introduces the system in stages, for example at one site or with one group first, and compares outcomes with the existing practice before expanding. It writes down the measures and the result needed to go further. |
| Why asked | Problems that testing missed show up in real use, and starting small limits who is affected while they are found. | — | (unchanged) |
| Evidence examples | the rollout plan; results from the first site; the decision note to expand or to stop | — | (unchanged) |
| Reason prompt | Describe the stages, the sites by type and what you compared. Say what result you set for expanding and whether it was reached. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, in stages**: Give the stages, sites by type, comparison and result set for expanding, whether it was reached and where it is recorded. | **Yes, we introduced it in stages**: Describe the stages, the sites by type and what you compared. Say what result you set for expanding and whether it was reached. |
| Partly: label, prompt | (shared word) | **Partly, some steps taken**: Say which stages are done and what is compared so far, then what is still open. | **Partly, some of it in place**: Describe the stages so far, the sites by type and what you compared, and what is still to come. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how you plan to stage the start and when. | **Not yet introduced in stages**: Describe the stages you plan, and the result you will need before expanding. |
| Not applicable: label, prompt | (shared word) | **No staged start applies**: Say why no staged start applies to this project; this prints in the mitigation plan. | **No introduction in stages applies**: Explain why your system will only ever be used in one place. |

### Q-PO-17

Never longer: 110 words, 5.1.0 112 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Once the system is in use, do you check results for each group as well as overall accuracy? | Once your system is in use, do you check each group's results, not only overall accuracy? | Once your system is in use, do you check results for each group as well as overall accuracy? |
| Good practice | Once the system is in use, a person in a set role checks on a schedule whether results for each group that matters stay within the team's thresholds. The groups, the measures, the checks and who acts when a threshold is crossed are written down. | — | Once your system is in use, a person in a set role checks on a schedule whether results for each group that matters stay within your team's thresholds. Your team writes down the groups, the measures, the checks and who acts when a threshold is crossed. |
| Why asked | Fairness can get worse in use even when overall accuracy holds, because the people served change, and only results per group show it. | — | (unchanged) |
| Evidence examples | the monitoring plan with its group measures; a link to the monitoring dashboard; a monitoring report by group | — | (unchanged) |
| Reason prompt | Say which groups and measures are checked, how often, the thresholds and who acts, by role. If the system is not deployed yet, choose "not yet". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, for each group**: Give the groups, measures, thresholds and schedule, who acts, by role, and where it is recorded. | **Yes, we check results by group**: Say which groups and measures are checked, how often, the thresholds and who acts, by role. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which groups and measures are checked so far and which are still open. | **Partly, some of it in place**: Say which groups and measures are checked so far, with their thresholds, and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which groups you plan to check and when. | **Not yet checked by group**: Say which groups and measures you will check, and when the checks start. |
| Not applicable: label, prompt | (shared word) | **No monitoring by group ever applies**: Say why no monitoring by group will ever apply here; this prints in the mitigation plan. | **No check of results by group applies**: Explain why no group of people could fare differently under your system. If it is not in use yet, choose Not yet instead. |

### Q-PO-18

Never longer: 102 words, 5.1.0 104 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you defined performance thresholds below which the system should be automatically disabled or flagged? | Have you set thresholds at which your system is flagged or stopped? | Have you set thresholds at which your system is flagged for review or stopped? |
| Good practice | The team set its own thresholds at which the system is flagged for review or stopped. It wrote down how that happens, automatically or by a person in a set role, and how decisions are made while the system is stopped. | — | Your team sets its own thresholds at which your system is flagged for review or stopped. It writes down how that happens, automatically or by a person in a set role, and how decisions are made while the system is stopped. |
| Why asked | A system that keeps running after it has degraded can harm many people before anyone acts, and a set threshold makes the decision quick and clear. | — | A system that keeps running after it has degraded can harm many people before anyone acts. A set threshold makes the decision quick and clear. |
| Evidence examples | the monitoring plan with the stop thresholds; the fallback procedure; the alert settings, described or linked | — | (unchanged) |
| Reason prompt | Give the thresholds you set and what happens when each is crossed. Say how decisions are made while the system is stopped. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, thresholds are set**: Give each threshold, what happens when crossed, how decisions are made while stopped, and where it is recorded. | **Yes, we set the thresholds**: Give the thresholds you set and what happens when each is crossed. Say how decisions are made while the system is stopped. |
| Partly: label, prompt | (shared word) | **Partly, some thresholds set**: Give the thresholds set so far and what is still open, such as decisions while stopped. | **Partly, some of it in place**: Give the thresholds set so far and what happens when each is crossed, and what is still to set. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will set the thresholds, or what is blocking it. | **Not yet set**: Say which measures you will set thresholds on, and when. |
| Not applicable: label, prompt | (shared word) | **No flag or stop threshold applies**: Say why no flag or stop threshold applies to this project; this prints in the mitigation plan. | **No threshold for stopping applies**: Explain why your system will never run where a drop in performance could affect people. |

### Q-PO-08

Never longer: 102 words, 5.1.0 102 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you established feedback channels for affected communities and end-users? | Can users and the people affected report problems or concerns to your team? | Can users and the people affected report problems to you? |
| Good practice | Users and the people affected have a way to report problems or concerns that suits them, such as a phone line, SMS or a community meeting. The reports reach a person in a set role, and the team records what it did about them. | — | Users and the people affected have a way to report problems or concerns that suits them, such as a phone line, SMS or a community meeting. A person in a set role receives the reports, and your team records what it did about them. |
| Why asked | People affected by a system often see its problems first, and a channel they can use, with visible action on what they say, keeps the system honest. | — | People affected by a system often see its problems first, and a channel they can use, with visible action on what they say, keeps the system accountable. |
| Evidence examples | a description of the feedback channels; a summary of the reports received and the actions taken; the notice telling people how to give feedback | — | (unchanged) |
| Reason prompt | Describe the channels, who receives reports, by role, and how many have come in. Do not upload reports that identify people. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they can**: Name the channels, the role receiving reports, the number received and where actions are logged; upload nothing that identifies people. | **Yes, we set up a way to report**: Describe the channels, who receives reports, by role, and how many have come in. Do not upload reports that identify people. |
| Partly: label, prompt | (shared word) | **Partly, some channels in place**: Name the channels open so far, who receives reports, by role, and what is missing; upload nothing that identifies people. | **Partly, some of it in place**: Describe the channels in place so far and who receives reports, by role. Do not upload reports that identify people. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which channels you plan and when. | **Not yet set up**: Say which channels you will set up, who will receive reports, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No feedback channel applies**: Say why no feedback channel applies to this project; this prints in the mitigation plan. | **No channel for feedback applies**: Explain why no one outside your team uses or is affected by your system. |

### Q-PO-09

Never longer: 108 words, 5.1.0 112 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Is there a mechanism for individuals affected by AI decisions to contest or appeal those decisions? | Can people affected by a decision your system supports ask for a review? | Can people challenge a decision made with your system's help? |
| Good practice | People affected by a decision the system supports are told they can ask for a review, and have a simple way to do so. A person in a set role reviews the case, and the team records the requests and their outcomes. | — | When your system supports a decision, the people it affects are told they can ask for a review, and have a simple way to do so. A person in a set role reviews the case, and your team records the requests and their outcomes. |
| Why asked | A person who cannot challenge a decision about them has no remedy for an error, and review by a person catches what the system got wrong. | — | (unchanged) |
| Evidence examples | the review procedure; the notice to the people affected; a summary of requests and outcomes | — | (unchanged) |
| Reason prompt | Describe how people learn they can ask for a review, how they ask and who reviews, by role. Give the number of requests and outcomes, never personal details. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they can**: Say how people learn of and make requests, who reviews, by role, and where requests are logged; give counts and outcomes, never personal details. | **Yes, we offer a review on request**: Describe how people learn they can ask for a review, how they ask and who reviews, by role. Give the number of requests and outcomes, never personal details. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which parts are in place, such as the notice, the way to ask or the reviewer, and which are not; never personal details. | **Partly, some of it in place**: Describe the parts in place so far, who reviews, by role, and what is still missing. Give numbers, never personal details. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to let people ask for a review. | **Not yet offered**: Say how people will be able to ask for a review, who will review, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No review of decisions applies**: Say why no review of decisions applies to this project; this prints in the mitigation plan. | **No review of decisions applies**: Explain why your system supports no decision about a person. |

### Q-PO-10

Never longer: 109 words, 5.1.0 113 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you created complete documentation for the deployed system (codebook, deployment specs)? | Have you fully documented your deployed system (codebook, deployment specs)? | Have you written documentation that someone else could run your system from? |
| Good practice | The team wrote documentation for the deployed system that someone else could run it from. It covers what the system does, its parts and data flows, and how to install and update it. It also names the infrastructure it needs, for example power, connectivity and devices, its other dependencies and its known limits. | — | Your team writes documentation that someone else could run your system from. It covers what the system does, its parts and data flows, and how to install and update it. It also names the infrastructure it needs, for example power, connectivity and devices, its other dependencies and its known limits. |
| Why asked | When the person who built a system leaves, the documentation keeps it running safely, and systems in low-resource settings often stop because a dependency was never written down. | — | When the person who built a system leaves, the documentation keeps it running safely. Systems in low-resource settings often stop because a dependency was never written down. |
| Evidence examples | the codebook and deployment document (C-28); a link to the documentation in the repository | — | (unchanged) |
| Reason prompt | Say what the documentation covers and where it is kept. Say whether someone outside the build team has used it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, fully documented**: Say what it covers, where it is kept and whether anyone outside the build team has used it. | **Yes, we wrote the documentation**: Say what the documentation covers and where it is kept. Say whether someone outside the build team has used it. |
| Partly: label, prompt | (shared word) | **Partly, some of it documented**: Say which parts are documented so far and which are missing. | **Partly, some of it in place**: Say what the documentation covers so far, where it is kept and what is still to write. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will write the documentation, or what is blocking it. | **Not yet written**: Say who will write the documentation, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No system documentation applies**: Say why no system documentation applies to this project; this prints in the mitigation plan. | **No documentation of the system applies**: Explain why your system will not be run by anyone outside the build team. |

### Q-PO-11

Never longer: 115 words, 5.1.0 119 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Which of the following governance measures are in place? | Which of these governance measures do you have in place? | (unchanged) |
| Good practice | The team has the governance measures its setting needs, usually data governance, an ethics review process, logging, version control and access control, and wrote down how each works. A tick on national data protection laws means the team identified the law and holds what it requires. Outside reviews and a community board fit higher-risk systems. | — | Your team has the governance measures its setting needs, usually data governance, an ethics review process, logging, version control and access control, and writes down how each works. A tick on national data protection laws means your team identified the law and holds what it requires. Outside reviews and a community board fit higher-risk systems. |
| Why asked | Governance measures keep a system's use responsible after the build team moves on, and which ones fit depends on the risk and the setting. | — | (unchanged) |
| Evidence examples | the terms of reference of the governance or ethics body; the access control policy; approval letters or registrations, with their references | — | (unchanged) |
| Reason prompt | Tick the measures in place and say how each works, naming bodies and roles, not people. For each unticked measure, say whether it does not fit or is still to do. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Every measure our setting needs**: Say how each ticked measure works, naming bodies and roles, not people, why each unticked one does not fit, and where it is recorded. | **Yes, we have the measures that fit**: Tick the measures in place and say how each works, naming bodies and roles, not people. Explain each unticked measure as not fitting or still to do. |
| Partly: label, prompt | (shared word) | **Some of the measures our setting needs**: Say how each ticked measure works, naming bodies and roles, not people; for each unticked one, whether it does not fit or is still to do. | **Partly, some of it in place**: Tick the measures in place so far and say how each works, naming roles, not people, and which are still to do. |
| Not yet: label, prompt | (shared word) | **None yet**: Say which measures you plan and when. | **Not yet in place**: Name the measures your setting needs, and when you will put them in place. |
| Not applicable: label, prompt | (shared word) | **No governance measure applies**: Say why no governance measure applies to this project; this prints in the mitigation plan. | **No governance measure applies**: Explain why your system will never be used beyond the study. |

### Q-PO-12

Never longer: 93 words, 5.1.0 93 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed the AI system's performance across the deployment context's diversity (geographic, linguistic, cultural)? | Have you checked your system's results for each place, language, culture and kind of user? | Have you compared your system's results across places, languages and kinds of user? |
| Good practice | The team checked results separately for the places, languages and kinds of user where the system is used, for example districts, dialects, devices or literacy. It wrote down where the system works less well and what it did. | — | Your team checks results separately for the places, languages and kinds of user where your system is used, for example districts, dialects, devices or literacy. It writes down where the system works less well and what it does about it. |
| Why asked | A system tested in one place or language often works worse in another, and users there carry the cost unless someone checks. | — | (unchanged) |
| Evidence examples | results by setting; notes from field testing at different sites; results of testing with users in each language | — | (unchanged) |
| Reason prompt | Name the settings you compared and what you found. Say what you changed, or stated as a limit. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, for each setting**: Name the settings compared, what you found, what you changed or stated as a limit, and where it is recorded. | **Yes, we compared the settings**: Name the settings you compared and what you found. Say what you changed, or stated as a limit. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Name the settings compared so far and what you found, then those still to compare. | **Partly, some of it in place**: Name the settings compared so far, what you found and which are still to compare. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which settings you plan to compare and when, or what is blocking it. | **Not yet compared**: Name the settings you will compare, and when. |
| Not applicable: label, prompt | (shared word) | **No check by setting applies**: Say why no check by setting applies to this project; this prints in the mitigation plan. | **No comparison of settings applies**: Explain why your system is used in only one setting. |

### Q-PO-13

Never longer: 127 words, 5.1.0 129 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you planned when and how the AI system will be retired or replaced? | same as 5.2.1 | Have you planned when and how your system will be retired or replaced? |
| Good practice | The team wrote down when the system should be retired or replaced, for example when the need ends, a better method exists or upkeep costs too much. It also wrote down how: who decides, how users and data are handled, and what replaces it. The plan counts the computing and energy the system uses while running, estimated from hardware hours and power draw. | — | Your team writes down when your system should be retired or replaced, for example when the need ends, a better method exists or upkeep costs too much. It also writes down how: who decides, how users and data are handled, and what replaces it. The plan counts the computing and energy the system uses while running, estimated from hardware hours and power draw. |
| Why asked | Systems left running after their purpose ends keep using money and power, and drift without oversight, so planning the end at the start means someone decides when to stop. | — | Systems left running after their purpose ends keep using money and energy and drift without oversight. Planning the end at the start means someone decides when to stop. |
| Evidence examples | the retirement section of the deployment plan; the running cost estimate, with energy | — | (unchanged) |
| Reason prompt | Say what would trigger retirement and who decides, by role. Give your estimate of the computing and energy the system uses while running. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we planned it**: Say what would trigger retirement, who decides, by role, your estimate of computing and energy while running, and where the plan is kept. | **Yes, we planned its retirement**: Say what would trigger retirement and who decides, by role. Give your estimate of the computing and energy your system uses while running. |
| Partly: label, prompt | (shared word) | **Partly, some of the plan**: Say which parts of the plan exist, such as the triggers or the energy estimate, and which are missing. | **Partly, some of it in place**: Say which parts of the plan are set so far, and give any estimate of the computing and energy your system uses. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will plan the end of the system, or what is blocking it. | **Not yet planned**: Say who will plan the retirement, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No retirement plan applies**: Say why no retirement plan applies to this project; this prints in the mitigation plan. | **No plan for retirement applies**: Explain why your system will not run beyond the study. |

### Q-PO-14

Never longer: 109 words, 5.1.0 115 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Does the system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer? | Does your system handle unusual inputs safely, such as by flagging them for a person rather than giving a confident answer? | Does your system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer? |
| Good practice | The system detects inputs unlike those it was built on, for example by checking value ranges or the model's confidence. It then handles them safely: it flags them, asks a person to decide or falls back to the earlier practice. The team tested this and wrote down how it works. | — | Your system detects inputs unlike those it was built on, for example by checking value ranges or the model's confidence. It then handles them safely: it flags them, asks a person to decide or falls back to the earlier practice. Your team tests this and writes down how it works. |
| Why asked | Every system meets inputs it was not built for, and a safe one flags them for a person to decide instead of giving a confident wrong answer. | — | Every system meets inputs it was not built for, and a safe one flags them for a person to decide. |
| Evidence examples | the design note on handling unusual inputs; test results with unusual inputs; the fallback procedure | — | (unchanged) |
| Reason prompt | Describe how unusual inputs are detected and what the system does then. Say how you tested it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, it does**: Say how unusual inputs are detected, what the system then does, how you tested it and where this is recorded. | **Yes, we handle unusual inputs safely**: Describe how unusual inputs are detected and what your system does then. Say how you tested it. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which unusual inputs are detected and handled so far, and which are not. | **Partly, some of it in place**: Describe what is in place so far for unusual inputs, and what is still to build or test. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to detect and handle unusual inputs. | **Not yet handled**: Say how you plan to detect unusual inputs, and when. |
| Not applicable: label, prompt | (shared word) | **No unusual-input handling applies**: Say why no unusual-input handling applies to this project; this prints in the mitigation plan. | **No handling of unusual inputs applies**: Explain why your system only ever meets inputs like those it was built on. |

### Q-PO-15

Never longer: 124 words, 5.1.0 126 (not longer). Practice same as: 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you communicated the AI system's limitations and intended use to all stakeholders? | Have you told all stakeholders what your system is for and its limits? | Have you told all stakeholders your system's intended use and its limits? |
| Good practice | The team told the people who decide on, run or rely on the system what it is for, where it may not be used and its main limits. It did so in writing and in their language, and keeps a record of who was told, by role. How each output is shown to users is a separate question. | — | Your team tells the people who decide on, run or rely on your system what it is for, where it may not be used and its main limits. It does so in writing and in their language, and keeps a record of who was told, by role. How each output is shown to users is a separate question (Q-PO-07). |
| Why asked | Limits that only the build team knows protect nobody, so decision-makers and partners need them in writing before they rely on the system. | — | (unchanged) |
| Evidence examples | the briefing note to partners; the model card or its limitations section; minutes of the handover meeting | — | (unchanged) |
| Reason prompt | Say who was told, by role or organisation, what and how. This text is printed in the model card under "Deployment recommendations", so state the intended use and the main limits first. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we told them**: Give the intended use and main limits first, then who was told, by role or organisation, how, and where it is recorded; this prints in the model card. | **Yes, we shared its use and limits**: Say who was told, by role or organisation, what and how. This prints in the model card, so state the intended use and the main limits first. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Give the intended use and main limits first, then who has been told so far and who not, by role or organisation; this prints in the model card. | **Partly, some of it in place**: Say who has been told so far and who has not, by role or organisation. This prints in the model card, so state the intended use and main limits first. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Give the intended use and main limits first, then when and how you will tell people; this prints in the model card. | **Not yet shared**: Say who you will tell, by role or organisation, and when. This prints in the model card, so state the intended use and main limits first. |
| Not applicable: label, prompt | (shared word) | **No briefing on use and limits applies**: Give the intended use and main limits first, then say why no briefing on use and limits applies here; this prints in the model card and mitigation plan. | **No briefing on use and limits applies**: Explain why no one outside your team will rely on your system. |

### Q-PO-20

Never longer: 111 words, 5.1.0 114 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you involved representatives of affected communities in the design and evaluation of the AI system? | Have representatives of the affected communities helped design and evaluate your system? | Have you involved representatives of the communities affected in designing and evaluating your system? |
| Good practice | Representatives of the communities affected took part in designing and evaluating the system, for example through a community advisory group or review sessions. Their input was recorded, and the team wrote down what it changed because of it. Participants are described by role or group. | — | Representatives of the communities affected take part in designing and evaluating your system, for example through a community advisory group or review sessions. Your team records their input and writes down what it changed because of it. Participants are described by role or group. |
| Why asked | Communities know what will work and what will harm them in ways a project team cannot, and their review is an outside check on the team's blind spots. | — | Communities know what will work and what will harm them in ways a project team cannot, and their review is an outside check on your team's blind spots. |
| Evidence examples | notes from community review sessions; the terms of reference of a community advisory group; a note of the changes made after their input | — | (unchanged) |
| Reason prompt | Describe who took part, by group or role, how and when. Say what you changed because of their input. Do not upload lists of participants. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they helped**: Say who took part, by group or role, how and when, and what you changed; link the notes, never a participant list. | **Yes, we involved the communities**: Describe who took part, by group or role, how and when, and what you changed because of their input. Do not upload lists of participants. |
| Partly: label, prompt | (shared word) | **Partly, in some of the work**: Say who has taken part so far, by group or role, and where not yet; upload no participant list. | **Partly, some of it in place**: Describe who has taken part so far, by group or role, and who you still need to involve. Do not upload lists of participants. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which communities you plan to involve, how and when. | **Not yet involved**: Say which communities you will involve, how and when. |
| Not applicable: label, prompt | (shared word) | **No community input applies**: Say why no community input applies to this project; this prints in the mitigation plan. | **No involvement of communities applies**: Explain why your system affects no community outside your team. |

### Q-PO-21

Never longer: 99 words, 5.1.0 100 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed the AI system's impact on existing workflows and professional practices? | Have you checked how your system changes existing workflows and professional practice? | Have you checked how your system changes the work of its users? |
| Good practice | The team looked at how the system changes the work of the people who use it, such as extra steps, time and responsibilities, and tried it in the real workflow. It wrote down the problems found and what it changed. | — | Your team looks at how your system changes the work of the people who use it, such as extra steps, time and responsibilities, and tries it in the real workflow. It writes down the problems found and what it changed. |
| Why asked | A system that adds work or confusion gets used badly or not at all, and staff may start to rely on it in ways nobody planned. | — | (unchanged) |
| Evidence examples | notes from a trial in the workflow; feedback from users, by role; the updated workflow description | — | (unchanged) |
| Reason prompt | Describe the changes to the workflow you found and how you found them, naming staff by role. Say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Say what workflow changes you found and how, naming staff by role, what you changed and where it is recorded. | **Yes, we checked the effect on work**: Describe the changes to the workflow you found and how you found them, naming staff by role. Say what you changed. |
| Partly: label, prompt | (shared word) | **Partly, for some of the work**: Say which parts of the workflow you have looked at so far and what is still open. | **Partly, some of it in place**: Describe the changes found so far, naming staff by role, and what is still to check. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will try the system in the real workflow, or what is blocking it. | **Not yet checked**: Say how and when you will try your system in the real workflow. |
| Not applicable: label, prompt | (shared word) | **No workflow check applies**: Say why no workflow check applies to this project; this prints in the mitigation plan. | **No check of the workflow applies**: Explain why your system changes no one's work. |

### Q-PO-22

Never longer: 130 words, 5.1.0 138 (not longer). Practice same as: 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you ensured compliance with applicable data protection regulations and ethical guidelines? | Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require? | Have you identified the data protection and ethics rules that apply, and obtained the approvals they require? |
| Good practice | The team identified which data-protection, research-ethics and sector rules apply where the system is built and where it is used. Examples are the national data protection law and the national research ethics guidelines of each country where the system is built and used. It obtained the approvals and registrations they require, and keeps a record of each with its reference and date. | — | Your team identifies which data protection, research ethics and sector rules apply where your system is built and where it is used, for example the national data protection law and research ethics guidelines of each country involved. It obtains the approvals and registrations they require, and keeps a record of each with its reference and date. |
| Why asked | Approvals are easy to lose track of when research moves into use, and a missing one can stop a deployment and expose the people whose data is used. | — | (unchanged) |
| Evidence examples | approval letters; registration documents; a data protection impact assessment; a note from the institution's data protection officer | — | (unchanged) |
| Reason prompt | List each rule you identified and the approval or registration you hold for it: body, reference and date. Say which you are still waiting for. The platform records your statement and makes no judgement of it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, identified and obtained**: List each rule and its approval or registration: body, reference and date; attach the letters. The platform records your statement and makes no judgement of it. | **Yes, we hold the approvals needed**: List each rule you identified and the approval or registration you hold for it: body, reference and date. The platform records your statement and makes no judgement of it. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: List each rule, the approvals held with body, reference and date, and those you still wait for. The platform makes no judgement of your statement. | **Partly, some of it in place**: List the approvals you hold, with body, reference and date, and those you are still waiting for. The platform records your statement and makes no judgement of it. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will identify the rules that apply, or what is blocking it. | **Not yet obtained**: List the rules you have identified so far, and when you will apply for each approval. |
| Not applicable: label, prompt | (shared word) | **No such rule applies**: Say why no data protection, research ethics or sector rule applies here; this prints in the mitigation plan. The platform makes no judgement of your statement. | **No data or ethics rule applies**: Explain why no data protection, research ethics or sector rule applies to your system. |

### Q-PO-23

Never longer: 94 words, 5.1.0 95 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you established regular review cycles to reassess the AI system's appropriateness and performance? | Do you regularly review your system's performance and whether it should still be used? | Do you regularly review whether your system works well and is still needed? |
| Good practice | The team holds reviews on a set schedule, in proportion to the risk, that look at performance, results by group, user feedback and whether the system is still needed. The decisions are recorded and acted on. | — | Your team reviews your system on a set schedule, in proportion to the risk, looking at performance, results by group, user feedback and whether it is still needed. It records the decisions and acts on them. |
| Why asked | Monitoring watches the numbers, but only a review on a set date asks whether the system should still be used as it is. | — | (unchanged) |
| Evidence examples | the review schedule; minutes of the last review; the decision record of a review | — | (unchanged) |
| Reason prompt | Say how often reviews are held, who takes part, by role, and the date of the last one. Say what it decided. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, on a set schedule**: Give how often you review, who takes part, by role, and the last review's date and decision; link its minutes. | **Yes, we review it on a schedule**: Say how often reviews are held, who takes part, by role, and the date of the last one. Say what it decided. |
| Partly: label, prompt | (shared word) | **Partly, some reviews held**: Say what your reviews cover so far, how often they happen, and what is missing. | **Partly, some of it in place**: Say which reviews are set so far, who takes part, by role, and what is still to set. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when the first review will be and who will take part, by role. | **Not yet reviewed**: Say how often you will review your system, and when the first review is. |
| Not applicable: label, prompt | (shared word) | **No regular review applies**: Say why no regular review applies to this project; this prints in the mitigation plan. | **No regular review applies**: Explain why your system will not stay in use long enough to review. |

### Q-PO-24

Never longer: 92 words, 5.1.0 92 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you considered the AI system's impact on equity of access to services? | Have you checked whether people with less access can reach and use your system? | Have you checked who might be unable to reach or use your system? |
| Good practice | The team checked whether people with less access can reach and use the system, such as those with older phones, poor connectivity, low literacy or another language. It wrote down any gap in access and what it did about it. | — | Your team checks whether people with less access can reach and use your system, such as those with older phones, poor connectivity, low literacy or another language. It writes down any gap in access and what it does about it. |
| Why asked | A service delivered through an AI system can leave out the people who most need it, and checking access shows who is left behind. | — | (unchanged) |
| Evidence examples | results of testing on basic phones or offline; notes from users with limited access; a note on the changes made | — | (unchanged) |
| Reason prompt | Name the groups whose access you checked and what you found. Say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked access**: Name the groups checked, what you found and changed, and where it is recorded. | **Yes, we checked access**: Name the groups whose access you checked and what you found. Say what you changed. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Name the groups checked so far, what you found, and those still to check. | **Partly, some of it in place**: Name the groups checked so far and what you found, and those still to check. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which groups you plan to check and when, or what is blocking it. | **Not yet checked**: Name the groups whose access you will check, and when. |
| Not applicable: label, prompt | (shared word) | **No access check applies**: Say why no access check applies here; this prints in the mitigation plan. | **No check of access applies**: Explain why your system serves no one outside your team. |

## The question-set table

Rendered by `npx tsx scripts/content/render-tables.ts question-set docs/content/question-set-5.2.1/proposal.json <out> --version 5.2.1`: 28 questions in v0.5.0, 23 proposed (keep 1, reword 22, merge 5, cut 0, replace 0); each kept or reworded question's "Practice same as" is 5.0.0, 5.1.0, 5.2.0, except Q-PO-07, Q-PO-15 and Q-PO-22 (5.1.0, 5.2.0). Batch hash of `question-set:post-processing` for this draft: `59f29ce9bfa9ccddf228e8bfd8d52f777a6e56d3d7a8adfee28ea5b866153229` (it changes when a stem or a "Practice same as" value changes). The pre-processing (`c72d8b7b…`) and in-processing (`29ee4b81…`) batch hashes are unchanged by this stage. With `--areas` the script refuses the proposal on three re-points (DC-31, MC-12, MC-15) inherited from 5.1.0's proposal, not from this draft, so the table was rendered without it.
