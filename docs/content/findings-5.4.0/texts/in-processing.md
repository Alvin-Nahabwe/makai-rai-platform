# The in-processing texts of content 5.4.0

22 questions, in the order S-12 shows them.

## Q-IP-01

**Question:** Have you written down why you chose this type of model for your problem and your data?

| Text | Wording |
|---|---|
| Expected practice | Your team writes down the model types it considered and why the chosen one fits the problem, the data, and the people who must understand or maintain it. It also notes what it gave up by choosing it. |
| Why this is asked | A model chosen by habit may be harder to explain and keep running than the problem needs, and without a written choice, what was weighed can be lost. |
| Answer label, done | Yes, we wrote down the choice |
| Answer label, partly | Partly, more of it to write down |
| Answer label, not_yet | Not yet written down |
| Answer label, not_applicable | No choice of model type applies |
| Answer prompt, done | Name the model type, the alternatives you considered, why you chose it and what you gave up, in a few factual lines. This prints in the model card. |
| Answer prompt, partly | Name the model type and the alternatives considered so far, and what is still to write down. This prints in the model card. |
| Answer prompt, not_yet | Name the model type you use or expect to use, and when you will write down the choice. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your project has no type of model to choose. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | record |
| Risk area it belongs to | IP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written account of the model choice: alternatives, reasons and what was given up. |
| No control covers it | yes |
| Source (not on a page) | Area IP-03. Rudin (2019), Stop Explaining Black Box Machine Learning Models for High Stakes Decisions, arXiv:1811.10154, section 4; Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, section 4.1, Model type. |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the model choice note |
| Evidence example 2 | the methods section of the protocol |
| Evidence example 3 | a comparison table of candidate models |

## Q-IP-02

**Question:** Have you checked that your training, validation and test sets do not leak into each other and come from the same population?

| Text | Wording |
|---|---|
| Expected practice | Your team splits its data into training, validation and test sets so that no person, household or site appears in more than one where that would leak information. It checks that the sets come from the same population, and writes down how the test set differs from the setting of use. |
| Why this is asked | When test data overlaps with training data, or comes from a different population, reported performance can mislead, often unseen until your model is in use. |
| Answer label, done | Yes, we checked the splits |
| Answer label, partly | Partly, more to check or write down |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of the data splits applies |
| Answer prompt, done | Say how you split the data, how you checked for overlap and for one population, any problem you found, and how the test data differs from the place of use. This prints in the model card. |
| Answer prompt, partly | Say how you split the data, what you have checked so far, any problem you found, and what is still to check or write down. This prints in the model card. |
| Answer prompt, not_yet | Say how you split the data, or plan to, and when you will check the splits. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model needs no separate training, validation and test sets. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-02 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete, written-up check of the data splits and how test data differs from use. |
| No control covers it | yes |
| Source (not on a page) | Area IP-02. Kapoor and Narayanan, Leakage and the Reproducibility Crisis in ML-based Science, arXiv:2207.07048, section 2.4, L1.4, L3.2 and L3.3; scikit-learn user guide, Cross-validation, on grouped data; NIST, AI Risk Management Framework 1.0, Core, MEASURE 2.3. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the data sets overlap or come from different populations. |
| Open item, a check found a problem | A check found an overlap or a difference between data sets that concerns the team. |
| Part result (choice), on the form | What did the check of the data sets show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of the data sets showed |
| Part result (choice), choice `none` | No overlap or difference that concerns us |
| Part result (choice), choice `none`, a document prints | In the checks it made, the team saw no overlap or difference between the sets that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | An overlap or difference that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found an overlap or difference between the sets and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | An overlap or difference that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found an overlap or difference between the sets that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the sets overlap or come from the same population. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the records did not show which person, household or site they came from. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What overlap or difference between the sets would have concerned you? |
| Part threshold (text), hint | Say what you would have acted on, such as the same person in two sets. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare across the sets? |
| Part groups (text), hint | Give each group one row for each set, such as "Women, test set". Count its cases in that set; the figure is its share of the set. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups compared across the sets |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the data split code or its description |
| Evidence example 2 | a summary of the split check, with no list of people, small counts grouped or left out |
| Evidence example 3 | the evaluation section of the protocol |

## Q-IP-03

**Question:** Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1?

| Text | Wording |
|---|---|
| Expected practice | On held-out test data, your team reports the confusion matrix and the measures that matter for its use, such as precision, recall, specificity and F1. It writes down which kind of error costs the people affected more, and so which measure it watches most. |
| Why this is asked | Accuracy alone can hide a model that misses most of the cases that matter, and which error is worse, a missed case or a false alarm, depends on the use. |
| Answer label, done | Yes, we measured the errors |
| Answer label, partly | Partly, more to measure or write down |
| Answer label, not_yet | Not yet measured |
| Answer label, not_applicable | No measure of errors applies |
| Answer prompt, done | Say why you chose the measures you report and which error costs most. Attach the results file, which the model card lists. |
| Answer prompt, partly | Say what is still to measure or decide, such as which error costs most. Attach the results file, which the model card lists. |
| Answer prompt, not_yet | Name the measures you will report, the error you expect to cost most, and when you will measure them. |
| Answer prompt, not_applicable | Explain why your model makes no predictions whose errors can be measured. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete account of the model's errors and which kind costs people most. |
| No control covers it | yes |
| Source (not on a page) | Area IP-04. Suresh and Guttag (2021), A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle, arXiv:1901.10002, section 3.6; Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, sections 4.4.1 and 4.4.2; scikit-learn user guide, Metrics and scoring, with section 3.4.6 on regression. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how often the model makes each kind of error. |
| Open item, a check found a problem | A check found a level of error that concerns the team. |
| Part result (choice), on the form | What did the measures of error show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the measures of error showed |
| Part result (choice), choice `none` | No level of error that concerns us |
| Part result (choice), choice `none`, a document prints | For the kinds of error it measured, the team saw no level that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | A level of error that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found a level of error that concerns it, for at least one kind of error. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one kind of error, the team had too little information to say how often the model makes it. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the test data held too few cases of the outcome to count the missed ones. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What level of the most costly error would have concerned you? |
| Part threshold (text), hint | Give the level you would not have accepted and its measure. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | For which groups of cases did you measure errors? |
| Part groups (text), hint | Give each measure its own row, such as "All cases, recall" or "One class, recall". For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups of cases measured |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the evaluation report with the confusion matrix, small counts grouped or left out |
| Evidence example 2 | the summary file from the evaluation notebook |
| Evidence example 3 | a link to the metrics in the repository |

