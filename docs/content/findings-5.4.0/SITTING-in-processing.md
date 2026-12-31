# Sitting: content 5.4.0, in-processing (draft of 29 Dec 2026, not yet decided)

This file shows every question text and risk-area text of this stage that differs between content 5.3.0 and the draft 5.4.0, with both texts. A value that is not listed here is the same in both versions. It was generated from `data/content/5.3.0` and `data/content/5.4.0`. Nothing here is approved, and 5.3.0 is still the version that runs. **Not complete since 31 December 2026:** the boxes of an answer, the kind and source of a question, its due point, its lines on the list of open questions, 58 changed hints and the new document layouts came after this comparison was made. They stand in full in `texts/`. This file is made again before a sitting.

The questions' tiers and conditions, and the areas each question belongs to, are the same as in 5.3.0. The names of the areas are not. Where a question, its options or its good practice changed so that an earlier answer may no longer fit, a line "Marked as changed" says which earlier answers the page marks. Every other question's "practice same as" list gains 5.3.0, because its good practice asks for nothing different; where its words changed, both are below. The controls are in `SITTING-controls-help-and-codes.md`.

The full texts are in `texts/`, and the stems with their "practice same as" lists in `question-set/`.

## Questions

22 questions, 22 with a change.

### Q-IP-01

Have you written down why you chose this type of model for your problem and your data?

- **Gap sentence**
  - 5.3.0: No complete written account of why this type of model fits the problem.
  - 5.4.0: No complete written account of the model choice: alternatives, reasons and what was given up.
- **Why this is asked**
  - 5.3.0: A model chosen by habit may be harder to explain and keep running than the problem needs, and a written choice shows later users what it was built to do.
  - 5.4.0: A model chosen by habit may be harder to explain and keep running than the problem needs, and without a written choice, what was weighed can be lost.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more of it to write down
- **Answer prompt, done**
  - 5.3.0: Name the model type, the alternatives you considered and why you chose it, in a few factual lines. This prints in the model card.
  - 5.4.0: Name the model type, the alternatives you considered, why you chose it and what you gave up, in a few factual lines. This prints in the model card.
- **Answer prompt, not_yet**
  - 5.3.0: Name the model type you expect to use and when you will write down the choice. This prints in the model card.
  - 5.4.0: Name the model type you use or expect to use, and when you will write down the choice. This prints in the model card.

### Q-IP-02

Have you checked that your training, validation and test sets do not leak into each other and come from the same population?

- **Question**
  - 5.3.0: Have you checked that your training, validation and test sets come from the same population?
  - 5.4.0: Have you checked that your training, validation and test sets do not leak into each other and come from the same population?
- **Gap sentence**
  - 5.3.0: No full check that the training, validation and test sets come from one population.
  - 5.4.0: No complete, written-up check of the data splits and how test data differs from use.
- **Why this is asked**
  - 5.3.0: When test data overlaps with training data, or comes from a different population, the reported performance is wrong in ways nobody sees until your model is in use.
  - 5.4.0: When test data overlaps with training data, or comes from a different population, reported performance can mislead, often unseen until your model is in use.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to check or write down
- **Answer prompt, done**
  - 5.3.0: Say how you split the data and checked the splits, facts first, then how the test data differs from where your model will be used. This prints in the model card.
  - 5.4.0: Say how you split the data, how you checked for overlap and for one population, and what you found; then how the test data differs from where your model will be used. This prints in the model card.
- **Answer prompt, partly**
  - 5.3.0: Say how you split the data, what you have checked so far and what is still to check. This prints in the model card.
  - 5.4.0: Say how you split the data, what you have checked so far and what it showed, and what is still to check or write down. This prints in the model card.
- **Answer prompt, not_yet**
  - 5.3.0: Say how you plan to split the data and when you will check the splits. This prints in the model card.
  - 5.4.0: Say how you split the data, or plan to, and when you will check the splits. This prints in the model card.
- **Evidence example 2**
  - 5.3.0: a table comparing the sets by group and source
  - 5.4.0: a table comparing the sets by group and source, small counts grouped or left out
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the question. The answer stays as given, and the page says that the question changed after it.

### Q-IP-03

Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1?

- **Gap sentence**
  - 5.3.0: No complete account of the kinds of error the model makes.
  - 5.4.0: No complete account of the model's errors and which kind costs people most.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to measure or write down
- **Answer prompt, partly**
  - 5.3.0: Name the measures reported so far and those still to measure. Give numbers, not judgements; attach the results file, which the model card lists.
  - 5.4.0: Name the measures reported so far, and what is still to measure or decide, such as which error costs most. Give numbers, not judgements; attach the results file, which the model card lists.
- **Evidence example 1**
  - 5.3.0: the evaluation report with the confusion matrix
  - 5.4.0: the evaluation report with the confusion matrix, small counts grouped or left out
- **Marked as changed**, for every earlier answer (given under 5.0.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0: Have you evaluated model performance using a confusion matrix and derived metrics (precision, recall, F1, specificity)?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-IP-04

Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?

- **Question**
  - 5.3.0: Have you measured your model's performance separately for each group that matters, such as age, gender or ethnicity?
  - 5.4.0: Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?
- **Good practice**
  - 5.3.0: Your team reports the model's main performance measures separately for each group that matters where it will be used, such as sex, age group, district, language, or rural and urban. The groups include any the data shows to be under-represented, and each result gives the number of cases. It names any group too small for a reliable estimate, and does not leave it out.
  - 5.4.0: Your team reports the model's main performance measures separately for each group that matters where it will be used, such as sex, age group, district, language, or rural and urban, and any the data under-represents. Each result gives the number of cases and, if possible, its uncertainty. It names any group too small to estimate reliably, or not identified in the data, and does not leave it out.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, results by group not complete
- **Answer prompt, done**
  - 5.3.0: Name the groups, why those, the smallest group's size and where results are; type them into the model card yourself. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13).
  - 5.4.0: Name the groups and why, any not identified, and the smallest size ("under 10" if smaller); type figures in the card. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13).
- **Answer prompt, partly**
  - 5.3.0: Name the groups measured so far, the size of the smallest and the groups still to measure. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13).
  - 5.4.0: Name the groups measured, any not measured or not identified, and the smallest size ("under 10" if smaller). Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13).
