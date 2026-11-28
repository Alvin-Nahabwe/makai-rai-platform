# Sitting: content 5.2.1, in-processing (draft of 27 Nov 2026, decided 28 Nov 2026)

Each question's table shows 5.1.0, your approved 5.2.0 and the new 5.2.1 side by side, for stems, labels and prompts; 5.2.1 stays the default and you can take the 5.2.0 text on any row.

## Owner's decisions (sitting of 28 Nov 2026)

Answers given 28 Nov 2026, verbatim as the labels were chosen, item by item, with what each changed. "Confirm" and "Keep" answers leave the 5.2.1 text as it is.

1. Print notes: "Keep, as in pre (Recommended)". No change.
2. Partly label: "Confirm, as in pre (Recommended)". No change.
3. Checklist stems (Q-IP-06, Q-IP-13): "Your 5.2.0 stems, as in pre (Recommended)". Q-IP-06 stem is now "Which fairness measures have you computed?" and Q-IP-13 stem "Which other evaluation methods have you used?". Both are rewords in the proposal now (they were keeps).
4. Q-IP-14 stem: "Your 5.2.0 stem (Recommended)" ("Have you checked whether pooling data across populations hides important differences between them?"). Not applied: with that stem Q-IP-14 is 94 words against 93 in 5.1.0 (1 over), and the owner's rule is never longer. The stem stays "Have you checked whether pooling data from several populations hides important differences?". Back to the owner.
5. Not applicable labels (14 pairs): "Draft's, yours on Q-IP-13 (Recommended)". Q-IP-13 Not applicable label is now "No other evaluation method applies" (was "No further evaluation applies"); the other 13 stay as drafted.
6. Q-IP-09 Done label: "\"…the simplest that works\" (Recommended)". Q-IP-09 Done label is now "Yes, we chose the simplest that works" (was "Yes, we chose the simplest model").
7 and 14 (Q-IP-04). Q-IP-04 Done prompt: "Your 5.2.0 prompt (Recommended)" ("Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)."). Q-IP-04 Done prompt is now that text. Q-IP-04 is 139 words against 153 in 5.1.0.
8. Q-IP-04 five groups: "Confirm the five (Recommended)". No change.
9. Never-longer leftovers (Q-IP-16 stem, Q-IP-17 why asked): "Confirm both (Recommended)". No change.
10. Notebook names: "Keep their own names (Recommended)". No change.
11. Q-IP-12 platform sentence: "Keep (Recommended)". No change.
12. Q-IP-18 confidence/calibration: "Keep both (Recommended)". No change.
13. Checklist labels: "Confirm, as in pre (Recommended)". No change.
14 (ten where-asks) and 15: "Confirm all (Recommended)". No change.
17 part 1. Q-IP-13 prompts: "The 5.2.1 set (Recommended)". No change.
17 part 2. Seven N/A prompts, Q-IP-06 Not yet, Q-IP-08 practice: "Confirm all (Recommended)". No change.
16. Other rows with the owner's 5.2.0 text: "No others (Recommended)". No change.

Effect on the files: 5 `edit` rows in changes.json for this stage (Q-IP-06 and Q-IP-13 stems; Q-IP-04 Done prompt; Q-IP-13 and Q-IP-09 labels), the other 138 `accept`; none pending. After the post-sitting return (Q-IP-14 stem) it is 6 `edit` and 137 `accept`; the batch hash is now `68be1a51f71233f54747c120b76c10c9ddc5ca4bf5bb60398f368341aa04c69f`. The batch hash of `question-set:in-processing` is now `83c11e704232ed34818d52035c8031fdc703aa05085141b4fc10931da945d4b6` (it was `29ee4b813aade3a8e4c452c5695e72b04ee30ba3736ee8fa47fe27538d8df305`; two stems changed).

### Post-sitting returns (the owner on the four never-longer refusals, 28 Nov 2026)