## Q-IP-04

**Question:** Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?

| Text | Wording |
|---|---|
| Expected practice | Your team reports the model's main performance measures for each group that matters where it will be used, such as sex, age group, district, language, or rural and urban, and any the data under-represents. Each result gives the number of cases ("fewer than 10" for a smaller group) and, if possible, its uncertainty. Groups too small to estimate reliably, or not identified in the data, are named. |
| Why this is asked | A model can look good on average and still work badly for one group, and the people in that group carry the cost of its errors. |
| Answer label, done | Yes, we measured results by group |
| Answer label, partly | Partly, results by group not complete |
| Answer label, not_yet | Not yet measured by group |
| Answer label, not_applicable | No measure by group applies |
| Answer prompt, done | Say why the groups you compared matter where the model will be used. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Answer prompt, partly | Say why the groups you compared matter where the model will be used, and what is still to measure. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Answer prompt, not_yet | Name the groups you will measure and when, and any group your data does not identify. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Answer prompt, not_applicable | Explain why your model's data and outputs involve no groups of people. If there are groups that your data does not identify, choose "Not yet measured by group". |
| Practice same as | none |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete performance results for each group that matters. |
| Source (not on a page) | Area IP-01. Asiedu et al. (2024), The Case for Globalizing Fairness, arXiv:2403.03357, Table 1; Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, sections 4.3.1 (choose groups from the intended use) and 4.7 (report results by group). |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how well the model works for each group. |
| Open item, a check found a problem | A check found that the model works less well for some group. |
| Part result (choice), on the form | What did the comparison by group show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the comparison by group showed |
| Part result (choice), choice `none` | No difference that concerns us |
| Part result (choice), choice `none`, a document prints | Among the groups it compared, the team saw no difference that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | A difference that concerns us, for at least one group |
| Part result (choice), choice `concern`, a document prints | The team found a difference that concerns it, for at least one group. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the model works less well for some group. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, there were too few cases from one district, or the data did not record age. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What size of difference between groups would have concerned you? |
| Part threshold (text), hint | Give the smallest difference you would have acted on and its measure. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare? |
| Part groups (text), hint | The figure is the model's main result for that group; write the measure with it. For a group you could not measure, or that your data does not identify, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), after the hint | The project form says that the system is for: the text under "Who the system is for" in the project form |
| Part groups (text), where it is read | Groups compared |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Controls for a problem found | C-15 Bias Mitigation Techniques |
| Evidence example 1 | the summary file from the disaggregated performance notebook (C-14) |
| Evidence example 2 | a summary of the evaluation by group, with confidence intervals where you have them, small counts grouped or left out |

## Q-IP-06

**Question:** Which fairness measures have you computed?

| Text | Wording |
|---|---|
| Expected practice | Your team chooses the fairness measures that fit how your model's errors affect people, computes them for the groups it compares, and writes down why it chose them. For a model that classifies or makes predictions about people, consider error rates and also precision or calibration. Your team explains each unticked measure as not fitting, and names any fitting measure the list leaves out. |
| Why this is asked | Fairness measures answer different questions, and some conflict when the outcome is more common in one group and the model makes errors. A result means something only if your team says why its measures fit. |
| Answer label, done | Every measure that fits our use |
| Answer label, partly | Some of the measures that fit |
| Answer label, not_yet | No measures computed yet |
| Answer label, not_applicable | No fairness measure applies |
| Answer prompt, done | Tick what you computed and say why each fits. Say why any other does not fit; your ticks and this text print in the model card. |
| Answer prompt, partly | Tick what you have computed so far. Name the measures still to compute; your ticks and this text print in the model card. |
| Answer prompt, not_yet | Write that no fairness measure is computed yet, then name the measures you expect to fit your use and when you will compute them. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model's data, results and errors involve no groups of people. If there are groups that your data does not identify, choose "No measures computed yet". |
| Practice same as | none |
| Option 1 | Share predicted positive, compared by group (statistical parity) (before: Statistical Parity) |
| Option 2 | Share predicted positive among people alike on stated factors, compared by group (conditional statistical parity) (before: Conditional Statistical Parity) |
| Option 3 | Precision, compared by group (predictive parity) (before: Predictive Parity) |
| Option 4 | False positive rate, compared by group (false positive error rate balance) (before: False Positive Error Rate Balance) |
| Option 5 | False negative rate, compared by group (false negative error rate balance) (before: False Negative Error Rate Balance) |
| Option 6 | Accuracy, compared by group (overall accuracy equality) (before: Overall Accuracy Equality) |
| Option 7 | Ratio of false negatives to false positives, compared by group (treatment equality) (before: Treatment Equality) |
| Option 8 | How often positive predictions and negative predictions are each right, compared by group (conditional use accuracy equality) (before: Conditional Use Accuracy Equality) |
| Option 9 | What the same predicted probability or risk number means, compared by group (test fairness, or calibration by group) (before: Test Fairness / Well-Calibration) |
| Option 10 | Quality of transcribed, translated or generated output, compared by group, such as word error rate |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete, explained set of computed fairness measures that fit the model's use. |
| Source (not on a page) | Area IP-01. Verma and Rubin (2018), Fairness Definitions Explained, DOI 10.1145/3194770.3194776, Table 1, which lists such measures by name; Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, section 4.4.2, on word error rate and BLEU compared across groups. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how the fairness measures that fit this use compare between groups. |
| Open item, a check found a problem | A check found a difference between groups on a fairness measure that concerns the team. |
| Part result (choice), on the form | What did the fairness measures show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the fairness measures showed |
| Part result (choice), choice `none` | No difference that concerns us |
| Part result (choice), choice `none`, a document prints | On the measures it computed and among the groups it compared, the team saw no difference that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | A difference that concerns us, on at least one measure |
| Part result (choice), choice `concern`, a document prints | On at least one measure, the team found a difference between groups that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one group or fairness measure, the team had too little information to say whether results differ. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, one group had too few cases with the outcome to compare its false negative rate. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What size of difference on these measures would have concerned you? |
| Part threshold (text), hint | Give the smallest difference you would have acted on for each measure. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare on these measures? |
| Part groups (text), hint | Give each group one row for each measure, such as "Women, false negative rate". Count the cases the figure is worked out from. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups compared |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Controls for a problem found | C-15 Bias Mitigation Techniques |
| Evidence example 1 | the summary file from the subgroup fairness notebook (C-13) |
| Evidence example 2 | a summary of the fairness measures by group, small counts grouped or left out |
| Evidence example 3 | the decision note on which measures fit |

