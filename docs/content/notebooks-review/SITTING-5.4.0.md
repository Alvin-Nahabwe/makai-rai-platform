# Sitting 5.4.0: the ten technical notebooks and the template of C-28

Decided on 2 January 2027, 11:46 EAT. The owner's words: "Pass all ten" and, for the template of C-28, "Pass it". What the owner was asked about: commit 98316c6255237879d82381c3b4d9955b2cadb4eb of 2027-01-02T11:24:21+03:00. The eleven files below were copied to `public/` that day, and each notebook's record holds its pass.

The reviewer is the product owner, MAK-AI, who passes C-10 as its privacy-competent reviewer (OD-03), as before.

## What changed in every notebook

- The generated cell with the linked risk areas and questions is made from content 5.4.0. The areas have their new names.
- The cell that says when to use the notebook gives each question in the words of 5.4.0, with its code after it. It no longer shows the reason code `ny_needs_skills`; it gives the reason in words.
- The line that says which question the evidence file belongs to has words beside each code. C-15 is the exception: its line names no question.

## What changed in the files that people attach

The screen still shows every group. What is different is what the notebook saves for the team to attach.

In seven notebooks a group that is too small is put together with the next smallest groups, until the joined group is large enough, and the saved tables and pictures are worked out again from those groups. What counts as large enough differs, so a group of 30 or more people can be joined too. **Joining can hide the very gap between groups that a file is there to show.**

On C-13's own example data, the gap between races in how many true cases the model finds (the equal opportunity difference) is 0.344 on the screen and 0.128 in the saved file. Three groups of 133, 447 and 113 people are one group there, because one or more of them had fewer than 10 people of some kind of result. Passing the notebooks accepts this exchange: small counts stay out of the files, and a team that attaches the file alone shows a smaller gap than it saw. The summary inside each file asks the team to say so when the screen showed more.

| Notebook | A group stands alone in the files when it has |
|---|---|
| C-03 | at least 10 people; in the table of missing values, 10 people with a missing value and 10 without |
| C-04 | 10 people with the favourable label and 10 without it; in the table of the other columns, 10 people, and each category of those columns 10 people from every protected group; in the table of the annotators, 10 items |
| C-05 | at least 10 people; in the class balance, 10 people of each class |
| C-13, C-14 and C-15 | 10 people of each of the four kinds of result: rightly flagged, wrongly flagged, missed, and rightly not flagged; in C-15 for every model it compares |
| C-16 | 10 rows in the test part and 10 in the development part |

What is left out of the files altogether:

- **C-04, C-05, C-13 and C-14:** the crossed groups, such as sex by region, when any one of them is too small.
- **C-04, C-05, C-13 and C-14:** a grouping in which joining leaves one group only.
- **C-03 and C-05:** the comparison with the reference, when joining leaves nothing to compare or, in C-05, when a group is joined with one that the reference does not name.
- **C-15:** both gaps and the picture, when joining leaves one group.
- **C-16:** the learning curve and the leakage check of the smallest group, when that group is joined with another.

The summary that each of the seven notebooks saves states its rule, and a plus sign joins the names of groups that were put together. C-03 also gives its counts of repeats, broken rules, outliers and missing values roughly.

The other notebooks:

- **C-21:** a category needs 10 values in each of the two periods, or 10 in one and none in the other; the rest are joined in the same way. Errors by group are saved for a period only when every group has at least 10 rows in it.
- **C-10:** the average of a group is shown on the screen and left out of the files when it rests on fewer than 10 values, when 1 to 9 values were removed from it or merged into it, or when merging made the group. C-10's files can still show small counts, because that is what it measures, and its last page now says so.
- **C-18:** the SHAP summary picture is no longer saved. It has a dot for every person in the test set, so it could show that someone has an extreme value. It stays on the screen, and the bar picture of the same numbers is still saved.
- The last page of the other eight notebooks says how someone could still work out a small count, and asks the team to read the files before it attaches them.

## The changes by notebook