2. Q-IP-14 stem: "Allow your stem (+1 word) (Recommended)" (owner's 5.2.0 stem goes in; Q-IP-14 allowed 94 of 93). Applied: the stem is now "Have you checked whether pooling data across populations hides important differences between them?" This supersedes "Not applied" in decision 4. Q-IP-14 is 94 words against 93 in 5.1.0, allowed by the owner; the allowance is a named exception in `__tests__/content/revision-5.2.1.test.ts` and `__tests__/content/question-words.test.ts`.
1, 3 and 4. Q-PP-24, Q-PO-11 and Q-PO-15: not this stage; see the pre- and post-processing files.

### Cross-stage items (sitting of 28 Nov 2026)

1. Stakeholders (Q-PO-15 stem): "Match the practice (Recommended)". Post-processing only. No in-processing change.
2. Measure (Q-PO-11): "Leave it (Recommended)". Post-processing only.
3. Settings (Q-IP-10/15 vs Q-PO-12): "Leave both (Recommended)". Q-IP-10 and Q-IP-15 keep their 5.2.1 text; no change.
4. Checklist stems: "settled by the sittings (owner's 5.2.0 stems on Q-PP-16, Q-PP-17, Q-IP-06, Q-IP-13, Q-PO-11)". Applied here to Q-IP-06 and Q-IP-13 (decision 3); Q-PP-16 and Q-PP-17 are in the pre-processing file, Q-PO-11 in the post-processing file.

## What this sitting decides

The wording of the 22 in-processing questions of content 5.2.1, first drafted from 5.1.0's text only (ruling P6: the 5.2.0 bank was not opened while drafting). The review fixes since then took some of your 5.2.0 words: the Done and Partly labels of Q-IP-06 and Q-IP-13 are your 5.2.0 labels (round 1, ruling P98), Q-IP-13's Done and Partly prompts end with your 5.2.0 print note plus "text" (round 2), and Q-IP-06's Not yet prompt opens as yours did (final fix). Each question's table also shows your approved 5.2.0 stem, labels and prompts beside the draft (ruling P103); they are shown for you to choose between. For each question: the stem, good practice, why it is asked, the evidence examples, four answer labels and four answer prompts (this stage has no gate), and `practiceSameAs`. Every row below is pending. Signing comes after the sitting and is the owner's step.

The rows are in `docs/content/question-set-5.2.1/changes.json` (143 in-processing rows: 6 `edit`, 137 `accept`, none pending, after the 148 pre-processing rows); the bank is `data/content/5.2.1/questionBank.json`. Pre- and post-processing are drafted too, each with its own sitting file. This draft includes the fixes from the round-1 review (27 Nov 2026; decisions 13 to 15) and the round-2 review (28 Nov 2026; decision 17), and both reviews' minor suggestions. The final in-processing fix (round 3, 28 Nov 2026) re-drafts the Not applicable prompts of Q-IP-08 and Q-IP-20 and the Not yet prompt of Q-IP-06 (decision 17), and corrects the account of your 5.2.0 decisions below and in decisions 3 and 4.

## Earlier decisions (5.2.0 sitting, 25 Nov 2026) and what this draft does

These are the owner's decisions on 5.2.0, shown again for the owner to confirm or change. They are inputs to this draft, not settled for 5.2.1.

| Earlier decision (verbatim) | What this draft does |
|---|---|
| Q-IP-08's Not applicable label "No test on other inputs applies (Recommended)" | Carried: Q-IP-08's Not applicable label is "No test on other inputs applies". |
| Q-IP-22's Done label "Yes, we checked (Recommended)" | Carried: Q-IP-22's Done label is "Yes, we checked". It is the one Done label that does not name its practice; the stem does. |
| Q-IP-04 "Add it to Done too (Recommended)": the consent caution on the Done prompt | Carried, in this draft's own words: Q-IP-04's Done, Partly and Not yet prompts each end "Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)." The rest of the Done prompt is new ("why you chose them", not "why those"; see decision 7). |
| "Keep the print notes (Recommended)" | Carried. On the 8 questions whose text prints in the model card (Q-IP-01, 02, 06, 08, 13, 15, 19, 20), the Done, Partly and Not yet prompts say so; no Not applicable prompt does (the line under the box says it once). Q-IP-13's text prints with its AUC-ROC tick under "Overall metrics", so its Done and Partly prompts now say "This text and your AUC-ROC tick print in the model card", close to your 5.2.0 words (decision 17). Q-IP-03, 04 and 12 keep their notes on what the model card lists or what you type into it. |
| The "No … applies" pattern for Not applicable labels | Carried on all 22, each naming the practice, with "of" phrases over noun stacks ("No check of the data splits applies"). |
| No hedged Done label | Carried: every Done label is "Yes, we" plus the practice, except Q-IP-22's owner label. |
| "Partly, some of it in place" (post-processing, owner) | Extended to 20 in-processing questions; Q-IP-06 and Q-IP-13 depart, because their "Which ...?" stems need labels that answer which (ruling P98; see decisions 2 and 13). |
| Stems "Accept all (Recommended)" (5.2.0's stems) | This accepted all 22 of your 5.2.0 stems. The draft does not carry that acceptance: it words its own stems from 5.1.0 (16 change, 6 stay; decision 3), so only 3 of its 22 stems match yours word for word (Q-IP-02, 09 and 21). Your accepted stems include rewordings this draft does not carry, such as Q-IP-06 "Which fairness measures have you computed?" and Q-IP-13 "Which other evaluation methods have you used?", and on Q-IP-12, 18 and 22 your accepted stem is 5.1.0's own text, which this draft changes. Your 5.2.0 stem is in each question's table, and decision 16 lets you take it on any row. |
| Filler "Accept the cuts (Recommended)" | In the first draft six questions were trimmed to fit after measuring; they were re-drafted in skill order (controller ruling P95). What still does not fit is listed (decision 9). |
| Edited row: Q-IP-04's Done prompt "Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)." | Not carried as written. It asks where the results are within 200 code points (198) by using short phrases ("why those", "where results are") that this draft's voice rules avoid; this draft's Done prompt keeps "why you chose them" and does not ask where. Offered as option (d) in decision 14. |
| "Accept all remaining (Recommended)" | This accepted every 5.2.0 label and prompt you did not decide separately (5.2.0 sitting: "Every other row is accepted as drafted"); stems were the separate "Accept all" above. The draft does not carry that acceptance: 13 of its 88 labels match your 5.2.0 labels word for word (the Not applicable labels of Q-IP-01, 06, 07, 12, 19, 21 and 24; the Done and Partly labels of Q-IP-06 and Q-IP-13, from the round-1 fix, ruling P98, decision 13; and the two labels you decided separately, Q-IP-08's Not applicable label and Q-IP-22's Done label), and none of its 88 prompts matches yours. Your 5.2.0 labels and prompts are in each question's table, and decision 16 lets you take any of them. Among the texts that differ are some the 5.2.0 review changed on the record: Q-IP-13's print notes (now close to yours, decision 17), the Not yet label "None yet" (Q-IP-06, 13), and the Not applicable labels "No recording of limits applies" (Q-IP-20), "No recording for retraining applies" (Q-IP-10), "No data split applies" (Q-IP-02), "No pooling check applies" (Q-IP-14), "No other evaluation method applies" (Q-IP-13, which named "other" because the stem asks about other methods) and "No choice of simplest model applies" (Q-IP-09). |

## For your decision

1. **Print notes name the document, and one field pair.** The notes read "This prints in the model card." 5.1.0 named the field ("under \"Architecture\""); with four prompts each needing room for the ask, this draft names the document, as pre-processing does. Q-IP-20 is the exception: its notes say "under known limitations and out-of-scope uses", because its text prints in two places. Confirm, or ask for field names where they fit.
2. **Partly label.** "Partly, some of it in place" on 20 of 22. Q-IP-06 and Q-IP-13 depart: their stems ask "Which ...?", so their Partly labels name what is partly done ("Some of the measures that fit", "Some of the methods our model needs"; see decision 13). Confirm for in-processing.
3. **Stems.** 16 stems change: Q-IP-02, 04, 07, 08, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 22, 24. The reasons: "your model" for "the model" (one voice, copy review pattern 3); plain words for jargon ("differential impact across demographic groups" becomes "harm some groups more than others", "aggregating ... masks" becomes "pooling ... hides", "failure modes" becomes "the errors it makes"; pilot: "the wording is confusing"); "e.g." and parentheses that were not codes removed (Q-IP-04, 07, 10, 16); Q-IP-15 moves from past tense ("When you tuned ..., did you check") to a "Have you" question (copy review row 12). Q-IP-01, 03, 09 and 21 keep their 5.1.0 stems; Q-IP-06 and Q-IP-13 keep theirs, as your OD-09 ruling (5 Nov 2026) on checklists had them, but on 25 Nov 2026 ("Accept all") you approved reworded stems for both: "Which fairness measures have you computed?" and "Which other evaluation methods have you used?". Measured against your accepted 5.2.0 stems rather than 5.1.0, 19 of this draft's 22 stems differ; only Q-IP-02, 09 and 21 match. Some of the changes above are ones you already approved at 5.2.0: Q-IP-02's stem ("ensured" becomes "checked") is your 5.2.0 stem word for word, and Q-IP-19's "harm some groups more than others" for "differential impact across demographic groups" is your 5.2.0 wording (5.2.0 sitting, "Stems whose scope or strength changed"). On Q-IP-12, 18 and 22 your accepted stem is 5.1.0's own text, and this draft still changes it ("your model" for "the model", or for "this model" on Q-IP-12, which also says "written" for "created"). Your 5.2.0 stem is in each table. Each changed stem is a reword in the proposal and changes the question-set batch hash.
4. **Q-IP-14 stem: "considered" becomes "checked".** "Have you considered whether aggregating data ... masks ..." becomes "Have you checked whether pooling data from several populations hides important differences?" The good practice already asks the team to compare results and check; the pilot asked for answers that fit the question ("Some questions ask if you have considered ... 'Yes' would be a more appropriate option"). It asks a little more of a Done answer than "considered" did. You already approved this change at 5.2.0 (5.2.0 sitting, "Stems whose scope or strength changed": "'Considered' becomes 'checked', which is what the practice asks"; settled by your "Accept all"); your 5.2.0 stem words the rest differently ("pooling data across populations hides important differences between them"). Confirm.
5. **Not applicable labels that name a check, not a condition**, because the mitigation plan prints the label without the stem (copy review row 2): Q-IP-02 "No check of the data splits applies", Q-IP-14 "No check of pooled data applies", Q-IP-15 "No check of tuning by group applies". Q-IP-19 "No assessment of harm by group applies" and Q-IP-09 "No search for a simpler model applies" may read thinly there. Confirm, or name better words.
6. **Q-IP-09 Done label "Yes, we chose the simplest model".** It drops "that performs well enough", which does not fit beside "Yes, we" in 40 characters. Read alone, it can sound as if the simplest model was chosen whatever its performance. Confirm, or choose words.
7. **Q-IP-04 Done prompt.** Its consent sentence is the one in your 5.2.0 Done prompt, word for word ("Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)."; 5.1.0 also had "just for this check"). The first sentence is new: "Name the groups, why you chose them and the size of the smallest; type the numbers into the model card yourself." Your 5.2.0 Done prompt also asked where the results are, in 198 code points, by using short phrases ("why those", "where results are") that this draft's voice rules avoid. Written with full clauses and every element, the where clause takes the prompt past the 200 code point limit, so this one does not yet ask where; decision 14 gives the options, your 5.2.0 text among them. Confirm.
8. **Q-IP-04's five groups are restored.** The first draft cut Q-IP-04's good practice to "sex, age group or district" under the voice profile's rule of at most three in a "such as" list. Both reviewers flagged it (one as Important): the pilot asked to "Add language bias to the types of bias". Under ruling P99 (a list that carries meaning keeps its items) the good practice again reads "such as sex, age group, district, language, or rural and urban", as in 5.1.0. The question is 140 words against 153. The stem keeps 5.1.0's own examples "age, gender or ethnicity". Confirm.
9. **What the never-longer rule still leaves out.** In the first draft the measure ran before the copy skills had finished, and Q-IP-07, 14, 16, 17, 18 and 21 were then trimmed to fit, against your rule that nothing is cut to meet a number. Under controller ruling P95 those six were re-drafted from their 5.1.0 text through the copy skills in order (clarify, humanizer with read-aloud, content-humanizer findings, rigor-loop on meaning), and only then measured. The re-draft restored every clause the trim had dropped: "feature importance" (Q-IP-07), how the features were checked (Q-IP-17 Partly), "what you found" (Q-IP-14 Partly), "until then" (Q-IP-18 Not yet), "your code, data processing and models" (Q-IP-21 Not yet), and "important" differences (Q-IP-14 stem). What still does not fit:
   - Q-IP-16 stem: 5.1.0 gave two examples ("majority class, logistic regression"). The stem keeps one, "always predicting the most common class", because it says what a baseline is; "a logistic regression" is in the good practice. Both examples in the stem would make the question 5 words longer than 5.1.0.
   - Q-IP-17 why asked: "a shortcut in the data" became "a shortcut", because the stem already says "shortcuts in the data". Not a loss of meaning; listed because it was worded with the limit in view.
   Confirm, or let a question run longer than its 5.1.0 text (which the never-longer rule forbids today).
10. **Notebook names.** Evidence examples put words before codes, using each notebook's own name: "the subgroup fairness notebook (C-13)", "the disaggregated performance notebook (C-14)", "the bias mitigation notebook (C-15)", "the explainability analysis notebook (C-18)". "Disaggregated" and "explainability" are the notebooks' words, not the plain words used elsewhere ("by group", "explanation method").
11. **Q-IP-12 good practice keeps "A model card issued by this platform counts."** It is 5.1.0's sentence and tells the team what counts as evidence; it names the product. Keep, or drop.
12. **Q-IP-18: "confidence" and "calibration".** The stem and labels say confidence; the prompts say calibration, as 5.1.0 did, and the good practice joins them ("a calibration plot"). Keep, or use one word.
13. **Checklist labels (ruling P98, from the round-1 review).** Both reviewers found that "Yes, we computed the measures that fit" and "Yes, we used the methods that fit" do not answer a "Which ...?" stem. That is the grammar slip the pilot named, the other way round. The labels now answer which. Q-IP-06: "Every measure that fits our use" (the label you accepted at the 5.2.0 sitting), "Some of the measures that fit", "No measures computed yet", "No fairness measure applies" (unchanged). Q-IP-13: "Every method our model needs" (also the label you accepted at the 5.2.0 sitting), "Some of the methods our model needs", "No methods applied yet", "No further evaluation applies" (unchanged). The Partly and Not yet labels follow the shape of your accepted Done labels and say what is not done. Confirm, or choose words.
14. **Done prompts ask where the work is recorded (your answer of 27 Nov 2026, "Ask, except printed ones (Recommended)").** Of the 14 questions whose text prints in no document, Q-IP-03 (attach the results file), Q-IP-10 and Q-IP-12 already asked it. Ten now ask it, each re-drafted through the copy skills and only then measured: Q-IP-07, 09, 11, 14, 16, 17, 18, 21, 22, 24. Every 5.1.0 clause of each is kept: for example Q-IP-07 is now "Name the method and main drivers, whether a domain expert, by role, reviewed them, what they concluded and where this is kept." Seven of them sit at exactly their 5.1.0 length (Q-IP-09, 11, 14, 16, 21, 22 and 24 are 107, 104, 93, 100, 101, 111 and 100 words, each equal to 5.1.0). The 8 printing questions (Q-IP-01, 02, 06, 08, 13, 15, 19, 20) keep a Done prompt that asks for the text the card prints; Q-IP-20 also asks where the full text is kept.
    - **Q-IP-04 does not fit, so it is unchanged and yours to decide.** With the where clause and every 5.1.0 element, written in full clauses as this draft's voice rules ask (no "why those", no "where results are"), its Done prompt is 222 code points; the limit is 200. Your own 5.2.0 text fits because it uses those short phrases. Options: (a) keep it as it is (194 code points): the numbers you type into the model card are the record; (b) "Name the groups, why you chose them, the size of the smallest and where the results are kept, and type them into the model card. Collect no new sensitive attribute, such as ethnicity, without consent." (200 code points), which drops "yourself" (the platform does not compute the numbers) and the pointer to Q-PP-13; (c) allow this one prompt past 200 code points, with every element kept: "Name the groups, why you chose them, the size of the smallest and where the results are kept; type the numbers into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)."; (d) your edited 5.2.0 Done prompt (198 code points), which asks where and keeps every element (a) keeps: "Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13)." Its cost is the short phrases "why those" and "where results are", which the controller's voice rules for this draft avoid as hard to read aloud; those rules are the controller's, not yours. The test names Q-IP-04 as waiting for this decision.
    Confirm the ten, and choose for Q-IP-04.
15. **Other wording the review changed (controller's rulings and the reviews, not an owner answer).** Q-IP-14 good practice ends "whether one model serves all or separate handling is needed" again: the draft's "or each needs separate handling" left no room for the middle case, one model with separate handling for the group that needs it. Q-IP-09 Partly now asks what is missing: "Give the performance you set as acceptable, the simpler models tried so far and what is still to compare or decide." Confirm.
16. Rows where you want your 5.2.0 text instead of 5.2.1: name them, or answer all at once.
17. **Wording the round-2 review changed (28 Nov 2026; the reviews and the controller's rulings, not an owner answer).**
    - Q-IP-13's prompts. The model card prints what the team types for Q-IP-13 under "Overall metrics", with the AUC-ROC tick and no status line. The earlier prompts said only that the tick prints. Done and Partly now end "This text and your AUC-ROC tick print in the model card." (your 5.2.0 words with "text" added, so "This" is clear), and Not yet reads "Write that no additional method is used yet, then name the methods you plan to use and when. This prints in the model card.", so a plan does not read as methods used ("additional" keeps it true beside Q-IP-03's results, which print in the same field). The Done prompt no longer asks which methods are "still to do", which its label "Every method our model needs" rules out; it asks why each unticked one does not fit, and Partly asks whether each unticked one does not fit or is still to do (5.1.0's words). Your 5.2.0 prompts made the same two changes in other words, and your 5.2.0 Done prompt also asks where the report is, which this draft does not ask on a question whose text prints (your answer of 27 Nov 2026). Both are in the Q-IP-13 table. Choose 5.2.1 or 5.2.0.
    - Q-IP-08's good practice lists the varied inputs as examples again ("in the ways expected in use, for example added noise, ..."). The colon list read as the full set of tests, which a tabular or text model could never meet ("lower image or sound quality"). 5.1.0 said "Examples are". Confirm.
    - Seven Not applicable prompts now ask why, by naming the condition of the project that makes the practice not apply, instead of asking the team to state the result the practice exists to find, which a team that skipped the work could type: Q-IP-04 "Explain why your model's data and outputs involve no groups of people.", Q-IP-08 (re-drafted in the final fix, below), Q-IP-13 "Explain why your team does not train or evaluate a model of its own.", Q-IP-16 "Explain why your team trains no model to compare with a baseline.", Q-IP-17 "Explain why your model does not learn from data, for example because it is a fixed set of rules.", Q-IP-20 (re-drafted in the final fix, below), Q-IP-24 "Explain why your model will not be used on data from after its training period.". Two of the old prompts said the opposite of their own why asked (Q-IP-08, Q-IP-24). Your 5.2.0 prompts took another route ("Say why no ... applies to this project"), which repeats the label; they are in each table. Confirm, or choose 5.2.0 on any of the seven.
    - Final fix (round 3, 28 Nov 2026; your decision "Fix all, one check (Recommended)"). Three prompts are re-drafted. Q-IP-08's Not applicable prompt is now "Explain why your model needs no testing on data that differs from its training data." The round-2 text, "Explain why your model's inputs in use will come from the same source and process as its training data.", named a condition under which the practice still applies: data from one source and one process still has missing or wrong values, rare cases and noise, which the practice tests for. It was the same claim your accepted 5.2.0 sitting removed ("Inputs in use will not differ"), because the question's own why asked says field data is noisier than training data. Q-IP-20's Not applicable prompt is now "Explain why your model's limits need not be written down." The round-2 text, "Explain why no one outside your team will deploy or rely on your model.", named the wrong condition: your own team, and those who join it later, also rely on the model and may use it in another setting, and the answer prints in the model card's limitations and out-of-scope fields. Both now ask why without supplying a reason, as pre-processing's Q-PP-07 does. Q-IP-06's Not yet prompt is now "Write that no fairness measure is computed yet, then name the measures you expect to fit your use and when you will compute them. This prints in the model card." The model card prints this text under "Fairness metrics with the team's own threshold" with no status line, so the round-2 text ("Name the measures you expect to fit your use, and when you will compute them.") would have printed a plan as if it were the measures computed. It now opens as your 5.2.0 prompt did ("Write that no fairness measure is computed yet"), the same shape as Q-IP-13's Not yet. Each was re-drafted through the copy skills and only then measured; Q-IP-06, 08 and 20 stay at 133, 145 and 140 words (5.1.0: 142, 152, 146). Confirm, or choose your 5.2.0 prompt on any of the three.

## Reviewer suggestions (Minor, not applied)

From the round-1 reviews (A and B, 27 Nov 2026). Under the review's fix rule only Critical and Important findings were fixed; these are listed for you, one line each. A Minor that the other reviewer raised as Important was fixed and is not listed (Q-IP-04's five groups, B M-1; Q-IP-14's "separate handling", B M-2).

- Q-IP-12 Done prompt (A, B M-4): "Attach or link it; the model card lists it." reads as the card listing itself; "the issued model card lists it" would disambiguate.
- Q-IP-16 Partly prompt (A, B M-6): "with both results" after plural "baselines".
- Q-IP-16 good practice (A): one 40-word sentence with "on the same test data" inserted mid-clause stumbles when read aloud.
- Q-IP-13 good practice (A): without 5.1.0's semicolon, "..., and calibration and AUC-ROC where ..." stumbles when read aloud.
- Q-IP-07 Not yet label and stem (A): "Not yet applied" uses a different verb from the stem's "used"; "to explain" can read as explaining to others rather than checking the drivers. (This label is unchanged by the fix.)
- Q-IP-14 and Q-IP-19 stems (A, B M-2): "hides important differences" drops "subgroup" (differences between what?); Q-IP-19 drops "demographic". The practices carry the scope. Your approved 5.2.0 stems made both changes too (decisions 3 and 4).
- Q-IP-17 why asked (A): "a shortcut" for "a shortcut in the data" (decision 9).
- Q-IP-03 Done prompt (A): drops "when you generate the card" from "type the numbers into the card".
- Q-IP-06 stem (A): "metrics" beside "measures" everywhere else (stem kept by OD-09).
- Q-IP-02 stem (A, B M-10): "ensured ... representative" became "checked ... come from the same population", a weaker verb the practice justifies. It is your approved 5.2.0 stem word for word (decision 3).
- Earlier decisions, Q-IP-04 row (A): says the consent caution is "Carried"; 5.2.0's Partly and Not yet prompts kept "just for this", which 5.2.1 drops (the caution is broader, not weaker).
- Proposal, Q-IP-18 reason (A, B M-12): "Its help text needs rewriting (FR-PUB-01)" is carried from 5.0.0 and reads as an open task; eight actions moved from keep to reword with reasons that still justify only keeping (Q-IP-02, 04, 07, 12, 14, 16, 19, 20).
- Q-IP-12 Not applicable prompt (B M-3): "No model card applies" / "Explain why your model needs no model card." echoes its label; Q-IP-01 is a near echo.
- Q-IP-20 Partly and Not yet prompts (B M-5): one verb "Write" governs objects it does not fit ("and what is still to test", "and when you will write the rest"); add "say".
- Q-IP-14, 17, 22 Partly prompts (B M-7): the trailing "those still to ..." sits several clauses after its noun.
- Q-IP-13 Not applicable label (B M-8): "No further evaluation applies" prints alone in the mitigation plan, where "further" has no anchor.
- Q-IP-10 labels (B M-9): "retrain" also reads as updating the model on new data; the practice is re-running training to get the same model.
- Q-IP-03 Partly and Q-IP-02 Partly and Not yet prompts (B M-13): Q-IP-03 Partly omits "type the numbers into the card"; Q-IP-02's drop "how the test data differs from where your model will be used", though their text prints in the model card.
- `task-7b-report.md` Round 2 measure column (B M-14): Q-IP-17 "117 / 119" and Q-IP-18 "93 / 94" disagree with the script at the round-1 fix (117 and 93); Q-IP-17 is now 118 after the round-2 Not applicable prompt.
- Read-aloud stumbles (A): Q-IP-04 "Collect no new sensitive attribute" is stiff but the owner's 5.2.0 words.

From the round-2 reviews (A and B, 28 Nov 2026), one line each, merged where both raised it. Round-1 lines that round 2 fixed are removed (Q-IP-08's colon list, Q-IP-13's "still to do", Q-IP-13's print notes, the Q-IP-16 and Q-IP-20 Not applicable prompts; decision 17).

- Q-IP-07 Done prompt (A M-1, B M-10): "Name ... whether a domain expert, by role, reviewed them" stumbles read aloud ("Name ... whether"), and the one sentence carries five asks.
- Q-IP-09 Done prompt (A M-2, B M-9): "why you chose yours" is a clipped tail; the question sits at its 5.1.0 length.
- Done prompts (A M-3): six end "and where this is kept" (Q-IP-07, 11, 17, 18, 22, 24); vary where length allows.
- Q-IP-10 and Q-IP-20 Not applicable labels (A M-5, B M-3): "No record for retraining applies" and "No record of limits applies" use the shape the 5.2.0 review replaced as leaning toward Not yet; your accepted "No recording ..." labels are in the 5.2.0 column.
- Q-IP-12 why asked (A M-6): keeps 5.1.0's "when the team moves on"; elsewhere the text says "your team".
- Stems (A M-8, B M-4): your accepted 5.2.0 stems differ on several questions (for example Q-IP-20 "must not be used", 5.2.1 "should not be used"); they are in the 5.2.0 column.
- Decision 13 (A M-10): the Q-IP-06 and Q-IP-13 Partly labels are your own 5.2.0 labels word for word, not only in their shape.
- Earlier decisions, "No hedged Done label" row (B M-2): "every Done label is 'Yes, we' plus the practice" no longer holds for Q-IP-06 and Q-IP-13 ("Every ...", ruling P98).
- Q-IP-13 good practice (B M-5): "stable and honest estimates" became "realistic"; "honest" also meant not flattering.
- Q-IP-06 good practice (B M-6): "a fitting measure not listed is named in the reason" became "names any fitting measure the list leaves out", which drops where it is named.
- Q-IP-14 good practice (B M-7): drops "within them" after "opposite trends".
- Q-IP-16 Done prompt (B M-8): "Name the baseline, both results, ..." puts "Name" over "both results".
- Q-IP-19 Not yet prompt (B M-11): drops "never records about people" on a field that prints; your 5.2.0 text kept it as "with no records about people".
- Q-IP-21 Done prompt (B M-12): "where and with which tools" can read as which parts rather than which repository.

### Round 3

From the round-3 reviews (A and B, 28 Nov 2026), one line each, merged where both raised it. Lines already listed above are not repeated (Q-IP-10 and Q-IP-20 Not applicable labels; the Q-IP-18 proposal reason). The round-2 line on Q-IP-06's Not yet prompt is removed: the final fix answers it (decision 17).

- Q-IP-06 Partly prompt (A M-3): drops two 5.1.0 elements, "say why they fit" and why any unticked measure does not fit (your 5.2.0 Partly: "why any other does not fit").
- Not applicable prompts that ask the team to assert a judgement rather than a checkable condition (A M-4): Q-IP-07 "Explain why your model needs no explanation of how it decides.", Q-IP-02 "Explain why your model needs no separate training, validation and test sets.", Q-IP-12 "Explain why your model needs no model card.".
- Q-IP-20 Not yet prompt (A M-5, B M-6): it prints under the model card's limitations field with no status line, so "and when you will write the rest" lands there; your 5.2.0 "Write that the limits are not yet recorded" was safer.
- Q-IP-04 stem (B M-1): "for each group that matters, such as age, gender or ethnicity?" names attributes as groups; 5.1.0 and your 5.2.0 said "by age, gender or ethnicity".
- Q-IP-13 and Q-IP-16 Not applicable prompts (B M-2): a team deploying a model it did not train can still evaluate it, or compare it with a baseline on its own test data; Q-IP-13's "or evaluate" also lets "we do not evaluate" stand as the reason.
- Q-IP-10 Not applicable prompt (B M-3): "Explain why no one will need to train your model again." The why asked says the records also let anyone check a result, which needs them even when no retraining is planned.
- "Questions" lead (B M-4): "Each table shows the 5.1.0 text beside the draft." The tables now have three columns; the file's opening line says so correctly.
- Q-IP-20 good practice (B M-5): "writes down" and then "records" for the same act within two sentences (5.1.0 used "wrote down" twice).

## Medians (measured, not tested)

`node scripts/content/question-words.mjs data/content/5.2.1` (words of stem, good practice, why asked and the longest prompt):

| | 5.1.0 | 5.2.1 draft |
|---|---|---|
| In-processing median | 117.5 | 111 |
| Whole version median (all three stages drafted) | 121 | 116 |

## Never longer, per question

One question is longer than its own 5.1.0 text, by the owner's allowance (post-sitting return 2, 28 Nov 2026): `longer than 5.1.0: Q-IP-14` (94 of 93). Every other question is not longer. Words: stem + good practice + why asked + longest prompt.

| Question | 5.1.0 | 5.2.1 | Result |
|---|---|---|---|
| Q-IP-01 | 114 | 109 | not longer |
| Q-IP-02 | 139 | 125 | not longer |
| Q-IP-03 | 140 | 131 | not longer |
| Q-IP-04 | 153 | 139 | not longer |
| Q-IP-06 | 142 | 133 | not longer |
| Q-IP-07 | 117 | 116 | not longer |
| Q-IP-08 | 152 | 145 | not longer |
| Q-IP-16 | 100 | 100 | not longer |
| Q-IP-17 | 119 | 118 | not longer |
| Q-IP-18 | 94 | 93 | not longer |
| Q-IP-09 | 107 | 107 | not longer |
| Q-IP-10 | 108 | 107 | not longer |
| Q-IP-11 | 104 | 104 | not longer |
| Q-IP-12 | 118 | 111 | not longer |
| Q-IP-13 | 125 | 125 | not longer |
| Q-IP-14 | 93 | 94 | longer by 1, allowed by the owner, 28 Nov 2026 |
| Q-IP-15 | 122 | 116 | not longer |
| Q-IP-19 | 118 | 110 | not longer |
| Q-IP-20 | 146 | 140 | not longer |
| Q-IP-21 | 101 | 101 | not longer |
| Q-IP-22 | 111 | 111 | not longer |
| Q-IP-24 | 100 | 100 | not longer |

## Practice same as

Every in-processing question lists 5.0.0, 5.1.0 and 5.2.0: 5.1.0 kept 5.0.0's good practice for all 22, 5.2.0 kept 5.1.0's practice, and this draft changes the words, not the practice. An answer saved under any of the three shows no "good practice changed" mark. The proposal gives each value (D-426), and the bank's values equal it.

## Questions

Each table shows the 5.1.0 text beside the draft. "(unchanged)" means the 5.1.0 text stays. Labels are bold.

### Q-IP-01

Never longer: 109 words, 5.1.0 114 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you written down why you chose this type of model for your problem and your data? | Have you recorded why this type of model suits your problem and data? | (unchanged) |
| Good practice | The team wrote down the model types it considered and why the chosen one fits the problem, the data, and the people who must understand or maintain it. It also noted what it gave up by choosing it. | — | Your team writes down the model types it considered and why the chosen one fits the problem, the data, and the people who must understand or maintain it. It also notes what it gave up by choosing it. |
| Why asked | A model chosen by habit may be harder to explain and keep running than the problem needs, and a written choice shows later users what it was built to do. | — | (unchanged) |
| Evidence examples | the model choice note; the methods section of the protocol; a comparison table of candidate models | — | (unchanged) |
| Reason prompt | Name the model type and the alternatives you considered, then why you chose it. This text is printed in the model card under "Architecture". Keep it short and factual. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we recorded why**: Name the model type, the alternatives, why you chose it and where this is recorded; this prints in the model card. | **Yes, we wrote down the choice**: Name the model type, the alternatives you considered and why you chose it, in a few factual lines. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some of it is recorded**: Name the model type and the alternatives weighed so far, then what is still open; this prints in the model card. | **Partly, some of it in place**: Name the model type and the alternatives considered so far, and what is still to write down. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Name the model type you expect and when you will record the choice; this prints in the model card. | **Not yet written down**: Name the model type you expect to use and when you will write down the choice. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No choice of model type applies**: Say why no choice of model type applies to this project; this prints in the model card and mitigation plan. | **No choice of model type applies**: Explain why your project has no type of model to choose. |

### Q-IP-02

Never longer: 125 words, 5.1.0 139 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you ensured that training, validation, and test datasets are representative of the same underlying population? | same as 5.2.1 | Have you checked that your training, validation and test sets come from the same population? |
| Good practice | The team split its data into training, validation and test sets so that no person, household or site appears in more than one where that would leak information. It checked that the sets come from the same population, and wrote down how the test set differs from the setting of use. | — | Your team splits its data into training, validation and test sets so that no person, household or site appears in more than one where that would leak information. It checks that the sets come from the same population, and writes down how the test set differs from the setting of use. |
| Why asked | When test data overlaps with training data, or comes from a different population, the reported performance is wrong in ways nobody sees until the system is used. | — | When test data overlaps with training data, or comes from a different population, the reported performance is wrong in ways nobody sees until your model is in use. |
| Evidence examples | the data split code or its description; a table comparing the sets by group and source; the evaluation section of the protocol | — | (unchanged) |
| Reason prompt | Say how you split the data and how you checked the splits, facts first. This text is printed in the model card under "Evaluation data and how it differs from training data". Say how the test data differs from where the model will be used. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Say how you split and checked the sets, how the test data differs from the setting of use and where this is recorded; this prints in the model card. | **Yes, we checked the splits**: Say how you split the data and checked the splits, facts first, then how the test data differs from where your model will be used. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some checks done**: Say how you split the data, which checks are done and which are not, and how the test data differs from the setting of use; this prints in the model card. | **Partly, some of it in place**: Say how you split the data, what you have checked so far and what is still to check. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to split and check the data; this prints in the model card. | **Not yet checked**: Say how you plan to split the data and when you will check the splits. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No data split applies**: Say why no data split applies to this project; this prints in the model card and mitigation plan. | **No check of the data splits applies**: Explain why your model needs no separate training, validation and test sets. |

### Q-IP-03

Never longer: 131 words, 5.1.0 140 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1? | Have you measured the kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1? | (unchanged) |
| Good practice | On held-out test data, the team reported the confusion matrix and the measures that matter for its use, such as precision, recall, specificity and F1. It wrote down which kind of error costs the people affected more, and so which measure it watches most. | — | On held-out test data, your team reports the confusion matrix and the measures that matter for its use, such as precision, recall, specificity and F1. It writes down which kind of error costs the people affected more, and so which measure it watches most. |
| Why asked | Accuracy alone can hide a model that misses most of the cases that matter, and which error is worse, a missed case or a false alarm, depends on the use. | — | (unchanged) |
| Evidence examples | the evaluation report with the confusion matrix; the summary file from the evaluation notebook; a link to the metrics in the repository | — | (unchanged) |
| Reason prompt | Name the measures you report and why those, then the error that costs most. Attach the results file: the model card lists it under "Overall metrics", and you type the numbers there when you generate the card. Report the numbers, not judgements of them. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we measured them**: Name the measures, why those, and the costliest error; give numbers, not judgements. Attach the results file: the model card lists it, and you type the numbers in when you generate it. | **Yes, we measured the errors**: Name the measures you report, why you chose them and the error that costs most. Give numbers, not judgements; attach the results file, which the model card lists, and type the numbers into the card. |
| Partly: label, prompt | (shared word) | **Partly, some measures so far**: Name the measures reported so far and those still to do; give numbers, not judgements. | **Partly, some of it in place**: Name the measures reported so far and those still to measure. Give numbers, not judgements; attach the results file, which the model card lists. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will measure the errors on held-out data, or what is blocking it. | **Not yet measured**: Name the measures you will report, the error you expect to cost most, and when you will measure them. |
| Not applicable: label, prompt | (shared word) | **No error measurement applies**: Say why no error measurement applies to this project; this prints in the model card and mitigation plan. | **No measure of errors applies**: Explain why your model makes no predictions whose errors can be measured. |

### Q-IP-04

Never longer: 139 words, 5.1.0 153 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you calculated performance metrics separately for each relevant subgroup (e.g., by age, gender, ethnicity)? | Have you measured performance separately for each relevant group, for example by age, gender or ethnicity? | Have you measured your model's performance separately for each group that matters, such as age, gender or ethnicity? |
| Good practice | The team reported the model's main performance measures separately for each group that matters where it will be used, such as sex, age group, district, language, or rural and urban. The groups include any the data shows to be under-represented, and each result gives the number of cases. Groups too small for a reliable estimate are named as such, not left out. | — | Your team reports the model's main performance measures separately for each group that matters where it will be used, such as sex, age group, district, language, or rural and urban. The groups include any the data shows to be under-represented, and each result gives the number of cases. It names any group too small for a reliable estimate, and does not leave it out. |
| Why asked | A model can look good on average and still work badly for one group, and the people in that group carry the cost of its errors. | — | (unchanged) |
| Evidence examples | the summary file from the C-14 notebook; a per-group metrics table with group sizes | — | the summary file from the disaggregated performance notebook (C-14); a per-group metrics table with group sizes |
| Reason prompt | Name the groups you used, why those groups, and the size of the smallest. When you generate the model card, type the numbers into "Disaggregated performance"; the platform does not compute them. Do not collect a new sensitive attribute, such as ethnicity, just for this check without consent (see Q-PP-13). | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, for each group**: Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). | **Yes, we measured results by group**: Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Partly: label, prompt | (shared word) | **Partly, some groups so far**: Name the groups measured so far and those still to do; the platform does not compute the results. Collect no new sensitive attribute, such as ethnicity, just for this without consent (see Q-PP-13). | **Partly, some of it in place**: Name the groups measured so far, the size of the smallest and the groups still to measure. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which groups you plan and when. Collect no new sensitive attribute, such as ethnicity, just for this without consent (see Q-PP-13). | **Not yet measured by group**: Name the groups you will measure, and when. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Not applicable: label, prompt | (shared word) | **No measurement by group applies**: Say why no measurement by group applies to this project; this prints in the model card and mitigation plan. | **No measure by group applies**: Explain why your model's data and outputs involve no groups of people. |

### Q-IP-06

Never longer: 133 words, 5.1.0 142 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Which fairness metrics have you computed? | same as 5.2.1 | Which fairness measures have you computed? |
| Good practice | The team chose the fairness measures that fit how the system's errors affect people, computed them for the groups it compares, and wrote down why those measures. Most systems that predict something about people need an error-rate measure and a calibration or precision measure. Unticked measures are explained as not fitting; a fitting measure not listed is named in the reason. | — | Your team chooses the fairness measures that fit how your model's errors affect people, computes them for the groups it compares, and writes down why it chose them. Most models that predict something about people need an error-rate measure and a calibration or precision measure. Your team explains each unticked measure as not fitting, and names any fitting measure the list leaves out. |
| Why asked | Fairness measures answer different questions and cannot all be met at once, so a result means something only if the measures fit the use and the team says why. | — | Fairness measures answer different questions and cannot all be met at once, so a result means something only if the measures fit the use and your team says why. |
| Evidence examples | the summary file from the C-13 notebook; a fairness report with the measures by group; the decision note on which measures fit | — | the summary file from the subgroup fairness notebook (C-13); a fairness report with the measures by group; the decision note on which measures fit |
| Reason prompt | Tick the measures you computed and say why they fit your use. Give the threshold you set for each and the groups compared. This text and your ticks are printed in the model card under "Fairness metrics with the team's own threshold". Explain each unticked measure. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Every measure that fits our use**: Say why the ticked measures fit, the threshold for each, the groups compared, why each unticked one does not fit and where the report is; this prints in the model card. | **Every measure that fits our use**: Tick the measures you computed, say why they fit, and give the threshold you set for each and the groups compared. Explain each unticked measure; your ticks and this text print in the model card. |
| Partly: label, prompt | (shared word) | **Some of the measures that fit**: Say which fitting measures you computed, with thresholds and groups, which are still to compute and why any other does not fit; this prints in the model card. | **Some of the measures that fit**: Tick the measures computed so far, with the threshold for each and the groups compared, and name those still to compute. Your ticks and this text print in the model card. |
| Not yet: label, prompt | (shared word) | **None yet**: Write that no fairness measure is computed yet, which you plan and when; this prints in the model card. | **No measures computed yet**: Write that no fairness measure is computed yet, then name the measures you expect to fit your use and when you will compute them. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No fairness measure applies**: Say why no fairness measure applies to this project; this prints in the model card and mitigation plan. | **No fairness measure applies**: Explain why fairness between groups of people does not arise for your model. |

### Q-IP-07

Never longer: 116 words, 5.1.0 117 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you applied explainability methods (e.g., SHAP, LIME, feature importance) to understand model decisions? | Have you used explanation methods, such as SHAP, LIME or feature importance, to understand your model? | Have you used feature importance, SHAP, LIME or a similar method to explain your model's decisions? |
| Good practice | The team used at least one explanation method that fits its model, such as feature importance, SHAP or LIME. It checked with people who know the field whether the main drivers of predictions make sense, and wrote down what it found, including any driver that should not matter. | — | Your team uses at least one explanation method that fits its model, such as feature importance, SHAP or LIME. It checks with people who know the field whether the main drivers of predictions make sense, and writes down what it found, including any driver that should not matter. |
| Why asked | Explanations show whether a model relies on what it should, and a driver that makes no sense to a domain expert is often the first sign of a data problem. | — | (unchanged) |
| Evidence examples | the summary file from the C-18 notebook; an explanation report with its plots; notes from the expert review of the drivers | — | the summary file from the explainability analysis notebook (C-18); an explanation report with its plots; notes from the expert review of the drivers |
| Reason prompt | Name the method you used and the main drivers it showed. Say whether a domain expert, by role, looked at them and what they concluded. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we used them**: Name the method, the main drivers, the domain expert who reviewed them, by role, their conclusion and where it is recorded. | **Yes, we used an explanation method**: Name the method and main drivers, whether a domain expert, by role, reviewed them, what they concluded and where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some of it so far**: Name the method used and the drivers found so far, and what is still to do, such as the expert review. | **Partly, some of it in place**: Name the method used so far and the drivers it showed, and what is still to do, such as the expert review. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will apply an explanation method, or what is blocking it. | **Not yet applied**: Name the method you plan to use and when, and who will review the drivers, by role. |
| Not applicable: label, prompt | (shared word) | **No explanation method applies**: Say why no explanation method applies to this project; this prints in the mitigation plan. | **No explanation method applies**: Explain why your model needs no explanation of how it decides. |

### Q-IP-08

Never longer: 145 words, 5.1.0 152 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you tested the model on data that differs from its training data, such as noisy, incomplete or unusual inputs? | Have you tested the model on data unlike its training data, such as noisy, incomplete or unusual inputs? | Have you tested your model on data that differs from its training data, such as noisy, incomplete or unusual inputs? |
| Good practice | The team tested the model on inputs that differ from its training data in the ways expected in use. Examples are added noise, missing or wrong values, rare cases, lower image or sound quality, and other dialects, devices or sites. It used methods such as perturbation tests, held-out sites or the Adversarial Robustness Toolbox, and wrote down how much performance changed and what it did. | — | Your team tests the model on inputs that differ from its training data in the ways expected in use, for example added noise, missing or wrong values, rare cases, lower image or sound quality, and other dialects, devices or sites. It uses methods such as perturbation tests, held-out sites or the Adversarial Robustness Toolbox, and writes down how much performance changed and what it did. |
| Why asked | Field data is noisier than the data a model is built on, so a model never tested on worse inputs can lose much of its accuracy in use without warning. | — | (unchanged) |
| Evidence examples | the summary file from the perturbation part of the C-18 notebook; a robustness test report; results on a held-out site or device | — | the summary file from the perturbation part of the explainability analysis notebook (C-18); a robustness test report; results on a held-out site or device |
| Reason prompt | Say what changes to the inputs you tested and how much performance moved, facts first. This text is printed in the model card's field on known limitations. Then say what you changed, or stated as a limit. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we tested it**: Say which input changes you tested, how far performance moved, what you changed or stated as a limit, and where it is recorded; this prints in the model card. | **Yes, we tested other inputs**: Say which changes to the inputs you tested and how much performance moved, facts first, then what you changed or stated as a limit. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some inputs so far**: Say which input changes you tested, how performance moved and what is still to test; this prints in the model card. | **Partly, some of it in place**: Say which changes to the inputs you have tested so far, how much performance moved and what is still to test. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which input changes you expect in use and when you will test them; this prints in the model card. | **Not yet tested**: Name the changes to the inputs you expect in use, and when you will test them. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No test on other inputs applies**: Say why no test on other inputs applies to this project; this prints in the model card and mitigation plan. | **No test on other inputs applies**: Explain why your model needs no testing on data that differs from its training data. |

### Q-IP-16

Never longer: 100 words, 5.1.0 100 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you compared your model's performance against a simple baseline (e.g., majority class, logistic regression)? | Have you compared your model with a simple baseline such as majority class or logistic regression? | Have you compared your model with a simple baseline, such as always predicting the most common class? |
| Good practice | The team compared its model with at least one simple baseline, such as always predicting the most common class, the current rule or a logistic regression. It used the same test data, and wrote down whether the gain justifies the extra complexity. | — | Your team compares its model, on the same test data, with one or more simple baselines, such as always predicting the most common class, the current rule or a logistic regression, and writes down whether the gain justifies the extra complexity. |
| Why asked | A complex model that barely beats a simple rule costs more to run and explain for little benefit, and the baseline shows whether the reported numbers mean anything. | — | A complex model that barely beats a simple rule costs more to run and explain for little gain, and the baseline shows whether the reported numbers mean anything. |
| Evidence examples | the evaluation report with the baseline results; the summary file from the evaluation notebook | — | (unchanged) |
| Reason prompt | Name the baseline and give both results. Say what you decided because of the comparison. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we compared it**: Name the baseline, both results, what you decided from them and where it is recorded. | **Yes, we compared it with a baseline**: Name the baseline, both results, what you decided and where the comparison is kept. |
| Partly: label, prompt | (shared word) | **Partly, some comparison so far**: Name the baselines compared so far and those still to compare. | **Partly, some of it in place**: Name the baselines compared so far, with both results, and those still to run. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will compare, or what is blocking it. | **Not yet compared**: Name the baseline you will use, and when you will run the comparison. |
| Not applicable: label, prompt | (shared word) | **No simple baseline applies**: Say why no simple baseline applies to this project; this prints in the mitigation plan. | **No comparison with a baseline applies**: Explain why your team trains no model to compare with a baseline. |

### Q-IP-17

Never longer: 118 words, 5.1.0 119 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether the model relies on shortcuts in the data that will not hold in real use? | Have you checked whether the model relies on shortcuts in the data that will not hold in use? | Have you checked whether your model relies on shortcuts in the data that will not hold in use? |
| Good practice | The team looked for features that only happen to go with the outcome in its data, such as the source site, a watermark or the time of recording. It checked whether the model relies on them, using explanations, tests on data from other sources or removing the suspect feature, and wrote down what it found. | — | Your team looks for features that only happen to go with the outcome in its data, such as the source site, a watermark or the time of recording. It checks whether the model relies on them, using explanations, tests on data from other sources or removing the suspect feature, and writes down what it found. |
| Why asked | A model can do well in testing because of a shortcut in the data that will not hold in use, and the shortcut stays invisible until someone looks for it. | — | A model can do well in testing through a shortcut that will not hold in use, and the shortcut stays invisible until someone looks for it. |
| Evidence examples | an explanation report showing the main drivers; results on data from another site; a note on the features removed and why | — | (unchanged) |
| Reason prompt | Name the suspect features you checked, how, and what you found. Say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Name the suspect features you checked, how, what you found and changed, and where it is recorded. | **Yes, we checked for shortcuts**: Name the suspect features, how you checked them, what you found and changed, and where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some features so far**: Name the features checked so far and those still to check. | **Partly, some of it in place**: Name the features checked so far, how you checked them, what you found and those still to check. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will check, or what is blocking it. | **Not yet checked**: Name the features you suspect, and when you will check them. |
| Not applicable: label, prompt | (shared word) | **No shortcut check applies**: Say why no shortcut check applies to this project; this prints in the mitigation plan. | **No check for shortcuts applies**: Explain why your model does not learn from data, for example because it is a fixed set of rules. |

### Q-IP-18

Never longer: 93 words, 5.1.0 94 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether the model's confidence matches how often it is right? | Have you checked whether the model's confidence matches how often it is right? | Have you checked whether your model's confidence matches how often it is right? |
| Good practice | The team checked whether the model's stated confidence matches how often it is right, for example with a calibration plot on test data, and corrected it if needed. It wrote down how users should treat outputs with low confidence. | — | Your team checks whether the model's stated confidence matches how often it is right, for example with a calibration plot on test data, and corrects it if needed. It writes down how users should treat low-confidence outputs. |
| Why asked | Users act on a model's stated confidence, so a model that is confident and wrong is more dangerous than one that says it is unsure. | — | (unchanged) |
| Evidence examples | a calibration plot or table; the summary file from the evaluation notebook; the rule for handling outputs with low confidence | — | (unchanged) |
| Reason prompt | Say how you checked calibration and what you found. Say how outputs with low confidence are handled. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Say how you checked calibration, what you found, how low-confidence outputs are handled and where this is recorded. | **Yes, we checked its confidence**: Say how you checked calibration, what you found, how you handle low-confidence outputs and where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some of it so far**: Say what you have checked so far and what is still to do, such as handling low-confidence outputs. | **Partly, some of it in place**: Say which calibration checks you have run so far, what you found and what is still to check. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will check calibration, or what is blocking it. | **Not yet checked**: Say how and when you will check calibration, and how you handle low-confidence outputs until then. |
| Not applicable: label, prompt | (shared word) | **No confidence check applies**: Say why no confidence check applies to this project; this prints in the mitigation plan. | **No check of confidence applies**: Explain why your model gives no confidence or probability that users act on. |

### Q-IP-09

Never longer: 107 words, 5.1.0 107 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you chosen the simplest model that performs well enough? | same as 5.2.1 | (unchanged) |
| Good practice | The team set what acceptable performance means for this use, then chose the simplest model that reaches it. It weighed how far the people affected, and those who act on the outputs, need to follow each decision, and wrote down the choice and what was traded. | — | Your team sets what acceptable performance means for this use, then chooses the simplest model that reaches it. It weighs how far the people affected, and those who act on the outputs, need to follow each decision, and writes down the choice and what it traded. |
| Why asked | Simpler models are easier to explain, check and keep running, which matters most where people must understand decisions about them, so a small accuracy gain may not be worth it. | — | (unchanged) |
| Evidence examples | the model choice note, stating the acceptable performance; a comparison table of simpler and more complex models | — | (unchanged) |
| Reason prompt | Say what performance you set as acceptable and which simpler models you tried. Say why you chose the one you did. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we chose the simplest**: Give your acceptable performance, the simpler models tried, why you chose this one and where it is recorded. | **Yes, we chose the simplest that works**: Give the performance you set as acceptable, the simpler models you tried, why you chose yours and where this is recorded. |
| Partly: label, prompt | (shared word) | **Partly, some of it is decided**: Say what is decided, such as acceptable performance, and what is still open. | **Partly, some of it in place**: Give the performance you set as acceptable, the simpler models tried so far and what is still to compare or decide. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will set acceptable performance and compare models. | **Not yet chosen**: Say what performance would be acceptable for this use, and when you will compare simpler models. |
| Not applicable: label, prompt | (shared word) | **No choice of simplest model applies**: Say why no choice of simplest model applies to this project; this prints in the mitigation plan. | **No search for a simpler model applies**: Explain why your project has no choice between simpler and more complex models. |

### Q-IP-10

Never longer: 107 words, 5.1.0 108 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you recorded everything needed to train the same model again: settings (hyperparameters), random seeds, code and software versions? | Have you recorded what you need to retrain the same model: settings, random seeds, code and software versions? | Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions? |
| Good practice | The team recorded what is needed to re-run training and get the same model, and keeps it with the model. That means the code and data versions, the preprocessing steps, the settings including hyperparameters and random seeds, and the software versions. | — | Your team records what is needed to re-run training and get the same model, and keeps it with the model: the code and data versions, the preprocessing steps, the settings including hyperparameters and random seeds, and the software versions. |
| Why asked | Small changes in settings or software can change how a model behaves, so without these records nobody, including the team a year later, can repeat or check a result. | — | Small changes in settings or software can change how a model behaves, so without these records nobody, including your team a year later, can repeat or check a result. |
| Evidence examples | a link to the configuration files in the repository; an experiment-tracking record, for example from MLflow; the environment file listing package versions | — | (unchanged) |
| Reason prompt | Say where the training records are kept and what they include. Say whether someone has re-run training from them. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, all of it is recorded**: Say where the training records are kept, what they include and whether someone has re-run training from them. | **Yes, we recorded how to retrain it**: Say where the training records are kept and what they include. Say whether someone has re-run training from them. |
| Partly: label, prompt | (shared word) | **Partly, some of it is recorded**: Say which records are kept so far and which are missing. | **Partly, some of it in place**: Say what the training records include so far, where they are kept and what is still missing. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will record them, or what is blocking it. | **Not yet recorded**: Say what you will record, where you will keep it, and when. |
| Not applicable: label, prompt | (shared word) | **No recording for retraining applies**: Say why no recording for retraining applies to this project; this prints in the mitigation plan. | **No record for retraining applies**: Explain why no one will need to train your model again. |

### Q-IP-11

Never longer: 104 words, 5.1.0 104 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked that records are not lost or changed as your data is moved and processed? | Have you checked that your data pipeline does not lose or change records? | Have you checked that no records are lost or changed as you move and process your data? |
| Good practice | The team added checks at each step of its data pipeline that catch lost, duplicated or changed records. Examples are row counts, value ranges, units, date formats and the character encoding of local languages. It wrote down what the checks found. | — | Your team has checks at each step of its data pipeline that catch lost, duplicated or changed records, for example row counts, value ranges, units, date formats and the character encoding of local languages. It writes down what the checks found. |
| Why asked | Errors made while data is moved and transformed are silent and can bias a model, and checks at each step catch them where they are cheap to fix. | — | Errors made while data is moved and transformed are silent and can bias your model, and checks at each step catch them where they are cheap to fix. |
| Evidence examples | the validation rules or test code; a pipeline log showing the checks; a note on the errors found and fixed | — | (unchanged) |
| Reason prompt | Name the checks you run and at which steps. Say what they found and how you fixed it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we check each step**: Name the checks, the steps they run at, what they found and fixed, and where this is recorded. | **Yes, we checked each step**: Name each check and its step, what it found, how you fixed that and where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some steps so far**: Name the steps checked so far and those still to check. | **Partly, some of it in place**: Name the checks running so far and at which steps, and the steps still without one. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will add checks, or what is blocking it. | **Not yet checked**: Name the steps where you will add checks, and when. |
| Not applicable: label, prompt | (shared word) | **No pipeline check applies**: Say why no pipeline check applies to this project; this prints in the mitigation plan. | **No check of the data pipeline applies**: Explain why your data is never moved or changed before training. |

### Q-IP-12

Never longer: 111 words, 5.1.0 118 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you created or updated a model card for this model? | Have you created or updated a model card for this model? | Have you written or updated a model card for your model? |
| Good practice | The team wrote a model card for the current version of the model and updates it when the model changes. It covers the intended use, the data, performance overall and by group, the limits and the conditions for use. A model card issued by this platform counts. | — | Your team has a model card for the current version of the model and updates it when the model changes. It covers the intended use, the data, performance overall and by group, the limits and the conditions for use. A model card issued by this platform counts. |
| Why asked | A model card tells those who deploy or rely on a model what it can and cannot do, and without one its limits are lost when the team moves on. | — | (unchanged) |
| Evidence examples | the model card (C-17); an issued model card from this platform; a link to the model card in the repository | — | (unchanged) |
| Reason prompt | Say which version of the model the card describes and where it is kept. Attach or link it: the model card prints it under "Model card held by the team". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, it is up to date**: Say which model version the card describes and where it is kept. Attach or link it; the model card lists it. | **Yes, we keep a model card**: Say which version of your model the card describes and where it is kept. Attach or link it; the model card lists it. |
| Partly: label, prompt | (shared word) | **Partly, some of it is written**: Say which model version the card describes, which parts are written and which are not. | **Partly, some of it in place**: Say which parts of the card are written, which are missing and where the draft is kept. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will write the card; one issued by this platform counts. | **Not yet written**: Say when you will write the card and who will keep it up to date, by role. |
| Not applicable: label, prompt | (shared word) | **No model card applies**: Say why no model card applies to this project; this prints in the model card and mitigation plan. | **No model card applies**: Explain why your model needs no model card. |

### Q-IP-13

Never longer: 125 words, 5.1.0 125 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Which additional evaluation methods have you applied? | same as 5.2.1 | Which other evaluation methods have you used? |
| Good practice | The team used the evaluation methods its model and data need to give stable and honest estimates, and wrote down what each showed. Most projects need cross-validation or bootstrapping, error analysis by subgroup and a sensitivity analysis; calibration and AUC-ROC where the model gives probabilities. Unticked methods are explained as not relevant. | — | Your team uses the evaluation methods its model and data need to give stable and realistic estimates, and writes down what each showed. Most projects need cross-validation or bootstrapping, error analysis by subgroup and a sensitivity analysis, and calibration and AUC-ROC where the model gives probabilities. Your team explains each unticked method as not relevant. |
| Why asked | One test split gives one estimate, which may be lucky, while several methods together show how stable the results are and where the model is weak. | — | (unchanged) |
| Evidence examples | the evaluation report; the summary file from the evaluation notebook | — | (unchanged) |
| Reason prompt | Tick the methods you used and give the main result of each. For each unticked method, say whether it does not fit or is still to do. A tick on AUC-ROC is printed in the model card under "Overall metrics". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Every method our model needs**: Give each ticked method's main result, where the report is and why any unticked one does not fit. This and your AUC-ROC tick print in the model card. | **Every method our model needs**: Tick the methods you used, give the main result of each and say why each unticked one does not fit. This text and your AUC-ROC tick print in the model card. |
| Partly: label, prompt | (shared word) | **Some of the methods our model needs**: Give the main result of each ticked method; for each unticked one, say whether it does not fit or is still to do. This and your AUC-ROC tick print in the model card. | **Some of the methods our model needs**: Tick the methods used so far with the main result of each, and say whether each unticked one does not fit or is still to do. This text and your AUC-ROC tick print in the model card. |
| Not yet: label, prompt | (shared word) | **None yet**: Write that no other method is used yet, which you plan and when, or what is blocking them; this prints in the model card. | **No methods applied yet**: Write that no additional method is used yet, then name the methods you plan to use and when. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No other evaluation method applies**: Say why no other evaluation method applies to this project; this prints in the model card and mitigation plan. | **No other evaluation method applies**: Explain why your team does not train or evaluate a model of its own. |

### Q-IP-14

Never longer: 94 words, 5.1.0 93 (longer by 1, allowed by the owner, 28 Nov 2026). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you considered whether aggregating data across populations masks important subgroup differences? | same as 5.2.1 | Have you checked whether pooling data across populations hides important differences between them? |
| Good practice | The team compared results for the main subpopulations it pooled, such as regions, languages or types of facility, and checked whether pooled results hide opposite trends within them. It wrote down whether one model serves all or separate handling is needed. | — | Your team compares results for each main subpopulation it pooled, such as regions, languages or types of facility, to see whether the pooled results hide opposite trends. It writes down whether one model serves all or separate handling is needed. |
| Why asked | Pooling data can hide a group for which the model works badly, or even reverse a trend, and knowing this decides whether one model can serve everyone. | — | (unchanged) |
| Evidence examples | a table of results by subpopulation; a note on the decision to pool or to separate | — | (unchanged) |
| Reason prompt | Name the subpopulations you compared and what you found. Say what you decided. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Name the subpopulations compared, what you found, what you decided and where it is recorded. | **Yes, we compared the subpopulations**: Name the subpopulations compared, what you found and decided, and where this is recorded. |
| Partly: label, prompt | (shared word) | **Partly, some subpopulations so far**: Name the subpopulations compared so far and those still to compare. | **Partly, some of it in place**: Name the subpopulations compared so far, what you found and those still to compare. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will compare them, or what is blocking it. | **Not yet compared**: Name the subpopulations you pooled, and when you will compare them. |
| Not applicable: label, prompt | (shared word) | **No pooling check applies**: Say why no pooling check applies to this project; this prints in the mitigation plan. | **No check of pooled data applies**: Explain why your data comes from one population, with nothing pooled. |

### Q-IP-15

Never longer: 116 words, 5.1.0 122 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | When you tuned the model's settings (for example the decision threshold), did you check that results did not get worse for some groups? | When you tuned the model's settings, such as the decision threshold, did you check that results did not get worse for some groups? | Have you checked that tuning your model's settings, such as the decision threshold, does not make results worse for some groups? |
| Good practice | The team checked whether its tuning choices, such as the decision threshold, class weights and the measure it optimised, made results worse for some groups. It compared results by group before and after tuning, and wrote down the changes it made. | — | Your team checks whether its tuning choices, such as the decision threshold, class weights and the measure it optimises, make results worse for some groups. It compares results by group before and after tuning, and writes down the changes it made. |
| Why asked | Tuning for the best overall result often favours the largest group, and a threshold chosen on the whole population can leave a smaller group with far more missed cases. | — | (unchanged) |
| Evidence examples | results by group before and after tuning; the summary file from the C-15 notebook; the tuning configuration with notes | — | results by group before and after tuning; the summary file from the bias mitigation notebook (C-15); the tuning configuration with notes |
| Reason prompt | Say which tuning choices you checked and what changed by group, facts first. This text is printed in the model card under "Bias mitigations applied". Say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Say which tuning choices you checked, what changed by group, what you changed in response and where it is recorded; this prints in the model card. | **Yes, we checked tuning by group**: Say which tuning choices you checked and what changed by group, facts first, then what you changed. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some choices so far**: Say which tuning choices you checked so far, what changed by group and what is still to check; this prints in the model card. | **Partly, some of it in place**: Say which tuning choices you have checked so far, what changed by group and which are still to check. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which tuning choices you will check by group, and when; this prints in the model card. | **Not yet checked**: Name the tuning choices you will check by group, and when. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No tuning check applies**: Say why no tuning check applies to this project; this prints in the model card and mitigation plan. | **No check of tuning by group applies**: Explain why your model has no settings that you tune. |

### Q-IP-19

Never longer: 110 words, 5.1.0 118 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed whether the model's errors have differential impact across demographic groups? | Have you assessed whether the model's errors harm some groups more than others? | Have you assessed whether your model's errors harm some groups more than others? |
| Good practice | The team described what each kind of error means for the people affected, such as a missed diagnosis or a service wrongly refused. It compared error rates across groups, and wrote down which groups bear more of the harm and what it will do about it. | — | Your team describes what each kind of error means for the people affected, such as a missed diagnosis or a service wrongly refused. It compares error rates across groups, and writes down which groups bear more of the harm and what it will do about it. |
| Why asked | The same error rate can mean very different harm for different groups, and knowing who bears the errors shows where safeguards are needed. | — | (unchanged) |
| Evidence examples | a table of error rates by group; a written note on the consequences of each kind of error; the summary file from the C-14 notebook | — | a table of error rates by group; a written note on the consequences of each kind of error; the summary file from the disaggregated performance notebook (C-14) |
| Reason prompt | Describe the consequences of each kind of error, then the groups that bear more of them. This text is printed in the model card under "Potential consequences of model errors". Give rates, never records about people. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we assessed it**: Describe each error's consequences, the groups bearing more and where this is recorded; this prints in the model card. Give rates, never records about people. | **Yes, we assessed who bears the errors**: Describe the consequences of each kind of error, then the groups that bear more of them. Give rates, never records about people; this prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some of it so far**: Describe the consequences assessed so far and what is still open; this prints in the model card. Give rates, never records about people. | **Partly, some of it in place**: Describe the consequences and groups assessed so far, and what is still to assess. Give rates, never records about people; this prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Describe the errors you expect, their consequences and when you will compare groups, with no records about people; this prints in the model card. | **Not yet assessed**: Describe the kinds of error your model can make, and when you will compare them across groups. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No assessment of harm by group applies**: Say why no assessment of harm by group applies to this project; this prints in the model card and mitigation plan. | **No assessment of harm by group applies**: Explain why your model's errors cannot fall on people. |

### Q-IP-20

Never longer: 140 words, 5.1.0 146 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you documented the model's known limitations, failure modes, and conditions under which it should not be used? | Have you recorded the model's known limits, the ways it goes wrong and the conditions where it must not be used? | Have you written down your model's known limits, the errors it makes and when it should not be used? |
| Good practice | The team wrote down where the model is known to perform poorly or was not tested: populations, places, devices, languages and time periods. It also wrote down the kinds of errors it makes and the situations where it must not be used. The text is written for the people who will deploy or rely on the model and is kept with the model. | — | Your team writes down where the model is known to perform poorly or was not tested: populations, places, devices, languages and time periods. It also records the kinds of errors it makes and the situations where it must not be used. It writes for the people who will deploy or rely on the model, and keeps the text with the model. |
| Why asked | People who deploy a model later often use it outside its setting, and written limits stop a model built in one district or language being used untested in another. | — | (unchanged) |
| Evidence examples | the model card or its limitations section; a test report showing the cases where the model goes wrong | — | (unchanged) |
| Reason prompt | Write the limits here in two or three sentences, facts first. They are printed in the model card under "Out-of-scope uses" and in its field on known limitations. Then say where the full text is kept. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they are recorded**: State the limits, including where the model must not be used, in two or three sentences, then where the full text is kept; they print in the model card. | **Yes, we wrote down its limits**: Write the limits in two or three sentences, facts first, then say where the full text is kept. This prints in the model card, under known limitations and out-of-scope uses. |
| Partly: label, prompt | (shared word) | **Partly, some limits so far**: State the limits and conditions of use known so far in two or three sentences, and what is still to test; they print in the model card. | **Partly, some of it in place**: Write the limits known so far in two or three sentences, facts first, and what is still to test. This prints in the model card, under known limitations and out-of-scope uses. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Write that the limits are not yet recorded, any you already know and when you will record them; this prints in the model card. | **Not yet written down**: Write any limit you already know, and when you will write the rest. This prints in the model card, under known limitations and out-of-scope uses. |
| Not applicable: label, prompt | (shared word) | **No recording of limits applies**: Say why no recording of limits applies to this project; this prints in the model card and mitigation plan. | **No record of limits applies**: Explain why your model's limits need not be written down. |

### Q-IP-21

Never longer: 101 words, 5.1.0 101 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you used version control for your code, data processing and trained models? | same as 5.2.1 | (unchanged) |
| Good practice | The team keeps its code, data processing and trained models under version control, for example Git for code and DVC or MLflow for data and models. Each model in use can then be traced to the code and data that made it. | — | Your team keeps its code, data processing and trained models under version control, for example Git for code and DVC or MLflow for data and models. Each model in use can then be traced to the code and data that made it. |
| Why asked | Without versions nobody can tell which code and data produced the model in use, and when something goes wrong that link is what lets the team find the cause. | — | Without versions nobody can tell which code and data produced the model in use, and when something goes wrong that link is what lets your team find the cause. |
| Evidence examples | a link to the repository; the model registry entry; the data version record | — | (unchanged) |
| Reason prompt | Say what is under version control and with which tools. Give the version of the current model. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, all of it**: Say what is under version control, with which tools, where it is kept and the current model's version. | **Yes, we use version control**: Say what you keep under version control, where and with which tools. Give the current model's version. |
| Partly: label, prompt | (shared word) | **Partly, some of it**: Say what is under version control so far and what is not. | **Partly, some of it in place**: Say what is under version control so far, with which tools, and what is not yet. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will set up version control, or what is blocking it. | **Not yet under version control**: Say when your code, data processing and models will be under version control, and with which tools. |
| Not applicable: label, prompt | (shared word) | **No version control applies**: Say why no version control applies to this project; this prints in the mitigation plan. | **No version control applies**: Explain why your project has no code, data or model that changes over time. |

### Q-IP-22

Never longer: 111 words, 5.1.0 111 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether someone could trick or manipulate the model? | Have you checked whether someone could trick or manipulate the model? | Have you checked whether someone could trick or manipulate your model? |
| Good practice | In proportion to the risk of misuse, the team considered how someone could trick or manipulate the model, such as with altered images, reworded text or fake inputs. It tested the most likely ways, for example with the Adversarial Robustness Toolbox or by hand, and wrote down the results and the safeguards it chose. | — | In proportion to the risk of misuse, your team considers how someone could trick or manipulate the model, such as with altered images, reworded text or fake inputs. It tests the most likely ways, for example with the Adversarial Robustness Toolbox or by hand, and writes down the results and the safeguards it chose. |
| Why asked | A model whose outputs bring a benefit or a penalty invites people to game it, and small changes to an input can flip a prediction. | — | (unchanged) |
| Evidence examples | an adversarial test report; the summary file from the C-18 notebook; a note on the safeguards chosen | — | an adversarial test report; the summary file from the explainability analysis notebook (C-18); a note on the safeguards chosen |
| Reason prompt | Name the kinds of manipulation you considered and how you tested them. Say what you found and which safeguards you chose. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Name the manipulations considered, how you tested them, what you found, the safeguards chosen and where it is recorded. | **Yes, we checked**: Name the kinds of manipulation you considered, how you tested them, what you found, your safeguards and where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some ways so far**: Name the kinds of manipulation tested so far and those still to test. | **Partly, some of it in place**: Name the kinds of manipulation tested so far and what you found, and those still to test. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will check, or what is blocking it. | **Not yet checked**: Name the kinds of manipulation you think most likely, and when you will test them. |
| Not applicable: label, prompt | (shared word) | **No manipulation check applies**: Say why no manipulation check applies to this project; this prints in the mitigation plan. | **No check for manipulation applies**: Explain why no one gains from tricking your model. |

### Q-IP-24

Never longer: 100 words, 5.1.0 100 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you tested the model on data from a later time than its training data? | Have you tested the model on data from after its training period? | Have you tested your model on data from a later time than its training data? |
| Good practice | The team tested the model on data from a later period than its training data, or kept the most recent data aside for testing. It wrote down how performance changed over time and what that means for how long the model can be used. | — | Your team tests the model on data from a later period than its training data, or keeps the most recent data aside for testing. It writes down how performance changed over time and what that means for how long the model can be used. |
| Why asked | Seasons, policies and behaviour change, and a model's results can slip as they do; a test on later data shows how fast. | — | Seasons, policies and behaviour change, and your model's results can slip as they do. A test on later data shows how fast. |
| Evidence examples | results by time period; the evaluation report with a split by time | — | (unchanged) |
| Reason prompt | Give the periods you trained and tested on and how the results changed. Say what you concluded about retraining. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we tested it**: Give the training and test periods, how results changed, your conclusion on retraining and where it is recorded. | **Yes, we tested on later data**: Give the training and test periods, how results changed, what you concluded about retraining and where this is kept. |
| Partly: label, prompt | (shared word) | **Partly, some periods so far**: Give the periods tested so far and what is still to test. | **Partly, some of it in place**: Give the periods tested so far, how the results changed and what is still to test. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will test on later data, or what is blocking it. | **Not yet tested**: Say which later period you will test on, and when. |
| Not applicable: label, prompt | (shared word) | **No test on later data applies**: Say why no test on later data applies to this project; this prints in the mitigation plan. | **No test on later data applies**: Explain why your model will not be used on data from after its training period. |

## The question-set table

Rendered by `npx tsx scripts/content/render-tables.ts question-set docs/content/question-set-5.2.1/proposal.json <out> --version 5.2.1`: 26 questions in v0.5.0, 22 proposed (keep 0, reword 22, merge 4, cut 0, replace 0); each kept or reworded question's "Practice same as" is 5.0.0, 5.1.0, 5.2.0. Batch hash of `question-set:in-processing` for this draft: `68be1a51f71233f54747c120b76c10c9ddc5ca4bf5bb60398f368341aa04c69f` (it changes when a stem or a "Practice same as" value changes). With `--areas` the script refuses the proposal on three re-points (DC-31, MC-12, MC-15) inherited from 5.1.0's proposal, not from this draft, so the table was rendered without it.
