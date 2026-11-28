# Sitting: content 5.2.1, pre-processing (draft of 27 Nov 2026, decided 28 Nov 2026)

Each question's table shows 5.1.0, your approved 5.2.0 and the new 5.2.1 side by side, for stems, labels and prompts; 5.2.1 stays the default and you can take the 5.2.0 text on any row.

## Owner's decisions (sitting of 28 Nov 2026)

Answers given 28 Nov 2026, verbatim as the labels were chosen, item by item, with what each changed. "Confirm" and "Keep" answers leave the 5.2.1 text as it is.

1. Print notes: "Keep: name the document (Recommended)". No change.
2. Partly label: "Confirm as drafted (Recommended)". No change.
3. Checklist stems (Q-PP-16, Q-PP-17): "Take your 5.2.0 stems (Recommended)". Q-PP-16 stem is now "Which listed data quality checks have you run?" and Q-PP-17 stem "Which listed bias types have you assessed your data for?". Both are rewords in the proposal now (they were keeps).
4. Q-PP-13 Not applicable prompt: "Confirm the draft (Recommended)". No change.
5. Q-PP-13 Done prompt: "Your 5.2.0 prompt (Recommended)". Q-PP-13 Done prompt is now "Say how consent was obtained, in which languages and whether it covers AI and sharing, or the waiving committee and reference; this prints in the data card. Attach the blank form, never signed ones." Q-PP-13 is 148 words against 166 in 5.1.0.
6. Q-PP-14 one term: "One term (Recommended)". No change.
7. Q-PP-19 stem: "Your 5.2.0 stem (Recommended)". Q-PP-19 stem is now "Have you checked whether past patterns in your data reflect discrimination or systemic inequity?". Its Not applicable label already read "No check of past decisions applies" and stays.
8. Q-PP-18 stem: "Confirm the draft (Recommended)". No change.
9. Q-PP-05 why asked: "Keep it (Recommended)". No change.
10. Q-PP-23 stem: "Confirm the draft (Recommended)". No change.
11 and 16. Not applicable labels (15 pairs): "Draft's, yours on Q-PP-03 (Recommended)". Q-PP-03 Not applicable label is now "No list of those affected applies" (was "No stakeholder list applies"); the other 14 stay as drafted.
12. Q-PP-01 good practice: "Confirm the draft (Recommended)". No change.
13. Checklist Not yet labels: "Confirm the draft (Recommended)". No change.
14. Done prompts with the where-ask: confirmed for Q-PP-01, 04, 05; Q-PP-24: "Your 5.2.0 prompt (Recommended)" ("Name any missing perspectives, who now provides each by role, and where the list is kept. Record no one's gender, nationality or other personal details."; back to the owner if it makes Q-PP-24 longer than its 5.1.0 text). Not applied: Q-PP-24 would be 132 words against 130 in 5.1.0 (2 over). The Done prompt stays "Say who fills any gap, by role, and where you keep the list. Record no one's gender, nationality or other personal details." (129 against 130). Back to the owner. Q-PP-01, 04 and 05: no change.
15. Prompts the reviews changed (P100 and Not yet print fields): "Confirm all (Recommended)". No change.
17. Other rows with the owner's 5.2.0 text: "No others (Recommended)". No change.

Effect on the files: 5 `edit` rows in changes.json for this stage (Q-PP-16, 17, 19 stems; Q-PP-13 Done prompt; Q-PP-03 label), the other 143 `accept`; none pending. After the post-sitting return (Q-PP-24 Done prompt) it is 6 `edit` and 142 `accept`; the batch hash is unchanged, because no stem changed. The batch hash of `question-set:pre-processing` is now `6cd5d165108404db969d1abc5f6159e54c99a9e0c7d8e1b71061a2892228bd7c` (it was `c72d8b7bb49bf4148f89eb5684ef9b380c7c06e469dc911a30a7aa808403920f`; three stems changed).

### Post-sitting returns (the owner on the four never-longer refusals, 28 Nov 2026)