## Q-IP-07

**Question:** Have you used feature importance, SHAP, LIME or a similar method to explain your model's decisions?

| Text | Wording |
|---|---|
| Expected practice | Your team uses at least one explanation method that fits its model, such as feature importance, SHAP or LIME. It checks with people who know the field whether the main drivers of predictions make sense, and writes down what it found, including any driver that should not matter. |
| Why this is asked | Explanations suggest what a model relies on, though they can mislead. A driver that makes no sense to a domain expert can be a sign of a data problem. |
| Answer label, done | Yes, we used an explanation method |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet applied |
| Answer label, not_applicable | No explanation method applies |
| Answer prompt, done | State the method, main and suspect drivers, whether a domain expert, by role, reviewed them, what they concluded and where this is kept. |
| Answer prompt, partly | Name the method used so far and the drivers it showed, and what is still to do, such as the expert review. |
| Answer prompt, not_yet | Name the method you plan to use and when, and who will review the drivers, by role. |
| Answer prompt, not_applicable | Explain why no explanation method is needed, for example because your model is a short list of rules people wrote. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written account of what drives predictions, reviewed by people who know the field. |
| Source (not on a page) | Area IP-03. Lundberg and Lee (2017), A Unified Approach to Interpreting Model Predictions, arXiv:1705.07874, sections 4.1 and 4.2; scikit-learn user guide, Permutation feature importance, sections 5.2.2 and 5.2.3; Ribeiro et al. (2016), 'Why Should I Trust You?', arXiv:1602.04938, section 6.4. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the main drivers of the model's predictions make sense. |
| Open item, a check found a problem | A check found a driver of the model's predictions that concerns the team. |
| Part result (choice), on the form | What did the explanations show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the explanations showed |
| Part result (choice), choice `none` | No driver that concerns us |
| Part result (choice), choice `none`, a document prints | Among the drivers its method named, the team saw none that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | At least one driver that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found at least one driver of the model's predictions that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the drivers of the model's predictions make sense. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, two methods named different drivers, or no domain expert had reviewed them. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | the summary file from the explainability analysis notebook (C-18) |
| Evidence example 2 | an explanation report with its plots |
| Evidence example 3 | notes from the expert review of the drivers, with people's names taken out |

## Q-IP-08

**Question:** Have you tested your model on data that differs from its training data, such as noisy, incomplete or unusual inputs?

| Text | Wording |
|---|---|
| Expected practice | Your team tests the model on inputs that differ from its training data in the ways expected in use, for example added noise, missing or wrong values, rare cases, lower image or sound quality, and other dialects, devices or sites. It uses methods such as perturbation tests, held-out sites or the Adversarial Robustness Toolbox, and writes down how much performance changed and what it did. |
| Why this is asked | Field data is often noisier than the data a model is built on, and a model never tested on worse inputs can lose much of its accuracy in use without warning. |
| Answer label, done | Yes, we tested other inputs |
| Answer label, partly | Partly, more to test or write down |
| Answer label, not_yet | Not yet tested |
| Answer label, not_applicable | No test on other inputs applies |
| Answer prompt, done | Say what you changed because of the test results, or what you state as a limit. This prints in the model card. |
| Answer prompt, partly | Say which changes to the inputs are still to test, and what is still to decide. This prints in the model card. |
| Answer prompt, not_yet | Name the changes to the inputs you expect in use, and when you will test them. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model needs no testing on data that differs from its training data. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-05 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete account of tests on changed inputs expected in use and what was done. |
| No control covers it | yes |
| Source (not on a page) | Area IP-05. Koh et al. (2021), WILDS, arXiv:2012.07421, sections 1 and 5; Hendrycks and Dietterich (2019), Benchmarking Neural Network Robustness to Common Corruptions and Perturbations, arXiv:1903.12261, section 3; Adversarial Robustness Toolbox documentation, front page. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how well the model works on inputs unlike its training data. |
| Open item, a check found a problem | A test found that results drop on some kind of input unlike the training data. |
| Part result (choice), on the form | What did the tests on other inputs show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the tests on other inputs showed |
| Part result (choice), choice `none` | No drop in results that concerns us |
| Part result (choice), choice `none`, a document prints | On the inputs it tested, the team saw no drop in results that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A drop that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found a drop in results for at least one kind of input and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | A drop that concerns us, for at least one kind of input |
| Part result (choice), choice `concern`, a document prints | The team found a drop in results that concerns it, for at least one kind of input. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether results drop on inputs that differ from the training data. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, there were too few recordings from the new clinic, or only made-up noise was tested. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | How large a drop in results would have concerned you? |
| Part threshold (text), hint | Give the smallest drop you would have acted on and its measure. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which kinds of input did you compare? |
| Part groups (text), hint | Give the usual test data one row, and each kind of input one row, such as noisy recordings. Write the measure with the figure. For a kind you could not measure, add a row with no figure. Rows on people: Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Kinds of input compared |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the summary file from the perturbation part of the explainability analysis notebook (C-18) |
| Evidence example 2 | a report of the tests on changed inputs |
| Evidence example 3 | a summary of the results for a held-out site or device, small counts grouped or left out |

## Q-IP-16

**Question:** Have you compared your model with a simple baseline, such as always predicting the most common class?

