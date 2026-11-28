# Sitting: content 5.2.1, post-processing (draft of 27 Nov 2026, decided 28 Nov 2026)

Each question's table shows 5.1.0, your approved 5.2.0 and the new 5.2.1 side by side, for stems, labels and prompts; 5.2.1 stays the default and you can take the 5.2.0 text on any row.

## Owner's decisions (sitting of 28 Nov 2026)

Answers given 28 Nov 2026, verbatim as the labels were chosen, item by item, with what each changed. "Confirm" and "Keep" answers leave the 5.2.1 text as it is.

1 and 2. Print notes, Partly label: "Confirm both, as before (Recommended)". No change.
3 part 1. Q-PO-11 stem: "Your 5.2.0 stem, as before (Recommended)" ("Which of these governance measures do you have in place?"). Not applied: with that stem Q-PO-11 is 120 words against 119 in 5.1.0 (1 over), and the owner's rule is never longer. The stem stays "Which of the following governance measures are in place?" (the 5.1.0 stem). Back to the owner.
3 part 2. Stem scope changes: "Confirm all (Recommended)". No change.
4. Q-PO-09 stem: "Confirm the draft (Recommended)". No change.
5. Not yet caution placement: "Confirm as drafted (Recommended)". No change.
6 and 7. Q-PO-22 platform sentence, Q-PO-24 four examples: "Confirm both (Recommended)". No change.
8. Q-PO-14 why asked: "Confirm the draft (Recommended)". No change.
9 and 10. Q-PO-05 clause kept; Q-PO-08 "accountable", Q-PO-13 "energy": "Confirm all three (Recommended)". No change.
11. Not applicable labels (17 pairs): "Draft's, yours on Q-PO-03, 18 (Recommended)". Q-PO-03 Not applicable label is now "No review by a person applies" (was "No review of outputs applies") and Q-PO-18 "No flag or stop threshold applies" (was "No threshold for stopping applies"); the other 15 stay as drafted.
12 and 17. Not applicable prompts: "Confirm all (Recommended)". No change.
13 and 18. Q-PO-07/15 cross-codes; Q-PO-07 and Q-PO-22 stems, proposal reasons: "Confirm both (Recommended)". No change.
14 and 15 part 1. Worded-after-measure list, 19 Done prompts, Q-PO-08/13 Partly: "Confirm all (Recommended)". No change.
15 part 2. Q-PO-06 Done prompt: "The where-ask, allow 1 word (Recommended)" ("Say who was trained, by role, how, in which languages, where it is recorded and how you checked it worked."; the owner allows Q-PO-06 1 word past its 5.1.0 length, 100 of 99). Q-PO-06 Done prompt is now that text. Q-PO-06 is 100 words against 99 in 5.1.0, allowed by the owner. Superseded as to the count: with the post-sitting returns five questions are now longer than their 5.1.0 text, each by the owner's allowance (Q-PP-24, Q-IP-14, Q-PO-06, Q-PO-11, Q-PO-15). Q-PO-06's allowance is a named exception for 1 word in `__tests__/content/revision-5.2.1.test.ts` and `__tests__/content/question-words.test.ts`, citing this answer.
16. Q-PO-11 labels: "Confirm, as before (Recommended)". No change.
19. Other rows with the owner's 5.2.0 text: "No others (Recommended)". No change.

Effect on the files: 3 `edit` rows in changes.json for this stage (Q-PO-06 Done prompt; Q-PO-03 and Q-PO-18 labels), the other 145 `accept`; none pending. The post-processing batch hash was `047747cadb1febb1f05b0d9b02655e5a6b53a5e56f0bf3a789e2105ae9cf036f` because no post-processing stem changed. After the post-sitting returns (Q-PO-11 and Q-PO-15 stems; a new `edit` row for Q-PO-11) it is 5 `edit` and 144 `accept`, and the batch hash is now `22227be974ed4d09bf8434302953991a0fc995bc8d62087050f7f4e4c0ea15a9`.

### Post-sitting returns (the owner on the four never-longer refusals, 28 Nov 2026)