1. Q-PP-24 Done prompt: "Allow your prompt (+2 words) (Recommended)" (owner's 5.2.0 prompt goes in; Q-PP-24 allowed 132 of 130). Applied: the Done prompt is now "Name any missing perspectives, who now provides each by role, and where the list is kept. Record no one's gender, nationality or other personal details." This supersedes "Not applied" in decision 14. Q-PP-24 is 132 words against 130 in 5.1.0, allowed by the owner; the allowance is a named exception in `__tests__/content/revision-5.2.1.test.ts` and `__tests__/content/question-words.test.ts`.
2 to 4. Q-IP-14, Q-PO-11 and Q-PO-15: not this stage; see the in- and post-processing files.

### Cross-stage items (sitting of 28 Nov 2026)

1. Stakeholders (Q-PO-15 stem): "Match the practice (Recommended)". Post-processing only; Q-PP-03 is unchanged. See the post-processing file.
2. Measure (Q-PO-11): "Leave it (Recommended)". Post-processing only.
3. Settings (Q-IP-10/15 vs Q-PO-12): "Leave both (Recommended)". No pre-processing change.
4. Checklist stems: "settled by the sittings (owner's 5.2.0 stems on Q-PP-16, Q-PP-17, Q-IP-06, Q-IP-13, Q-PO-11)". Applied here to Q-PP-16 and Q-PP-17 (decision 3); the other four are in the in- and post-processing files.

## What this sitting decides

The wording of the 22 pre-processing questions of content 5.2.1, drafted from 5.1.0's text only (ruling P6: the 5.2.0 bank was not opened while drafting). The one drafting exception came in the round-1 fix: the labels of Q-PP-16 and Q-PP-17 start from your accepted 5.2.0 labels (ruling P98). Each question's table also shows your approved 5.2.0 stem, labels and prompts beside the draft (ruling P103, which replaced ruling P102's narrower quoting of only your "Keep ..." label answers and edited rows); they are shown for you to choose between and did not change the draft. For each question: the stem, good practice, why it is asked, the evidence examples, four answer labels and four answer prompts (the gate keeps its one reason prompt), and `practiceSameAs`. Every row below is pending. Signing comes after the sitting and is the owner's step.

The rows are in `docs/content/question-set-5.2.1/changes.json` (148 pre-processing rows: 6 `edit`, 142 `accept`, none pending); the bank is `data/content/5.2.1/questionBank.json`. In-processing and post-processing are drafted too and have their own sitting files.

This draft includes the fixes from the first content review (Task 8, round 1, 27 Nov 2026): your answer on Done prompts ("Ask, except printed ones (Recommended)") and the controller's rulings P98 and P100. Each fix is in the tables below and in decisions 2, 3, 13, 14 and 15. It also includes the fixes from the second review (round 2, 28 Nov 2026): Q-PP-01's good practice again names any option that needs no computer (decision 12), Q-PP-20's Not applicable prompt loses its example (decision 15), and your 5.2.0 Not applicable labels are shown beside the draft's (ruling P102, decision 16). The final pre-processing fix (round 3, 28 Nov 2026) re-drafts Q-PP-07's Not applicable prompt so it asks why without giving the reason (decision 15), adds your 5.2.0 reason prompt to the gate's table, and corrects the account of your 5.2.0 decisions above.

## Earlier decisions (5.2.0 sitting, 25 Nov 2026) and what this draft does

These are the owner's decisions on 5.2.0, shown again for the owner to confirm or change. They are inputs to this draft, not settled for 5.2.1.

| Earlier decision (verbatim) | What this draft does |
|---|---|
| Not applicable labels "Keep, fix Q-PP-08 (Recommended)", which kept every drafted 5.2.0 Not applicable label and set Q-PP-08 to "No data source applies" and Q-PP-19 to "No check of past decisions applies" | Six of your 21 labels are carried word for word: Q-PP-02, 07, 08, 12, 13 and 19 (Q-PP-08 "No data source applies"). The other 15 were drafted from 5.1.0 without sight of yours (ruling P6) and differ. Each is shown beside yours in decision 16, for you to keep either. |
| Q-PP-19 "No check of past decisions applies" | Carried. The stem now asks about "past decisions recorded in your data", so label and stem use the same words. |
| Q-PP-13 "No consent step applies (Recommended)" | Carried. Its prompt is new: "Explain why your data needs neither consent nor a waiver." (see decision 4). |
| Q-PP-05 "Yes, we assessed it (Recommended)" | Carried. The stem is now "Have you assessed how your system could affect human rights?", which the label answers. |
| The "No … applies" pattern for Not applicable labels | The pattern is carried on all 21 non-gate questions, with "of" phrases over noun stacks ("No check of data quality applies"). The pattern is not the same as your labels: 15 of the labels differ from the ones you kept (decision 16). |
| No hedged Done label | Carried: every Done label is "Yes, we" plus the practice, except on the two checklists (Q-PP-16, Q-PP-17), whose "Which ...?" stems take labels that answer which (ruling P98; see decision 13). None is hedged. |
| "Partly, some of it in place" (post-processing, owner) | Extended to 19 pre-processing questions. The two checklists depart (ruling P98; see decisions 2 and 13). |
| Stems "Accept all (Recommended)" (5.2.0's stems) | This accepted all 22 of your 5.2.0 stems. The draft does not carry that acceptance: 5.2.0's stems were not opened while drafting (ruling P6), and this draft words its own from 5.1.0, so only 2 of its 22 stems match yours (the gate and Q-PP-22). 16 stems change from 5.1.0 and 6 stay (decision 3), including the checklist stems of Q-PP-16 and Q-PP-17, which you had accepted reworded ("Which listed data quality checks have you run?"). Your 5.2.0 stem is in each question's table, and decision 17 lets you take it on any row. |
| Remaining rows "Accept all remaining (Recommended)" | This accepted every 5.2.0 label and prompt you did not decide separately (5.2.0 sitting: "Every other row is accepted as drafted"). The draft does not carry that acceptance: 12 of its 84 labels match your 5.2.0 labels word for word (six Not applicable labels, the Done labels of Q-PP-05 and Q-PP-24, and the Done and Partly labels of Q-PP-16 and Q-PP-17, the last four from the round-1 fix, ruling P98, decision 13), and none of its 84 prompts or the gate's reason prompt matches yours. Your 5.2.0 labels and prompts are in each question's table, and decision 17 lets you take them on any row. |
| Filler "Accept the cuts (Recommended)" | Nothing was cut to meet a number. The never-longer rule holds for every question (table below). |
| "Keep the print notes (Recommended)" (in-processing) | Not this stage. Pre-processing keeps print notes on its Done, Partly and Not yet prompts by the controller's rulings R25 and P13 (see decision 1). |

## For your decision

1. **Print notes (controller's rulings R25 and P13, not an owner answer).** On the 17 questions whose text prints in a document (Q-PP-02, 03, 07, 08, 09, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23), the Done, Partly and Not yet prompts end with where the text prints ("This prints in the data card."). No Not applicable prompt has one; the line under the box says it once. The notes name the document, not the field: 5.1.0 named the field ("under \"Intended uses\""), which does not fit in 200 characters beside the ask. Confirm, or drop the notes, or ask for field names where they fit.
2. **Partly label.** "Partly, some of it in place" on 19 questions, as you ruled for post-processing. The two checklists depart because their stems ask "Which ...?" (ruling P98): Q-PP-16 "Some of the checks our data needs" and Q-PP-17 "Some of the types that fit", your 5.2.0 labels. Confirm for pre-processing.
3. **Stems.** 16 stems change: Q-PP-02, 03, 04, 05, 07, 08, 09, 11, 12, 13, 14, 18, 19, 20, 21, 23. The reasons: "your system" for "the AI system" (one voice, copy review pattern 3); plain words for jargon and noun stacks ("documented ... rationale for data selection" becomes "written down ... why you chose it"; pilot: "the wording is confusing"); a parenthesis that was not a code removed (Q-PP-11, Q-PP-14). Q-PP-01, Q-PP-24, the gate and Q-PP-22 keep their 5.1.0 stems. Q-PP-16 and Q-PP-17 keep their 5.1.0 stems, read from your OD-09 ruling (5 Nov 2026, the checklists keep their stems and options). Your later decision of 25 Nov 2026 (5.2.0 sitting, stems "Accept all (Recommended)") accepted reworded checklist stems: "Which listed data quality checks have you run?" and "Which listed bias types have you assessed your data for?". Because that decision is later, it may be the one that stands. Choose: keep the 5.1.0 stems, or take your 5.2.0 stems. Either way the labels answer which (decision 13). Each changed stem is a reword in the proposal and changes the question-set batch hash.
4. **Q-PP-13 Not applicable prompt.** "Explain why your data needs neither consent nor a waiver." The 5.2.0 prompt, set by the controller's ruling R33 after your label decision (not your own wording), was "Say why no consent step applies to this project; this prints in the data card and mitigation plan." It repeats the label, which the voice profile bans, and its print tail is one no Not applicable prompt now carries. Confirm, or keep R33's wording without the print tail ("Say why no consent step applies to this project.").
5. **Q-PP-13 Done prompt.** It has to carry consent, languages, AI use and sharing, the waiving committee and its reference, and the print note in 200 characters, so "Attach the blank form, never signed forms" became "attach no signed form", and the examples of how consent is given ("written, oral with a witness ...") were left out. The blank form stays in the evidence examples and in the Partly prompt. Confirm, or choose what to drop instead.
6. **Q-PP-14, one term.** The stem keeps "anonymisation or pseudonymisation"; the labels, examples and why asked no longer say "de-identified" (copy review row 6: two words for one thing; the vocabulary's term is anonymisation). Not applicable label: "No anonymisation step applies"; your 5.2.0 label was "No de-identification step applies" (decision 16).
7. **Q-PP-19 stem.** "historical patterns ... past discrimination or systemic inequities" becomes "past decisions recorded in your data ... unfair treatment of some groups", the words 5.1.0's good practice already uses. It is narrower in wording; the practice is the same. Confirm.
8. **Q-PP-18 stem.** The term "selection bias" is replaced by what it means ("could leave some people out"). Q-PP-17's checklist still names the bias types.
9. **Q-PP-05 why asked.** Your own 5.1.0 edit is kept word for word except "the system" becomes "your system". It still says "this question asks about those rights", which talks about the question itself. Keep, or reword.
10. **Q-PP-23 stem.** "Have domain experts reviewed the quality and relevance of your data?" is the one stem that does not start "Have you", because the experts, not the team, do the review. The Done label is "Yes, we had experts review it".
11. **Not applicable labels that may read thinly in the mitigation plan**, which prints them without the stem: Q-PP-11 "No check for stand-in inputs applies" and Q-PP-21 "No governance of the data applies". Your 5.2.0 labels were "No stand-in check applies" and "No data governance applies" (decision 16). Confirm, take yours, or name better words.
12. **Q-PP-01 good practice.** "one non-computational option" becomes "one option that needs no computer", in plain words. The first draft said "one manual process", the stem's own example; the second review found that this narrowed the practice, because a team that weighed a policy or service change (changing clinic hours, say) met 5.1.0's practice and would have met only Partly. The practice is now the same as 5.1.0's. Confirm, or keep 5.1.0's "one non-computational option".
13. **Checklist labels (ruling P98, from the round-1 review).** Both reviewers found that "Yes, we ran the checks our data needs" and "Yes, we checked the types that fit" do not answer a "Which ...?" stem, the grammar slip the pilot named the other way round. The labels now answer which. Q-PP-16: "Every check our data needs", "Some of the checks our data needs", "No checks run yet", "No check of data quality applies". Q-PP-17: "Every type that fits our data", "Some of the types that fit", "No types checked yet", "No bias check applies". Done and Partly are your 5.2.0 labels word for word. Not yet is your "None yet" with the missing work named, so it reads alone. Not applicable is the first draft's label, not yours: your 5.2.0 labels were "No quality check applies" and "No bias type applies" (decision 16). Confirm, or take "None yet" as it was.
14. **Done prompts ask where the work is recorded (your answer of 27 Nov 2026, "Ask, except printed ones (Recommended)").** The four questions whose text prints in no document now ask it. Q-PP-01: "where the full comparison is kept". Q-PP-04: "where this is written down". Q-PP-05: "where it is kept". Q-PP-24: "where you keep the list". The 17 printing questions keep a Done prompt that asks for the text the card prints. Every changed prompt fits within its question's 5.1.0 length, so none is listed as not fitting. Q-PP-05 is now exactly at its 5.1.0 length (129 words). To fit, its Done prompt says "which rights you assessed" for "which rights you looked at", and "what you found and changed" for "what you found and what you changed". Q-PP-24's Done prompt no longer names the missing perspectives one by one. It asks who fills any gap and where the list is kept, because the list itself names them (good practice: "The list says who fills each gap"). Its Done label is now "Yes, we checked and filled any gaps", which also fits a team whose check found no gap. Confirm, or ask for the Done prompt to name the missing perspectives too, as 5.1.0 did ("Name the perspectives you found missing"); that takes Q-PP-24 past its 5.1.0 length unless you name another clause to drop.
15. **Not applicable and Not yet prompts the review changed (controller's ruling P100 and the reviews, not an owner answer).** Not applicable prompts no longer offer the answer where the practice still applies. Q-PP-14: "Explain why no detail in your data, alone or combined with others, could identify a person." Q-PP-18: the example "because it holds every record" is gone. Q-PP-23: "Explain why your data needs no review by people who know the field it comes from." Q-PP-24: "Explain why your team does not need to know which perspectives the problem calls for. Few projects choose this answer." Q-PP-20 (second review): "Explain why the age of your data cannot affect your system." Its example "because what it measures does not change over time" is gone, because the practice checks for new policies and devices, which change the data even when the thing measured stays the same, and a team that checked and found its data current has done the practice. Q-PP-07 (final fix): "Explain why your project needs no estimate of computing or energy." The earlier draft, "Explain why your project uses too little computing to need an estimate.", gave the reason itself, and a small project still meets the practice with a cheap estimate (hardware hours times the device's power draw); only the estimate shows the computing is small. No caution had to move to the good practice. The Not yet prompts of Q-PP-08 and Q-PP-09 now start with what their card fields ask ("Purpose"; "Known limitations and under-represented populations"). Q-PP-20's Done label is "Yes, we checked the data's age", because a team that checked and found its data out of date has still done the practice. Confirm, or name other wording.
16. **Your 5.2.0 Not applicable labels beside this draft's (ruling P102, from the second review).** At the 5.2.0 sitting you answered "Keep, fix Q-PP-08 (Recommended)", which kept every drafted Not applicable label and changed Q-PP-08 and Q-PP-19. This draft was written from 5.1.0 without sight of those labels (ruling P6). Six match yours word for word: Q-PP-02, 07, 08, 12, 13 and 19. Your separate decisions on Q-PP-05's Done label ("Yes, we assessed it") and Q-PP-13's Not applicable label ("No consent step applies") are carried (Q-PP-13's prompt is decision 4). Your "Accept all remaining" accepted every other 5.2.0 label and prompt; of those, the draft carries only the Done label of Q-PP-24 and the Done and Partly labels of Q-PP-16 and Q-PP-17, and none of your prompts. In all, 12 of the draft's 84 labels and 0 of its 84 prompts match yours; each question's table shows yours, and decision 17 lets you take any of them. The 15 that differ are below, yours first. Most of the draft's turn a noun stack into an "of" phrase; Q-PP-03 goes the other way, and Q-PP-14, 17, 18, 23 and 09 name the practice in other words. For each, keep yours or take the draft's; you can also answer for all 15 at once.
    - Q-PP-01: "No comparison applies here" / "No comparison of options applies"
    - Q-PP-03: "No list of those affected applies" / "No stakeholder list applies"
    - Q-PP-04: "No group assessment applies" / "No assessment of group effects applies"
    - Q-PP-05: "No rights assessment applies" / "No assessment of rights applies"
    - Q-PP-24: "No perspectives check applies" / "No check of perspectives applies"
    - Q-PP-09: "No population check applies" / "No check of representation applies"
    - Q-PP-11: "No stand-in check applies" / "No check for stand-in inputs applies"
    - Q-PP-14: "No de-identification step applies" / "No anonymisation step applies"
    - Q-PP-16: "No quality check applies" / "No check of data quality applies"
    - Q-PP-17: "No bias type applies" / "No bias check applies"
    - Q-PP-18: "No selection-bias check applies" / "No check of who is left out applies"
    - Q-PP-20: "No recency check applies" / "No check of the data's age applies"
    - Q-PP-21: "No data governance applies" / "No governance of the data applies"
    - Q-PP-22: "No rare-case check applies" / "No check of rare cases applies"
    - Q-PP-23: "No domain expertise applies" / "No expert review applies"
17. Rows where you want your 5.2.0 text instead of 5.2.1: name them, or answer all at once.

## Reviewer suggestions (Minor, not applied)

From the round-1 reviews (A and B, 27 Nov 2026). Under the review's fix rule only Critical and Important findings were fixed; these are listed for you, one line each. A Minor that the other reviewer raised as Important was fixed and is not listed (Q-PP-14, Q-PP-18 and Q-PP-23 Not applicable prompts, the Q-PP-20 and Q-PP-24 Done labels). The stale counts both reviewers named in this file were corrected.

- Q-PP-13 Done prompt (A, B M5): "attach no signed form" drops the positive "Attach the blank form" (kept in Partly); A suggests "attach the blank form, never signed ones" by dropping "and its reference" from Done. See decision 5.
- Q-PP-13 Done label (B M11): "Yes, we obtained consent" fits poorly a team whose data a committee waived or others collected.
- Q-PP-14 Done label (A, B M9): "Yes, we removed the identifying details" leaves out "or replaced", which the stem and Not yet say.
- Q-PP-14 why asked (A): "if de-identified data leaks" became "if the data leaks", so the claim reads as if raw data should not identify anyone.
- Q-PP-02 stem (A, B M6): drops "clearly" and "specific"; "aims to solve" became "will solve"; B suggests "is meant to solve".
- Q-PP-03 stem (A, B M6): "all stakeholders" became "the groups".
- Q-PP-13 stem (A, B M6): "proper informed consent" became "informed consent".
- Q-PP-09 and Q-PP-20 stems (A): "training data" became "your data".
- Q-PP-07 why asked (A, B M7): "can ill afford" became "cannot spare ... cannot supply", which is absolute where 5.1.0 was relative.
- Q-PP-07 good practice (A): "the energy it uses" now reads as the system's energy, not the computing's (training included).
- Q-PP-08 Done prompt (A, B M1): read aloud, "never the data" attaches to "reads"; suggest "Attach or link the datasheet, which the model card reads; never upload the data."
- Q-PP-09 Done prompt (B M2): "what you did, in counts, never records" attaches "in counts" to "what you did"; suggest "Give counts, never records".
- Q-PP-03 Done prompt (A, B M3): "starting with the people who use the outputs, and how each is affected" stumbles; move "and how each is affected" before "starting with".
- Q-PP-22 Done prompt (B M3): "Name the rare cases ... and what you did about those": one verb for objects it does not fit.
- Q-PP-12 Partly and Not yet prompts (B M4): "assigned, by role" with "and by whom" gone, so "by role" has nothing to attach to.
- Q-PP-16 why asked (A): "and the most common are records missing" now reads as the most common problems found after training.
- Q-PP-02, 04, 05, 08, 16, 17, 19, 22, 23 good practice (A, B M12): tense is mixed (present perfect in some, simple present in others, past in Q-PP-23); the voice profile asks for present tense.
- Q-PP-24 stem (B M13): keeps a parenthesis that is not a code, the kind decision 3 removed from Q-PP-11 and Q-PP-14.
- Q-PP-14 and Q-PP-18 proposal reasons (A, B M17): Q-PP-14 still says "De-identification" and Q-PP-18 "Selection bias". The ten questions now reworded (Q-PP-02, 03, 05, 08, 09, 13, 18, 19, 21, 23) keep 5.1.0's reasons for keeping them. The revision test pins every reason to the 5.1.0 proposal, so a change needs your word.
- Q-PP-02, Q-PP-03 and Q-PP-21 Not yet prompts (B M18): the second half of each ("when you will write the statement", "when you will list the other groups", "when you will set the rules") prints a schedule into a field that has no status beside it.
- Q-PP-23 prompts (B M19): all print into the data card's "How were labels assigned? By whom?", which a writer can no longer see now that print notes name the document, not the field (decision 1).
- Q-PP-01 Done prompt (B M20): borderline under the "where recorded" rule because the box is offered as the record; it now also asks where the full comparison is kept (decision 14).
- Q-PP-11 stem (B M21): "as village can for ethnicity" is elliptical.
- Q-PP-05 Done label (B M22): your 5.2.0 "Yes, we assessed it"; printed away from its stem, "it" refers to nothing.

From the round-2 reviews (A and B, 28 Nov 2026). Round 1's line on the Q-PP-01 good practice (B M8) was raised as Critical in round 2, fixed (decision 12) and removed from the list above.

- Q-PP-12 Not applicable prompt (A M1): "for example because your model learns without them" is weak, since a model that trains without labels can still be tested on labelled data; A suggests "Explain why your data carries no labels".
- Q-PP-08 Not yet prompt (A M2): its second half ("which sources you will record and when") also prints, with no status beside it, into the data card's "How was the data collected?", not only "Purpose".
- Q-PP-03 Done prompt (A M3, B): in "Say where the list is kept; this prints in the model card", "this" reads as the place; a separate sentence would pass the two-sentence limit, so a fix means re-drafting the prompt.
- Q-PP-24 Not applicable prompt (A M4): "does not need to know which perspectives the problem calls for" reads as a charge, and with "Few projects choose this answer" it discourages the answer more than 5.1.0's "Not applicable is unusual here".
- Q-PP-05 Done prompt (B): "and where it is kept" has no near antecedent; "where the assessment is kept" costs one word, and Q-PP-05 is at its 5.1.0 length, so another clause would have to go (decision 14).
- Q-PP-01 Done and Partly prompts (B): "This text is your team's record" and "This is your team's record" say one thing two ways.
- Q-PP-13 Done prompt (B): the dropped list of ways consent is given ("written, oral with a witness, community and individual") carries meaning, which ruling P99 protects; community consent matters where the system is used (decision 5).
- Q-PP-24 Done label and prompt (B): a team that found no gap has nothing to name under "Say who fills any gap"; the prompt could add "or that none was found" (decision 14).
- Note, not a finding (A N1): Q-PP-17's bias types still have no language bias, which the pilot asked for ("Add language bias") and the audit lists as a content fix. The checklist options are outside these wording checks and OD-09 keeps them.

### Round 3

From the round-3 reviews (A and B, 28 Nov 2026). Their Important findings were fixed in the final fix (decisions 15 and 16, the earlier-decisions table and the gate's 5.2.0 column); these Minors were not.

- Q-PP-21 Done and Partly prompts (A M1, B M5): they print into the data card's "Retention policy and versioning", and the stem asks how long the data is kept, but no prompt asks about keeping or deleting it; 5.1.0's prompt had the same gap, and your 5.2.0 Done prompt asked "how long it is kept" (visible in the column).
- Q-PP-14, 18, 22, 11 and 03 Not applicable prompts (A M2): each asks the team to assert the finding the practice exists to produce (for example Q-PP-18 "no one eligible could be missing"); the test used for Q-PP-24 and Q-PP-20 would reach these too. P100 does not forbid it.
- Q-PP-22, 03, 08 and 21 Not applicable prompts (B M1): a threshold the practice itself judges ("no rare case that matters", "no group of people that needs listing", "no data that needs a record of where it came from", "no data that needs rules on use, sharing or keeping") lets a team skip that judgment.
- Q-PP-11 Not applicable and Not yet prompts (A M3, B M4): the Not applicable text prints under the model card's "Does the model use or predict sensitive attributes?" but no longer asks whether it does, which 5.1.0 and your 5.2.0 asked; the Not yet prompt drops "record no one's attributes" (Q-PP-11 has 12 words of room).
- Q-PP-03 Not yet prompt (B M4): drops "never as individuals" from 5.1.0 and your 5.2.0 ("by role" remains; Done and Partly keep both cautions).
- Sitting file, 5.2.0 column (A M4, B M8): "—" for good practice, why asked and evidence reads as "5.2.0 had none", though you accepted 5.2.0 text for those too; it is also the one dash in the file. One clause in the opening line would say they are not shown.
- Q-PP-09 stem and good practice (A M5): "the population it will serve" became "the people your system will serve"; your 5.2.0 stem kept "the population the system will serve". Meaning holds, since every 5.1.0 example is human.
- Q-PP-16 and Q-PP-17 Done prompts (A M6, B M7): they ask for ticks and why a check was left out, not what the checks found (practice: "writes down what each found"); same as 5.1.0, while your 5.2.0 Done asked "what the checks found" (visible in the column).
- Q-PP-05 Not applicable prompt (B M2): "has no bearing on anyone's rights, such as privacy or the chance to appeal" no longer says that a short note meets the practice for a low-stakes tool; your 5.2.0 said "not even a short note".
- Q-PP-12 Not yet prompt (B M3): "when you will check them" prints with no status beside it into the data card's "How were labels assigned? By whom?", the pattern already listed for Q-PP-02, 03 and 21.
- Q-PP-02, 08, 12, 14, 18, 19 and 21 Done prompts and Q-PP-02 Partly (B M6): "facts first" sits as a clipped aside inside a list; 5.1.0 used it to close its own clause.
- Sitting file housekeeping (B M8): decision 14 does not say Q-PP-24's Done label "Yes, we checked and filled any gaps" equals your 5.2.0 label; the heading keeps the placeholder "(sitting of …)"; line 15 still describes ruling P102's narrow quoting (line 11 was corrected in the final fix).

## Medians (measured, not tested)

`node scripts/content/question-words.mjs data/content/5.2.1` (words of stem, good practice, why asked and the longest prompt):

| | 5.1.0 | 5.2.1 draft |
|---|---|---|
| Pre-processing median | 133 | 124.5 |
| Whole version median (all three stages drafted) | 121 | 116 |

## Never longer, per question

One question is longer than its own 5.1.0 text, by the owner's allowance (post-sitting return 1, 28 Nov 2026): `longer than 5.1.0: Q-PP-24` (132 of 130). Every other question is not longer. Words: stem + good practice + why asked + longest prompt (the gate: its reason prompt).

| Question | 5.1.0 | 5.2.1 | Result |
|---|---|---|---|
| Q-PP-01 | 140 | 135 | not longer |
| Q-PP-02 | 136 | 119 | not longer |
| Q-PP-03 | 134 | 121 | not longer |
| Q-PP-04 | 126 | 125 | not longer |
| Q-PP-05 | 129 | 129 | not longer (equal) |
| Q-PP-24 | 130 | 132 | longer by 2, allowed by the owner, 28 Nov 2026 |
| Q-PP-07 | 132 | 119 | not longer |
| Q-PP-08 | 142 | 133 | not longer |
| Q-PP-09 | 147 | 124 | not longer |
| Q-PP-11 | 143 | 131 | not longer |
| Q-PP-12 | 128 | 116 | not longer |
| Q-PP-GATE-SENSITIVE | 138 | 137 | not longer |
| Q-PP-13 | 166 | 148 | not longer |
| Q-PP-14 | 158 | 142 | not longer |
| Q-PP-16 | 129 | 111 | not longer |
| Q-PP-17 | 131 | 121 | not longer |
| Q-PP-18 | 121 | 115 | not longer |
| Q-PP-19 | 121 | 112 | not longer |
| Q-PP-20 | 110 | 104 | not longer |
| Q-PP-21 | 134 | 130 | not longer |
| Q-PP-22 | 144 | 130 | not longer |
| Q-PP-23 | 124 | 113 | not longer |

## Practice same as

Every pre-processing question lists 5.0.0, 5.1.0 and 5.2.0: 5.1.0 kept 5.0.0's good practice for all 22, 5.2.0 kept 5.1.0's practice, and this draft changes the words, not the practice. An answer saved under any of the three shows no "good practice changed" mark. The proposal gives each value (D-426), and the bank's values equal it.

## Questions

Each table shows the 5.1.0 text beside the draft. "(unchanged)" means the 5.1.0 text stays. Labels are bold.

### Q-PP-01

Never longer: 135 words, 5.1.0 140 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether AI is the best approach, compared with simpler options such as a statistical model, a set of rules or a manual process? | Have you compared AI with simpler options such as a statistical model, rules or a manual process? | (unchanged) |
| Good practice | Before building, the team compared the AI approach with at least one simpler method and one non-computational option for the same problem. The comparison covers expected performance, cost, the skills and infrastructure each needs to keep running, and the risks to the people affected. The team wrote down its choice and why. | — | Before building, your team compares the AI approach with at least one simpler method and one option that needs no computer, for the same problem. The comparison covers expected performance, cost, the skills and infrastructure each needs to keep running, and the risks to the people affected. Your team writes down its choice and why. |
| Why asked | An AI model that a rule or a manual process could match still costs money, power and upkeep, and its errors fall on the people it serves. | — | An AI model that a rule or a manual process could match still costs money, energy and upkeep, and its errors fall on the people it serves. |
| Evidence examples | a C-01 alternatives analysis, filled in; the protocol section with the comparison; minutes of the meeting where the choice was made | — | an alternatives analysis (C-01), filled in; the protocol section with the comparison; minutes of the meeting where you made the choice |
| Reason prompt | Name the alternatives you compared and what decided it. This text is not printed in any document; it is your record of the choice. Not applicable is unusual here; if you choose it, say why. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we compared them**: Name the options compared, what decided it and where the choice is recorded. | **Yes, we compared the options**: Name the options you compared, what decided the choice and where the full comparison is kept. This text is your team's record and prints in no document. |
| Partly: label, prompt | (shared word) | **Partly, some options so far**: Name the options compared so far and those still to compare. | **Partly, some of it in place**: Name the options compared so far and those still to compare. This is your team's record and prints in no document. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you plan to compare, or what is blocking it. | **Not yet compared**: Say when you will compare the options and who will do it, by role. |
| Not applicable: label, prompt | (shared word) | **No comparison applies here**: Say why no comparison applies, which is unusual; this prints in the mitigation plan. | **No comparison of options applies**: Explain why your project has no simpler option to weigh against AI. Few projects choose this answer. |

### Q-PP-02

Never longer: 119 words, 5.1.0 136 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you clearly defined the problem your AI system aims to solve, including specific objectives and success criteria? | Have you defined the problem, its objectives and its success criteria? | Have you defined the problem your system will solve, with its objectives and success measures? |
| Good practice | The team wrote a problem statement that names who has the problem, what decision or task the system will support, and what success looks like. Success is stated in terms the team can check later: the measure, the target the team set for itself, and what would count as not good enough. | — | Your team has a written problem statement that names who has the problem, what decision or task your system will support, and what success looks like. It states success in terms you can check later: the measure, the target you set, and what would count as not good enough. |
| Why asked | Without a written problem statement nobody can tell later whether the system helped, and the work drifts towards whatever the data happens to allow. | — | Without a written problem statement, nobody can tell later whether your system helped, and the work drifts towards whatever the data happens to allow. |
| Evidence examples | the problem statement in the protocol or concept note; a one-page project brief with objectives and success measures; minutes of the meeting where the objectives were agreed | — | the problem statement in the protocol or concept note; a one-page project brief with objectives and success measures; minutes of the meeting where you agreed the objectives |
| Reason prompt | State the problem, who it affects and the success measures you set, facts first. This text is printed in the data card under "Intended uses" and in the model card under "Primary use case". Then say where the full statement is kept. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, it is written down**: State the problem, who it affects, your success measures and where the full statement is kept; this prints in the data card and model card. | **Yes, we defined the problem**: State the problem, who it affects and the success measures you set, facts first, then where the full statement is kept. This prints in the data card and the model card. |
| Partly: label, prompt | (shared word) | **Partly, some of it is defined**: State the problem and the measures defined so far, then what is still open; this prints in the data card and model card. | **Partly, some of it in place**: State the problem as far as you have defined it, facts first, and what is still missing. This prints in the data card and the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: State the problem as you see it now and when you will define it; this prints in the data card and model card. | **Not yet defined**: Say what you know of the problem so far and when you will write the statement. This prints in the data card and the model card. |
| Not applicable: label, prompt | (shared word) | **No problem statement applies**: Say why this system needs no problem statement; this prints in the data card, model card and mitigation plan. | **No problem statement applies**: Explain why your project needs no defined problem or success measures. |

### Q-PP-03

Never longer: 121 words, 5.1.0 134 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you identified all stakeholders who are directly or indirectly affected by the AI system? | Have you identified everyone the system affects, directly or indirectly? | Have you listed the groups your system affects, directly or indirectly? |
| Good practice | The team listed the groups the system affects. These include the people who use its outputs, the people the outputs are about, the people whose data trains it, and others who carry its costs or benefits. For each group the list says how the system affects it. | — | Your team has a list of the groups your system affects: the people who use its outputs, the people the outputs are about, the people whose data trains it, and others who carry its costs or benefits. For each group, the list says how your system affects it. |
| Why asked | Groups left off the stakeholder list are the ones whose harms nobody plans for, and the later questions on groups, consent and consultation all build on it. | — | (unchanged) |
| Evidence examples | a stakeholder list or map in the protocol; a C-07 stakeholder impact map, filled in; notes from a meeting where the list was reviewed | — | a stakeholder list or map in the protocol; a stakeholder impact map (C-07), filled in; notes from a meeting where you reviewed the list |
| Reason prompt | Name the groups you identified, by role or category and never as individuals, and how each is affected. This text is printed in the model card under "Primary intended users", so start with who will use the outputs. Say where the full list is kept. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we listed them**: Users first, name each group by role or category, never as individuals, how it is affected and where the list is kept; this prints in the model card. | **Yes, we listed the groups affected**: Name each group by role or category, never as individuals, starting with the people who use the outputs, and how each is affected. Say where the list is kept; this prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, some groups so far**: Users first, name the groups listed so far by role, never as individuals, and those still missing; this prints in the model card. | **Partly, some of it in place**: Name the groups listed so far by role or category, never as individuals, starting with the people who use the outputs. Say which are still missing; this prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Name the users you expect, by role, never as individuals, and when you will list the rest; this prints in the model card. | **Not yet listed**: Name the people who will use the outputs, by role, and say when you will list the other groups. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No list of those affected applies**: Say why no list of those affected applies to this project; this prints in the model card and mitigation plan. | **No list of those affected applies**: Explain why your system affects no group of people that needs listing. |

### Q-PP-04

Never longer: 125 words, 5.1.0 126 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed how the AI system might affect protected or vulnerable groups, for example by gender, age, ethnicity, disability or income? | Have you assessed effects on protected or vulnerable groups, for example by gender, age, ethnicity, disability or income? | Have you assessed how your system might affect protected or vulnerable groups, for example by gender, age, ethnicity, disability or income? |
| Good practice | The team named the groups who could be harmed or left out where the system will be used, including groups marginalised locally. For each, it wrote down how the system could affect it and what the team will check or change because of it. | — | Your team has named the groups who could be harmed or left out where your system will be used, including groups marginalised locally. For each, it has written down how your system could affect it and what you will check or change because of it. |
| Why asked | Harms from AI systems fall most often on groups already disadvantaged and least present in the data, and which groups those are depends on the setting. | — | (unchanged) |
| Evidence examples | the group effects section of the protocol or C-02 assessment; notes from a consultation with group representatives; a written analysis of effects by group | — | the section on effects by group in the protocol or impact assessment (C-02); notes from a consultation with group representatives; a written analysis of effects by group |
| Reason prompt | Name the groups you considered and the main effect you found for each. Describe groups, never individuals, and do not upload records about them. Say what you decided to do about the largest risk. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we assessed them**: Name each group, its main effect, your response to the largest risk and where it is recorded. Describe groups, never individuals; upload no records about them. | **Yes, we assessed the effects**: Name the groups you considered, the main effect on each, what you decided about the largest risk and where this is written down. Describe groups, never individuals, and upload no records about them. |
| Partly: label, prompt | (shared word) | **Partly, some groups so far**: Name the groups assessed and those still to assess. Describe groups, never individuals, and upload no records about them. | **Partly, some of it in place**: Name the groups assessed so far, the main effect on each, and the groups still to assess. Describe groups, never individuals, and upload no records about them. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will assess this, or what is blocking it. | **Not yet assessed**: Say which groups you expect to assess and when. Describe groups, never individuals. |
| Not applicable: label, prompt | (shared word) | **No group assessment applies**: Say why no group assessment applies to this project; this prints in the mitigation plan. | **No assessment of group effects applies**: Explain why your system's effects could not differ between groups of people. |

### Q-PP-05

Never longer: 129 words, 5.1.0 129 (not longer; at its 5.1.0 length). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you conducted a human rights impact assessment for the AI system? | Have you assessed the system's impact on human rights? | Have you assessed how your system could affect human rights? |
| Good practice | In proportion to the risk, the team assessed how the system could affect people's rights, such as privacy, fair treatment, access to services and the chance to challenge a decision. For a low-stakes tool this can be a short written note; for a system that decides about people it is a fuller assessment. | — | In proportion to the risk, your team has assessed how your system could affect people's rights, such as privacy, fair treatment, access to services and the chance to challenge a decision. For a low-stakes tool this can be a short written note; for a system that decides about people, it is a fuller assessment. |
| Why asked | Some harms fall on everyone the system touches, such as a lost chance to appeal or a withheld service; this question asks about those rights, and a separate question asks about particular groups. | — | Some harms fall on everyone your system touches, such as a lost chance to appeal or a withheld service; this question asks about those rights, and a separate question asks about particular groups. |
| Evidence examples | the rights assessment, or its section of the C-02 assessment; an ethics committee's comments on rights; the decision note on changes made | — | the rights assessment, or its section of the impact assessment (C-02); an ethics committee's comments on rights; the decision note on changes made |
| Reason prompt | Say which rights you looked at, what you found and what you changed. If you judged a short note enough, say why the risk is low. Name any reviewer by role. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we assessed it**: Name the rights you assessed, what you found and changed, any reviewer by role and where it is recorded; for a short note, say why the risk is low. | **Yes, we assessed it**: Say which rights you assessed, what you found and changed, and where it is kept, naming any reviewer by role. If a short note was enough, say why the risk is low. |
| Partly: label, prompt | (shared word) | **Partly, some rights so far**: Name the rights assessed so far and those still to assess. | **Partly, some of it in place**: Say which rights you have looked at so far, what you found and which are still to assess. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say when you will assess this, or what is blocking it. | **Not yet assessed**: Say when you will assess the rights at stake and who will do it, by role. |
| Not applicable: label, prompt | (shared word) | **No rights assessment applies**: Say why no rights assessment applies, not even a short note; this prints in the mitigation plan. | **No assessment of rights applies**: Explain why your system has no bearing on anyone's rights, such as privacy or the chance to appeal. |

### Q-PP-24

Never longer: 132 words, 5.1.0 130 (longer by 2, allowed by the owner, 28 Nov 2026). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked which perspectives the problem needs (disciplines, lived experience, gender, language and culture of the people affected) and brought in the ones your team lacks? | Have you checked which perspectives the problem needs (disciplines, lived experience, gender, language and culture of those affected) and brought in those your team lacks? | (unchanged) |
| Good practice | The team listed the perspectives the problem needs and compared them with the people it has. It filled the gaps it found, for example with a domain adviser, a community representative or a reviewer from another discipline. The list says who fills each gap, by role, and how they take part. | — | Your team lists the perspectives the problem needs and compares them with the people it has. It fills the gaps it finds, for example with a domain adviser, a community representative or a reviewer from another discipline. The list says who fills each gap, by role, and how they take part. |
| Why asked | A team whose members share one background misses the same things, so it needs to know which perspectives are missing and bring them in, for example through multi-stakeholder consultation. | — | (unchanged) |
| Evidence examples | the perspectives list; terms of reference for an advisory group; notes from a review by an outside adviser | — | (unchanged) |
| Reason prompt | Name the perspectives you found missing and who now provides them, by role. Do not record anyone's gender, nationality or other personal details. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked and filled any gaps**: Name any missing perspectives, who now provides each by role, and where the list is kept. Record no one's gender, nationality or other personal details. | **Yes, we checked and filled any gaps**: Name any missing perspectives, who now provides each by role, and where the list is kept. Record no one's gender, nationality or other personal details. |
| Partly: label, prompt | (shared word) | **Partly, some gaps filled**: Name the gaps filled, by role, and those still open. Record no one's personal details. | **Partly, some of it in place**: Name the gaps filled so far, by role, and those still open. Record no one's gender, nationality or other personal details. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Name the perspectives you lack and how you plan to bring them in. Record no one's personal details. | **Not yet checked**: Name the perspectives you think are missing and when you will bring them in. Record no personal details about anyone. |
| Not applicable: label, prompt | (shared word) | **No perspectives check applies**: Say why checking for missing perspectives does not apply to this problem; this prints in the mitigation plan. | **No check of perspectives applies**: Explain why your team does not need to know which perspectives the problem calls for. Few projects choose this answer. |

### Q-PP-07

Never longer: 119 words, 5.1.0 132 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you estimated the energy use and carbon cost of the proposed AI system? | Have you estimated the system's energy use and carbon cost? | Have you estimated the energy use and carbon cost of your system? |
| Good practice | Before building, the team estimated the computing the work needs for training and for running the system, and the energy that uses, and weighed that cost against the expected benefit. An estimate can come from hardware hours times the device's power draw, or from a tool such as CodeCarbon. The team wrote down the estimate and its choice. | — | Before building, your team estimates the computing needed to train and run your system, and the energy it uses, then weighs that cost against the expected benefit. An estimate can come from hardware hours times the device's power draw, or from a tool such as CodeCarbon. Your team writes down the estimate and its choice. |
| Why asked | Large models use energy and money that small projects and unreliable grids can ill afford, and an early estimate leaves time to choose a lighter method. | — | Large models use energy and money that small projects cannot spare and unreliable grids cannot supply, and an early estimate leaves time to choose a lighter method. |
| Evidence examples | the estimate in the protocol or C-02 assessment; a CodeCarbon summary file; a note comparing the energy use of two candidate methods | — | the estimate in the protocol or impact assessment (C-02); a CodeCarbon summary file; a note comparing the energy use of two candidate methods |
| Reason prompt | Give your estimate of computing hours and energy, and how you made it. This text is printed in the model card under "Environmental note: compute and energy". Say what you chose because of it. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we estimated it**: Give the computing hours and energy, the method, your choice and where the estimate is kept; this prints in the model card. | **Yes, we estimated the energy use**: Give your estimate of computing hours and energy, how you made it and what you chose because of it. This prints in the model card. |
| Partly: label, prompt | (shared word) | **Partly, for some of the work**: Give what you have estimated so far and what is still missing; this prints in the model card. | **Partly, some of it in place**: Give the part of the estimate you have, how you made it and what is still to estimate. This prints in the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Give the computing you expect and when you will estimate it; this prints in the model card. | **Not yet estimated**: Say when you will estimate computing hours and energy, and how. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No energy estimate applies**: Say why the system needs no estimate of computing or energy; this prints in the model card and mitigation plan. | **No energy estimate applies**: Explain why your project needs no estimate of computing or energy. |

### Q-PP-08

Never longer: 133 words, 5.1.0 142 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you documented the data sources, collection methods, and rationale for data selection? | Have you recorded your data's sources, how they were collected and why you chose them? | Have you written down where your data comes from, how it was collected and why you chose it? |
| Good practice | The team wrote down, for each data source, where the data came from, who collected it, how and when, and why it was chosen for this problem. The record is kept with the data, for example as a datasheet, so that someone outside the team could judge whether the data fits the use. | — | For each data source, your team has written down where the data came from, who collected it, how and when, and why it was chosen for this problem. The record is kept with the data, for example as a datasheet, so that someone outside your team could judge whether the data fits the use. |
| Why asked | Without a record of how the data was gathered, nobody can judge whether it fits a use, repeat the work or see the limits of the data. | — | (unchanged) |
| Evidence examples | a datasheet for the dataset (C-19); an issued data card from this platform; the data collection section of the protocol; a link to the data-access agreement | — | (unchanged) |
| Reason prompt | Say why the data was gathered, then how: sources, methods, period and setting, facts first. This text is printed in the data card under "Purpose" and "How was the data collected". Attach or link the datasheet, which the model card reads for "Dataset name". Never upload the data itself. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, for every source**: Say why the data was gathered, then its sources, methods, period and setting; this prints in the data card. Link the datasheet, never the data itself. | **Yes, we recorded the data sources**: Say why the data was gathered, then its sources, methods, period and setting, facts first; this prints in the data card. Attach or link the datasheet, which the model card reads, never the data. |
| Partly: label, prompt | (shared word) | **Partly, for some sources**: Say why the data was gathered, what is recorded so far and what is not; this prints in the data card. Never upload the data itself. | **Partly, some of it in place**: Say why and how the data was gathered for the sources recorded so far, and which are still missing; this prints in the data card. Never upload the data itself. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say why the data is being gathered, what you know of its sources and when you will record them; this prints in the data card. | **Not yet recorded**: Say why the data is being gathered, and which sources you will record and when; this prints in the data card. Never upload the data itself. |
| Not applicable: label, prompt | (shared word) | **No data source applies**: Say why the project uses no data source; this prints in the data card and mitigation plan. | **No data source applies**: Explain why your project uses no data that needs a record of where it came from. |

### Q-PP-09

Never longer: 124 words, 5.1.0 147 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed whether your training data is representative of the target population? | Have you checked whether your data represents the population the system will serve? | Have you checked whether your data represents the people your system will serve? |
| Good practice | The team compared the make-up of its data with the population it will serve, group by group, for example by sex, age group, district, language, or rural and urban. It used a source such as census or clinic figures, and wrote down which groups are under-represented and what it did about them. | — | Your team compares the make-up of its data with the people your system will serve, group by group, for example by sex, age group, district, language, or rural and urban. It uses a source such as census or clinic figures, and writes down which groups are under-represented and what it does about them. |
| Why asked | A model learns the population in its data, not the one it will serve, so thin groups get worse results that nobody notices unless someone compares. | — | Your model learns the population in its data, not the one it will serve, so thin groups get worse results that nobody notices unless someone compares. |
| Evidence examples | the summary file from the C-05 notebook; a table comparing the data and the population by group; the representativeness section of the protocol | — | the summary file from the data distribution notebook (C-05); a table comparing the data and the population by group; the representativeness section of the protocol |
| Reason prompt | First give the make-up of the data by group and place, then the groups it under-represents and what you did. The model card prints this under "Geographic scope and demographic composition" and "Known limitations and under-represented populations". The data card prints it in its field on composition and bias checks. Give counts, never records about people. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, group by group**: Give the make-up by group and place in counts, never records, then the gaps, what you did and where it is kept; this prints in the data card and model card. | **Yes, we checked who the data represents**: Give the make-up of the data by group and place, the groups it under-represents and what you did, in counts, never records. This prints in the model card and the data card. |
| Partly: label, prompt | (shared word) | **Partly, for some groups**: Give the make-up checked so far and the groups still to check, in counts, never records; this prints in the data card and model card. | **Partly, some of it in place**: Give the make-up of the data for the groups checked so far, in counts, never records, and the groups still to check. This prints in the model card and the data card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Give what you know of the make-up so far, in counts, never records, and your plan; this prints in the data card and model card. | **Not yet checked**: Say which groups you already expect the data to under-represent, and when you will compare it with population figures. This prints in the model card and the data card. |
| Not applicable: label, prompt | (shared word) | **No population check applies**: Say why no population comparison applies; this prints in the data card, model card and mitigation plan. | **No check of representation applies**: Explain why your data need not match any population, for example because it describes machines, not people. |

### Q-PP-11

Never longer: 131 words, 5.1.0 143 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether any input could stand in for a sensitive attribute (for example, village standing in for ethnicity), and decided what to do about it? | Have you checked whether any input could stand in for a sensitive attribute (for example, village for ethnicity), and decided what to do? | Have you checked whether any input could stand in for a sensitive attribute, as village can for ethnicity, and decided what to do about it? |
| Good practice | The team checked which input variables could stand in for a sensitive attribute in its setting, such as village for ethnicity or phone type for income. Where it had the data, it tested how strongly they are linked. It wrote down what it decided for each: keep, remove or monitor. | — | Your team checks which inputs could stand in for a sensitive attribute in its setting, such as village for ethnicity or phone type for income. Where it has the data, it tests how strongly they are linked. It writes down what it decides for each: keep, remove or monitor. |
| Why asked | Removing a sensitive attribute does not stop a model using it when another variable, such as place, language or name, carries the same information. | — | Removing a sensitive attribute does not stop your model using it when another variable, such as place, language or name, carries the same information. |
| Evidence examples | the output of a check on links between variables; a decision note listing possible stand-in variables and choices; the feature list with notes | — | (unchanged) |
| Reason prompt | Say first whether the model uses or predicts any sensitive attribute, then name the variables you checked, how you tested them and what you decided. This text is printed in the model card's field on sensitive attributes. Do not record anyone's attributes. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked and decided**: Say first whether the model uses or predicts a sensitive attribute, then the inputs checked, how, your choices and where they are recorded; this prints in the model card. Record no one's attributes. | **Yes, we checked for stand-in inputs**: Say whether your model uses or predicts a sensitive attribute, then the inputs you checked, how you tested them and what you decided. This prints in the model card; record no one's attributes. |
| Partly: label, prompt | (shared word) | **Partly, some inputs so far**: Say whether the model uses or predicts a sensitive attribute, then the checks done and still to do; this prints in the model card. Record no one's attributes. | **Partly, some of it in place**: Say whether your model uses or predicts a sensitive attribute, the inputs checked so far and those still to check. This prints in the model card; record no one's attributes. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say whether the model uses or predicts a sensitive attribute, and your plan; this prints in the model card. Record no one's attributes. | **Not yet checked**: Say whether your model uses or predicts a sensitive attribute, and when you will check its inputs. This prints in the model card. |
| Not applicable: label, prompt | (shared word) | **No stand-in check applies**: Say whether the model uses or predicts a sensitive attribute, and why no check for stand-ins applies; this prints in the model card and mitigation plan. | **No check for stand-in inputs applies**: Explain why no input in your setting could carry a sensitive attribute. |

### Q-PP-12

Never longer: 116 words, 5.1.0 128 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked that the data labels are correct and consistent? | Have you checked that labels are correct and consistent? | Have you checked that the labels in your data are correct and consistent? |
| Good practice | The team wrote labelling guidelines, had a share of items labelled twice, measured how often the labellers agreed, and resolved or recorded the disagreements. Where labels come from routine records, it checked a sample against the source. The team set and wrote down the share and the agreement it accepts. | — | Your team writes labelling guidelines, has a share of items labelled twice, measures how often the labellers agree, and resolves or records the disagreements. Where labels come from routine records, it checks a sample against the source. Your team sets and writes down the share and the agreement it accepts. |
| Why asked | A model is no better than its labels, and when one site or language is labelled differently, the errors fall on the people from it. | — | Your model is no better than its labels, and when one site or language is labelled differently, the errors fall on the people from it. |
| Evidence examples | the labelling guidelines; the agreement summary from the C-04 notebook; a note on how disagreements were resolved | — | the labelling guidelines; the agreement summary from the data bias notebook (C-04); a note on how disagreements were resolved |
| Reason prompt | Say how labels were assigned and by whom, by role, facts first. This text is printed in the data card's field on how labels were assigned. Attach the agreement results, which the data card prints in its field on label quality checks. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked them**: Say how labels were assigned and by whom, by role; this prints in the data card. Attach the agreement results. | **Yes, we checked the labels**: Say how labels were assigned and by whom, by role, facts first; this prints in the data card. Attach the agreement results, which the data card also prints. |
| Partly: label, prompt | (shared word) | **Partly, some checks done**: Say how labels were assigned and by whom, by role, which checks are done and which remain; this prints in the data card. | **Partly, some of it in place**: Say how labels were assigned, by role, and which checks are still to do; this prints in the data card. Attach any agreement results you have. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how labels are assigned and by whom, by role, and when you will check them; this prints in the data card. | **Not yet checked**: Say how labels were assigned, by role, and when you will check them. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No label check applies**: Say why the data has no labels to check; this prints in the data card and mitigation plan. | **No label check applies**: Explain why your data carries no labels, for example because your model learns without them. |

### Q-PP-GATE-SENSITIVE

Never longer: 137 words, 5.1.0 138 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Does your data contain information that could identify a person, or other sensitive personal information? | same as 5.2.1 | (unchanged) |
| Good practice | The team checked every field and file it will hold, including free text, images and audio, for anything that could identify a person directly or in combination with other data, and recorded the answer. | — | Your team checks every field and file it will hold, including free text, images and audio, for anything that could identify a person directly or in combination with other data, and records the answer. |
| Why asked | Personal data brings duties of consent and protection, and data can identify a person through a combination, such as a village, an age and a rare condition. | — | (unchanged) |
| Evidence examples | a data inventory saying for each field whether it can identify a person; the data protection section of the protocol | — | (unchanged) |
| Reason prompt (the gate keeps it) | Say which data you checked, field by field or file by file, and what you found. Describe the kinds of data; never copy personal data here. Your answer is printed in the data card's fields on consent and on personal data, and in the model card's field on sensitive attributes. If you answer not sure, say what you still need to check. | Say which data you checked, field by field or file by file, and what you found, describing kinds of data and never copying personal data. Your answer prints in the data card and model card; if you answer not sure, say what you still need to check. | Say which data you checked, field by field or file by file, and what you found. Describe the kinds of data, and never copy personal data here. Your answer prints in the data card's fields on consent and personal data, and in the model card's field on sensitive attributes. If you answer Not sure, say what you still need to check. |

### Q-PP-13

Never longer: 148 words, 5.1.0 166 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you obtained proper informed consent for data collection and use? | Have you obtained proper informed consent to collect and use the data? | Have you obtained informed consent to collect and use your data? |
| Good practice | People whose data the team uses were told, in a language and form they understand, what it is for and that it may be used to build an AI system. They were also told who will use it, how long it is kept and how to withdraw, and they agreed to the uses now planned. Where others collected the data, or an ethics committee waived consent, the team holds the record of that. | — | The people whose data your team uses were told, in a language and form they understand, what it is for and that it may be used to build an AI system. They were also told who will use it, how long it is kept and how to withdraw, and they agreed to the uses now planned. Where others collected the data, or an ethics committee waived consent, your team holds the record of that. |
| Why asked | Consent for one purpose does not automatically cover training a model, and uses beyond it can stop the work and lose the trust of those who shared the data. | — | (unchanged) |
| Evidence examples | blank consent form and information sheet; the ethics approval letter, or the waiver, or its reference; the consent clause of a data-access agreement | — | (unchanged) |
| Reason prompt | Say how consent was obtained (written, oral with a witness, community and individual), in which languages, and whether it covers AI use and sharing. If a committee waived consent, name the committee and the reference. This text is printed in the data card under "Informed consent". Attach the blank form, never signed forms. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, consent or a waiver covers it**: Say how consent was obtained, in which languages and whether it covers AI and sharing, or the waiving committee and reference; this prints in the data card. Attach the blank form, never signed ones. | **Yes, we obtained consent**: Say how consent was obtained, in which languages and whether it covers AI and sharing, or the waiving committee and reference; this prints in the data card. Attach the blank form, never signed ones. |
| Partly: label, prompt | (shared word) | **Partly, not for every use or person**: Say how consent was obtained and which uses or people it does not yet cover; this prints in the data card. Attach the blank form, never signed ones. | **Partly, some of it in place**: Say which uses and groups your consent covers so far and which it does not; this prints in the data card. Attach the blank form, never signed ones. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how you plan to obtain consent (written, oral with a witness, community and individual) and in which languages; this prints in the data card. | **Not yet obtained**: Say how and when you will seek consent or a waiver. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No consent step applies**: Say why no consent step applies to this project; this prints in the data card and mitigation plan. | **No consent step applies**: Explain why your data needs neither consent nor a waiver. |

### Q-PP-14

Never longer: 142 words, 5.1.0 158 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you removed or replaced the details in your data that could identify a person (anonymisation or pseudonymisation)? | Have you removed or replaced the details in your data that could identify a person (anonymisation or pseudonymisation)? | Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation? |
| Good practice | Before analysis, the team removed or replaced direct identifiers and coarsened details that could identify a person in combination, such as exact dates, small villages or rare conditions. It checked the result for people who could still be singled out. Any key that links codes to people is kept apart from the data, open only to set roles. | — | Before analysis, your team removes or replaces direct identifiers and coarsens details that could identify a person in combination, such as exact dates, small villages or rare conditions. It checks the result for people who could still be singled out. Any key that links codes to people is kept apart from the data, open only to set roles. |
| Why asked | Removing names is not enough when a few details together point to one person, and if de-identified data leaks or is shared, the people in it should not be recognisable. | — | Removing names is not enough when a few details together point to one person, and if the data leaks or is shared, the people in it should not be recognisable. |
| Evidence examples | the de-identification steps in the data management plan; the summary file from the C-10 notebook; a report of a check for people who could be singled out | — | the anonymisation steps in the data management plan; the summary file from the anonymisation notebook (C-10); a report of a check for people who could be singled out |
| Reason prompt | Say which identifiers you removed or replaced, what you coarsened and how you checked the result, facts first. This text is printed in the data card under "Personal or sensitive data, and de-identification" and in its field on preprocessing. Say where any linking key is kept, by role, never the key itself. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we de-identified it**: Say what you removed, replaced or coarsened, how you checked and where it is recorded; this prints in the data card. Say who holds any linking key, by role, never the key itself. | **Yes, we removed the identifying details**: Say which identifiers you removed or replaced, what you coarsened and how you checked the result, facts first; this prints in the data card. Say which role keeps any linking key, never the key itself. |
| Partly: label, prompt | (shared word) | **Partly, some details remain**: Say what you have removed, replaced or coarsened so far and what remains; this prints in the data card. | **Partly, some of it in place**: Say which identifiers you have removed or replaced so far and which remain; this prints in the data card. Never give a linking key itself. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say how and when you plan to de-identify the data; this prints in the data card. | **Not yet removed or replaced**: Say which identifiers the data holds and when you will remove or replace them. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No de-identification step applies**: Say why the data needs no de-identification; this prints in the data card and mitigation plan. | **No anonymisation step applies**: Explain why no detail in your data, alone or combined with others, could identify a person. |

### Q-PP-16

Never longer: 111 words, 5.1.0 129 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Which of the following data quality assessments have you performed? | same as 5.2.1 | Which listed data quality checks have you run? |
| Good practice | Before training a model, the team ran the quality checks its data needs and wrote down what each found. For most tabular data that means all eight checks listed. For images, text or audio, the reason says which checks do not fit and what was done instead. | — | Before training a model, your team runs the quality checks its data needs and writes down what each found. For most tabular data that means all eight checks listed. For images, text or audio, the reason says which checks do not fit and what was done instead. |
| Why asked | Quality problems found after training are far harder to trace; most common are records missing for some places or periods. | — | Quality problems found after training are far harder to trace, and the most common are records missing for some places or periods. |
| Evidence examples | the summary file from the C-03 notebook; a data-quality report | — | the summary file from the data quality notebook (C-03); a data-quality report |
| Reason prompt | Tick the checks you ran. For each check you did not run, say whether it is not relevant to your data or still to do. Your ticks and reason are printed in the data card under "Missing data: extent and patterns", "What preprocessing or cleaning was applied" and "Retention policy and versioning". | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Every check our data needs**: Say what the checks found, where it is recorded and why any unticked check does not fit; this prints in the data card. | **Every check our data needs**: Tick the checks you ran, and say why any check you left out does not fit your data. Your ticks and this text print in the data card. |
| Partly: label, prompt | (shared word) | **Some of the checks our data needs**: Say which needed checks are still to do, and why any others do not fit your data; this prints in the data card. | **Some of the checks our data needs**: Tick the checks you ran, and for each you did not, say whether it does not fit your data or is still to do. Your ticks and this text print in the data card. |
| Not yet: label, prompt | (shared word) | **None yet**: Say when you will run the checks, or what is blocking them; this prints in the data card. | **No checks run yet**: Say which checks your data needs and when you will run them. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No quality check applies**: Say why no data quality check applies to your data; this prints in the data card and mitigation plan. | **No check of data quality applies**: Explain why your project uses no data that these checks could apply to. |

### Q-PP-17

Never longer: 121 words, 5.1.0 131 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Which of the following bias types have you assessed for in your data? | same as 5.2.1 | Which listed bias types have you assessed your data for? |
| Good practice | The team assessed its data for each bias type that fits how the data was made, and wrote down what it found. Most projects need checks for historical, population, sampling, measurement and exclusion bias, for labelling bias where people assigned labels, and for survey and survivorship bias where those apply. Unticked types are explained as not relevant. | — | Your team checks its data for each type of bias that fits how the data was made, and writes down what it found. Most projects need checks for historical, population, sampling, measurement and exclusion bias, for labelling bias where people assigned labels, and for survey and survivorship bias where those apply. The reason says why each unticked type does not fit. |
| Why asked | Each bias type enters data in its own way, so each needs its own check. | — | Each type of bias enters data in its own way, so each needs its own check. |
| Evidence examples | the bias assessment notes; the summary file from the C-04 notebook; a data-quality report with a section on bias | — | the bias assessment notes; the summary file from the data bias notebook (C-04); a data-quality report with a section on bias |
| Reason prompt | Tick the types you assessed. For each type you did not, say whether it does not fit your data or is still to do. Your ticks are printed in the data card's field on bias checks, and labelling bias in its field on label quality checks. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Every type that fits our data**: Say what you found, where it is recorded and why any unticked type does not fit; this prints in the data card. | **Every type that fits our data**: Tick the types you checked, and say why any type you left out does not fit your data. Your ticks and this text print in the data card. |
| Partly: label, prompt | (shared word) | **Some of the types that fit**: Say which fitting types are still to assess, and why any others do not fit; this prints in the data card. | **Some of the types that fit**: Tick the types you checked, and for each you did not, say whether it does not fit your data or is still to do. Your ticks and this text print in the data card. |
| Not yet: label, prompt | (shared word) | **None yet**: Say when you will assess bias, or what is blocking it; this prints in the data card. | **No types checked yet**: Say which types of bias fit your data and when you will check them. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No bias type applies**: Say why no bias type applies to your data; this prints in the data card and mitigation plan. | **No bias check applies**: Explain why your project uses no data that could carry these biases. |

### Q-PP-18

Never longer: 115 words, 5.1.0 121 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you assessed whether your data collection methods could introduce selection bias? | Have you assessed whether your data collection could introduce selection bias? | Have you checked whether the way your data was collected could leave some people out? |
| Good practice | The team described how people or records came into the data. It noted who could be missing, such as people without phones, those who do not attend clinics, or areas without coverage. It wrote down how it measured or corrected for that. | — | Your team describes how people or records came into the data and who could be missing, such as people without phones, those who do not attend clinics, or areas without coverage. It writes down how it measured or corrected for that. |
| Why asked | Data gathered only from people who are easy to reach leaves out the rest, so the model works least well for those already hardest to serve. | — | Data gathered only from people who are easy to reach leaves out the rest, so your model works least well for those already hardest to serve. |
| Evidence examples | the sampling section of the protocol; a comparison of who is in the data with who was eligible; a note on corrections made | — | (unchanged) |
| Reason prompt | Say whether the data is a sample or a full collection, how it was gathered and who could be missed, facts first. This text is printed in the data card's field on sampling. Then say what you did about the gap. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we assessed it**: Say if it is a sample or a full collection, how it was gathered, who could be missed, what you did and where it is recorded; this prints in the data card. | **Yes, we checked who is left out**: Say whether the data is a sample or a full collection, how it was gathered, who could be missed and what you did about it, facts first. This prints in the data card. |
| Partly: label, prompt | (shared word) | **Partly, for some sources**: Say whether it is a sample or a full collection, what you have assessed and what is still open; this prints in the data card. | **Partly, some of it in place**: Say whether the data is a sample or a full collection, how it was gathered, who could be missed and what is still to check. This prints in the data card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say whether it is a sample or a full collection, how it is gathered and your plan; this prints in the data card. | **Not yet checked**: Say whether the data is a sample or a full collection, and when you will check who it misses. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No selection-bias check applies**: Say why no selection-bias check applies to this project; this prints in the data card and mitigation plan. | **No check of who is left out applies**: Explain why no one eligible could be missing from your data. |

### Q-PP-19

Never longer: 112 words, 5.1.0 121 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you evaluated whether historical patterns in the data reflect past discrimination or systemic inequities? | same as 5.2.1 | Have you checked whether past patterns in your data reflect discrimination or systemic inequity? |
| Good practice | The team looked at whether past decisions recorded in the data, such as who was referred, treated or given credit, reflect unfair treatment of some groups. It wrote down what it found and whether it changed the labels, the features or the use of the model because of it. | — | Your team looks at whether past decisions recorded in the data, such as who was referred, treated or given credit, reflect unfair treatment of some groups. It writes down what it found and whether it changed the labels, the features or the use of your model because of it. |
| Why asked | A model trained on past decisions learns to repeat them, including unfair ones, and records of who received a service often show access, not need. | — | (unchanged) |
| Evidence examples | a written analysis of past patterns by group; notes from a review with domain experts; the decision note on changes made | — | (unchanged) |
| Reason prompt | Say which past patterns you examined and what you found, facts first. This text is printed in the data card's field on dataset composition and bias checks. Then say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Say which past patterns you examined, what you found and changed, and where it is recorded; this prints in the data card. | **Yes, we checked past decisions**: Say which past decisions you examined, what you found and what you changed, facts first. This prints in the data card. |
| Partly: label, prompt | (shared word) | **Partly, some patterns so far**: Say which past patterns you have examined and which remain; this prints in the data card. | **Partly, some of it in place**: Say which past decisions you have examined so far, what you found and what is still to examine. This prints in the data card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which past patterns you plan to examine, and when; this prints in the data card. | **Not yet checked**: Say which past decisions in your data you will examine, and when. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No check of past decisions applies**: Say why the data holds no past decisions about people; this prints in the data card and mitigation plan. | **No check of past decisions applies**: Explain why your data records no past decisions about people. |

### Q-PP-20

Never longer: 104 words, 5.1.0 110 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether your training data is recent enough for the time the system will be used? | Have you checked whether your data is recent enough for when the system will be used? | Have you checked whether your data is recent enough for the time your system will be used? |
| Good practice | The team recorded the period the data covers and checked whether conditions have changed since, for example new policies, seasons, outbreaks, prices or devices. It wrote down whether the data still fits the period the system will be used in. | — | Your team records the period the data covers and checks whether conditions have changed since, for example new policies, seasons, outbreaks, prices or devices. It writes down whether the data still fits the period your system will be used in. |
| Why asked | Data describes the time it was collected, so a model built on old data may serve a situation that no longer exists. | — | (unchanged) |
| Evidence examples | the data description with dates; a note on changes since collection; a comparison of older and recent data | — | (unchanged) |
| Reason prompt | Give the period the data covers, then the changes since that matter. This text is printed in the data card under "Time period". Say what you did about any change. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we checked**: Give the period covered, the changes since that matter, what you did and where it is recorded; this prints in the data card. | **Yes, we checked the data's age**: Give the period the data covers, the changes since that matter and what you did about them. This prints in the data card. |
| Partly: label, prompt | (shared word) | **Partly, some changes checked**: Give the period the data covers, the changes checked and those still to check; this prints in the data card. | **Partly, some of it in place**: Give the period the data covers and the changes checked so far, and say what is left to check. This prints in the data card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Give the period the data covers and when you will check for changes; this prints in the data card. | **Not yet checked**: Give the period the data covers, and say when you will check what has changed since. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No recency check applies**: Give the data's period and say why no recency check applies here; this prints in the data card and mitigation plan. | **No check of the data's age applies**: Explain why the age of your data cannot affect your system. |

### Q-PP-21

Never longer: 130 words, 5.1.0 134 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you established data governance policies covering access, sharing, and retention? | Have you set data governance rules covering access, sharing and retention? | Have you set rules for who can use your data, how it is shared and how long it is kept? |
| Good practice | The team wrote down who may use the data and how, the conditions for sharing it with partners, and where it is stored. It also set how long the data is kept, how it is deleted and who decides, by role. In proportion to the risk, this can be a section of the data management plan. | — | Your team writes down who may use the data and how, the conditions for sharing it with partners, and where it is stored. It also sets how long the data is kept, how it is deleted and who decides, by role. In proportion to the risk, this can be a section of the data management plan. |
| Why asked | Data that nobody governs drifts into copies on laptops and shared drives, outside the protections the people in it were promised and the project's agreements. | — | (unchanged) |
| Evidence examples | the data management plan; a data-sharing or data-access agreement; the storage and access settings, described or linked | — | (unchanged) |
| Reason prompt | Say who can use the data, where it is stored and the sharing conditions, facts first. This text is printed in the data card under "Access controls and geographic restrictions" and "Retention policy and versioning". Name people by role, never by name. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, they are written down**: Say who can use the data, where it is stored, the sharing conditions, how long it is kept and where the rules are written; this prints in the data card. Name people by role, never by name. | **Yes, we set the rules**: Say who can use the data, where it is stored and the sharing conditions, facts first, naming people by role, never by name. This prints in the data card. |
| Partly: label, prompt | (shared word) | **Partly, some rules are set**: Say which rules are set and which are still open; this prints in the data card. Name people by role, never by name. | **Partly, some of it in place**: Say which rules are set so far, naming people by role, never by name, and which are still missing. This prints in the data card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say where the data is stored now, who can use it and your plan; this prints in the data card. Name people by role, never by name. | **Not yet set**: Say who holds the data now, by role, never by name, and when you will set the rules. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No data governance applies**: Say why the project holds no data to govern; this prints in the data card and mitigation plan. | **No governance of the data applies**: Explain why your project holds no data that needs rules on use, sharing or keeping. |

### Q-PP-22

Never longer: 130 words, 5.1.0 144 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you checked whether your data has enough examples of rare cases and conditions? | same as 5.2.1 | (unchanged) |
| Good practice | The team listed the rare cases and conditions the system will meet in use and checked how many of each are in the data. It wrote down which are too few to learn from and how it handled them, for example by collecting more, grouping them or stating them as a limit. | — | Your team lists the rare cases and conditions your system will meet in use and checks how many of each are in the data. It writes down which are too few to learn from and how it handled them, for example by collecting more, grouping them or stating them as a limit. |
| Why asked | Rare cases, such as a severe illness or an unusual pest, often have the most at stake, and a model that has seen too few of them handles them badly. | — | (unchanged) |
| Evidence examples | a count of rare cases in the data; the summary file from a data profiling notebook; a note on the cases stated as limits | — | (unchanged) |
| Reason prompt | Name the rare cases you checked and how many of each the data holds. This text is printed in the data card's field on dataset composition and in the model card under "Known limitations and under-represented populations". Say what you did about those too few to learn from. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, we counted them**: Name the rare cases, how many of each the data holds, what you did about those too few and where it is recorded; this prints in the data card and model card. | **Yes, we counted the rare cases**: Name the rare cases you checked, how many of each the data holds and what you did about those too few to learn from. This prints in the data card and the model card. |
| Partly: label, prompt | (shared word) | **Partly, some rare cases**: Name the rare cases counted so far and those still to count; this prints in the data card and model card. | **Partly, some of it in place**: Name the rare cases checked so far and how many of each the data holds, and those still to check. This prints in the data card and the model card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Name the rare cases you expect the system to meet and when you will count them; this prints in the data card and model card. | **Not yet counted**: Name the rare cases you expect your system to meet, and when you will count them. This prints in the data card and the model card. |
| Not applicable: label, prompt | (shared word) | **No rare-case check applies**: Say why no rare-case check applies to this project; this prints in the data card, model card and mitigation plan. | **No check of rare cases applies**: Explain why your system will meet no rare case that matters. |

### Q-PP-23

Never longer: 113 words, 5.1.0 124 (not longer). Practice same as: 5.0.0, 5.1.0, 5.2.0.

| Field | 5.1.0 | 5.2.0 (you approved) | 5.2.1 draft |
|---|---|---|---|
| Stem | Have you engaged domain experts in reviewing data quality and relevance? | Have domain experts reviewed your data's quality and relevance? | Have domain experts reviewed the quality and relevance of your data? |
| Good practice | People who know the field the data comes from, such as clinicians, agronomists or teachers, reviewed a sample of the data and its labels. They looked for errors and for meaning lost in recording, and the team wrote down what they found and what it changed. | — | People who know the field the data comes from, such as clinicians, agronomists or teachers, have reviewed a sample of the data and its labels. They looked for errors and for meaning lost in recording, and your team wrote down what they found and what it changed. |
| Why asked | Domain experts notice errors that checks by code miss, such as a diagnosis code used differently at one clinic, and their review is often the cheapest way to find them. | — | (unchanged) |
| Evidence examples | notes from the expert review; a list of corrections made after the review; terms of reference for the reviewers | — | (unchanged) |
| Reason prompt | Say who reviewed the data, by role, what they looked at and what they found. This text is printed in the data card's field on how labels were assigned and by whom. Then say what you changed. | — | (replaced by the four prompts below) |
| Done: label, prompt | (shared word) | **Yes, experts reviewed it**: Say who reviewed the data, by role, what they looked at and found, what changed and where it is recorded; this prints in the data card. | **Yes, we had experts review it**: Say who reviewed the data, by role, what they looked at, what they found and what you changed. This prints in the data card. |
| Partly: label, prompt | (shared word) | **Partly, some of the data**: Say who reviewed which part, by role, and what is still to review; this prints in the data card. | **Partly, some of it in place**: Say who has reviewed which part of the data so far, by role, and what is still to review. This prints in the data card. |
| Not yet: label, prompt | (shared word) | **No, not yet**: Say which experts you plan to involve, by role, and when; this prints in the data card. | **Not yet reviewed**: Say which experts, by role, you will ask to review the data, and when. This prints in the data card. |
| Not applicable: label, prompt | (shared word) | **No domain expertise applies**: Say why no domain expertise applies to this data; this prints in the data card and mitigation plan. | **No expert review applies**: Explain why your data needs no review by people who know the field it comes from. |

## The question-set table

Rendered by `npx tsx scripts/content/render-tables.ts question-set docs/content/question-set-5.2.1/proposal.json <out> --version 5.2.1`: 24 questions in v0.5.0, 22 proposed (keep 0, reword 21, merge 2, cut 0, replace 1); each kept or reworded question's "Practice same as" is 5.0.0, 5.1.0, 5.2.0. Batch hash of `question-set:pre-processing` for this draft: `6cd5d165108404db969d1abc5f6159e54c99a9e0c7d8e1b71061a2892228bd7c` (it changes when a stem or a "Practice same as" value changes).