Cells are counted from 1. The full text of every changed line: `git diff` of `notebooks/technical/` against `public/notebooks/`.

| Notebook | Areas removed | Areas added | Questions removed | Questions added | Cells changed |
|---|---|---|---|---|---|
| C-03 | none | none | Q-PP-03, Q-PP-04, Q-PP-05, Q-PP-24, Q-PP-08, Q-PP-12 | none | 2, 3, 4, 10, 18, 23, 24 |
| C-04 | none | none | Q-PP-24 | none | 2, 3, 4, 8, 10, 12, 14, 16, 19, 20 |
| C-05 | none | none | Q-PP-03, Q-PP-24, Q-PP-08 | none | 2, 3, 4, 8, 12, 14, 15, 18, 19 |
| C-10 | none | none | none | none | 2, 3, 23, 24 |
| C-13 | none | none | none | none | 2, 3, 4, 10, 12, 13, 14, 16, 17, 20, 21 |
| C-14 | none | none | none | none | 2, 3, 4, 16, 18, 19, 22, 23 |
| C-15 | none | none | Q-PO-17 | none | 2, 3, 4, 14, 16, 20, 21 |
| C-16 | none | none | none | none | 2, 3, 4, 12, 14, 18, 21, 22 |
| C-18 | none | none | none | none | 2, 3, 11, 27 |
| C-21 | none | none | none | none | 2, 3, 4, 10, 14, 15, 19, 22, 23 |

## The template of C-28

Two lines differ, the page's title and its heading. Both read "C-28: Deployment Documentation" in place of "C-28: Codebook & Deployment Documentation", which is the control's new name in content 5.4.0. The new file is in `docs/content/findings-5.4.0/templates/`.

## Hashes

| File | First 12 | SHA-256 | Bytes | Served when this sheet was made |
|---|---|---|---|---|
| C-03 | `23b36e48f584` | `23b36e48f584fac55473bcb15b5e1672016c08ad395ec531e25843cedff968d1` | 50,035 | `498fdbc26114` |
| C-04 | `cf5c232eb348` | `cf5c232eb34896087bfebfc27bf659157e5f3e934148f445b2faced7d425f309` | 39,632 | `326ca9d47e03` |
| C-05 | `8b4a3e6d1b88` | `8b4a3e6d1b88e93443aa5ca28a14db2746aac443b474b6de62e97b8d1b9f8358` | 37,388 | `7313123d626d` |
| C-10 | `577a688ac3d6` | `577a688ac3d6da130ac6f8fbad42756e9715a47a168c9911a4f777239aa89574` | 38,655 | `45765e2d601a` |
| C-13 | `eedd7f6d139b` | `eedd7f6d139b834689334734dc18de37ce4aeeb5f804588ec95b4af567888666` | 44,828 | `617087fce5af` |
| C-14 | `57e1fe44f82c` | `57e1fe44f82c4138180de3bf5680c0ea51c2a2da5c4d6ff4133071525d2f55d7` | 44,115 | `be82f2936aec` |
| C-15 | `530612438055` | `530612438055f1653d42b05dae62fd6711ee314ee1bace0357af7b4da5a662cd` | 35,426 | `a88d73a773ea` |
| C-16 | `cf924d009f11` | `cf924d009f112c9cc41ab6c0497e99ee21046987deaf5d773c0047b05d21c822` | 42,446 | `8cb29fd38b24` |
| C-18 | `7b79786be119` | `7b79786be11907825963fe41ddadc6e6228e3142b9c799fbd90c1bfa1c021c0c` | 43,272 | `0827da737a41` |
| C-21 | `2c5c6dd03831` | `2c5c6dd038312fe9b39ac13b5d779af84a95824f48573ea9e1bec1f69112d5d4` | 41,702 | `574e70f56030` |
| C-28 | `34aea3c9c5c1` | `34aea3c9c5c1366b3a17f24fc663806b8cdc3c203cacb996cd49bb8d4f472515` | 14,700 | `277ebffe57fb` |