| Text | Wording |
|---|---|
| Expected practice | Your team compares its model, on the same test data, with one or more simple baselines, such as always predicting the most common class, the current rule or a logistic regression, and writes down whether the gain justifies the extra complexity. |
| Why this is asked | A complex model that barely beats a simple rule may be harder to explain for little gain, and a baseline shows how much the model adds. |
| Answer label, done | Yes, we compared it with a baseline |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet compared |
| Answer label, not_applicable | No comparison with a baseline applies |
| Answer prompt, done | Name the baseline, both results, what you decided and where the comparison is kept. |
| Answer prompt, partly | Give the baselines compared so far, the results, and what is still to do. |
| Answer prompt, not_yet | Name the baseline you will use, and when you will run the comparison. |
| Answer prompt, not_applicable | Explain why your team trains no model to compare with a baseline. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written comparison with a simple baseline, including whether any gain justifies the complexity. |
| No control covers it | yes |
| Source (not on a page) | Area IP-03. scikit-learn user guide, section 3.4.8 (Dummy estimators); Kapoor et al. (2024), REFORMS, arXiv:2308.07832, Table 2, item 5f; Christodoulou et al. (2019), J Clin Epidemiol 110:12-22, https://doi.org/10.1016/j.jclinepi.2019.02.004 (abstract, according to PubMed). |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether any gain over a simple baseline justifies the model's complexity. |
| Open item, a check found a problem | Against a simple baseline the model showed no gain, too little, or a worse result. |
| Part result (choice), on the form | What did the comparison with the baseline show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the comparison with the baseline showed |
| Part result (choice), choice `none` | A gain that justifies the extra complexity |
| Part result (choice), choice `none`, a document prints | The team found a gain over the baseline that, in its view, justifies the extra complexity. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | No gain, a worse result, or too small a gain |
| Part result (choice), choice `concern`, a document prints | The team found no gain over the baseline, a worse result, or too small a gain to justify the extra complexity. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether any gain over the baseline justifies the extra complexity. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the test set was too small to tell a real gain from chance. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | the evaluation report with the baseline results, small counts grouped or left out |
| Evidence example 2 | a table of the model's and the baseline's results on the same test data, small counts grouped or left out |

## Q-IP-17

**Question:** Have you checked whether your model relies on shortcuts in the data that will not hold in use?

| Text | Wording |
|---|---|
| Expected practice | Your team looks for features that only happen to go with the outcome in its data, such as the source site, a watermark or the time of recording. It checks whether the model relies on them, using explanations, tests on data from other sources or removing the suspect feature, and writes down what it found. |
| Why this is asked | A model can do well in testing through a shortcut that will not hold in use, and good test results do not reveal it. |
| Answer label, done | Yes, we checked for shortcuts |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check for shortcuts applies |
| Answer prompt, done | Name the suspect features, how you checked them, which ones the model relied on, what you changed, and where this is kept. |
| Answer prompt, partly | Name the features checked so far, how you checked them, which ones the model relied on, and what is still to do. |
| Answer prompt, not_yet | Name the features you suspect, and when you will check them. |
| Answer prompt, not_applicable | Explain why your model does not learn from data, for example because it is a fixed set of rules. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written account of whether the model relies on shortcuts in the data. |
| Source (not on a page) | Area IP-03. Zech et al. (2018), PLoS Medicine, https://doi.org/10.1371/journal.pmed.1002683, Results and Discussion; DeGrave et al. (2021), Nature Machine Intelligence, https://doi.org/10.1038/s42256-021-00338-7 (abstract); Adebayo et al. (2022), arXiv:2212.04629, abstract; Kapoor et al. (2024), REFORMS, arXiv:2308.07832, Table 2, item 6c. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the model relies on shortcuts that will fail in use. |
| Open item, a check found a problem | A check found that the model relies on a shortcut in the data. |
| Part result (choice), on the form | What did the check for shortcuts show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check for shortcuts showed |
| Part result (choice), choice `none` | We saw no shortcut that concerns us |
| Part result (choice), choice `none`, a document prints | For the features it checked, the team saw no reliance on a shortcut that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A shortcut that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found that the model relied on at least one shortcut and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | The model relies on a shortcut that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found that the model relies on at least one shortcut that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the model relies on shortcuts in the data. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, all the data came from one site, so the model could not be tested elsewhere. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | an explanation report showing the main drivers |
| Evidence example 2 | results on data from another site, small counts grouped or left out |
| Evidence example 3 | a note on the features removed and why |

## Q-IP-18

**Question:** Have you checked whether your model's confidence matches how often it is right?

| Text | Wording |
|---|---|
| Expected practice | Your team checks whether the model's stated confidence matches how often it is right, for example with a calibration plot on test data, and corrects it if needed. It writes down how users should treat low-confidence outputs. |
| Why this is asked | Users act on a model's stated confidence, so a model that is confident and wrong is more dangerous than one that says it is unsure. |
| Answer label, done | Yes, we checked its confidence |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of confidence applies |
| Answer prompt, done | Say how you checked calibration, any mismatch you found, how you handle low-confidence outputs and where this is kept. |
| Answer prompt, partly | Say which calibration checks you ran, any mismatch found and what is missing, such as rules for low-confidence outputs. |
| Answer prompt, not_yet | Say how and when you will check calibration, and how you handle low-confidence outputs until then. |
| Answer prompt, not_applicable | Explain why your model gives no confidence or probability that users act on. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete check of whether the model's confidence is right, with rules for low-confidence outputs. |
| No control covers it | yes |
| Source (not on a page) | Area IP-04. scikit-learn 1.10.0 user guide, Probability calibration, sections 1.16.1 and 1.16.2; Guo et al. (2017), On Calibration of Modern Neural Networks, arXiv:1706.04599, abstract, and introduction, on passing control to a doctor when the confidence of a diagnosis is low. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the model's confidence matches how often it is right. |
| Open item, a check found a problem | A check found a mismatch between the model's confidence and how often it is right. |
| Part result (choice), on the form | What did the check of the model's confidence show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of confidence showed |
| Part result (choice), choice `none` | No mismatch that concerns us |
| Part result (choice), choice `none`, a document prints | On its test data, the team saw no mismatch that concerns it between the model's confidence and how often it is right. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A mismatch that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found a mismatch between the model's confidence and how often it is right, and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | A mismatch that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found a mismatch that concerns it between the model's confidence and how often it is right. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the model's confidence matches how often it is right. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, there were too few test cases where the model was very sure or very unsure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | a calibration plot or table |
| Evidence example 2 | the calibration curves for each group from the subgroup fairness notebook (C-13) |
| Evidence example 3 | the rule for handling outputs with low confidence |