3. Q-PO-11 stem: "Allow your stem (+1 word) (Recommended)" (owner's 5.2.0 stem goes in; Q-PO-11 allowed 120 of 119). Applied: the stem is now "Which of these governance measures do you have in place?" This supersedes "Not applied" in decision 3 part 1 and in cross-stage item 4. Q-PO-11 is 120 words against 119 in 5.1.0, allowed by the owner.
4. Q-PO-15 stem: "Allow your stem (+5 words) (Recommended)" ("Have you told the people who decide on, run or rely on your system its intended use and limits?"; Q-PO-15 allowed 131 of 126). Applied: that is now the stem. This supersedes "Not applied" in cross-stage item 1. Q-PO-15 is 131 words against 126 in 5.1.0, allowed by the owner.
Each allowance is a named exception in `__tests__/content/revision-5.2.1.test.ts` and `__tests__/content/question-words.test.ts`, next to Q-PO-06's.
1 and 2. Q-PP-24 and Q-IP-14: not this stage; see the pre- and in-processing files.

### Cross-stage items (sitting of 28 Nov 2026)

1. Stakeholders (Q-PO-15 stem): "Match the practice (Recommended)" (stem "Have you told the people who decide on, run or rely on your system its intended use and limits?", checked against never-longer; back to the owner if longer than 5.1.0). Not applied: with that stem Q-PO-15 is 131 words against 126 in 5.1.0 (5 over). Q-PO-15 keeps its draft stem, "Have you told all stakeholders your system's intended use and its limits?". Back to the owner.
2. Measure (Q-PO-11): "Leave it (Recommended)". No change.
3. Settings (Q-IP-10/15 vs Q-PO-12): "Leave both (Recommended)". Q-PO-12 keeps its 5.2.1 text; no change.
4. Checklist stems: settled by the sittings (owner's 5.2.0 stems on Q-PP-16, Q-PP-17, Q-IP-06, Q-IP-13, Q-PO-11), the controller's note, not a label the owner chose. Q-PP-16, Q-PP-17, Q-IP-06 and Q-IP-13 are applied (pre- and in-processing files). Q-PO-11 is not: see decision 3 part 1 above.

## What this sitting decides

The wording of the 23 post-processing questions of content 5.2.1, drafted from 5.1.0's text only (ruling P6: the 5.2.0 bank was not opened while drafting). The round-1 fix took three things from your 5.2.0 decisions on purpose: Q-PO-01's Not applicable label is the one you kept (ruling P97), Q-PO-11's labels answer its "Which ...?" stem in the shape of your 5.2.0 labels (ruling P98), and the stems of Q-PO-07 and Q-PO-22 now read as your approved 5.2.0 stems, Q-PO-07's to fix a pronoun and Q-PO-22's to restore "registrations" (decision 18). The round-2 fix took more: your word "ever" in the Not applicable labels of Q-PO-02 and Q-PO-17, and Q-PO-17's whole label, "No monitoring by group ever applies" (decision 5); your phrase "review by a person" in Q-PO-03's Not applicable prompt (decision 17); and, in Q-PO-06's Done prompt, your "how you checked it worked" and the "link" form of your "link the materials" (decision 15). Each question's table also shows your approved 5.2.0 stem, labels and prompts beside the draft (ruling P103); they are shown for you to choose between. For each question: the stem, good practice, why it is asked, the evidence examples, four answer labels and four answer prompts (this stage has no gate), and `practiceSameAs`. Signing comes after the sitting and is the owner's step.

The rows are in `docs/content/question-set-5.2.1/changes.json` (149 post-processing rows: 5 `edit`, 144 `accept`, none pending, after the 148 pre-processing and 143 in-processing rows; 440 in all); the bank is `data/content/5.2.1/questionBank.json`. With this stage drafted, all three stages of 5.2.1 carry labels, prompts and `practiceSameAs`, and the content check with completeness on finds nothing.

This draft includes the fixes from the first content review (Task 8, round 1, 28 Nov 2026): your answer on Done prompts ("Ask, except printed ones (Recommended)") and the controller's rulings P97, P98 and P100. Each fix is in the tables below and in decisions 2, 3, 5, 11, 12 and 15 to 18. It also includes the fixes from the second content review (round 2, 28 Nov 2026): the Not applicable labels of Q-PO-02 and Q-PO-17 (decision 5), the Not applicable prompt of Q-PO-03 (decisions 12 and 17), and Q-PO-06's Done prompt with a complete list of the Done prompts reworded beyond the where-ask (decision 15).

## Earlier decisions (5.2.0 sitting, 25 Nov 2026) and what this draft does

These are the owner's decisions on 5.2.0, shown again for the owner to confirm or change. They are inputs to this draft, not settled for 5.2.1.

| Earlier decision (verbatim) | What this draft does |
|---|---|
| Q-PO-22 "New stem (Recommended)" | This approved your 5.2.0 stem "Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require?". The first draft worded its own from 5.1.0's good practice without sight of yours (ruling P6) and left out "and registrations"; the round-1 review found that narrower than the good practice, which requires registrations too, so the stem is now yours word for word (decision 18). 5.1.0's stem ("Have you ensured compliance with ...") is not kept: it uses a word the claim lint flags ("compliance"; allow-listed by id, AL-7). Its Not applicable label is "No data or ethics rule applies", the wording the copy review recorded as the owner's candidate when 5.2.0's "No such rule applies" could not stand alone (copy review row 1). |
| Q-PO-01's Not applicable label "Keep as drafted (Recommended)" | Carried (ruling P97): "It will never be used outside the study", the label you kept because it keeps 5.1.0's condition ("choose not applicable only if it will never be used outside the study") at full strength in the label itself. The first draft, written without sight of it (ruling P6), had "No monitoring in use applies"; both round-1 reviewers found that it reads as the Not yet state. Its prompt is now "Explain why your system will stay within the study.", and 5.1.0's "If the system is not deployed yet, choose not yet" sits in the Not yet prompt (decision 5). |
| Partly labels "\"Partly, some of it in place\" (Recommended)" | This set the Partly label of Q-PO-03, 06, 07, 12, 14, 15, 17 and 24. Carried on 22 of the 23 questions, those eight included. Q-PO-11 departs because its stem asks "Which ...?" (ruling P98; decision 2). |
| practiceSameAs "Keep D9 as is (Recommended)" | `practiceSameAs` follows D9 as stages a and b apply it: 5.0.0, 5.1.0 and 5.2.0 on 20 questions; 5.1.0 and 5.2.0 on Q-PO-07, Q-PO-15 and Q-PO-22, whose good practice changed in 5.1.0, so an answer saved under 5.0.0 still shows the "good practice changed" mark on them. Your 5.2.0 bank applies D9 the same way (5.0.0 and 5.1.0 on the 20, 5.1.0 on the three); 5.2.1 adds 5.2.0 to each because it keeps every practice. |
| Stems "Accept all (Recommended)" (5.2.0's stems) | This accepted all 23 of your 5.2.0 stems. The draft does not carry that acceptance: it was worded from 5.1.0 without sight of your stems (ruling P6), so only 3 of its 23 stems match yours: Q-PO-13, and Q-PO-07 and Q-PO-22 after the round-1 fix (decision 18). 22 stems change from 5.1.0 and 1 stays (decision 3), including Q-PO-11's checklist stem, which you had accepted reworded ("Which of these governance measures do you have in place?"). Your 5.2.0 stem is in each question's table, and decision 19 lets you take it on any row. |
| Filler "Accept the cuts (Recommended)" | Nothing was cut to meet a number. After the copy skills ran on all 23, the measure found four questions longer than 5.1.0 (Q-PO-05, 06, 09, 24); each was re-drafted from its 5.1.0 text through the copy skills again (controller ruling P95), two of them twice. What was worded after the measure is listed (decisions 14 and 15). The never-longer rule holds for every question after the round-1 fix (table below). |
| Remaining rows "Accept all remaining (Recommended)" | This accepted every 5.2.0 label and prompt you did not decide separately (5.2.0 sitting: "Every other row is accepted as drafted"). The draft does not carry that acceptance: 19 of its 92 labels match your 5.2.0 labels word for word (the Partly label of Q-PO-03, 06, 07, 09, 12, 14, 15, 17, 22 and 24; the Not applicable labels of Q-PO-01, 09, 11, 15, 17 and 23; the Done labels of Q-PO-11 and Q-PO-24; and Q-PO-11's Partly label; three of these, Q-PO-01's Not applicable label and Q-PO-11's Done and Partly labels, came with the round-1 fix, rulings P97 and P98, and Q-PO-17's Not applicable label with the round-2 fix, decision 5), and 1 of its 92 prompts matches yours (Q-PO-22's Not yet prompt, which you chose on 28 Nov 2026; decision 19). Your 5.2.0 labels and prompts are in each question's table, and decision 19 lets you take them on any row. |
| The "No … applies" pattern for Not applicable labels (pre- and in-processing, owner) | Carried on 22 of the 23, each naming the practice, with "of" phrases over noun stacks ("No training of users applies"). Q-PO-01 carries the label you kept instead (ruling P97). Q-PO-02 and Q-PO-17 carry your 5.2.0 word "ever" ("No retraining of the model ever applies"; Q-PO-17 is your 5.2.0 label, "No monitoring by group ever applies"), because the label is what a team reads before it answers (decision 5). |
| No hedged Done label (owner) | Carried: every Done label is "Yes, we" plus the practice, except Q-PO-11, whose "Which ...?" stem takes "Every measure our setting needs" (ruling P98; decision 16). None is hedged. |
| "Keep the print notes (Recommended)" (in-processing, owner) | For post-processing the notes rest on the controller's rulings R25 and P13, not on an owner answer (decision 1). |

## For your decision

1. **Print notes (rulings R25 and P13).** Three post-processing questions print their text in the model card: Q-PO-01 and Q-PO-02 ("Monitoring requirements and retraining triggers") and Q-PO-15 ("Deployment recommendations"). Their Done, Partly and Not yet prompts end "This prints in the model card."; Q-PO-15's keep 5.1.0's instruction "so state the intended use and the main limits first". No Not applicable prompt carries a note. The notes name the document, not the field, as in pre- and in-processing. Confirm, or ask for field names.
2. **Partly label.** "Partly, some of it in place" on 22 questions. Q-PO-11 departs because its stem asks "Which ...?" (ruling P98): "Some of the measures our setting needs", your 5.2.0 label (decision 16). Confirm for post-processing.
3. **Stems.** 22 stems change; Q-PO-11 keeps its 5.1.0 stem by your OD-09 ruling (5 Nov 2026) on checklists. Your later decision of 25 Nov 2026 (5.2.0 sitting, stems "Accept all (Recommended)") accepted a reworded checklist stem, "Which of these governance measures do you have in place?"; because that decision is later, it may be the one that stands. Choose: keep the 5.1.0 stem, or take your 5.2.0 stem; either way the labels answer which (decision 16). The reasons for the changes:
   - "your system" for "the system" and "the AI system" in every changed stem but Q-PO-07, which takes your 5.2.0 wording ("your users", "each output"; decision 18) (one voice; copy review pattern 3), "users" or "the people who use your system" for "end-users";
   - asides and jargon in parentheses removed: Q-PO-04 "(accountability matrix)", Q-PO-10 "(codebook, deployment specs)" (copy review row 13), Q-PO-12 "(geographic, linguistic, cultural)"; their content is in the good practice;
   - "assessed" and "considered" become "checked" or "compared" where the good practice already asks for a check (Q-PO-12, 21, 24; pilot: "Some questions ask if you have considered ... 'Yes' would be a more appropriate option"); this asks a little more of a Done answer;
   - stems whose strength or scope changed, each because its good practice says so: Q-PO-02 and Q-PO-04 ask whether the team has written the triggers and steps, or the roles, down (5.1.0: "defined"), because the good practice says the team writes them down; Q-PO-05 asks about harm the system "causes or may cause", not only "harmful outputs", as its good practice does; Q-PO-18 drops "performance" and "automatically" ("thresholds at which your system is flagged for review or stopped"), because the good practice sets the team's own thresholds and lets a person in a set role flag or stop the system as well as an automatic rule. Confirm each;
   - Q-PO-22's new stem and Q-PO-07's stem, both now your approved 5.2.0 stems (earlier decision above, decision 18).
   Nine stems open "Once", "Do", "Can" or "Does" rather than "Have you" (Q-PO-01, 03, 05, 07, 08, 09, 14, 17, 23), as five of 5.1.0's did where the practice is ongoing; each is still one yes or no question. Each changed stem is a reword in the proposal and changes the question-set batch hash.
4. **Q-PO-09 stem: "challenge" for "contest or appeal".** "Is there a mechanism for individuals affected by AI decisions to contest or appeal those decisions?" becomes "Can people challenge a decision made with your system's help?" The review the team offers is in the good practice and the prompts. Confirm.
5. **Where "choose Not yet" now sits (Q-PO-01, 02, 17).** 5.1.0's one reason prompt told a team whose system is not in use yet to choose "not yet" (and, on Q-PO-01, to choose "not applicable" only if the system will never be used outside the study). The first draft put that note in the Not applicable prompt ("If it is not in use yet, choose Not yet instead."), where it named another answer and came only after the wrong answer was chosen; both round-1 reviewers found it steers (ruling P100). The note now opens each Not yet prompt: "If your system is not in use yet, say when it will be, then ...". A prompt shows only once its answer is chosen, so this note reaches only a team that has already chosen Not yet; it asks that team when the system will be in use, and it cannot stop a team that is not in use yet from choosing Not applicable. What a team reads before it answers is the label, so the condition is now on the Not applicable card: on Q-PO-01 the "never ... outside the study" of the label you kept (ruling P97), and on Q-PO-02 and Q-PO-17 your 5.2.0 word "ever", put back in the round-2 fix ("No retraining of the model ever applies"; Q-PO-17 takes your 5.2.0 label whole, "No monitoring by group ever applies", because "No check of results by group ever applies" is 41 characters, over the 40 allowed). A team whose system is not in use yet cannot truthfully say retraining or monitoring by group will never apply. Q-PO-17's good practice also opens "Once your system is in use"; Q-PO-02's has no such condition. Confirm, or move the note to the line under the box (Task 5), which shows before an answer is chosen.
6. **Q-PO-22 keeps "The platform records your statement and makes no judgement of it."** It is 5.1.0's sentence, now on the Done and Partly prompts, the two that list approvals. It names the product, which the voice rules otherwise keep out of question text, and says the statement is the team's own (the proposal's "stays the team's own statement"). Keep, or drop.
7. **Q-PO-24 good practice keeps four examples** ("older phones, poor connectivity, low literacy or another language"), against the voice profile's rule of at most three in a "such as" list, because each names a different barrier and your "Keep meaning" ruling outranks the profile. Confirm, or name the three to keep.
8. **Q-PO-14 why asked drops its last clause.** "... and a safe one flags them for a person to decide instead of giving a confident wrong answer" becomes "... and a safe one flags them for a person to decide", because the stem already says "instead of giving a confident answer" (copy review row 20). Confirm.
9. **Q-PO-05 why asked keeps "a written plan shows the people affected that you take problems seriously".** It argues from how the team looks, not from harm (copy review row 24, left to you). This draft keeps 5.1.0's meaning and makes it active. Keep, or drop the clause.
10. **Two words changed in why asked:** Q-PO-08 "keeps the system honest" becomes "keeps the system accountable" (copy review row 21: an idiom that personifies the system); Q-PO-13 "money and power" becomes "money and energy", the word its good practice uses (copy review row 5 on "power"). Confirm.
11. **Not applicable labels that may read thinly in the mitigation plan**, which prints them without the stem: Q-PO-12 "No comparison of settings applies", Q-PO-15 "No briefing on use and limits applies". Confirm, or name better words. (The first draft's Q-PO-01 label, "No monitoring in use applies", was on this list; it is now the label you kept, ruling P97.)
12. **Not applicable prompts that share a shape.** After the round-1 fix each asks why the practice does not apply without supplying a reason a team could give while the practice still applies (ruling P100, and the patterns the reviews of the other stages caught: no qualifier such as "outside your team", no condition such as "beyond the study" or "only one place"). Four keep a plain fact that makes the practice impossible: Q-PO-07 (no user sees the outputs), Q-PO-09 (no decision about a person), and Q-PO-05 and Q-PO-18, which ask why the system will never be used, or run, where it could affect people; a plan for harm or a stop threshold has nothing to act on then. Q-PO-21 now asks why no one uses the system as part of their work (a fact a reviewer can check), not that it "changes no one's work", the result the practice exists to find. Q-PO-03 no longer keeps "Explain why no one acts on your system's outputs.": a system whose outputs trigger an action with no person in the loop lets a team say that truthfully, and that is where review by a person matters most (round-2 review B); it now asks "Explain why your system's outputs need no review by a person." Most of the rest ask why the practice is not needed, eight of them in the shape "Explain why ... need no ..." (Q-PO-02, 03, 06, 12, 13, 14, 23, 24) and Q-PO-11 as "needs none of these"; content-humanizer notes the repeated structure. The changed prompts are listed in decision 17. Confirm.
13. **Q-PO-07 and Q-PO-15 now name each other by code** in their good practice ("a separate question (Q-PO-15)", "(Q-PO-07)"), words first. 5.1.0 said "a separate question" without saying which. Confirm.
14. **What was worded after the measure.** Each of these was re-drafted from 5.1.0 through the copy skills, not trimmed, and none drops a caution; they are listed because the never-longer rule was in view:
   - Q-PO-05 Done prompt: "harm", the good practice's own word, for "a harmful output";
   - Q-PO-05 why asked: back to 5.1.0's one sentence, active;
   - Q-PO-06 good practice: "trains or guides" for "gives training or guidance to";
   - Q-PO-09 good practice opens "When your system supports a decision, the people it affects are told ..."; its stem (decision 4) no longer says "ask for a review";
   - Q-PO-24 Partly prompt: "Name the groups checked so far and what you found, and those still to check."
   Confirm, or let a question run longer than its 5.1.0 text (which the never-longer rule forbids today).
15. **Done prompts ask where the work is recorded (your answer of 27 Nov 2026, "Ask, except printed ones (Recommended)").** The three questions whose text prints in the model card (Q-PO-01, 02, 15) keep a Done prompt that asks for the text the card prints. Of the other 20, Q-PO-10 already asked ("where it is kept"); 19 now ask, each re-drafted through the copy skills within its 5.1.0 length (Q-PO-06 since the round-2 fix, below). Fifteen questions are now exactly at their 5.1.0 length (Q-PO-02, 03, 04, 05, 06, 07, 08, 09, 11, 13, 16, 18, 21, 23, 24). Only the Done prompt itself was re-drafted to fit (ruling P104). The 19 changed Done prompts, each against its text before the where-ask (9970afff; Q-PO-06 against f03e55ae), with every change beyond the added clause:
   - Q-PO-03: "Say how overrides are recorded and how often they happen" becomes "Say how often overrides happen and where they are recorded" (order swapped, "how" becomes "where");
   - Q-PO-04: "List the responsibilities and who holds each" becomes "List who holds each responsibility"; "how the roles were agreed" becomes "how they agreed", meaning the people in the roles, as the good practice says;
   - Q-PO-05: "whether you have used the plan or tried it in an exercise" becomes "where the plan is kept and whether you have used or rehearsed it";
   - Q-PO-06 (round 2): "and in which languages. Say how you checked that the training worked." becomes "in which languages and how you checked it worked. Link the record."; the two sentences become one, "that the training worked" becomes "it worked" (your 5.2.0 phrase), and the ask is "Link the record." in the form of your 5.2.0 "link the materials" (more below);
   - Q-PO-07: "each output, and how you checked that they read it correctly" loses its comma and "that"; "the main reasons for them" loses "for them";
   - Q-PO-08: "Describe the channels" becomes "Name the channels"; "and how many have come in" becomes "the number received"; it asks "where actions are recorded" (actions on the reports, not the reports); "Do not upload reports that identify people" becomes "Upload nothing that identifies people" on Done and Partly, which forbids a little more and is the wording of your 5.2.0 prompts;
   - Q-PO-09: "the number of requests and outcomes" becomes "counts of requests and outcomes";
   - Q-PO-11: "Explain each unticked measure as not fitting or still to do" becomes "Say why each unticked one does not fit" (decision 16);
   - Q-PO-12: two sentences become one; "the settings you compared" becomes "the settings compared", "what you found" becomes "your findings", and "Say what you changed, or stated as a limit" becomes "any change or stated limit";
   - Q-PO-13: "and who decides" becomes ", who decides,"; "Give your estimate of the computing and energy" becomes "Estimate the computing and energy";
   - Q-PO-16: two sentences become one; "the sites by type" becomes "sites by type"; "Say what result you set for expanding" becomes "the result needed to expand", the good practice's "result needed to go further";
   - Q-PO-18: "Give the thresholds you set and what happens when each is crossed. Say how decisions are made while the system is stopped." becomes "Give each threshold, what happens when it is crossed and how decisions are made while your system is stopped."; the two sentences become one, "you set" is dropped, and "the system" becomes "your system";
   - Q-PO-20: "what you changed because of their input" becomes "what their input changed", which moves the actor from your team to the participants' input;
   - Q-PO-21: "Describe the changes to the workflow you found and how you found them, naming staff by role. Say what you changed." becomes "Describe workflow changes you found, how you found them and what you changed, naming staff by role."; "Say what you changed" moves into the first sentence;
   - Q-PO-23: "how often reviews are held" becomes "how often you review"; "the date of the last one. Say what it decided." becomes "the last review's date and decision", and it asks where the minutes are kept;
   - Q-PO-24: two sentences become one; "the groups whose access you checked" becomes "the groups checked", and "Say what you changed" becomes "what you changed".
   - Clause only: Q-PO-14 adds "and where this is written down"; Q-PO-17 ("the thresholds, who acts, by role, and where this is written down") and Q-PO-22 ("body, reference, date and where it is kept") only move an "and" to make room for the clause.
   - Q-PO-06 (round 2). The round-1 fix listed this prompt as unable to fit; that was not true. Round-2 review A measured "Say who was trained, by role, how, in which languages and how you checked it worked. Link the record." at 19 words, which keeps the question at its 5.1.0 length (99 of 99) and keeps who, by role, how, the languages and the check. Run through the copy skills (clarify, humanizer read aloud, content-humanizer, rigor-loop meaning) it reads aloud without a stumble and drops no element, so it is now the Done prompt. Two things to weigh: it is the only post-processing Done prompt that asks with "Link" rather than "where ... is recorded" (in-processing's Q-IP-12 and pre-processing's Q-PP-08 say "Attach or link"), and a training record kept on paper has to be scanned or photographed before it can be linked. Round-2 review B's draft keeps the usual where-ask, "Say who was trained, by role, how, in which languages, where it is recorded and how you checked it worked.", at 20 words, which takes the question to 100 words, 1 over its 5.1.0 length. Choose: confirm "Link the record.", take review B's draft (the never-longer rule would need you to allow 1 word), or keep the prompt without any ask ("Say who was trained, by role, how, and in which languages. Say how you checked that the training worked.").
   The Partly prompts of Q-PO-08 and Q-PO-13 now ask what is still missing as well as what is in place (both reviewers). Confirm, or name a question where you want the longer wording, which the never-longer rule would then need you to allow.
16. **Q-PO-11 labels (ruling P98, from the round-1 review).** "Yes, we have the measures that fit" did not answer a "Which ...?" stem, the grammar slip the pilot named the other way round. The labels now answer which: "Every measure our setting needs", "Some of the measures our setting needs", "No measures in place yet", "No governance measure applies". Done, Partly and Not applicable are your 5.2.0 labels word for word; Not yet is your "None yet" with the missing work named, so it reads alone. Because Done now means every measure the setting needs, its prompt asks why each unticked one does not fit, and "or is still to do" moved to Partly, which also names bodies again ("naming bodies and roles, not people"). Confirm, or take "None yet" as it was.
17. **Not applicable prompts the review changed (ruling P100 and the controller's note on the other stages' reviews, not an owner answer).** Each new prompt is below, with what the old one said:
   - Q-PO-01: "Explain why your system will stay within the study." It says in other words what the label you kept says; the voice rules ban echoing a label in its own prompt, so it is listed for you. (Was "... will never be used outside the study. If it is not in use yet, choose Not yet instead.")
   - Q-PO-02: "Explain why your system needs no plan for retraining its model." (Was "... will never be retrained", which a team can say while its system still needs retraining triggers, plus the "choose Not yet" note.)
   - Q-PO-03 (round 2): "Explain why your system's outputs need no review by a person." (Was "Explain why no one acts on your system's outputs.", which a team can say truthfully of a system whose outputs trigger actions with no person in the loop, where the practice applies most; review B, round 2.) It shares the label's noun "review", so it is near the echo the voice rules ban; listed for you.
   - Q-PO-04: "Explain why no one needs to be responsible for your system's outcomes." (Was "will never be used in a way that needs named roles", which restated the practice as its own condition.)
   - Q-PO-06: "Explain why the people who use your system's outputs need no training or guidance." (Was "only your own team uses the system's outputs".)
   - Q-PO-08: "Explain why no one needs a way to report problems with your system." (Was "no one outside your team uses or is affected by your system".)
   - Q-PO-10: "Explain why no one will need documentation to run your system." (Was "will not be run by anyone outside the build team", but the documentation is there for when the builder leaves.)
   - Q-PO-11: "Explain why your system needs none of these governance measures." (Was "will never be used beyond the study"; the usual measures apply inside a study.)
   - Q-PO-12: "Explain why your system's results need no comparison across places, languages or kinds of user." (Was "is used in only one setting", which a team can say of one place with several languages.)
   - Q-PO-13: "Explain why your system needs no plan for when and how it is retired." (Was "will not run beyond the study"; a system used only in the study still uses computing and energy.)
   - Q-PO-14: "Explain why your system needs no way to handle unusual inputs." (Was "only ever meets inputs like those it was built on", which its why asked rules out.)
   - Q-PO-15: "Explain why no one needs to be told your system's intended use and limits." (Was "no one outside your team will rely on your system".)
   - Q-PO-16: "Explain why your system does not need to be introduced in stages." (Was "will only ever be used in one place", but the good practice also stages by group.)
   - Q-PO-17: "Explain why your system's inputs and outputs involve no groups of people." (Was "no group of people could fare differently under your system", the result the practice exists to check, plus the "choose Not yet" note; in-processing's Q-IP-04 made the same change.)
   - Q-PO-20: "Explain why your system affects no community." (Was "... outside your team".)
   - Q-PO-21: "Explain why no one uses your system as part of their work." (Was "changes no one's work", the result the practice exists to find.)
   - Q-PO-22: "Explain why your system falls under no data protection, research ethics or sector rule." (Was "Explain why no data protection, research ethics or sector rule applies to your system.", which echoed its label "No data or ethics rule applies"; both reviewers found it missing from this list.)
   - Q-PO-23: "Explain why your system needs no review on a set schedule." (Was "will not stay in use long enough to review", a condition under which a review can still be due.)
   - Q-PO-24: "Explain why your system needs no check of who can reach or use it." (Was "serves no one outside your team".)
   Confirm, or name other wording.
18. **Stems the round-1 review changed.** Q-PO-07's draft, "Can users understand your system's outputs, how confident they are and their limits?", could be read as asking how confident the users are; it is now your approved 5.2.0 stem, "Can your users understand each output, how confident it is and its limits?". Q-PO-22's draft dropped "and registrations", which its good practice requires; it is now your approved 5.2.0 stem word for word. The proposal's reasons for Q-PO-05 and Q-PO-22 are corrected: they still described the 5.1.0 stems ("harmful outputs"; allow-listed by id, AL-7). Confirm.
19. Rows where you want your 5.2.0 text instead of 5.2.1: name them, or answer all at once. Already chosen (28 Nov 2026, "Use your 5.2.0 prompt (Recommended)"): Q-PO-22's Not yet prompt is your 5.2.0 prompt word for word, "Say when you will identify the rules that apply, or what is blocking it.", in place of "List the rules you have identified so far, and when you will apply for each approval.", which asked for work already in place and moved a team that has identified the rules but holds no approval from Partly to Not yet (round-3 review A, I-1). The question stays at 136 words, 5.1.0 138.

## Reviewer suggestions (Minor, not applied)

From the round-1 reviews (A and B, 27 Nov 2026). Under the review's fix rule only Critical and Important findings were fixed; these are listed for you, one line each. Minors that the round-1 fix made moot are not listed (Q-PO-11's Done and Partly prompts, Q-PO-04's Not applicable prompt, "beyond the study" against "outside the study", "the system" in Q-PO-06's Not applicable prompt and Q-PO-18's Done prompt, and the context missing from the Q-PO-01 and Q-PO-22 earlier-decision rows).

- Q-PO-14 why asked (A, B): drops "instead of giving a confident wrong answer", so the harm ("wrong") appears nowhere on the screen; restoring it needs a word saved elsewhere (decision 8).
- Q-PO-13 why asked (A, B): "keep using money and energy and drift without oversight" reads as three things used; 5.1.0's comma ("money and power, and drift") carried the break.
- Q-PO-06 good practice (A, B): "It covers ..." has no noun to point at since "training or guidance" became verbs, and "Your team" as actor narrows 5.1.0's passive, where a partner may train.
- Q-PO-06 Done label (A, B): "Yes, we trained the users" leaves out guidance, which the stem and good practice include; B suggests "Yes, we trained or guided them".
- Q-PO-09 (A): good practice "the people it affects" can attach to the system rather than the decision; the stem drops "affected" and the way to ask ("Can people challenge ...").
- Q-PO-02 good practice (A): "a threshold it set": "it" can read as the measure.
- Q-PO-22 (A, B): the Done label "Yes, we hold the approvals needed" leaves out registrations; the good practice's "each country involved" is looser than 5.1.0's "each country where the system is built and used"; the Not applicable label names two of the three rule kinds, without "sector".
- Q-PO-16 good practice (A): "Your team introduces the system" where every other first mention is "your system".
- Q-PO-15 (A, B): print notes say "the main limits" on Done and "main limits" on Partly and Not yet; the Done label "Yes, we shared its use and limits" leans on the stem for "its".
- Q-PO-07 Not applicable label (A): "No output shown to users applies" parses first as "no output is shown", the same shape as the first Q-PO-01 label.
- Q-PO-12 (A, B): the proposal reason still says "cultures", which neither stem nor good practice names; "settings" in its labels and prompts is a new word for places, languages and kinds of user, while Q-PO-11 uses "setting" for the team's context.
- Q-PO-03 (B): "overrule" in the stem and labels, "override" in the good practice, why asked and prompts (your 5.2.0 text used "override").
- Q-PO-18 Partly prompt (B): "Give the thresholds set so far and what happens when each is crossed, and what is still to set" joins with "and" twice.
- Print notes (A): they name the document, not the model card field (5.1.0 named "Monitoring requirements and retraining triggers" and "Deployment recommendations"); decision 1.

From the round-2 reviews (A and B, 28 Nov 2026). Review B's draft of Q-PO-06's Done prompt (its M1) is now an option in decision 15, so it is not listed again.

- Q-PO-12 stem (A): decision 3 says the dropped "(geographic, linguistic, cultural)" is in the good practice, but the good practice names places, languages and kinds of user, not culture; your 5.2.0 stem kept "culture".
- Not applicable prompts that restate their label's noun (A): Q-PO-02, 06, 11, 12, 13, 14, 16, 23 and 24 say "needs no X" under "No X applies"; decision 17 marks only Q-PO-01, 03 and 22 as near echoes.
- What this sitting decides (A, B): it says the round-1 fix took three things from your 5.2.0 text, but several re-drafted Done and Partly prompts also follow your 5.2.0 prompts closely (Q-PO-03 Done, Q-PO-07 Done, Q-PO-08 Partly, Q-PO-12 "Name the settings compared", Q-PO-18 "Give each threshold, what happens when ...", Q-PO-23 "the last review's date and decision", Q-PO-24 Done); only Q-PO-08's "Upload nothing" is credited.
- Read-aloud (A, B): Q-PO-09 Done "Give counts of requests and outcomes, never personal details, and where they are recorded" ("they" can attach to the details, and "give ... where"); Q-PO-12 Done "any change or stated limit" is a clipped list (2 words of room, 91 of 93); Q-PO-16 Done has two "it"s with different referents; Q-PO-04 Done "Say how they agreed" leaves agreed to what implicit.
- Q-PO-03 Done label (A): "Yes, we can review and overrule outputs" says "we", while the stem asks whether "a person" can and the good practice names the people who use the system, who may be a partner's staff.
- Q-PO-08 stem (A, B): "report problems to you" drops "or concerns", which 5.1.0's good practice and your 5.2.0 stem keep; not in decision 3.
- Q-PO-17 Not applicable prompt (A): a team whose inputs carry no personal data could say "inputs and outputs involve no groups of people" while results still differ by site or phone; the same change was accepted on Q-IP-04.
- Q-PO-09 Partly prompt (A): "Give numbers, never personal details" does not say numbers of what.
- Q-PO-09 Not applicable prompt (B): "supports no decision about a person" can be said of a system that decides on its own, a weaker form of the Q-PO-03 finding.
- Q-PO-01 and Q-PO-02 Not yet prompts (B): "If your system is not in use yet, say when it will be, then ..." can read as wholly conditional, so a team whose system is in use but not yet checked may think the rest is not for it; Q-PO-17's two-sentence form does not have this.
- Decision 3 (B): "as five of 5.1.0's did"; six 5.1.0 yes/no stems open without "Have you" (Q-PO-01, 03, 07, 09, 14, 17).
- Other stages and test data (A): the pre- and in-processing sittings give a whole-version median of 115, the script gives 116; the AL-7 entry for Q-PO-22 in `__tests__/lint/claim-allowlist.json` still says "SRS 10.1.6 keeps the stem".

### Round 3

From the round-3 reviews (A and B, 28 Nov 2026). Review A's one Important finding, Q-PO-22's Not yet prompt, was settled by your choice of your 5.2.0 prompt (decision 19).

- Q-PO-15 Not applicable prompt (A): 5.1.0's "so state the intended use and the main limits first" applied to every answer, and your 5.2.0 kept it on Not applicable, where the reason is the only text "Deployment recommendations" prints; 5.2.1 drops it, and decision 1 says only that no Not applicable prompt carries a note.
- Q-PO-03 Not yet label (A): "Not yet able to overrule" names one of the stem's two acts, so a team that reviews outputs but cannot yet override may pick Not yet over Partly.
- Q-PO-04 Not applicable prompt (A): "Explain why no one needs to be responsible for your system's outcomes." asks more than its label ("No record of responsibilities applies") and the practice (a written, agreed record).
- Decision 12 (A): "Four keep a plain fact" (Q-PO-05, 07, 09, 18) leaves out Q-PO-01, 17, 20 and 22, which are fact-shaped too.
- Q-PO-07 Not applicable prompt (A): decisions 12 and 17 defend "Explain why no user sees your system's outputs." as a plain fact, without saying your 5.2.0 review rejected "Say why no user sees the outputs" as asking the team to assert the result (5.2.0 sitting line 32).
- Decision 3 (A, B): it does not itemise the Q-PO-10 stem change ("complete documentation for the deployed system" becomes "documentation that someone else could run your system from", and "deployed" leaves both stem and practice) or Q-PO-23's ("appropriateness and performance" becomes "works well and is still needed").
- Lead paragraph and decision 15 (B): they credit the round-2 phrases from your 5.2.0 text, not the round-1 ones in the Done prompts of Q-PO-03, 07, 08, 12, 13, 16, 18, 21, 23 and 24; nine 5.2.1 prompts are within 3 words of yours, so "1 of its 92 prompts matches yours" holds word for word only.
- Q-PO-06 Done prompt (B): "it" reaches back past "languages" to the training, and "the record" has no antecedent; decision 15 offers the alternatives.
- Q-PO-18 Not applicable label (B): "No threshold for stopping applies" names stopping only, where the stem and practice cover "flagged for review or stopped".
- Where-ask forms (B): the 19 Done prompts ask where in five forms ("where it is recorded", "where this is recorded", "where this is written down", "where ... is kept", "Link the record."); one form would read calmer.
- Q-PO-07 Done label (B): "Yes, we made outputs clear to users" leaves out the check that users read them correctly.
- Q-PO-03 good practice (B): "Your team writes down how to override ... and follows these steps" makes the build team the actor, where 5.1.0's passive lets the users' organisation hold the rules; the same narrowing is listed on Q-PO-06.

## Medians (measured, not tested)

`node scripts/content/question-words.mjs data/content/5.2.1` (words of stem, good practice, why asked and the longest prompt):

| | 5.1.0 | 5.2.1 draft |
|---|---|---|
| Post-processing median | 112 | 112 |
| Whole version median (all three stages drafted) | 121 | 116 |

## Never longer, per question

Three questions are longer than their own 5.1.0 text, each by the owner's allowance (28 Nov 2026): `longer than 5.1.0: Q-PO-06` (100 of 99, decision 15 part 2), Q-PO-11 (120 of 119, post-sitting return 3) and Q-PO-15 (131 of 126, post-sitting return 4). Every other question is not longer. Words: stem + good practice + why asked + longest prompt.

| Question | 5.1.0 | 5.2.1 | Result |
|---|---|---|---|
| Q-PO-01 | 140 | 126 | not longer |
| Q-PO-02 | 119 | 119 | not longer |
| Q-PO-03 | 112 | 112 | not longer |
| Q-PO-04 | 100 | 100 | not longer |
| Q-PO-05 | 126 | 126 | not longer |
| Q-PO-06 | 99 | 100 | longer by 1, allowed by the owner (28 Nov 2026) |
| Q-PO-07 | 128 | 128 | not longer |
| Q-PO-16 | 98 | 98 | not longer |
| Q-PO-17 | 112 | 110 | not longer |
| Q-PO-18 | 104 | 104 | not longer |
| Q-PO-08 | 102 | 102 | not longer |
| Q-PO-09 | 112 | 112 | not longer |
| Q-PO-10 | 113 | 109 | not longer |
| Q-PO-11 | 119 | 120 | longer by 1, allowed by the owner, 28 Nov 2026 |
| Q-PO-12 | 93 | 91 | not longer |
| Q-PO-13 | 129 | 129 | not longer |
| Q-PO-14 | 115 | 114 | not longer |
| Q-PO-15 | 126 | 131 | longer by 5, allowed by the owner, 28 Nov 2026 |
| Q-PO-20 | 114 | 112 | not longer |
| Q-PO-21 | 100 | 100 | not longer |
| Q-PO-22 | 138 | 136 | not longer |
| Q-PO-23 | 95 | 95 | not longer |
| Q-PO-24 | 92 | 92 | not longer |

## Practice same as

20 post-processing questions list 5.0.0, 5.1.0 and 5.2.0: 5.1.0 kept 5.0.0's good practice for them, 5.2.0 kept 5.1.0's, and this draft changes the words, not the practice. Q-PO-07, Q-PO-15 and Q-PO-22 list 5.1.0 and 5.2.0 only: their good practice changed in 5.1.0, so an answer saved under 5.0.0 still shows the "good practice changed" mark, and one saved under 5.1.0 or 5.2.0 does not. The proposal gives each value (D-426), and the bank's values equal it.

## Questions

Each table shows the 5.1.0 text beside the draft. "(unchanged)" means the 5.1.0 text stays. Labels are bold.

### Q-PO-01

Never longer: 126 words, 5.1.0 140 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Do you regularly check, once the system is in use, whether its performance or its input data have changed? | Once your system is in use, do you regularly check whether its inputs or its performance have changed? | Once your system is in use, do you regularly check whether its performance or its input data have changed? |
| Good practice | Once the system is in use, a named person checks on a set schedule whether its inputs and its performance have moved away from what it was tested on. The checks, their thresholds and who acts when a threshold is crossed are written down. | — | Once your system is in use, a named person checks on a set schedule whether its inputs and its performance have moved away from what it was tested on. Your team writes down the checks, their thresholds and who acts when a threshold is crossed. |
| Why asked | Data changes with seasons, new clinics, new phones and new policies, and a model nobody watches gets worse unnoticed, often until it harms the people it serves. | — | Data changes with seasons, new clinics, new phones and new policies. A system nobody watches gets worse unnoticed, often until it harms the people it serves. |
| Evidence examples | the monitoring plan; a link to the dashboard or check script; the C-21 notebook summary used to set thresholds | — | the monitoring plan; a link to the dashboard or check script; the summary from the monitoring and drift detection notebook (C-21), used to set thresholds |
| Reason prompt | Say what is checked, how often, the thresholds, and who acts, by role. This text is printed in the model card under "Monitoring requirements and retraining triggers". If the system is not deployed yet, choose "not yet"; choose "not applicable" only if it will never be used outside the study. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, on a set schedule**: Say what is checked, how often, the thresholds, who acts, by role, and where the plan is kept; this prints in the model card. | **Yes, we check on a set schedule**: Say what is checked, how often, the thresholds and who acts, by role. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some checks in place**: Say which checks, thresholds and roles are set so far and which are still open; this prints in the model card. | **Partly, some of it in place**: Say which checks are set so far, with their thresholds and who acts, by role, and what is still missing. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: If the system is not in use yet, say so, then what you plan to check and when; this prints in the model card. | **Not yet checked in use**: If your system is not in use yet, say when it will be, then what you will check, the thresholds, who will act, by role, and when the checks start. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **It will never be used outside the study**: Say why the system will never be used outside the study; this prints in the model card and mitigation plan. | **It will never be used outside the study**: Explain why your system will stay within the study. |

### Q-PO-02

Never longer: 119 words, 5.1.0 119 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you defined triggers and procedures for model retraining? | Have you written down when and how your model is retrained? | Have you set triggers for retraining your model, and written down the steps? |
| Good practice | The team wrote down what triggers retraining, such as a monitored measure crossing a threshold the team set, a change in the population served or a set date. It also wrote down the steps to retrain and check the new model, and who decides, by role. | — | Your team writes down what triggers retraining, such as a monitored measure crossing a threshold it set, a change in the people your system serves or a set date. It also writes down the steps to retrain and check the new model, and who decides, by role. |
| Why asked | Without agreed triggers and written steps, a model keeps running after it stops working well, or is retrained and put in use without checks. | — | (unchanged) |
| Evidence examples | the retraining procedure; the monitoring plan with its thresholds; the record of a past retraining | — | (unchanged) |
| Reason prompt | Name the triggers and the thresholds you set, then the steps and who decides, by role. This text is printed in the model card under "Monitoring requirements and retraining triggers". If the system is not deployed yet, choose "not yet". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we wrote it down**: Name the triggers and your thresholds, the steps, who decides, by role, and where it is recorded; this prints in the model card. | **Yes, we set triggers and steps**: Name the triggers and the thresholds you set, then the steps and who decides, by role. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some of it is written**: Name the triggers, steps and roles set so far and what is still open; this prints in the model card. | **Partly, some of it in place**: Name the triggers and steps set so far, who decides, by role, and what is still to set. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will set the triggers and steps, and whether the system is in use yet; this prints in the model card. | **Not yet set**: If your system is not in use yet, say when it will be, then name the triggers you expect to use and when you will write down the steps. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No retraining procedure ever applies**: Say why no retraining procedure will ever apply to this project; this prints in the model card and mitigation plan. | **No retraining of the model ever applies**: Explain why your system needs no plan for retraining its model. |

### Q-PO-03

Never longer: 112 words, 5.1.0 112 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Can a person review and overrule the system's outputs before they are acted on? | Can a person review and override your system's outputs before they are acted on? | Can a person review and overrule your system's outputs before they are acted on? |
| Good practice | People who use the system can review each output before it is acted on, or a sample of outputs in proportion to the risk, and can override it. How to override, who may do it, by role, and how overrides are recorded are written down and in use. | — | People who use your system can review each output before anyone acts on it, or a sample in proportion to the risk, and can override it. Your team writes down how to override, who may do it, by role, and how overrides are recorded, and follows these steps. |
| Why asked | A person who can check and override the system catches errors before they harm someone, but only if the way to override is clear and people use it. | — | A person who can check and override your system catches errors before they harm someone, but only if the way to override is clear and people use it. |
| Evidence examples | the workflow showing the review step; a log or summary of overrides; the user guide section on overriding | — | (unchanged) |
| Reason prompt | Describe who reviews outputs, by role, when, and how they override them. Say how overrides are recorded and how often they happen. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, a person can override**: Say who reviews outputs, by role, when, how they override, how often overrides happen and where they are recorded. | **Yes, we can review and overrule outputs**: Say who reviews outputs, by role, when, and how they override them. Say how often overrides happen and where they are recorded. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which outputs a person can review and override so far, and which not. | **Partly, some of it in place**: Say who reviews outputs so far, by role, how they override them, and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to add review by a person, or what is blocking it. | **Not yet able to overrule**: Say who will review outputs, by role, and when the way to override will be in place. |
| Not applicable: label, prompt | (shared word) | **No review by a person applies**: Say why no review by a person applies to this project; this prints in the mitigation plan. | **No review by a person applies**: Explain why your system's outputs need no review by a person. |

### Q-PO-04

Never longer: 100 words, 5.1.0 100 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you defined clear roles and responsibilities for AI system outcomes (accountability matrix)? | Have you agreed who is responsible for each part of your system's outcomes (accountability matrix)? | Have you written down who is responsible for each part of your system's outcomes? |
| Good practice | The team wrote down who is responsible, by role and organisation, for each part of the system's outcomes. The parts include deciding to deploy it, monitoring it, responding to harm, fixing errors and deciding to stop it. The people in those roles have agreed. | — | Your team writes down who is responsible, by role and organisation, for each part of your system's outcomes, including deciding to deploy it, monitoring it, responding to harm, fixing errors and deciding to stop it. The people in those roles have agreed. |
| Why asked | When several organisations share a system, harms can go unaddressed because each thinks another is responsible, and named roles make clear who acts. | — | When several organisations share a system, harms can go unaddressed because each thinks another is responsible. Named roles make clear who acts. |
| Evidence examples | a governance and accountability matrix (C-26); a memorandum of understanding naming the roles; minutes of the meeting where the roles were agreed | — | (unchanged) |
| Reason prompt | List the responsibilities and who holds each, by role and organisation, never by name. Say how the roles were agreed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, roles are agreed**: List each responsibility's holder, by role and organisation, never by name, and how they agreed; link the matrix. | **Yes, we wrote down who is responsible**: List who holds each responsibility, by role and organisation, never by name. Say how they agreed and where it is written down. |
| Partly: label, prompt | (shared word) | **Partly, some roles agreed**: List the responsibilities agreed so far, by role and organisation, never by name, and those still open. | **Partly, some of it in place**: List the responsibilities assigned so far, by role and organisation, never by name, and those still open. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will agree the roles, and with which organisations. | **Not yet written down**: Say who will agree the roles, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No accountability matrix applies**: Say why no accountability matrix applies to this project; this prints in the mitigation plan. | **No record of responsibilities applies**: Explain why no one needs to be responsible for your system's outcomes. |

### Q-PO-05

Never longer: 126 words, 5.1.0 126 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you created an incident response plan for when the AI system produces harmful outputs? | Have you written an incident response plan for when your system causes or may cause harm? | Do you have a written plan for when your system causes or may cause harm? |
| Good practice | The team has a written plan for when the system causes or may cause harm. It says how a problem is reported, who is alerted, by role, and how the system is paused or limited. It also says how the people affected are told and helped, and how the cause is found and fixed. | — | Your team has a written plan for when your system causes or may cause harm. It says how a problem is reported, who is alerted, by role, and how the system is paused or limited. It also says how the people affected are told and helped, and how the cause is found and fixed. |
| Why asked | Harm from a system in use needs a fast response, which planning in the moment cannot give, and a written plan shows the people affected that problems are taken seriously. | — | Harm from a system in use needs a fast response that planning in the moment cannot give, and a written plan shows the people affected that you take problems seriously. |
| Evidence examples | the incident response plan; the record of an exercise or a real incident; the contact route shown to users | — | (unchanged) |
| Reason prompt | Describe how a harmful output is reported and what happens next, naming roles, not people. Say whether the plan has been tried in an exercise or used. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we wrote one**: Say how harm is reported and what happens next, naming roles, not people, whether the plan was tried in an exercise or used, and where it is kept. | **Yes, we have a written plan**: Describe how harm is reported and what happens next, naming roles, not people. Say where the plan is kept and whether you have used or rehearsed it. |
| Partly: label, prompt | (shared word) | **Partly, some of the plan**: Say which parts of the plan exist, naming roles, not people, and which are missing. | **Partly, some of it in place**: Describe the parts of the plan written so far, naming roles, not people, and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will write the plan, or what is blocking it. | **Not yet written**: Say who will write the plan, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No incident plan applies**: Say why no incident plan applies to this project; this prints in the mitigation plan. | **No plan for responding to harm applies**: Explain why your system will never be used where it could affect people. |

### Q-PO-06

Never longer: 100 words, 5.1.0 99 (longer by 1, allowed by the owner, 28 Nov 2026). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you provided training or educational resources for end-users of the AI system? | Have you given your system's users training or guidance? | Have you trained the people who use your system, or given them guidance? |
| Good practice | The people who use the system's outputs were given training or guidance, in a language and form that suits them. It covered what the outputs mean, how far to trust them, when not to rely on them and how to report a problem. | — | Your team trains or guides the people who use your system's outputs, in a language and form that suits them. It covers what the outputs mean, how far to trust them, when not to rely on them and how to report a problem. |
| Why asked | Users who do not understand a system either trust it too much or ignore it, and short, practical training is often the cheapest safeguard. | — | (unchanged) |
| Evidence examples | the training materials or user guide; a record of the training sessions, by role and number; feedback from trained users | — | (unchanged) |
| Reason prompt | Say who was trained, by role, how, and in which languages. Say how you checked that the training worked. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, training or guidance given**: Name who was trained, by role, how, in which languages and how you checked it worked; link the materials. | **Yes, we trained the users**: Say who was trained, by role, how, in which languages, where it is recorded and how you checked it worked. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Name who has been trained so far, by role, and who or what is still to cover. | **Partly, some of it in place**: Say who has been trained so far, by role, how, and who still needs training. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say who you plan to train, by role, how and when. | **Not yet trained**: Say who you will train, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No user training or guidance applies**: Say why no user training or guidance applies to this project; this prints in the mitigation plan. | **No training of users applies**: Explain why the people who use your system's outputs need no training or guidance. |

### Q-PO-07

Never longer: 128 words, 5.1.0 128 (not longer). Practice same as: 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Can end-users understand the AI system's outputs, confidence levels, and limitations? | same as 5.2.1 | Can your users understand each output, how confident it is and its limits? |
| Good practice | The system shows users each output with how confident it is and the main limits that apply, in words they understand, and the team checked that users read them correctly. In proportion to the risk, where an output is about a person, the user can see the main reasons for it. Telling stakeholders the limits in general is a separate question. | — | Your system shows users each output with how confident it is and its main limits, in words they understand, and your team checks that users read them correctly. In proportion to the risk, an output about a person shows the user the main reasons for it. Telling stakeholders the limits in general is a separate question (Q-PO-15). |
| Why asked | An output that users misread is as harmful as a wrong one, and seeing the confidence and the reasons lets a user decide when to question the system. | — | (unchanged) |
| Evidence examples | screenshots of the output screen; results of testing with users; the user guide section on reading outputs | — | (unchanged) |
| Reason prompt | Describe what users see with each output, and how you checked that they read it correctly. Say whether outputs about a person show the main reasons for them. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they can**: Say what users see with each output, how you checked they read it correctly, whether outputs about a person show the main reasons, and where this is recorded. | **Yes, we made outputs clear to users**: Describe what users see with each output and how you checked they read it correctly. Say whether outputs about a person show the main reasons, and where this is recorded. |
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
| Done: label, prompt | (shared word) | **Yes, in stages**: Give the stages, sites by type, comparison and result set for expanding, whether it was reached and where it is recorded. | **Yes, we introduced it in stages**: Describe the stages, sites by type, what you compared, the result needed to expand, whether it was reached and where it is recorded. |
| Partly: label, prompt | (shared word) | **Partly, some steps taken**: Say which stages are done and what is compared so far, then what is still open. | **Partly, some of it in place**: Describe the stages so far, the sites by type and what you compared, and what is still to come. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how you plan to stage the start and when. | **Not yet introduced in stages**: Describe the stages you plan, and the result you will need before expanding. |
| Not applicable: label, prompt | (shared word) | **No staged start applies**: Say why no staged start applies to this project; this prints in the mitigation plan. | **No introduction in stages applies**: Explain why your system does not need to be introduced in stages. |

### Q-PO-17

Never longer: 110 words, 5.1.0 112 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Once the system is in use, do you check results for each group as well as overall accuracy? | Once your system is in use, do you check each group's results, not only overall accuracy? | Once your system is in use, do you check results for each group as well as overall accuracy? |
| Good practice | Once the system is in use, a person in a set role checks on a schedule whether results for each group that matters stay within the team's thresholds. The groups, the measures, the checks and who acts when a threshold is crossed are written down. | — | Once your system is in use, a person in a set role checks on a schedule whether results for each group that matters stay within your team's thresholds. Your team writes down the groups, the measures, the checks and who acts when a threshold is crossed. |
| Why asked | Fairness can get worse in use even when overall accuracy holds, because the people served change, and only results per group show it. | — | (unchanged) |
| Evidence examples | the monitoring plan with its group measures; a link to the monitoring dashboard; a monitoring report by group | — | (unchanged) |
| Reason prompt | Say which groups and measures are checked, how often, the thresholds and who acts, by role. If the system is not deployed yet, choose "not yet". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, for each group**: Give the groups, measures, thresholds and schedule, who acts, by role, and where it is recorded. | **Yes, we check results by group**: Say which groups and measures are checked, how often, the thresholds, who acts, by role, and where this is written down. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which groups and measures are checked so far and which are still open. | **Partly, some of it in place**: Say which groups and measures are checked so far, with their thresholds, and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which groups you plan to check and when. | **Not yet checked by group**: If your system is not in use yet, say when it will be. Say which groups and measures you will check, and when. |
| Not applicable: label, prompt | (shared word) | **No monitoring by group ever applies**: Say why no monitoring by group will ever apply here; this prints in the mitigation plan. | **No monitoring by group ever applies**: Explain why your system's inputs and outputs involve no groups of people. |

### Q-PO-18

Never longer: 104 words, 5.1.0 104 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you defined performance thresholds below which the system should be automatically disabled or flagged? | Have you set thresholds at which your system is flagged or stopped? | Have you set thresholds at which your system is flagged for review or stopped? |
| Good practice | The team set its own thresholds at which the system is flagged for review or stopped. It wrote down how that happens, automatically or by a person in a set role, and how decisions are made while the system is stopped. | — | Your team sets its own thresholds at which your system is flagged for review or stopped. It writes down how that happens, automatically or by a person in a set role, and how decisions are made while the system is stopped. |
| Why asked | A system that keeps running after it has degraded can harm many people before anyone acts, and a set threshold makes the decision quick and clear. | — | A system that keeps running after it has degraded can harm many people before anyone acts. A set threshold makes the decision quick and clear. |
| Evidence examples | the monitoring plan with the stop thresholds; the fallback procedure; the alert settings, described or linked | — | (unchanged) |
| Reason prompt | Give the thresholds you set and what happens when each is crossed. Say how decisions are made while the system is stopped. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, thresholds are set**: Give each threshold, what happens when crossed, how decisions are made while stopped, and where it is recorded. | **Yes, we set the thresholds**: Give each threshold, what happens when it is crossed and how decisions are made while your system is stopped. Say where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some thresholds set**: Give the thresholds set so far and what is still open, such as decisions while stopped. | **Partly, some of it in place**: Give the thresholds set so far and what happens when each is crossed, and what is still to set. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will set the thresholds, or what is blocking it. | **Not yet set**: Say which measures you will set thresholds on, and when. |
| Not applicable: label, prompt | (shared word) | **No flag or stop threshold applies**: Say why no flag or stop threshold applies to this project; this prints in the mitigation plan. | **No flag or stop threshold applies**: Explain why your system will never run where a drop in performance could affect people. |

### Q-PO-08

Never longer: 102 words, 5.1.0 102 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you established feedback channels for affected communities and end-users? | Can users and the people affected report problems or concerns to your team? | Can users and the people affected report problems to you? |
| Good practice | Users and the people affected have a way to report problems or concerns that suits them, such as a phone line, SMS or a community meeting. The reports reach a person in a set role, and the team records what it did about them. | — | Users and the people affected have a way to report problems or concerns that suits them, such as a phone line, SMS or a community meeting. A person in a set role receives the reports, and your team records what it did about them. |
| Why asked | People affected by a system often see its problems first, and a channel they can use, with visible action on what they say, keeps the system honest. | — | People affected by a system often see its problems first, and a channel they can use, with visible action on what they say, keeps the system accountable. |
| Evidence examples | a description of the feedback channels; a summary of the reports received and the actions taken; the notice telling people how to give feedback | — | (unchanged) |
| Reason prompt | Describe the channels, who receives reports, by role, and how many have come in. Do not upload reports that identify people. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they can**: Name the channels, the role receiving reports, the number received and where actions are logged; upload nothing that identifies people. | **Yes, we set up a way to report**: Name the channels, who receives reports, by role, the number received and where actions are recorded. Upload nothing that identifies people. |
| Partly: label, prompt | (shared word) | **Partly, some channels in place**: Name the channels open so far, who receives reports, by role, and what is missing; upload nothing that identifies people. | **Partly, some of it in place**: Name the channels open so far, who receives reports, by role, and what is still missing. Upload nothing that identifies people. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which channels you plan and when. | **Not yet set up**: Say which channels you will set up, who will receive reports, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No feedback channel applies**: Say why no feedback channel applies to this project; this prints in the mitigation plan. | **No channel for feedback applies**: Explain why no one needs a way to report problems with your system. |

### Q-PO-09

Never longer: 112 words, 5.1.0 112 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Is there a mechanism for individuals affected by AI decisions to contest or appeal those decisions? | Can people affected by a decision your system supports ask for a review? | Can people challenge a decision made with your system's help? |
| Good practice | People affected by a decision the system supports are told they can ask for a review, and have a simple way to do so. A person in a set role reviews the case, and the team records the requests and their outcomes. | — | When your system supports a decision, the people it affects are told they can ask for a review, and have a simple way to do so. A person in a set role reviews the case, and your team records the requests and their outcomes. |
| Why asked | A person who cannot challenge a decision about them has no remedy for an error, and review by a person catches what the system got wrong. | — | (unchanged) |
| Evidence examples | the review procedure; the notice to the people affected; a summary of requests and outcomes | — | (unchanged) |
| Reason prompt | Describe how people learn they can ask for a review, how they ask and who reviews, by role. Give the number of requests and outcomes, never personal details. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they can**: Say how people learn of and make requests, who reviews, by role, and where requests are logged; give counts and outcomes, never personal details. | **Yes, we offer a review on request**: Describe how people learn they can ask for a review, how they ask and who reviews, by role. Give counts of requests and outcomes, never personal details, and where they are recorded. |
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
| Not applicable: label, prompt | (shared word) | **No system documentation applies**: Say why no system documentation applies to this project; this prints in the mitigation plan. | **No documentation of the system applies**: Explain why no one will need documentation to run your system. |

### Q-PO-11

Never longer: 120 words, 5.1.0 119 (longer by 1, allowed by the owner, 28 Nov 2026). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Which of the following governance measures are in place? | same as 5.2.1 | Which of these governance measures do you have in place? |
| Good practice | The team has the governance measures its setting needs, usually data governance, an ethics review process, logging, version control and access control, and wrote down how each works. A tick on national data protection laws means the team identified the law and holds what it requires. Outside reviews and a community board fit higher-risk systems. | — | Your team has the governance measures its setting needs, usually data governance, an ethics review process, logging, version control and access control, and writes down how each works. A tick on national data protection laws means your team identified the law and holds what it requires. Outside reviews and a community board fit higher-risk systems. |
| Why asked | Governance measures keep a system's use responsible after the build team moves on, and which ones fit depends on the risk and the setting. | — | (unchanged) |
| Evidence examples | the terms of reference of the governance or ethics body; the access control policy; approval letters or registrations, with their references | — | (unchanged) |
| Reason prompt | Tick the measures in place and say how each works, naming bodies and roles, not people. For each unticked measure, say whether it does not fit or is still to do. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Every measure our setting needs**: Say how each ticked measure works, naming bodies and roles, not people, why each unticked one does not fit, and where it is recorded. | **Every measure our setting needs**: Tick the measures in place and say how each works, naming bodies and roles, not people, and where it is written down. Say why each unticked one does not fit. |
| Partly: label, prompt | (shared word) | **Some of the measures our setting needs**: Say how each ticked measure works, naming bodies and roles, not people; for each unticked one, whether it does not fit or is still to do. | **Some of the measures our setting needs**: Tick the measures in place so far and say how each works, naming bodies and roles, not people. Say whether each unticked one does not fit or is still to do. |
| Not yet: label, prompt | (shared word) | **None yet**: Say which measures you plan and when. | **No measures in place yet**: Name the measures your setting needs, and when you will put them in place. |
| Not applicable: label, prompt | (shared word) | **No governance measure applies**: Say why no governance measure applies to this project; this prints in the mitigation plan. | **No governance measure applies**: Explain why your system needs none of these governance measures. |

### Q-PO-12

Never longer: 91 words, 5.1.0 93 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed the AI system's performance across the deployment context's diversity (geographic, linguistic, cultural)? | Have you checked your system's results for each place, language, culture and kind of user? | Have you compared your system's results across places, languages and kinds of user? |
| Good practice | The team checked results separately for the places, languages and kinds of user where the system is used, for example districts, dialects, devices or literacy. It wrote down where the system works less well and what it did. | — | Your team checks results separately for the places, languages and kinds of user where your system is used, for example districts, dialects, devices or literacy. It writes down where the system works less well and what it does about it. |
| Why asked | A system tested in one place or language often works worse in another, and users there carry the cost unless someone checks. | — | (unchanged) |
| Evidence examples | results by setting; notes from field testing at different sites; results of testing with users in each language | — | (unchanged) |
| Reason prompt | Name the settings you compared and what you found. Say what you changed, or stated as a limit. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, for each setting**: Name the settings compared, what you found, what you changed or stated as a limit, and where it is recorded. | **Yes, we compared the settings**: Name the settings compared, your findings, any change or stated limit, and where it is recorded. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Name the settings compared so far and what you found, then those still to compare. | **Partly, some of it in place**: Name the settings compared so far, what you found and which are still to compare. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which settings you plan to compare and when, or what is blocking it. | **Not yet compared**: Name the settings you will compare, and when. |
| Not applicable: label, prompt | (shared word) | **No check by setting applies**: Say why no check by setting applies to this project; this prints in the mitigation plan. | **No comparison of settings applies**: Explain why your system's results need no comparison across places, languages or kinds of user. |

### Q-PO-13

Never longer: 129 words, 5.1.0 129 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you planned when and how the AI system will be retired or replaced? | same as 5.2.1 | Have you planned when and how your system will be retired or replaced? |
| Good practice | The team wrote down when the system should be retired or replaced, for example when the need ends, a better method exists or upkeep costs too much. It also wrote down how: who decides, how users and data are handled, and what replaces it. The plan counts the computing and energy the system uses while running, estimated from hardware hours and power draw. | — | Your team writes down when your system should be retired or replaced, for example when the need ends, a better method exists or upkeep costs too much. It also writes down how: who decides, how users and data are handled, and what replaces it. The plan counts the computing and energy the system uses while running, estimated from hardware hours and power draw. |
| Why asked | Systems left running after their purpose ends keep using money and power, and drift without oversight, so planning the end at the start means someone decides when to stop. | — | Systems left running after their purpose ends keep using money and energy and drift without oversight. Planning the end at the start means someone decides when to stop. |
| Evidence examples | the retirement section of the deployment plan; the running cost estimate, with energy | — | (unchanged) |
| Reason prompt | Say what would trigger retirement and who decides, by role. Give your estimate of the computing and energy the system uses while running. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we planned it**: Say what would trigger retirement, who decides, by role, your estimate of computing and energy while running, and where the plan is kept. | **Yes, we planned its retirement**: Say what would trigger retirement, who decides, by role, and where the plan is kept. Estimate the computing and energy your system uses while running. |
| Partly: label, prompt | (shared word) | **Partly, some of the plan**: Say which parts of the plan exist, such as the triggers or the energy estimate, and which are missing. | **Partly, some of it in place**: Say which parts of the plan are set so far and which are missing. Give any estimate of the computing and energy your system uses. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will plan the end of the system, or what is blocking it. | **Not yet planned**: Say who will plan the retirement, by role, and when. |
| Not applicable: label, prompt | (shared word) | **No retirement plan applies**: Say why no retirement plan applies to this project; this prints in the mitigation plan. | **No plan for retirement applies**: Explain why your system needs no plan for when and how it is retired. |

### Q-PO-14

Never longer: 114 words, 5.1.0 115 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Does the system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer? | Does your system handle unusual inputs safely, such as by flagging them for a person rather than giving a confident answer? | Does your system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer? |
| Good practice | The system detects inputs unlike those it was built on, for example by checking value ranges or the model's confidence. It then handles them safely: it flags them, asks a person to decide or falls back to the earlier practice. The team tested this and wrote down how it works. | — | Your system detects inputs unlike those it was built on, for example by checking value ranges or the model's confidence. It then handles them safely: it flags them, asks a person to decide or falls back to the earlier practice. Your team tests this and writes down how it works. |
| Why asked | Every system meets inputs it was not built for, and a safe one flags them for a person to decide instead of giving a confident wrong answer. | — | Every system meets inputs it was not built for, and a safe one flags them for a person to decide. |
| Evidence examples | the design note on handling unusual inputs; test results with unusual inputs; the fallback procedure | — | (unchanged) |
| Reason prompt | Describe how unusual inputs are detected and what the system does then. Say how you tested it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, it does**: Say how unusual inputs are detected, what the system then does, how you tested it and where this is recorded. | **Yes, we handle unusual inputs safely**: Describe how unusual inputs are detected and what your system does then. Say how you tested it and where this is written down. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Say which unusual inputs are detected and handled so far, and which are not. | **Partly, some of it in place**: Describe what is in place so far for unusual inputs, and what is still to build or test. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to detect and handle unusual inputs. | **Not yet handled**: Say how you plan to detect unusual inputs, and when. |
| Not applicable: label, prompt | (shared word) | **No unusual-input handling applies**: Say why no unusual-input handling applies to this project; this prints in the mitigation plan. | **No handling of unusual inputs applies**: Explain why your system needs no way to handle unusual inputs. |

### Q-PO-15

Never longer: 131 words, 5.1.0 126 (longer by 5, allowed by the owner, 28 Nov 2026). Practice same as: 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you communicated the AI system's limitations and intended use to all stakeholders? | Have you told all stakeholders what your system is for and its limits? | Have you told the people who decide on, run or rely on your system its intended use and limits? |
| Good practice | The team told the people who decide on, run or rely on the system what it is for, where it may not be used and its main limits. It did so in writing and in their language, and keeps a record of who was told, by role. How each output is shown to users is a separate question. | — | Your team tells the people who decide on, run or rely on your system what it is for, where it may not be used and its main limits. It does so in writing and in their language, and keeps a record of who was told, by role. How each output is shown to users is a separate question (Q-PO-07). |
| Why asked | Limits that only the build team knows protect nobody, so decision-makers and partners need them in writing before they rely on the system. | — | (unchanged) |
| Evidence examples | the briefing note to partners; the model card or its limitations section; minutes of the handover meeting | — | (unchanged) |
| Reason prompt | Say who was told, by role or organisation, what and how. This text is printed in the model card under "Deployment recommendations", so state the intended use and the main limits first. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we told them**: Give the intended use and main limits first, then who was told, by role or organisation, how, and where it is recorded; this prints in the model card. | **Yes, we shared its use and limits**: Say who was told, by role or organisation, what and how. This prints in the model card, so state the intended use and the main limits first. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Give the intended use and main limits first, then who has been told so far and who not, by role or organisation; this prints in the model card. | **Partly, some of it in place**: Say who has been told so far and who has not, by role or organisation. This prints in the model card, so state the intended use and main limits first. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Give the intended use and main limits first, then when and how you will tell people; this prints in the model card. | **Not yet shared**: Say who you will tell, by role or organisation, and when. This prints in the model card, so state the intended use and main limits first. |
| Not applicable: label, prompt | (shared word) | **No briefing on use and limits applies**: Give the intended use and main limits first, then say why no briefing on use and limits applies here; this prints in the model card and mitigation plan. | **No briefing on use and limits applies**: Explain why no one needs to be told your system's intended use and limits. |

### Q-PO-20

Never longer: 112 words, 5.1.0 114 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you involved representatives of affected communities in the design and evaluation of the AI system? | Have representatives of the affected communities helped design and evaluate your system? | Have you involved representatives of the communities affected in designing and evaluating your system? |
| Good practice | Representatives of the communities affected took part in designing and evaluating the system, for example through a community advisory group or review sessions. Their input was recorded, and the team wrote down what it changed because of it. Participants are described by role or group. | — | Representatives of the communities affected take part in designing and evaluating your system, for example through a community advisory group or review sessions. Your team records their input and writes down what it changed because of it. Participants are described by role or group. |
| Why asked | Communities know what will work and what will harm them in ways a project team cannot, and their review is an outside check on the team's blind spots. | — | Communities know what will work and what will harm them in ways a project team cannot, and their review is an outside check on your team's blind spots. |
| Evidence examples | notes from community review sessions; the terms of reference of a community advisory group; a note of the changes made after their input | — | (unchanged) |
| Reason prompt | Describe who took part, by group or role, how and when. Say what you changed because of their input. Do not upload lists of participants. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they helped**: Say who took part, by group or role, how and when, and what you changed; link the notes, never a participant list. | **Yes, we involved the communities**: Describe who took part, by group or role, how and when, what their input changed and where it is recorded. Do not upload lists of participants. |
| Partly: label, prompt | (shared word) | **Partly, in some of the work**: Say who has taken part so far, by group or role, and where not yet; upload no participant list. | **Partly, some of it in place**: Describe who has taken part so far, by group or role, and who you still need to involve. Do not upload lists of participants. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which communities you plan to involve, how and when. | **Not yet involved**: Say which communities you will involve, how and when. |
| Not applicable: label, prompt | (shared word) | **No community input applies**: Say why no community input applies to this project; this prints in the mitigation plan. | **No involvement of communities applies**: Explain why your system affects no community. |

### Q-PO-21

Never longer: 100 words, 5.1.0 100 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed the AI system's impact on existing workflows and professional practices? | Have you checked how your system changes existing workflows and professional practice? | Have you checked how your system changes the work of its users? |
| Good practice | The team looked at how the system changes the work of the people who use it, such as extra steps, time and responsibilities, and tried it in the real workflow. It wrote down the problems found and what it changed. | — | Your team looks at how your system changes the work of the people who use it, such as extra steps, time and responsibilities, and tries it in the real workflow. It writes down the problems found and what it changed. |
| Why asked | A system that adds work or confusion gets used badly or not at all, and staff may start to rely on it in ways nobody planned. | — | (unchanged) |
| Evidence examples | notes from a trial in the workflow; feedback from users, by role; the updated workflow description | — | (unchanged) |
| Reason prompt | Describe the changes to the workflow you found and how you found them, naming staff by role. Say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Say what workflow changes you found and how, naming staff by role, what you changed and where it is recorded. | **Yes, we checked the effect on work**: Describe workflow changes you found, how you found them and what you changed, naming staff by role. Say where this is recorded. |
| Partly: label, prompt | (shared word) | **Partly, for some of the work**: Say which parts of the workflow you have looked at so far and what is still open. | **Partly, some of it in place**: Describe the changes found so far, naming staff by role, and what is still to check. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will try the system in the real workflow, or what is blocking it. | **Not yet checked**: Say how and when you will try your system in the real workflow. |
| Not applicable: label, prompt | (shared word) | **No workflow check applies**: Say why no workflow check applies to this project; this prints in the mitigation plan. | **No check of the workflow applies**: Explain why no one uses your system as part of their work. |

### Q-PO-22

Never longer: 136 words, 5.1.0 138 (not longer). Practice same as: 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you ensured compliance with applicable data protection regulations and ethical guidelines? | same as 5.2.1 | Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require? |
| Good practice | The team identified which data-protection, research-ethics and sector rules apply where the system is built and where it is used. Examples are the national data protection law and the national research ethics guidelines of each country where the system is built and used. It obtained the approvals and registrations they require, and keeps a record of each with its reference and date. | — | Your team identifies which data protection, research ethics and sector rules apply where your system is built and where it is used, for example the national data protection law and research ethics guidelines of each country involved. It obtains the approvals and registrations they require, and keeps a record of each with its reference and date. |
| Why asked | Approvals are easy to lose track of when research moves into use, and a missing one can stop a deployment and expose the people whose data is used. | — | (unchanged) |
| Evidence examples | approval letters; registration documents; a data protection impact assessment; a note from the institution's data protection officer | — | (unchanged) |
| Reason prompt | List each rule you identified and the approval or registration you hold for it: body, reference and date. Say which you are still waiting for. The platform records your statement and makes no judgement of it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, identified and obtained**: List each rule and its approval or registration: body, reference and date; attach the letters. The platform records your statement and makes no judgement of it. | **Yes, we hold the approvals needed**: List each rule you identified and the approval or registration you hold for it: body, reference, date and where it is kept. The platform records your statement and makes no judgement of it. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: List each rule, the approvals held with body, reference and date, and those you still wait for. The platform makes no judgement of your statement. | **Partly, some of it in place**: List the approvals you hold, with body, reference and date, and those you are still waiting for. The platform records your statement and makes no judgement of it. |
| Not yet: label, prompt | (shared word) | **No, not yet**: same as 5.2.1 | **Not yet obtained**: Say when you will identify the rules that apply, or what is blocking it. |
| Not applicable: label, prompt | (shared word) | **No such rule applies**: Say why no data protection, research ethics or sector rule applies here; this prints in the mitigation plan. The platform makes no judgement of your statement. | **No data or ethics rule applies**: Explain why your system falls under no data protection, research ethics or sector rule. |

### Q-PO-23

Never longer: 95 words, 5.1.0 95 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you established regular review cycles to reassess the AI system's appropriateness and performance? | Do you regularly review your system's performance and whether it should still be used? | Do you regularly review whether your system works well and is still needed? |
| Good practice | The team holds reviews on a set schedule, in proportion to the risk, that look at performance, results by group, user feedback and whether the system is still needed. The decisions are recorded and acted on. | — | Your team reviews your system on a set schedule, in proportion to the risk, looking at performance, results by group, user feedback and whether it is still needed. It records the decisions and acts on them. |
| Why asked | Monitoring watches the numbers, but only a review on a set date asks whether the system should still be used as it is. | — | (unchanged) |
| Evidence examples | the review schedule; minutes of the last review; the decision record of a review | — | (unchanged) |
| Reason prompt | Say how often reviews are held, who takes part, by role, and the date of the last one. Say what it decided. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, on a set schedule**: Give how often you review, who takes part, by role, and the last review's date and decision; link its minutes. | **Yes, we review it on a schedule**: Say how often you review, who takes part, by role, and the last review's date and decision. Say where the minutes are kept. |
| Partly: label, prompt | (shared word) | **Partly, some reviews held**: Say what your reviews cover so far, how often they happen, and what is missing. | **Partly, some of it in place**: Say which reviews are set so far, who takes part, by role, and what is still to set. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when the first review will be and who will take part, by role. | **Not yet reviewed**: Say how often you will review your system, and when the first review is. |
| Not applicable: label, prompt | (shared word) | **No regular review applies**: Say why no regular review applies to this project; this prints in the mitigation plan. | **No regular review applies**: Explain why your system needs no review on a set schedule. |

### Q-PO-24

Never longer: 92 words, 5.1.0 92 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you considered the AI system's impact on equity of access to services? | Have you checked whether people with less access can reach and use your system? | Have you checked who might be unable to reach or use your system? |
| Good practice | The team checked whether people with less access can reach and use the system, such as those with older phones, poor connectivity, low literacy or another language. It wrote down any gap in access and what it did about it. | — | Your team checks whether people with less access can reach and use your system, such as those with older phones, poor connectivity, low literacy or another language. It writes down any gap in access and what it does about it. |
| Why asked | A service delivered through an AI system can leave out the people who most need it, and checking access shows who is left behind. | — | (unchanged) |
| Evidence examples | results of testing on basic phones or offline; notes from users with limited access; a note on the changes made | — | (unchanged) |
| Reason prompt | Name the groups whose access you checked and what you found. Say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked access**: Name the groups checked, what you found and changed, and where it is recorded. | **Yes, we checked access**: Name the groups checked, what you found, what you changed and where it is recorded. |
| Partly: label, prompt | (shared word) | **Partly, some of it in place**: Name the groups checked so far, what you found, and those still to check. | **Partly, some of it in place**: Name the groups checked so far and what you found, and those still to check. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which groups you plan to check and when, or what is blocking it. | **Not yet checked**: Name the groups whose access you will check, and when. |
| Not applicable: label, prompt | (shared word) | **No access check applies**: Say why no access check applies here; this prints in the mitigation plan. | **No check of access applies**: Explain why your system needs no check of who can reach or use it. |

## The question-set table

Rendered by `npx tsx scripts/content/render-tables.ts question-set docs/content/question-set-5.2.1/proposal.json <out> --version 5.2.1`: 28 questions in v0.5.0, 23 proposed (keep 0, reword 23, merge 5, cut 0, replace 0); each kept or reworded question's "Practice same as" is 5.0.0, 5.1.0, 5.2.0, except Q-PO-07, Q-PO-15 and Q-PO-22 (5.1.0, 5.2.0). Batch hash of `question-set:post-processing` for this draft: `22227be974ed4d09bf8434302953991a0fc995bc8d62087050f7f4e4c0ea15a9` (after the post-sitting stems of Q-PO-11 and Q-PO-15) (it changes when a stem or a "Practice same as" value changes). The pre-processing (`c72d8b7b…`) and in-processing (`29ee4b81…`) batch hashes are unchanged by this stage. With `--areas` the script refuses the proposal on three re-points (DC-31, MC-12, MC-15) inherited from 5.1.0's proposal, not from this draft, so the table was rendered without it.