- **Answer prompt, not_yet**
  - 5.3.0: Name the groups you will measure, and when. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13).
  - 5.4.0: Name the groups you will measure and when, and any group your data does not identify. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13).
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why your model's data and outputs involve no groups of people.
  - 5.4.0: Explain why your model's data and outputs involve no groups of people. If there are groups that your data does not identify, choose "Not yet measured by group".
- **Evidence example 2**
  - 5.3.0: a per-group metrics table with group sizes
  - 5.4.0: a table of results for each group, with group sizes ("under 10" if smaller) and confidence intervals where you have them
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the question. The answer stays as given, and the page says that the question changed after it.
- **Marked as changed**, for every earlier answer: the good practice asks for something else than in every earlier version ("practice same as": none).
- **Suggested only once the check found a problem:** C-15 Bias Mitigation Techniques. Until then the page suggests C-13 Subgroup Fairness Metrics and C-14 Disaggregated Performance Analysis.

### Q-IP-06

Which fairness measures have you computed?

- **Gap sentence**
  - 5.3.0: Fairness measures that fit the model's use not all computed.
  - 5.4.0: No complete, explained set of computed fairness measures that fit the model's use.
- **Good practice**
  - 5.3.0: Your team chooses the fairness measures that fit how your model's errors affect people, computes them for the groups it compares, and writes down why it chose them. Most models that predict something about people need an error-rate measure and a calibration or precision measure. Your team explains each unticked measure as not fitting, and names any fitting measure the list leaves out.
  - 5.4.0: Your team chooses the fairness measures that fit how your model's errors affect people, computes them for the groups it compares, and writes down why it chose them. For a model that classifies or makes predictions about people, consider error rates and also precision or calibration. Your team explains each unticked measure as not fitting, and names any fitting measure the list leaves out.
- **Why this is asked**
  - 5.3.0: Fairness measures answer different questions and cannot all be met at once, so a result means something only if the measures fit the use and your team says why.
  - 5.4.0: Fairness measures answer different questions, and some conflict when the outcome is more common in one group and the model makes errors. A result means something only if your team says why its measures fit.
- **Answer prompt, done**
  - 5.3.0: Tick the measures you computed, say why they fit, and give the threshold you set for each and the groups compared. Explain each unticked measure; your ticks and this text print in the model card.
  - 5.4.0: Tick what you computed; say why each fits, the groups compared, the gap found and the largest gap you accept. Say why any other does not fit; your ticks and this text print in the model card.
- **Answer prompt, partly**
  - 5.3.0: Tick the measures computed so far, with the threshold for each and the groups compared, and name those still to compute. Your ticks and this text print in the model card.
  - 5.4.0: Tick what you have computed so far, with the groups compared, the gap found and the largest gap you accept. Name the measures still to compute; your ticks and this text print in the model card.
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why fairness between groups of people does not arise for your model.
  - 5.4.0: Explain why your model's data, results and errors involve no groups of people. If there are groups that your data does not identify, choose "No measures computed yet".
- **Evidence example 2**
  - 5.3.0: a fairness report with the measures by group
  - 5.4.0: a fairness report with the measures by group, small counts grouped or left out
- **Options.** A tick given under the old name counts as the new one when a team edits its answer. Sealed records keep the old name.

  | 5.3.0 | 5.4.0 |
  |---|---|
  | Statistical Parity | Share predicted positive, compared by group (statistical parity) |
  | Conditional Statistical Parity | Share predicted positive among people alike on stated factors, compared by group (conditional statistical parity) |
  | Predictive Parity | Precision, compared by group (predictive parity) |
  | False Positive Error Rate Balance | False positive rate, compared by group (false positive error rate balance) |
  | False Negative Error Rate Balance | False negative rate, compared by group (false negative error rate balance) |
  | Overall Accuracy Equality | Accuracy, compared by group (overall accuracy equality) |
  | Treatment Equality | Ratio of false negatives to false positives, compared by group (treatment equality) |
  | Conditional Use Accuracy Equality | How often positive predictions and negative predictions are each right, compared by group (conditional use accuracy equality) |
  | Test Fairness / Well-Calibration | What the same predicted probability or risk number means, compared by group (test fairness, or calibration by group) |
  | (new option) | Quality of transcribed, translated or generated output, compared by group, such as word error rate |

  Each renamed option keeps its risk areas; the new one is linked to IP-01, as the others are.
- **Marked as changed**, for every earlier answer: the good practice asks for something else than in every earlier version ("practice same as": none).
- **Suggested only once the check found a problem:** C-15 Bias Mitigation Techniques. Until then the page suggests C-13 Subgroup Fairness Metrics and C-14 Disaggregated Performance Analysis.

### Q-IP-07

Have you used feature importance, SHAP, LIME or a similar method to explain your model's decisions?

- **Gap sentence**
  - 5.3.0: No full explanation of what drives the model's predictions.
  - 5.4.0: No complete written account of what drives predictions, reviewed by people who know the field.
- **Why this is asked**
  - 5.3.0: Explanations show whether a model relies on what it should, and a driver that makes no sense to a domain expert is often the first sign of a data problem.
  - 5.4.0: Explanations suggest what a model relies on, though they can mislead. A driver that makes no sense to a domain expert can be a sign of a data problem.
- **Answer prompt, done**
  - 5.3.0: Name the method and main drivers, whether a domain expert, by role, reviewed them, what they concluded and where this is kept.
  - 5.4.0: State the method, main and suspect drivers, whether a domain expert, by role, reviewed them, what they concluded and where this is kept.
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why your model needs no explanation of how it decides.
  - 5.4.0: Explain why no explanation method is needed, for example because your model is a short list of rules people wrote.
- **Evidence example 3**
  - 5.3.0: notes from the expert review of the drivers
  - 5.4.0: notes from the expert review of the drivers, with people's names taken out

### Q-IP-08

Have you tested your model on data that differs from its training data, such as noisy, incomplete or unusual inputs?

- **Gap sentence**
  - 5.3.0: No full test of the model on noisy, incomplete or unusual inputs.
  - 5.4.0: No complete account of tests on changed inputs expected in use and what was done.
- **Why this is asked**
  - 5.3.0: Field data is noisier than the data a model is built on, so a model never tested on worse inputs can lose much of its accuracy in use without warning.
  - 5.4.0: Field data is often noisier than the data a model is built on, and a model never tested on worse inputs can lose much of its accuracy in use without warning.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to test or write down
- **Answer prompt, done**
  - 5.3.0: Say which changes to the inputs you tested and how much performance moved, facts first, then what you changed or stated as a limit. This prints in the model card.
  - 5.4.0: Say which changes to the inputs you tested and how much performance moved, then what you changed or stated as a limit. This prints in the model card.