## Q-IP-09

**Question:** Have you chosen the simplest model that performs well enough?

| Text | Wording |
|---|---|
| Expected practice | Your team sets what acceptable performance means for this use, then chooses the simplest model that reaches it. It weighs how far the people affected, and those who act on the outputs, need to follow each decision, and writes down the choice and what it traded. |
| Why this is asked | Simpler models are usually easier to explain, check and maintain, which matters most where people must understand decisions about them, so a small accuracy gain may not be worth it. |
| Answer label, done | Yes, we chose the simplest that works |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet chosen |
| Answer label, not_applicable | No search for a simpler model applies |
| Answer prompt, done | Give the performance you set as acceptable, the simpler models you tried, why you chose yours and where this is recorded. |
| Answer prompt, partly | Give any acceptable performance you have set, the simpler models tried so far and what is still to do. |
| Answer prompt, not_yet | Say what performance would be acceptable for this use, and when you will compare simpler models. |
| Answer prompt, not_applicable | Explain why your project has no choice between simpler and more complex models. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | IP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written account of acceptable performance, simpler models compared and the choice made. |
| No control covers it | yes |
| Open item, open | No complete written account of acceptable performance, simpler models compared and the choice made. |
| Evidence example 1 | the model choice note, stating the acceptable performance |
| Evidence example 2 | a comparison table of simpler and more complex models |

## Q-IP-10

**Question:** Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions?

| Text | Wording |
|---|---|
| Expected practice | Your team records what is needed to re-run training and get the same model, and keeps it with the model: the code and data versions, the preprocessing steps, the settings including hyperparameters and random seeds, and the software versions. |
| Why this is asked | Small changes in settings or software can change how a model behaves, so without these records anyone, your team included, may struggle to repeat or check a result later. |
| Answer label, done | Yes, we recorded how to retrain it |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet recorded |
| Answer label, not_applicable | No record for retraining applies |
| Answer prompt, done | Say where the training records are kept and what they include. Say whether someone has re-run training from them. |
| Answer prompt, partly | Say what the training records include so far, where they are kept and what is still missing. |
| Answer prompt, not_yet | Say what you will record, where you will keep it, and when. |
| Answer prompt, not_applicable | Explain why no one will need to train your model again. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Kind (not on a page) | record |
| Risk area it belongs to | IP-06 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete record, kept with the model, of what is needed to repeat its training. |
| Source (not on a page) | Area IP-06. Kapoor et al. (2024), REFORMS, arXiv:2308.07832, Table 2, items 2a, 2b, 2c, 4c and 5e; PyTorch 2.16 documentation, Reproducibility; scikit-learn user guide, Common pitfalls, section 12.3.3.1. |
| Evidence example 1 | a link to the configuration files in the repository |
| Evidence example 2 | an experiment-tracking record, for example from MLflow |
| Evidence example 3 | the environment file listing package versions |

## Q-IP-11

**Question:** Have you checked that no records are lost or changed as you move and process your data?

| Text | Wording |
|---|---|
| Expected practice | Your team has checks at each step of its data pipeline that catch lost, duplicated or changed records, for example row counts, value ranges, units, date formats and the character encoding of local languages. It writes down what the checks found. |
| Why this is asked | Errors made while data is moved or transformed can go unnoticed and harm your model. Checks at each step help catch them early, when fixing is easier. |
| Answer label, done | Yes, we checked each step |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of the data pipeline applies |
| Answer prompt, done | Name each check, its step, any errors it found, how you fixed them and where this is kept. |
| Answer prompt, partly | Name the checks running so far, their steps, any errors found, and what is still to check or record. |
| Answer prompt, not_yet | Name the steps where you will add checks, and when. |
| Answer prompt, not_applicable | Explain why your data is never moved or changed before training. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-07 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written account of checks for lost, duplicated or changed records at each step. |
| No control covers it | yes |
| Source (not on a page) | Area IP-07. Google Machine Learning Crash Course, Production ML systems: Monitoring pipelines, range and allowed-value rules; W3C Internationalization, Character encodings for beginners; Kapoor et al. (2024), REFORMS, arXiv:2308.07832, Table 2, item 4b. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether records are lost, duplicated or changed while data is processed. |
| Open item, a check found a problem | A check found records that were lost, duplicated or changed during processing. |
| Part result (choice), on the form | What did the checks of the data steps show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the checks of the data steps showed |
| Part result (choice), choice `none` | No lost, duplicated or changed records that concern us |
| Part result (choice), choice `none`, a document prints | At the steps it checked, the team saw no lost, duplicated or changed records that concern it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Lost, duplicated or changed records that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found lost, duplicated or changed records and says it has dealt with those it found. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Lost, duplicated or changed records that concern us |
| Part result (choice), choice `concern`, a document prints | The team found lost, duplicated or changed records that concern it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether records were lost, duplicated or changed. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, nobody had counted the records before the first step. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | the validation rules or test code |
| Evidence example 2 | a pipeline log showing the checks, with no personal data in it |
| Evidence example 3 | a note on the errors found and fixed |

## Q-IP-12

**Question:** Have you written or updated a model card for your model?

