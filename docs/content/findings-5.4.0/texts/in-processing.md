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
| Answer prompt, done | Say how you split the data, how you checked for overlap and for one population, and what you found; then how the test data differs from where your model will be used. This prints in the model card. |
| Answer prompt, partly | Say how you split the data, what you have checked so far and what it showed, and what is still to check or write down. This prints in the model card. |
| Answer prompt, not_yet | Say how you split the data, or plan to, and when you will check the splits. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model needs no separate training, validation and test sets. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Evidence example 1 | the data split code or its description |
| Evidence example 2 | a table comparing the sets by group and source, small counts grouped or left out |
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
| Answer prompt, done | Name the measures you report, why you chose them and the error that costs most. Give numbers, not judgements; attach the results file, which the model card lists, and type the numbers into the card. |
| Answer prompt, partly | Name the measures reported so far, and what is still to measure or decide, such as which error costs most. Give numbers, not judgements; attach the results file, which the model card lists. |
| Answer prompt, not_yet | Name the measures you will report, the error you expect to cost most, and when you will measure them. |
| Answer prompt, not_applicable | Explain why your model makes no predictions whose errors can be measured. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Evidence example 1 | the evaluation report with the confusion matrix, small counts grouped or left out |
| Evidence example 2 | the summary file from the evaluation notebook |
| Evidence example 3 | a link to the metrics in the repository |

## Q-IP-04

**Question:** Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?

| Text | Wording |
|---|---|
| Expected practice | Your team reports the model's main performance measures separately for each group that matters where it will be used, such as sex, age group, district, language, or rural and urban, and any the data under-represents. Each result gives the number of cases and, if possible, its uncertainty. It names any group too small to estimate reliably, or not identified in the data, and does not leave it out. |
| Why this is asked | A model can look good on average and still work badly for one group, and the people in that group carry the cost of its errors. |
| Answer label, done | Yes, we measured results by group |
| Answer label, partly | Partly, results by group not complete |
| Answer label, not_yet | Not yet measured by group |
| Answer label, not_applicable | No measure by group applies |
| Answer prompt, done | Name the groups and why, any not identified, and the smallest size ("under 10" if smaller); type figures in the card. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Answer prompt, partly | Name the groups measured, any not measured or not identified, and the smallest size ("under 10" if smaller). Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Answer prompt, not_yet | Name the groups you will measure and when, and any group your data does not identify. Collect no new sensitive attribute, such as ethnicity, without consent (Q-PP-13). |
| Answer prompt, not_applicable | Explain why your model's data and outputs involve no groups of people. If there are groups that your data does not identify, choose "Not yet measured by group". |
| Practice same as | none |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Evidence example 1 | the summary file from the disaggregated performance notebook (C-14) |
| Evidence example 2 | a table of results for each group, with group sizes ("under 10" if smaller) and confidence intervals where you have them |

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
| Answer prompt, done | Tick what you computed; say why each fits, the groups compared, the gap found and the largest gap you accept. Say why any other does not fit; your ticks and this text print in the model card. |
| Answer prompt, partly | Tick what you have computed so far, with the groups compared, the gap found and the largest gap you accept. Name the measures still to compute; your ticks and this text print in the model card. |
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
| Evidence example 1 | the summary file from the subgroup fairness notebook (C-13) |
| Evidence example 2 | a fairness report with the measures by group, small counts grouped or left out |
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
| Answer prompt, done | Say which changes to the inputs you tested and how much performance moved, facts first, then what you changed or stated as a limit. This prints in the model card. |
| Answer prompt, partly | Say which changes to the inputs you have tested so far, how much performance moved, and what is still to test or decide. This prints in the model card. |
| Answer prompt, not_yet | Name the changes to the inputs you expect in use, and when you will test them. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model needs no testing on data that differs from its training data. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Evidence example 1 | the summary file from the perturbation part of the explainability analysis notebook (C-18) |
| Evidence example 2 | a robustness test report |
| Evidence example 3 | results on a held-out site or device, small counts grouped or left out |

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
| Answer prompt, done | Name the suspect features, how you checked them, what you found and changed, and where this is kept. |
| Answer prompt, partly | Name the features checked so far, how you checked them, what you found and what is still to do. |
| Answer prompt, not_yet | Name the features you suspect, and when you will check them. |
| Answer prompt, not_applicable | Explain why your model does not learn from data, for example because it is a fixed set of rules. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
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
| Answer prompt, done | Say how you checked calibration, what you found, how you handle low-confidence outputs and where this is kept. |
| Answer prompt, partly | Say which calibration checks you ran, what you found and what is missing, such as rules for low-confidence outputs. |
| Answer prompt, not_yet | Say how and when you will check calibration, and how you handle low-confidence outputs until then. |
| Answer prompt, not_applicable | Explain why your model gives no confidence or probability that users act on. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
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
| Answer prompt, done | Name each check, its step, what it found, how you fixed any errors and where this is kept. |
| Answer prompt, partly | Name the checks running so far and their steps, and what is still to check or write down. |
| Answer prompt, not_yet | Name the steps where you will add checks, and when. |
| Answer prompt, not_applicable | Explain why your data is never moved or changed before training. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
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
| Answer prompt, done | Name the subpopulations compared, what you found and decided, and where this is recorded. |
| Answer prompt, partly | Name the subpopulations compared so far, what you found and what is still to do. |
| Answer prompt, not_yet | Name the subpopulations you pooled, and when you will compare them or what stops you. |
| Answer prompt, not_applicable | Explain why your data comes from one population, with nothing pooled. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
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
| Answer prompt, done | Name the tuning choices you compared, how results changed for each group, and what you did about any that got worse. This prints in the model card. |
| Answer prompt, partly | Say which tuning choices you have checked so far, what changed by group and which are still to check. This prints in the model card. |
| Answer prompt, not_yet | Name the tuning choices you will check by group, and when. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model has nothing to tune, or involves no groups of people. If there are groups your data does not identify, choose "Not yet checked". |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Evidence example 1 | results by group before and after tuning, small counts grouped or left out |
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
| Answer prompt, done | Describe what each kind of error does to people, whether any group bears more, and what you will do. Give rates, never records about people; this prints in the model card. |
| Answer prompt, partly | Describe the consequences and groups assessed so far, and what is still to assess. Give rates, never records about people; this prints in the model card. |
| Answer prompt, not_yet | Describe the kinds of error your model can make, and when you will compare them across groups. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your model's errors cannot fall on people. |
| Practice same as | none |
| Evidence example 1 | a table of error rates by group, with group sizes ("under 10" if smaller) |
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
| Answer prompt, done | Name the kinds of manipulation you considered, how you tested them, what you found, your safeguards and where this is kept. |
| Answer prompt, partly | Name the kinds of manipulation tested so far, what you found and your safeguards, and what is still to do. |
| Answer prompt, not_yet | Name the kinds of manipulation you think most likely, and when you will test them. |
| Answer prompt, not_applicable | Explain why no one could gain, or do harm, by tricking your model. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer not_applicable: the help for not_applicable |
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
| Evidence example 1 | results by time period, small counts grouped or left out |
| Evidence example 2 | the evaluation report with a split by time, small counts grouped or left out |

Batch `in-processing` sha256: `c79232204b25af163995b81385e4ddf1a1ccac92e8d432f022ff3af796308fb3`