- **Answer prompt, partly**
  - 5.3.0: Say which changes to the inputs you have tested so far, how much performance moved and what is still to test. This prints in the model card.
  - 5.4.0: Say which changes to the inputs you have tested so far, how much performance moved, and what is still to test or decide. This prints in the model card.
- **Evidence example 3**
  - 5.3.0: results on a held-out site or device
  - 5.4.0: results on a held-out site or device, small counts grouped or left out

### Q-IP-16

Have you compared your model with a simple baseline, such as always predicting the most common class?

- **Gap sentence**
  - 5.3.0: No full comparison of the model with a simple baseline.
  - 5.4.0: No complete written comparison with a simple baseline, including whether any gain justifies the complexity.
- **Why this is asked**
  - 5.3.0: A complex model that barely beats a simple rule costs more to run and explain for little gain, and the baseline shows whether the reported numbers mean anything.
  - 5.4.0: A complex model that barely beats a simple rule may be harder to explain for little gain, and a baseline shows how much the model adds.
- **Answer prompt, partly**
  - 5.3.0: Name the baselines compared so far, with both results, and those still to run.
  - 5.4.0: Give the baselines compared so far, the results, and what is still to do.
- **Evidence example 1**
  - 5.3.0: the evaluation report with the baseline results
  - 5.4.0: the evaluation report with the baseline results, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: the summary file from the evaluation notebook
  - 5.4.0: a table of the model's and the baseline's results on the same test data, small counts grouped or left out

### Q-IP-17

Have you checked whether your model relies on shortcuts in the data that will not hold in use?

- **Gap sentence**
  - 5.3.0: No full check of whether the model relies on shortcuts in the data.
  - 5.4.0: No complete written account of whether the model relies on shortcuts in the data.
- **Why this is asked**
  - 5.3.0: A model can do well in testing through a shortcut that will not hold in use, and the shortcut stays invisible until someone looks for it.
  - 5.4.0: A model can do well in testing through a shortcut that will not hold in use, and good test results do not reveal it.
- **Answer prompt, partly**
  - 5.3.0: Name the features checked so far, how you checked them, what you found and those still to check.
  - 5.4.0: Name the features checked so far, how you checked them, what you found and what is still to do.
- **Evidence example 2**
  - 5.3.0: results on data from another site
  - 5.4.0: results on data from another site, small counts grouped or left out

### Q-IP-18

Have you checked whether your model's confidence matches how often it is right?

- **Gap sentence**
  - 5.3.0: No full check that the model's confidence matches how often it is right.
  - 5.4.0: No complete check of whether the model's confidence is right, with rules for low-confidence outputs.
- **Answer prompt, partly**
  - 5.3.0: Say which calibration checks you have run so far, what you found and what is still to check.
  - 5.4.0: Say which calibration checks you ran, what you found and what is missing, such as rules for low-confidence outputs.
- **Evidence example 2**
  - 5.3.0: the summary file from the evaluation notebook
  - 5.4.0: the calibration curves for each group from the subgroup fairness notebook (C-13)