| Text | Wording |
|---|---|
| Expected practice | Your team has a model card for the current version of the model and updates it when the model changes. It covers the intended use, the data, performance overall and by group, the limits and the conditions for use. A model card issued by this platform counts. |
| Why this is asked | A model card tells those who deploy or rely on a model what it can and cannot do, and without one its limits can be lost when the team moves on. |
| Answer label, done | Yes, we keep a model card |
| Answer label, partly | Partly, not complete or not current |
| Answer label, not_yet | Not yet written |
| Answer label, not_applicable | No model card applies |
| Answer prompt, done | Say which model version the card describes and where it is kept. Attach or link it: the card issued here lists the file or link, not this text. |
| Answer prompt, partly | Say which parts of the card are written, which are missing or out of date, and where it is kept. |
| Answer prompt, not_yet | Say when you will write the card and who will keep it up to date, by role. |
| Answer prompt, not_applicable | Explain why your model needs no model card. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | record |
| Risk area it belongs to | IP-06 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete model card that matches the current model. |
| Source (not on a page) | Area IP-06. Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, sections 4.1 (version), 4.2 (use), 4.4 to 4.7 (performance, data and results by group), 4.9 (limits) and 5.2 (updates). |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the model card (C-17) |
| Evidence example 2 | an issued model card from this platform |
| Evidence example 3 | a link to the model card in the repository |

## Q-IP-13

**Question:** Which of these evaluation methods have you used?

| Text | Wording |
|---|---|
| Expected practice | Your team uses the evaluation methods its model and data need to give stable and realistic estimates, and writes down what each showed. Most projects need cross-validation or bootstrapping, error analysis by subgroup and a sensitivity analysis, and calibration and AUC-ROC where the model gives probabilities. Your team explains each unticked method as not relevant. |
| Why this is asked | One test split gives one estimate, which may be lucky. Other methods can show how stable it is and where the model is weak. |
| Answer label, done | Every method we need, each written up |
| Answer label, partly | Partly, some still to use or write up |
| Answer label, not_yet | No methods applied yet |
| Answer label, not_applicable | No evaluation method applies |
| Answer prompt, done | Tick the methods you used, give the main result of each, name any not listed and say why each unticked one does not fit. This text and your AUC-ROC tick print in the model card. |
| Answer prompt, partly | Tick the methods used so far, give each main result, name any not listed and say which unticked ones do not fit and which are to do. This text and your AUC-ROC tick print in the model card. |
| Answer prompt, not_yet | Write that none of these methods is used yet, name any other you used, and say which you plan and when. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your team does not train or evaluate a model of its own. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer done: the label of done |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer not_applicable: the label of not_applicable |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete account of the evaluation methods the model needs and what each showed. |
| No control covers it | yes |
| Source (not on a page) | Area IP-04. Raschka (2018), Model Evaluation, Model Selection, and Algorithm Selection in Machine Learning, arXiv:1811.12808, sections 1.7, 2.4 and 4.14; scikit-learn user guide, Probability calibration. No opened source ranks these methods for all projects. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how stable the model's results are and where it is weak. |
| Open item, a check found a problem | An evaluation method found a weak or unstable result. |
| Part result (choice), on the form | What did these evaluation methods show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the evaluation methods showed |
| Part result (choice), choice `none` | No weak or unstable result that concerns us |
| Part result (choice), choice `none`, a document prints | With the methods it used, the team saw no weak or unstable result that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | A weak or unstable result that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found a weak or unstable result that concerns it, with at least one method. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the model's results are weak or unstable. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the data set was too small for the results of the different splits to agree. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What result from these methods would have concerned you? |
| Part threshold (text), hint | Say how much results could vary, or how weak one could be, before you acted. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare in the error analysis? |
| Part groups (text), hint | The figure is the error rate for that group. For a group you could not measure, add a row with no figure. If you compared no groups, leave these boxes empty; a document then says "Not recorded". Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups compared in the error analysis |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the evaluation report, small counts grouped or left out |
| Evidence example 2 | the summary file from the stratified model evaluation notebook (C-16) |

## Q-IP-14

**Question:** Have you checked whether pooling data across populations hides important differences between them?

| Text | Wording |
|---|---|
| Expected practice | Your team compares results for each main subpopulation it pooled, such as regions, languages or types of facility, to see whether the pooled results hide opposite trends. It writes down whether one model serves all or separate handling is needed. |
| Why this is asked | Pooling data can hide a group the model serves badly, or even reverse a trend, so comparing helps show whether one model can serve everyone. |
| Answer label, done | Yes, we compared the subpopulations |
| Answer label, partly | Partly, more to compare or write down |
| Answer label, not_yet | Not yet compared |
| Answer label, not_applicable | No check of pooled data applies |
| Answer prompt, done | Name the populations compared, any difference found, what you decided, and where this is recorded. |
| Answer prompt, partly | Name the populations compared so far, any difference found, and what is still to do. |
| Answer prompt, not_yet | Name the populations you pooled, and when you will compare them or what stops you. |
| Answer prompt, not_applicable | Explain why your data comes from one population, with nothing pooled. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-02 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete, written check of whether pooling hides differences and whether one model serves all. |
| Source (not on a page) | Area IP-02. Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, sections 1 and 4.7 (report results by group); Suresh and Guttag (2021), A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle, arXiv:1901.10002, sections 3.4, 3.6 and 4.2. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether pooling the data hides differences between populations. |
| Open item, a check found a problem | A comparison found a difference in results between the pooled populations that concerns the team. |
| Part result (choice), on the form | What did the comparison of the pooled populations show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the comparison of populations showed |
| Part result (choice), choice `none` | No difference that concerns us |
| Part result (choice), choice `none`, a document prints | Among the populations it compared, the team saw no difference that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A difference that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found a difference for at least one of the pooled populations and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | A difference that concerns us, for at least one population |
| Part result (choice), choice `concern`, a document prints | The team found a difference that concerns it, for at least one of the pooled populations. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether pooling hides differences between the populations. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the pooled data did not record which region or type of facility each case came from. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | This document does not list the populations that were compared. |
| Evidence example 1 | a table of results by subpopulation, small counts grouped or left out |
| Evidence example 2 | a note on the decision to pool or to separate |

## Q-IP-15

**Question:** Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?

| Text | Wording |
|---|---|
| Expected practice | Your team checks whether its tuning choices, such as the decision threshold, class weights and the measure it optimises, make results worse for some groups. It compares results by group before and after tuning, and writes down the changes it made. |
| Why this is asked | Tuning for the best overall result can favour the largest group, because it counts most in the average. One threshold for everyone can also leave some groups with more missed cases than others. |
| Answer label, done | Yes, we checked tuning by group |
| Answer label, partly | Partly, checks or write-up still to do |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of tuning by group applies |
| Answer prompt, done | Name the tuning choices you compared, and what you did about any group whose results got worse. This prints in the model card. |
| Answer prompt, partly | Say which tuning choices you have checked so far and which are still to check. This prints in the model card. |
| Answer prompt, not_yet | Name the tuning choices you will check by group, and when. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model has nothing to tune, or involves no groups of people. If there are groups your data does not identify, choose "Not yet checked". |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of results by group before and after tuning, and any changes made. |
| Source (not on a page) | Area IP-01. Hardt, Price and Srebro (2016), arXiv:1610.02413, sections 4 and 7; Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, section 4.4. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether tuning the model makes results worse for some groups. |
| Open item, a check found a problem | A check found that tuning made results worse for some group. |
| Part result (choice), on the form | What did the check of tuning by group show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of tuning by group showed |
| Part result (choice), choice `none` | No group's results got worse in a way that concerns us |
| Part result (choice), choice `none`, a document prints | Among the groups it compared, the team saw none whose results got worse with tuning in a way that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Worse results for a group, which we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found that tuning made results worse for at least one group and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Results got worse for at least one group, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found that tuning made results worse, in a way that concerns it, for at least one group. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether tuning made results worse for some group. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, results by group were not saved before the settings were changed. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | How much worse would a group's results have to get to concern you? |
| Part threshold (text), hint | Give the smallest change you would have acted on and its measure. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare before and after tuning? |
| Part groups (text), hint | Give each group two rows, such as "Women, before" and "Women, after". Write the measure with the figure. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups compared before and after tuning |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Controls for a problem found | C-15 Bias Mitigation Techniques |
| Evidence example 1 | a summary of the results by group before and after tuning, small counts grouped or left out |
| Evidence example 2 | the summary files from the disaggregated performance notebook (C-14), one saved for each setting |
| Evidence example 3 | the tuning configuration with notes |

## Q-IP-19

**Question:** Have you assessed whether your model's errors harm some groups more than others?

| Text | Wording |
|---|---|
| Expected practice | Your team describes what each kind of error means for the people affected, such as a missed diagnosis or a service wrongly refused. It compares error rates across groups, and writes down whether any group bears more of the harm and, if so, what it will do about it. |
| Why this is asked | The same error rate can mean very different harm for different groups, and knowing who bears the errors shows where safeguards are needed. |
| Answer label, done | Yes, we assessed who bears the errors |
| Answer label, partly | Partly, some of this is still to do |
| Answer label, not_yet | Not yet assessed |
| Answer label, not_applicable | No assessment of harm by group applies |
| Answer prompt, done | Describe what each kind of error does to people, and what you will do for any group that bears more. Give no records about people; this prints in the model card. |
| Answer prompt, partly | Describe what the errors assessed so far do to people, and what is still to assess. Give no records about people; this prints in the model card. |
| Answer prompt, not_yet | Describe the kinds of error your model can make, and when you will compare them across groups. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model's errors cannot fall on people. |
| Practice same as | none |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of whether errors harm some groups more than others, and the response. |
| Source (not on a page) | Area IP-01. Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, section 4.4.1. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the model's errors harm some groups more than others. |
| Open item, a check found a problem | An assessment found that the model's errors may harm some group more than others. |
| Part result (choice), on the form | What did the assessment of harm show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the assessment of harm showed |
| Part result (choice), choice `none` | No group would be harmed more in a way that concerns us |
| Part result (choice), choice `none`, a document prints | Among the groups it compared, the team saw none that would be harmed more in a way that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | At least one group would be harmed more, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found that at least one group would be harmed more, in a way that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether some group would be harmed more than others. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, nobody had asked the people affected what a wrong result costs them. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What difference in harm between groups would have concerned you? |
| Part threshold (text), hint | Say which error, and how much more of it for one group, would have made you act. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | For which groups did you compare the errors? |
| Part groups (text), hint | Give each group one row for each kind of error, such as "Women, missed cases". Count the cases the rate is worked out from. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups compared |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Controls for a problem found | C-15 Bias Mitigation Techniques |
| Evidence example 1 | a summary of the error rates by group, small counts grouped or left out |
| Evidence example 2 | a written note on the consequences of each kind of error |
| Evidence example 3 | the summary file from the disaggregated performance notebook (C-14) |

## Q-IP-20

**Question:** Have you written down your model's known limits, the errors it makes and when it should not be used?

| Text | Wording |
|---|---|
| Expected practice | Your team writes down where the model is known to perform poorly or was not tested: populations, places, devices, languages and time periods. It also records the kinds of errors it makes and the situations where it must not be used. It writes for the people who will deploy or rely on the model, and keeps the text with the model. |
| Why this is asked | A model can perform worse outside the setting it was built in. Written limits tell people when a model built in one district or language has not been tested in another. |
| Answer label, done | Yes, we wrote down its limits |
| Answer label, partly | Partly, the record needs more work |
| Answer label, not_yet | Not yet written down |
| Answer label, not_applicable | No record of limits applies |
| Answer prompt, done | In two or three sentences, write where the model is weak or untested, its errors and when not to use it, then where the full text is kept. This prints in the model card. |
| Answer prompt, partly | Write the limits, errors and uses to avoid known so far in two or three sentences, and what is still to do, such as more tests. This prints in the model card. |
| Answer prompt, not_yet | Write any limit you already know, and when you will write the rest. This prints in the model card, under known limitations and out-of-scope uses. |
| Answer prompt, not_applicable | Explain why your model's limits need not be written down. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | record |
| Risk area it belongs to | IP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete record for users, kept with the model, of limits, errors and wrong uses. |
| Source (not on a page) | Area IP-03. Mitchell et al. (2019), Model Cards for Model Reporting, arXiv:1810.03993, sections 4.2, 4.3 (groups, devices, surroundings) and 4.9; NIST, AI Risk Management Framework 1.0, Core, MAP 2.2 and MEASURE 2.5. |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add it, or a link to it, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | the model card or its limitations section |
| Evidence example 2 | a test report showing the kinds of case where the model goes wrong, without details of real people |