- **Marked as changed**, for every earlier answer (given under 5.0.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0: Have you evaluated model uncertainty and calibration quality?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-IP-09

Have you chosen the simplest model that performs well enough?

- **Gap sentence**
  - 5.3.0: No full check that the model is the simplest one that performs well enough.
  - 5.4.0: No complete written account of acceptable performance, simpler models compared and the choice made.
- **Why this is asked**
  - 5.3.0: Simpler models are easier to explain, check and keep running, which matters most where people must understand decisions about them, so a small accuracy gain may not be worth it.
  - 5.4.0: Simpler models are usually easier to explain, check and maintain, which matters most where people must understand decisions about them, so a small accuracy gain may not be worth it.
- **Answer prompt, partly**
  - 5.3.0: Give the performance you set as acceptable, the simpler models tried so far and what is still to compare or decide.
  - 5.4.0: Give any acceptable performance you have set, the simpler models tried so far and what is still to do.

### Q-IP-10

Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions?

- **Gap sentence**
  - 5.3.0: No complete record of what is needed to train the same model again.
  - 5.4.0: No complete record, kept with the model, of what is needed to repeat its training.
- **Why this is asked**
  - 5.3.0: Small changes in settings or software can change how a model behaves, so without these records nobody, including your team a year later, can repeat or check a result.
  - 5.4.0: Small changes in settings or software can change how a model behaves, so without these records anyone, your team included, may struggle to repeat or check a result later.
- **Marked as changed**, for every earlier answer (given under 5.0.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0: Have you documented all hyperparameters, random seeds, and training configurations for reproducibility?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-IP-11

Have you checked that no records are lost or changed as you move and process your data?

- **Gap sentence**
  - 5.3.0: No full check for lost, duplicated or changed records at each processing step.
  - 5.4.0: No complete written account of checks for lost, duplicated or changed records at each step.
- **Why this is asked**
  - 5.3.0: Errors made while data is moved and transformed are silent and can bias your model, and checks at each step catch them where they are cheap to fix.
  - 5.4.0: Errors made while data is moved or transformed can go unnoticed and harm your model. Checks at each step help catch them early, when fixing is easier.
- **Answer prompt, done**
  - 5.3.0: Name each check and its step, what it found, how you fixed that and where this is kept.
  - 5.4.0: Name each check, its step, what it found, how you fixed any errors and where this is kept.
- **Answer prompt, partly**
  - 5.3.0: Name the checks running so far and at which steps, and the steps still without one.
  - 5.4.0: Name the checks running so far and their steps, and what is still to check or write down.
- **Evidence example 2**
  - 5.3.0: a pipeline log showing the checks
  - 5.4.0: a pipeline log showing the checks, with no personal data in it

### Q-IP-12

Have you written or updated a model card for your model?

- **Why this is asked**
  - 5.3.0: A model card tells those who deploy or rely on a model what it can and cannot do, and without one its limits are lost when the team moves on.
  - 5.4.0: A model card tells those who deploy or rely on a model what it can and cannot do, and without one its limits can be lost when the team moves on.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, not complete or not current
- **Answer prompt, done**
  - 5.3.0: Say which version of your model the card describes and where it is kept. Attach or link it; the model card lists it.
  - 5.4.0: Say which model version the card describes and where it is kept. Attach or link it: the card issued here lists the file or link, not this text.
- **Answer prompt, partly**
  - 5.3.0: Say which parts of the card are written, which are missing and where the draft is kept.
  - 5.4.0: Say which parts of the card are written, which are missing or out of date, and where it is kept.

### Q-IP-13

Which of these evaluation methods have you used?

- **Question**
  - 5.3.0: Which other evaluation methods have you used?
  - 5.4.0: Which of these evaluation methods have you used?
- **Gap sentence**
  - 5.3.0: Evaluation methods the model needs not all used.
  - 5.4.0: No complete account of the evaluation methods the model needs and what each showed.
- **Why this is asked**
  - 5.3.0: One test split gives one estimate, which may be lucky, while several methods together show how stable the results are and where the model is weak.
  - 5.4.0: One test split gives one estimate, which may be lucky. Other methods can show how stable it is and where the model is weak.
- **Answer label, done**
  - 5.3.0: Every method our model needs
  - 5.4.0: Every method we need, each written up
- **Answer label, partly**
  - 5.3.0: Some of the methods our model needs
  - 5.4.0: Partly, some still to use or write up
- **Answer label, not_applicable**
  - 5.3.0: No other evaluation method applies
  - 5.4.0: No evaluation method applies
- **Answer prompt, done**
  - 5.3.0: Tick the methods you used, give the main result of each and say why each unticked one does not fit. This text and your AUC-ROC tick print in the model card.
  - 5.4.0: Tick the methods you used, give the main result of each, name any not listed and say why each unticked one does not fit. This text and your AUC-ROC tick print in the model card.
- **Answer prompt, partly**
  - 5.3.0: Tick the methods used so far with the main result of each, and say whether each unticked one does not fit or is still to do. This text and your AUC-ROC tick print in the model card.
  - 5.4.0: Tick the methods used so far, give each main result, name any not listed and say which unticked ones do not fit and which are to do. This text and your AUC-ROC tick print in the model card.
- **Answer prompt, not_yet**
  - 5.3.0: Write that no additional method is used yet, then name the methods you plan to use and when. This prints in the model card.
  - 5.4.0: Write that none of these methods is used yet, name any other you used, and say which you plan and when. This prints in the model card.
- **Evidence example 1**
  - 5.3.0: the evaluation report
  - 5.4.0: the evaluation report, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: the summary file from the evaluation notebook
  - 5.4.0: the summary file from the stratified model evaluation notebook (C-16)
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the question. The answer stays as given, and the page says that the question changed after it.
- **Marked as changed**, for an earlier answer "Done" (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the label of "Done". The answer stays as given, and the page says that the question changed after it.
- **Marked as changed**, for an earlier answer "Not applicable" (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the label of "Not applicable". The answer stays as given, and the page says that the question changed after it.

### Q-IP-14

Have you checked whether pooling data across populations hides important differences between them?

- **Gap sentence**
  - 5.3.0: No full check of whether pooling the data hides differences between populations.
  - 5.4.0: No complete, written check of whether pooling hides differences and whether one model serves all.
- **Why this is asked**
  - 5.3.0: Pooling data can hide a group for which the model works badly, or even reverse a trend, and knowing this decides whether one model can serve everyone.
  - 5.4.0: Pooling data can hide a group the model serves badly, or even reverse a trend, so comparing helps show whether one model can serve everyone.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to compare or write down
- **Answer prompt, partly**
  - 5.3.0: Name the subpopulations compared so far, what you found and those still to compare.
  - 5.4.0: Name the subpopulations compared so far, what you found and what is still to do.
- **Answer prompt, not_yet**
  - 5.3.0: Name the subpopulations you pooled, and when you will compare them.
  - 5.4.0: Name the subpopulations you pooled, and when you will compare them or what stops you.
- **Evidence example 1**
  - 5.3.0: a table of results by subpopulation
  - 5.4.0: a table of results by subpopulation, small counts grouped or left out
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you considered whether aggregating data across populations masks important subgroup differences?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-IP-15

Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?

- **Question**
  - 5.3.0: Have you checked that tuning your model's settings, such as the decision threshold, does not make results worse for some groups?
  - 5.4.0: Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?
- **Gap sentence**
  - 5.3.0: No full comparison of results by group before and after tuning.
  - 5.4.0: No complete account of results by group before and after tuning, and any changes made.
- **Why this is asked**
  - 5.3.0: Tuning for the best overall result often favours the largest group, and a threshold chosen on the whole population can leave a smaller group with far more missed cases.
  - 5.4.0: Tuning for the best overall result can favour the largest group, because it counts most in the average. One threshold for everyone can also leave some groups with more missed cases than others.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, checks or write-up still to do
- **Answer prompt, done**
  - 5.3.0: Say which tuning choices you checked and what changed by group, facts first, then what you changed. This prints in the model card.
  - 5.4.0: Name the tuning choices you compared, how results changed for each group, and what you did about any that got worse. This prints in the model card.
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why your model has no settings that you tune.
  - 5.4.0: Explain why your model has nothing to tune, or involves no groups of people. If there are groups your data does not identify, choose "Not yet checked".
- **Evidence example 1**
  - 5.3.0: results by group before and after tuning
  - 5.4.0: results by group before and after tuning, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: the summary file from the bias mitigation notebook (C-15)
  - 5.4.0: the summary files from the disaggregated performance notebook (C-14), one saved for each setting
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the question. The answer stays as given, and the page says that the question changed after it.
- **Suggested only once the check found a problem:** C-15 Bias Mitigation Techniques. Until then the page suggests C-13 Subgroup Fairness Metrics and C-14 Disaggregated Performance Analysis.

### Q-IP-19

Have you assessed whether your model's errors harm some groups more than others?

- **Gap sentence**
  - 5.3.0: No finished assessment of whether the model's errors harm some groups more than others.
  - 5.4.0: No complete account of whether errors harm some groups more than others, and the response.
- **Good practice**
  - 5.3.0: Your team describes what each kind of error means for the people affected, such as a missed diagnosis or a service wrongly refused. It compares error rates across groups, and writes down which groups bear more of the harm and what it will do about it.
  - 5.4.0: Your team describes what each kind of error means for the people affected, such as a missed diagnosis or a service wrongly refused. It compares error rates across groups, and writes down whether any group bears more of the harm and, if so, what it will do about it.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, some of this is still to do
- **Answer prompt, done**
  - 5.3.0: Describe the consequences of each kind of error, then the groups that bear more of them. Give rates, never records about people; this prints in the model card.
  - 5.4.0: Describe what each kind of error does to people, whether any group bears more, and what you will do. Give rates, never records about people; this prints in the model card.
- **Evidence example 1**
  - 5.3.0: a table of error rates by group
  - 5.4.0: a table of error rates by group, with group sizes ("under 10" if smaller)
- **Marked as changed**, for every earlier answer: the good practice asks for something else than in every earlier version ("practice same as": none).
- **Suggested only once the check found a problem:** C-15 Bias Mitigation Techniques. Until then the page suggests C-13 Subgroup Fairness Metrics and C-14 Disaggregated Performance Analysis.

### Q-IP-20

Have you written down your model's known limits, the errors it makes and when it should not be used?

- **Gap sentence**
  - 5.3.0: No complete record of the model's limits, errors and when not to use it.
  - 5.4.0: No complete record for users, kept with the model, of limits, errors and wrong uses.
- **Why this is asked**
  - 5.3.0: People who deploy a model later often use it outside its setting, and written limits stop a model built in one district or language being used untested in another.
  - 5.4.0: A model can perform worse outside the setting it was built in. Written limits tell people when a model built in one district or language has not been tested in another.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, the record needs more work
- **Answer prompt, done**
  - 5.3.0: Write the limits in two or three sentences, facts first, then say where the full text is kept. This prints in the model card, under known limitations and out-of-scope uses.
  - 5.4.0: In two or three sentences, write where the model is weak or untested, its errors and when not to use it, then where the full text is kept. This prints in the model card.
- **Answer prompt, partly**
  - 5.3.0: Write the limits known so far in two or three sentences, facts first, and what is still to test. This prints in the model card, under known limitations and out-of-scope uses.
  - 5.4.0: Write the limits, errors and uses to avoid known so far in two or three sentences, and what is still to do, such as more tests. This prints in the model card.
- **Evidence example 2**
  - 5.3.0: a test report showing the cases where the model goes wrong
  - 5.4.0: a test report showing the kinds of case where the model goes wrong, without details of real people

### Q-IP-21

Have you used version control for your code, data processing and trained models?

- **Why this is asked**
  - 5.3.0: Without versions nobody can tell which code and data produced the model in use, and when something goes wrong that link is what lets your team find the cause.
  - 5.4.0: Without versions your team may not know which code and data produced the model in use, and that link helps it find the cause when something goes wrong.

### Q-IP-22

Have you checked whether someone could trick or manipulate your model?

- **Gap sentence**
  - 5.3.0: No full check of how someone could trick or manipulate the model.
  - 5.4.0: No complete written results of attempts to trick the model, with the safeguards chosen.
- **Answer prompt, partly**
  - 5.3.0: Name the kinds of manipulation tested so far and what you found, and those still to test.
  - 5.4.0: Name the kinds of manipulation tested so far, what you found and your safeguards, and what is still to do.
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why no one gains from tricking your model.
  - 5.4.0: Explain why no one could gain, or do harm, by tricking your model.
- **Evidence example 2**
  - 5.3.0: the summary file from the explainability analysis notebook (C-18)
  - 5.4.0: the noise results from the explainability analysis notebook (C-18), as a first check
- **Marked as changed**, for an earlier answer "Not applicable" (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the help for "Not applicable". The answer stays as given, and the page says that the question changed after it.

### Q-IP-24

Have you tested your model on data from a later time than its training data?

- **Gap sentence**
  - 5.3.0: No full test of the model on data from a later time.
  - 5.4.0: No complete written account of tests on later data and what they mean for use.
- **Why this is asked**
  - 5.3.0: Seasons, policies and behaviour change, and your model's results can slip as they do. A test on later data shows how fast.
  - 5.4.0: Seasons, policies and behaviour change, and your model's results can slip as they do. A test on later data shows how much.
- **Answer prompt, partly**
  - 5.3.0: Give the periods tested so far, how the results changed and what is still to test.
  - 5.4.0: Give the periods tested so far, how the results changed and what is still to do.
- **Evidence example 1**
  - 5.3.0: results by time period
  - 5.4.0: results by time period, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: the evaluation report with a split by time
  - 5.4.0: the evaluation report with a split by time, small counts grouped or left out
- **Marked as changed**, for every earlier answer (given under 5.0.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0: Have you tested the model's performance on data from different time periods to assess temporal stability?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

## Areas and their controls

### IP-01 Model Results Across Groups of People

Controls, the same list as in 5.3.0: C-13 Subgroup Fairness Metrics, C-14 Disaggregated Performance Analysis, C-15 Bias Mitigation Techniques.

- **Name**
  - 5.3.0: Algorithmic Discrimination
  - 5.4.0: Model Results Across Groups of People
- **Description**
  - 5.3.0: A model that systematically produces different outcomes for protected groups, resulting in unfair treatment or disparate impact.
  - 5.4.0: Whether the model works as well for each group of people it affects, and whether its errors fall more heavily on some groups. A difference between groups is a reason to look closer. It does not by itself show unfair treatment.
- **Context**
  - 5.3.0: Prediction models underperforming for minority groups. Differential accuracy across age groups, genders, or income brackets. Screening tools that disproportionately flag one demographic.
  - 5.4.0: A speech recogniser that makes more errors for speakers of one dialect. A screening tool that misses more cases in one age group or district. A model that wrongly flags people from one area more often than others.
- **Introduced**
  - 5.3.0: Model training — the algorithm learns biased patterns from data or optimizes for the wrong objective.
  - 5.4.0: A difference can arise in training, when the model learns most from the groups with most data or is tuned for an average that hides the rest. It can also come from the data, the labels or the decision threshold.
- **Exposed**
  - 5.3.0: Subgroup performance analysis reveals significant disparities across protected groups.
  - 5.4.0: Comparing results by group, with enough cases in each, can show that the model works less well, or makes a more harmful kind of error, for some groups.
- **Mitigated**
  - 5.3.0: Fairness metrics evaluation, subgroup analysis, and bias mitigation techniques.
  - 5.4.0: Measure results by group and choose fairness measures that fit the use. If a gap is found, improve the data, adjust the model or its threshold, limit where it is used, or do not deploy it.
- **Reference 2 (new)**
  - 5.4.0: citation: Barocas, S., Guo, A., Kamar, E., Krones, J., Morris, M. R., Wortman Vaughan, J., Wadsworth, W. D., & Wallach, H. (2021). Designing Disaggregated Evaluations of AI Systems: Choices, Considerations, and Tradeoffs. AIES '21.; doi: 10.1145/3461702.3462610; url: https://doi.org/10.1145/3461702.3462610; relevance: Sets out the choices behind comparing performance by group, including which groups, what data, and how to allow for chance.
- **Reference 3 (new)**
  - 5.4.0: citation: Asiedu, M., Dieng, A., Haykel, I., Rostamzadeh, N., Pfohl, S., Nagpal, C., Nagawa, M., Oppong, A., Koyejo, S., & Heller, K. (2024). The Case for Globalizing Fairness: A Mixed Methods Study on Colonialism, AI, and Health in Africa. In EAAMO '24.; doi: 10.1145/3689904.3694708; url: https://arxiv.org/abs/2403.03357; relevance: Proposes which differences between people matter for fairness in African health applications, such as ethnicity, language, and rural or urban location.

### IP-02 Pooling and Splitting Data

Controls, the same list as in 5.3.0: C-13 Subgroup Fairness Metrics, C-14 Disaggregated Performance Analysis, C-16 Stratified Model Evaluation.

- **Name**
  - 5.3.0: Aggregation Bias
  - 5.4.0: Pooling and Splitting Data
- **Description**
  - 5.3.0: Pooling data across diverse groups masks subgroup differences, producing models that work on average but fail for specific populations.
  - 5.4.0: How data from different groups, places or languages is pooled, and how it is split for training and testing. This area covers whether pooling hides differences, whether one model suits everyone, whether the training and test data overlap, and how the test data differs from the data met in use.
- **Context**
  - 5.3.0: Aggregating across geographically or demographically diverse populations hides region-specific patterns. Combining urban and rural data without stratification.
  - 5.4.0: Speech from several accents or languages pooled to train one model. Records from city and rural clinics combined without looking at each. The same patient in both the training data and the test data.
- **Introduced**
  - 5.3.0: Data aggregation and model training — heterogeneous populations treated as a single group.
  - 5.4.0: When data from different sources is combined, when it is split, and when one model is chosen for everyone.
- **Exposed**
  - 5.3.0: Overall model performance is acceptable but subgroup performance varies significantly.
  - 5.4.0: Comparing patterns inside each group with the overall pattern can show differences that pooling hid. Looking for the same people or records on both sides of a split can show overlap.
- **Mitigated**
  - 5.3.0: Disaggregated analysis, stratified model evaluation, and consideration of separate models for distinct populations.
  - 5.4.0: Results and patterns checked within each group, one shared model compared with separate ones, and splits that keep all records of one person on the same side.
- **Reference 2 (new)**
  - 5.4.0: citation: Mehrabi, N., Morstatter, F., Saxena, N., Lerman, K., & Galstyan, A. (2019). A Survey on Bias and Fairness in Machine Learning. arXiv:1908.09635.; doi: 10.48550/arXiv.1908.09635; url: https://arxiv.org/abs/1908.09635; relevance: Section 3.1.1 explains how one model for different groups may not suit all of them, and how a pattern in pooled data can disappear or reverse inside each group.

### IP-03 Model Choice, Explanation and Limits

Controls, the same list as in 5.3.0: C-17 Model Documentation (Model Card), C-18 Explainability Analysis.

- **Name**
  - 5.3.0: Opacity & Unexplainability
  - 5.4.0: Model Choice, Explanation and Limits
- **Description**
  - 5.3.0: Using complex models whose decisions cannot be understood, explained, or audited by the people affected.
  - 5.4.0: Why this type of model was chosen, and what its predictions rest on. This area covers comparison with simpler models, what drives the predictions, whether the model relies on shortcuts in the data, and what users are told about its limits.
- **Context**
  - 5.3.0: Black-box models used for high-stakes decisions without explanation mechanisms. Prediction scores that cannot be explained to end-users, regulators, or affected individuals.
  - 5.4.0: A large neural network used where no simpler model was tried. A chest X-ray model that could tell which hospital an image came from. A screening tool whose users are not told which patients it was never tested on.
- **Introduced**
  - 5.3.0: Model selection — complex architectures chosen without explainability considerations.
  - 5.4.0: When a type of model is chosen without comparing simpler ones, and when nobody records what the model relies on.
- **Exposed**
  - 5.3.0: End-users, regulators, or affected individuals cannot understand why the model made a specific prediction.
  - 5.4.0: Going through explanations of single predictions with people who know the field can show that the model relies on something unrelated to the task. Comparison with a simpler model can show how much the extra complexity adds.
- **Mitigated**
  - 5.3.0: Explainability methods (SHAP, LIME, feature importance), model documentation, and selecting interpretable models where appropriate.
  - 5.4.0: Comparison with simple models, a model people can follow directly where it does well enough, checks of what drives predictions, and a model card that states limits.
- **Reference 1**
  - 5.3.0: citation: Rudin, C. (2019). Stop explaining black box machine learning models for high stakes decisions and use interpretable models instead. Nature Machine Intelligence, 1(5).; doi: 10.1038/s42256-019-0048-x; url: https://doi.org/10.1038/s42256-019-0048-x; relevance: Challenges the accuracy-interpretability tradeoff myth and argues interpretable models should replace black boxes for high-stakes decisions.
  - 5.4.0: citation: Rudin, C. (2019). Stop explaining black box machine learning models for high stakes decisions and use interpretable models instead. Nature Machine Intelligence, 1(5).; doi: 10.1038/s42256-019-0048-x; url: https://doi.org/10.1038/s42256-019-0048-x; relevance: Argues for interpretable models in place of explained black boxes when decisions are high-stakes, and against the idea that this must cost accuracy.

### IP-04 Evaluation Methods and Measures

Controls, the same list as in 5.3.0: C-13 Subgroup Fairness Metrics, C-14 Disaggregated Performance Analysis, C-17 Model Documentation (Model Card).

- **Name**
  - 5.3.0: Metric Selection Bias
  - 5.4.0: Evaluation Methods and Measures
- **Description**
  - 5.3.0: Picking evaluation metrics that fail to capture what matters for the actual use case, especially around fairness.
  - 5.4.0: How the model is evaluated, and whether the measures suit its use. This area covers the kinds of errors the model makes, which of them cost people most, how far the results can be trusted, and whether the model's confidence is right.
- **Context**
  - 5.3.0: Optimizing for accuracy on imbalanced datasets instead of recall. Ignoring false negative rates where missed cases carry severe consequences.
  - 5.4.0: A disease that 1 person in 100 has, where a model that never finds it is still right 99 times in 100. A speech measure that counts a wrong dose the same as a wrong filler word. Two close models compared on a single test split.
- **Introduced**
  - 5.3.0: Evaluation design — performance metrics selected without context analysis.
  - 5.4.0: When measures are chosen by habit, before anyone asks which errors matter most in use.
- **Exposed**
  - 5.3.0: Models appear performant by chosen metrics but fail in deployment due to unmeasured dimensions.
  - 5.4.0: Counting each kind of error apart, and comparing the model's confidence with how often it is right, can show problems that one overall figure hides.
- **Mitigated**
  - 5.3.0: Contextual metric selection, multi-metric evaluation, and fairness-aware metric frameworks.
  - 5.4.0: Measures chosen by what each error costs, more than one measure, results given with their uncertainty, and a check of the model's confidence.
- **Reference 1**
  - 5.3.0: citation: Kleinberg, J., Mullainathan, S., & Raghavan, M. (2017). Inherent Trade-Offs in the Fair Determination of Risk Scores. ITCS '17.; doi: 10.4230/LIPIcs.ITCS.2017.43; url: https://doi.org/10.4230/LIPIcs.ITCS.2017.43; relevance: Mathematical proof that calibration, balance for negatives, and balance for positives cannot be simultaneously satisfied unless base rates are equal.
  - 5.4.0: citation: Kleinberg, J., Mullainathan, S., & Raghavan, M. (2017). Inherent Trade-Offs in the Fair Determination of Risk Scores. ITCS '17.; doi: 10.4230/LIPIcs.ITCS.2017.43; url: https://doi.org/10.4230/LIPIcs.ITCS.2017.43; relevance: Proves that three fairness conditions for risk predictions cannot all hold at once, unless the groups have equal base rates or prediction is perfect. Teams may therefore have to choose which condition matters most.
- **Reference 2 (new)**
  - 5.4.0: citation: Maier-Hein, L., Reinke, A., Godau, P., et al. (2022). Metrics reloaded: Recommendations for image analysis validation. arXiv:2206.01653.; doi: 10.48550/arXiv.2206.01653; url: https://arxiv.org/abs/2206.01653; relevance: Finds that measures used for biomedical image analysis often do not reflect what matters in the field, and gives a guide to choosing measures from the problem.

### IP-05 Tests Under Change and Attack

Controls, the same list as in 5.3.0: C-18 Explainability Analysis, C-16 Stratified Model Evaluation, C-21 Monitoring & Drift Detection.

- **Name**
  - 5.3.0: Model Robustness Failure
  - 5.4.0: Tests Under Change and Attack
- **Description**
  - 5.3.0: Models that break when real-world data distribution shifts from what they were trained on.
  - 5.4.0: How the model behaves when inputs or conditions differ from its training data. This area covers tests on noisy, incomplete or unusual inputs, tests on data from a later time, and attempts to trick the model.
- **Context**
  - 5.3.0: A model trained on high-quality controlled data failing on noisy field-collected inputs. Performance degradation on populations with different characteristics than the training set.
  - 5.4.0: A speech model trained on clear recordings and used in a noisy clinic. A model built on hospital records from before the record system changed. An image altered so slightly that people see no difference, which the model then labels wrongly.
- **Introduced**
  - 5.3.0: Training — models not stress-tested against realistic deployment conditions.
  - 5.4.0: When the training and test data come from the same source and period, and nobody tests beyond them.
- **Exposed**
  - 5.3.0: Models fail or degrade significantly under real-world conditions that differ from training data.
  - 5.4.0: Tests on changed inputs, on data from another place and on later data can show results that fall below those on the original test set.
- **Mitigated**
  - 5.3.0: Robustness testing, cross-validation across diverse conditions, and sensitivity analysis.
  - 5.4.0: Tests with realistic noise and missing values, tests on data from other places and later times, attempts to trick the model, and written limits on where it may be used.
- **Reference 1**
  - 5.3.0: citation: Koh, P. W., Sagawa, S., et al. (2021). WILDS: A Benchmark of in-the-Wild Distribution Shifts. ICML 2021.; doi: 10.48550/arXiv.2012.07421; url: https://arxiv.org/abs/2012.07421; relevance: 10 curated datasets spanning healthcare, ecology, and NLP for evaluating robustness under real distribution shift.
  - 5.4.0: citation: Koh, P. W., Sagawa, S., et al. (2021). WILDS: A Benchmark of in-the-Wild Distribution Shifts. ICML 2021.; doi: 10.48550/arXiv.2012.07421; url: https://arxiv.org/abs/2012.07421; relevance: A benchmark of 10 datasets with shifts met in practice, such as between hospitals, between camera traps, and across time and place in satellite images. Standard training did clearly worse on the shifted data.
- **Reference 2 (new)**
  - 5.4.0: citation: Nestor, B., McDermott, M. B. A., Boag, W., Berner, G., Naumann, T., Hughes, M. C., Goldenberg, A., & Ghassemi, M. (2019). Feature Robustness in Non-stationary Health Records: Caveats to Deployable Model Performance in Common Clinical Machine Learning Tasks. arXiv:1908.00690.; doi: 10.48550/arXiv.1908.00690; url: https://arxiv.org/abs/1908.00690; relevance: Models trained on older hospital records did worse on later ones, most of all after the hospital changed its record system.

### IP-06 Model Records and Versions

Controls, the same list as in 5.3.0: C-17 Model Documentation (Model Card), C-19 Dataset Documentation (Datasheet), C-28 Deployment Documentation.

- **Name**
  - 5.3.0: Reproducibility Failure
  - 5.4.0: Model Records and Versions
- **Description**
  - 5.3.0: Results that cannot be reproduced because code, data, parameters, or experimental setup were not properly documented.
  - 5.4.0: What is kept so that others can repeat the work and see what changed. This area covers the code, data, settings and software behind each trained model, a model card that matches the current model, and a history of versions.
- **Context**
  - 5.3.0: Undocumented hyperparameters. Missing random seeds. Non-versioned code and data pipelines that change silently between runs.
  - 5.4.0: Settings found by trial and never written down. A data file replaced by a newer one under the same name. A model card that describes an earlier version of the model.
- **Introduced**
  - 5.3.0: Model development — documentation and versioning practices are inadequate.
  - 5.4.0: When code, data or settings change during development and the change is not recorded.
- **Exposed**
  - 5.3.0: Other researchers or auditors cannot reproduce the reported results.
  - 5.4.0: Asking someone who was not involved to repeat the training from the records alone can show what is missing from them.
- **Mitigated**
  - 5.3.0: Code versioning, experiment tracking, documentation standards, and model cards.
  - 5.4.0: Version control for code and data, a saved record of each training run with its settings and random seeds, and a model card updated with each new model.
- **Reference 1**
  - 5.3.0: citation: Kapoor, S., & Narayanan, A. (2023). Leakage and the Reproducibility Crisis in Machine-Learning-Based Science. Patterns, 4(9).; doi: 10.1016/j.patter.2023.100804; url: https://doi.org/10.1016/j.patter.2023.100804; relevance: Systemic data leakage across 294 papers in 17 scientific fields. Proves the reproducibility crisis is structural, not anecdotal.
  - 5.4.0: citation: Kapoor, S., & Narayanan, A. (2023). Leakage and the Reproducibility Crisis in Machine-Learning-Based Science. Patterns, 4(9).; doi: 10.1016/j.patter.2023.100804; url: https://doi.org/10.1016/j.patter.2023.100804; relevance: Surveys published work and finds data leakage in 17 scientific fields, affecting 294 papers, and links it to a reproducibility crisis in science that uses machine learning.
- **Reference 2 (new)**
  - 5.4.0: citation: Pineau, J., Vincent-Lamarre, P., Sinha, K., et al. (2020). Improving Reproducibility in Machine Learning Research: A Report from the NeurIPS 2019 Reproducibility Program. arXiv:2003.12206.; doi: 10.48550/arXiv.2003.12206; url: https://arxiv.org/abs/2003.12206; relevance: Explains reproducibility as getting similar results from the same code and data, and presents a checklist that authors fill in when they submit a paper.

### IP-07 Data Checks During Processing

Controls, the same list as in 5.3.0: C-03 Data Quality & Representativeness Audit, C-09 Data Governance Framework.

- **Name**
  - 5.3.0: Data Integrity Compromise
  - 5.4.0: Data Checks During Processing
- **Description**
  - 5.3.0: Data corruption, unauthorized modification, or quality degradation during processing.
  - 5.4.0: Whether data is checked each time it is moved, merged or changed. This area covers checks for records that are lost, duplicated or altered on the way, and a written account of what the checks found.
- **Context**
  - 5.3.0: Corrupted records during ETL from legacy to modern systems. Quality issues in cross-institutional data harmonization. Silent encoding errors in automated pipelines.
  - 5.4.0: Patient records merged from two hospitals that code the same field differently. Names in local languages garbled by the wrong text encoding. A broken step that writes -1 for a missing value, which training then accepts as a number.
- **Introduced**
  - 5.3.0: Data processing and transformation pipelines — integrity checks are missing or insufficient.
  - 5.4.0: When data is exported, joined, cleaned or converted without a check after each step.
- **Exposed**
  - 5.3.0: Model behavior is erratic or produces unexpected results due to data quality issues.
  - 5.4.0: Comparing counts and sample records before and after each step can show what was lost or altered. The model's results alone may drop only a little, so the damage can go unnoticed.
- **Mitigated**
  - 5.3.0: Data validation pipelines, integrity checks, access controls, and audit logging.
  - 5.4.0: Rules for what valid data looks like, counts compared before and after each step, limits on who can change the data, and a log of changes.
- **Reference 1**
  - 5.3.0: citation: Sculley, D., et al. (2015). Hidden Technical Debt in Machine Learning Systems. NeurIPS 2015.; url: https://papers.nips.cc/paper/2015/hash/86df7dcfd896fcaf2674f757a2463eba-Abstract.html; relevance: Documents pipeline jungles, data dependency issues, and configuration concerns. Explains how data integrity degrades in real ML systems.
  - 5.4.0: citation: Sculley, D., et al. (2015). Hidden Technical Debt in Machine Learning Systems. NeurIPS 2015.; url: https://papers.nips.cc/paper/2015/hash/86df7dcfd896fcaf2674f757a2463eba-Abstract.html; relevance: Describes how data preparation can grow into a tangle of steps that is hard to test, and says that some testing of input data is critical to a working system.
- **Reference 2 (new)**
  - 5.4.0: citation: Breck, E., Polyzotis, N., Roy, S., Whang, S. E., & Zinkevich, M. (2019). Data Validation for Machine Learning. Proceedings of the 2nd SysML Conference.; url: https://mlsys.org/Conferences/2019/doc/2019/167.pdf; relevance: Shows how a small data error can slip into training and lower results without anyone noticing, and describes checking data against written expectations at each stage.

## What you sign

You sign content 5.4.0 in nine groups. Nothing is signed yet. Each group below has a code (its hash), worked out from its texts. If one text or setting in the group changes after the signing, the code changes, and the release tool refuses the version until the group is signed again.

**To be signed in the group `other-content`:** 47 of the changes in this file, namely 35 texts of risk areas (description, context, introduced, exposed, mitigated; the last three are on no page) and 12 references. The options of Q-IP-06 are in it too, as they are in the group `in-processing`. The ninth group is new in 5.4.0. It holds everything else that a page or a rule reads, and what each of the three documents prints under which label, so signing it also approves texts that did not change since 5.3.0 and that nobody has signed before. `texts/other-content.md` shows all of it.

**Texts that still wait for a legal reader.** The description and "Exposed" of IP-01 and the help on group sizes in Q-IP-04 follow an answer of 29 December 2026 that was made with an AI tool. So do the cautions in the suggested evidence, on names, case details, contact details and small counts. We shortened the cautions. The help of Q-IP-04 is shortened. The answer says that it is not formal legal advice. No legal reader and no advocate has read these texts.

| Group | Code (hash) |
|---|---|
| `question-set:in-processing` | `6ac1091435ffeac964d7b68dae32ba0b02d19ec5bc2f1ea492c3b1670af0f756` |
| `in-processing` | `faf07b02efc895f721292f17677493e8f0a0e0a1ffd5cc25061ac59ad2de0d07` |
| `risk-mapping` | `79fdd0284601cc4fc088a549c48cf249d995d7ce105b25b299adc9aefdb4effd` |
| `other-content` | `3570c1241b283691f64bb139aabd843f93d4aefde3828cb97d04f83150ad83b5` |