## Q-IP-21

**Question:** Have you used version control for your code, data processing and trained models?

| Text | Wording |
|---|---|
| Expected practice | Your team keeps its code, data processing and trained models under version control, for example Git for code and DVC or MLflow for data and models. Each model in use can then be traced to the code and data that made it. |
| Why this is asked | Without versions your team may not know which code and data produced the model in use, and that link helps it find the cause when something goes wrong. |
| Answer label, done | Yes, we use version control |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet under version control |
| Answer label, not_applicable | No version control applies |
| Answer prompt, done | Say what you keep under version control, where and with which tools. Give the current model's version. |
| Answer prompt, partly | Say what is under version control so far, with which tools, and what is not yet. |
| Answer prompt, not_yet | Say when your code, data processing and models will be under version control, and with which tools. |
| Answer prompt, not_applicable | Explain why your project has no code, data or model that changes over time. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | IP-06 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete history of changes to the code, data processing and trained models. |
| Source (not on a page) | Area IP-06. MLflow documentation, Model Registry; DVC documentation, Versioning data and models; Sculley et al. (2015), Hidden Technical Debt in Machine Learning Systems, data dependencies (keep a versioned copy of a changing input). |
| An open item can wait | until data collection has started or development begins |
| Open item, not in place | No complete history of changes to the code, data processing and trained models. |
| Evidence example 1 | a link to the repository |
| Evidence example 2 | the model registry entry |
| Evidence example 3 | the data version record |

## Q-IP-22

**Question:** Have you checked whether someone could trick or manipulate your model?

| Text | Wording |
|---|---|
| Expected practice | In proportion to the risk of misuse, your team considers how someone could trick or manipulate the model, such as with altered images, reworded text or fake inputs. It tests the most likely ways, for example with the Adversarial Robustness Toolbox or by hand, and writes down the results and the safeguards it chose. |
| Why this is asked | A model whose outputs bring a benefit or a penalty invites people to game it, and small changes to an input can flip a prediction. |
| Answer label, done | Yes, we checked |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check for manipulation applies |
| Answer prompt, done | Name the kinds of manipulation you considered, how you tested them, which ones worked, your safeguards and where this is kept. |
| Answer prompt, partly | Name the kinds of manipulation tested so far, which ones worked and your safeguards, and what is still to do. |
| Answer prompt, not_yet | Name the kinds of manipulation you think most likely, and when you will test them. |
| Answer prompt, not_applicable | Explain why no one could gain, or do harm, by tricking your model. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer not_applicable: the help for not_applicable |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-05 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written results of attempts to trick the model, with the safeguards chosen. |
| Source (not on a page) | Area IP-05. NIST AI 100-2 E2025, Adversarial Machine Learning, sections 2.2.4, 2.3, 3.3, 3.4 and 4.2.5; Jin et al. (2019), Is BERT Really Robust?, arXiv:1907.11932, abstract; Adversarial Robustness Toolbox documentation, front page. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether someone could trick or manipulate the model. |
| Open item, a check found a problem | A check found a way to trick or manipulate the model. |
| Part result (choice), on the form | What did the attempts to trick the model show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the attempts to trick the model showed |
| Part result (choice), choice `none` | None of the ways we tried gave a result that concerns us |
| Part result (choice), choice `none`, a document prints | With the ways it tried, the team could not trick the model in a way that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A way to trick it that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found at least one way to trick the model and says it has dealt with those it found. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | At least one way to trick it that concerns us |
| Part result (choice), choice `concern`, a document prints | The team looked for ways to trick the model and found at least one that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether someone could trick or manipulate the model. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, only a few inputs were tried by hand, by one person. Do not write down the steps of an attack that works. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | an adversarial test report |
| Evidence example 2 | the noise results from the explainability analysis notebook (C-18), as a first check |
| Evidence example 3 | a note on the safeguards chosen |

## Q-IP-24

**Question:** Have you tested your model on data from a later time than its training data?

| Text | Wording |
|---|---|
| Expected practice | Your team tests the model on data from a later period than its training data, or keeps the most recent data aside for testing. It writes down how performance changed over time and what that means for how long the model can be used. |
| Why this is asked | Seasons, policies and behaviour change, and your model's results can slip as they do. A test on later data shows how much. |
| Answer label, done | Yes, we tested on later data |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet tested |
| Answer label, not_applicable | No test on later data applies |
| Answer prompt, done | Give the training and test periods, how results changed, what you concluded about retraining and where this is kept. |
| Answer prompt, partly | Give the periods tested so far, how the results changed and what is still to do. |
| Answer prompt, not_yet | Say which later period you will test on, and when. |
| Answer prompt, not_applicable | Explain why your model will not be used on data from after its training period. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | IP-05 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written account of tests on later data and what they mean for use. |
| No control covers it | yes |
| Source (not on a page) | Area IP-05. Nestor et al. (2019), Feature Robustness in Non-stationary Health Records, PMLR 106:381-405, abstract; Davis et al. (2017), J Am Med Inform Assoc 24(6):1052-1061, https://doi.org/10.1093/jamia/ocx030 (abstract, according to PubMed); scikit-learn 1.10.0 user guide, Cross-validation, section 3.1.2.6. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how well the model works on data from a later time. |
| Open item, a check found a problem | A test found that the model's results drop on later data. |
| Part result (choice), on the form | What did the test on later data show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". |
| Part result (choice), where it is read | What the test on later data showed |
| Part result (choice), choice `none` | No drop in results that concerns us |
| Part result (choice), choice `none`, a document prints | On later data, the team saw no drop in results that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `concern` | A drop in results that concerns us |
| Part result (choice), choice `concern`, a document prints | On later data, the team found a drop in results that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether results drop on later data. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the later data covered only a few weeks, or its outcomes were not known yet. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | results by time period, small counts grouped or left out |
| Evidence example 2 | the evaluation report with a split by time, small counts grouped or left out |

Batch `in-processing` sha256: `faf07b02efc895f721292f17677493e8f0a0e0a1ffd5cc25061ac59ad2de0d07`
