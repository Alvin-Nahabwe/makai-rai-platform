# The ninth group: everything else that a page or a rule reads, content 5.4.0

The names of the risk areas and the texts of their controls are signed with the risk mapping. No page shows the texts marked "not on a page".

## The platform, the stages and the modules

| Text | Wording |
|---|---|
| Description of the platform (not on a page) | A place where your team records its decisions about each AI system, tracks what is open and makes documents. |
| Stage pre-processing: label (not on a page) | Pre-processing |
| Stage pre-processing: description (not on a page) | Problem formulation, effects on people, data collection and quality, bias in the data, consent, and privacy. |
| Stage in-processing: label (not on a page) | In-processing |
| Stage in-processing: description (not on a page) | Model selection, training, evaluation, fairness, explanations, documentation, reproducibility, and resistance to manipulation. |
| Stage post-processing: label (not on a page) | Post-processing |
| Stage post-processing: description (not on a page) | Approvals, deployment, human oversight, monitoring, accountability, documentation, work with users and affected communities, barriers to access, and retirement. |
| Module pre-problem: title | Problem Formulation |
| Module pre-problem: description (not on a page) | Assess how the problem was defined and whether AI is the appropriate solution. |
| Module pre-problem: kinds of bias (not on a page) | Techno-solutionist bias; Data availability/scarcity; Historical bias; Population bias |
| Module pre-data: title | Data Collection & Preparation |
| Module pre-data: description (not on a page) | Assess the quality, representativeness, and ethical handling of your data. |
| Module pre-data: kinds of bias (not on a page) | Data availability/scarcity; Historical bias; Labeling bias; Sampling/generalization bias; Survey bias; Survivorship bias |
| Module in-model-dev: title | Model Development & Training |
| Module in-model-dev: description (not on a page) | Assess how the model was selected, designed, and trained. |
| Module in-model-dev: kinds of bias (not on a page) | Algorithmic bias; Aggregation bias; Confirmation bias |
| Module in-eval-fairness: title | Evaluation, Fairness & Documentation |
| Module in-eval-fairness: description (not on a page) | Assess model evaluation rigor, fairness analysis, and documentation practices. |
| Module in-eval-fairness: kinds of bias (not on a page) | Evaluation bias; Aggregation bias; Automation bias |
| Module post-deploy-monitor: title | Deployment & Monitoring |
| Module post-deploy-monitor: description (not on a page) | Assess deployment plans, monitoring capabilities, and operational safeguards. |
| Module post-deploy-monitor: kinds of bias (not on a page) | Deployment bias; Automation bias; Feedback loop bias |
| Module post-govern-engage: title | Governance & Community Engagement |
| Module post-govern-engage: description (not on a page) | Assess accountability structures, user engagement, and ongoing governance practices. |
| Module post-govern-engage: kinds of bias (not on a page) | Emergent bias; Feedback loop bias; Exclusion bias |

## Which stages apply to a project

A project sees all three stages. A stage that does not apply yet says so. A project that has not said where it stands has all three.

| When the project says it is at | These apply |
|---|---|
| concept | pre-processing |
| development | pre-processing, in-processing |
| testing | pre-processing, in-processing, post-processing |
| deployed | pre-processing, in-processing, post-processing |
| retired | pre-processing, in-processing, post-processing |

Suggested controls are shown.

## What kind of question each one is

The kind is a code. `likert-5` asks for one of four answers, `checklist` adds options to tick, and `gate` decides whether other questions are asked.

| Question | Module | Kind | Asked | Principle (not on a page) | Options |
|---|---|---|---|---|---|
| Q-PP-01 | pre-problem | likert-5 | always | Proportionality & Do Not Harm | (none) |
| Q-PP-02 | pre-problem | likert-5 | always | Proportionality & Do Not Harm | (none) |
| Q-PP-03 | pre-problem | likert-5 | always | Multi-stakeholder Collaboration | (none) |
| Q-PP-04 | pre-problem | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-05 | pre-problem | likert-5 | always | Proportionality & Do Not Harm | (none) |
| Q-PP-24 | pre-problem | likert-5 | always | Multi-stakeholder Collaboration | (none) |
| Q-PP-07 | pre-problem | likert-5 | always | Sustainability | (none) |
| Q-PP-08 | pre-data | likert-5 | always | Transparency & Explainability | (none) |
| Q-PP-09 | pre-data | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-11 | pre-data | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-12 | pre-data | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-GATE-SENSITIVE | pre-data | gate | always | Transparency & Explainability | (none) |
| Q-PP-13 | pre-data | likert-5 | unless Q-PP-GATE-SENSITIVE is answered No | Transparency & Explainability | (none) |
| Q-PP-14 | pre-data | likert-5 | unless Q-PP-GATE-SENSITIVE is answered No | Safety & Security | (none) |
| Q-PP-16 | pre-data | checklist | always | Proportionality & Do Not Harm | Missing data analysis; Outlier detection; Duplicate detection; Class imbalance analysis; Correlation matrix analysis; Distribution analysis across subgroups; Data lineage/provenance tracking; Temporal consistency checks |
| Q-PP-17 | pre-data | checklist | always | Fairness & Non-discrimination | Historical bias; Population bias; Sampling/generalization bias; Labeling bias; Survey bias; Survivorship bias; Measurement bias; Exclusion bias |
| Q-PP-18 | pre-data | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-19 | pre-data | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-20 | pre-data | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-PP-21 | pre-data | likert-5 | always | Transparency & Explainability | (none) |
| Q-PP-22 | pre-data | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PP-23 | pre-data | likert-5 | always | Multi-stakeholder Collaboration | (none) |
| Q-IP-01 | in-model-dev | likert-5 | always | Transparency & Explainability | (none) |
| Q-IP-02 | in-model-dev | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-IP-03 | in-model-dev | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-IP-04 | in-model-dev | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-IP-06 | in-model-dev | checklist | always | Fairness & Non-discrimination | Share predicted positive, compared by group (statistical parity); Share predicted positive among people alike on stated factors, compared by group (conditional statistical parity); Precision, compared by group (predictive parity); False positive rate, compared by group (false positive error rate balance); False negative rate, compared by group (false negative error rate balance); Accuracy, compared by group (overall accuracy equality); Ratio of false negatives to false positives, compared by group (treatment equality); How often positive predictions and negative predictions are each right, compared by group (conditional use accuracy equality); What the same predicted probability or risk number means, compared by group (test fairness, or calibration by group); Quality of transcribed, translated or generated output, compared by group, such as word error rate |
| Q-IP-07 | in-model-dev | likert-5 | always | Transparency & Explainability | (none) |
| Q-IP-08 | in-model-dev | likert-5 | always | Safety & Security | (none) |
| Q-IP-16 | in-model-dev | likert-5 | always | Proportionality & Do Not Harm | (none) |
| Q-IP-17 | in-model-dev | likert-5 | always | Transparency & Explainability | (none) |
| Q-IP-18 | in-model-dev | likert-5 | always | Safety & Security | (none) |
| Q-IP-09 | in-eval-fairness | likert-5 | always | Proportionality & Do Not Harm | (none) |
| Q-IP-10 | in-eval-fairness | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-IP-11 | in-eval-fairness | likert-5 | always | Safety & Security | (none) |
| Q-IP-12 | in-eval-fairness | likert-5 | always | Transparency & Explainability | (none) |
| Q-IP-13 | in-eval-fairness | checklist | always | Reproducibility & Accountability | Cross-validation (k-fold); Bootstrapping; Nested cross-validation; Learning curves analysis; Calibration analysis; Error analysis by subgroup; Sensitivity/perturbation analysis; AUC-ROC curve analysis |
| Q-IP-14 | in-eval-fairness | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-IP-15 | in-eval-fairness | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-IP-19 | in-eval-fairness | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-IP-20 | in-eval-fairness | likert-5 | always | Transparency & Explainability | (none) |
| Q-IP-21 | in-eval-fairness | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-IP-22 | in-eval-fairness | likert-5 | always | Safety & Security | (none) |
| Q-IP-24 | in-eval-fairness | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-PO-01 | post-deploy-monitor | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-PO-02 | post-deploy-monitor | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-PO-03 | post-deploy-monitor | likert-5 | always | Awareness & Literacy | (none) |
| Q-PO-04 | post-deploy-monitor | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-PO-05 | post-deploy-monitor | likert-5 | always | Safety & Security | (none) |
| Q-PO-06 | post-deploy-monitor | likert-5 | always | Awareness & Literacy | (none) |
| Q-PO-07 | post-deploy-monitor | likert-5 | always | Transparency & Explainability | (none) |
| Q-PO-16 | post-deploy-monitor | likert-5 | always | Safety & Security | (none) |
| Q-PO-17 | post-deploy-monitor | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PO-18 | post-deploy-monitor | likert-5 | always | Safety & Security | (none) |
| Q-PO-08 | post-govern-engage | likert-5 | always | Multi-stakeholder Collaboration | (none) |
| Q-PO-09 | post-govern-engage | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PO-10 | post-govern-engage | likert-5 | always | Transparency & Explainability | (none) |
| Q-PO-11 | post-govern-engage | checklist | always | Reproducibility & Accountability | Data governance committee; Ethics review board/process; Audit trail/logging; Version control for models and data; Access control policies; Compliance with national data protection laws; Regular third-party audits; Community advisory board |
| Q-PO-12 | post-govern-engage | likert-5 | always | Fairness & Non-discrimination | (none) |
| Q-PO-13 | post-govern-engage | likert-5 | always | Sustainability | (none) |
| Q-PO-14 | post-govern-engage | likert-5 | always | Safety & Security | (none) |
| Q-PO-15 | post-govern-engage | likert-5 | always | Transparency & Explainability | (none) |
| Q-PO-20 | post-govern-engage | likert-5 | always | Multi-stakeholder Collaboration | (none) |
| Q-PO-21 | post-govern-engage | likert-5 | always | Awareness & Literacy | (none) |
| Q-PO-22 | post-govern-engage | likert-5 | always | Transparency & Explainability | (none) |
| Q-PO-23 | post-govern-engage | likert-5 | always | Reproducibility & Accountability | (none) |
| Q-PO-24 | post-govern-engage | likert-5 | always | Fairness & Non-discrimination | (none) |

The questions are in the order in which the pages show them.

## The order of the controls

C-01, C-02, C-03, C-04, C-05, C-06, C-07, C-08, C-09, C-10, C-11, C-12, C-13, C-14, C-15, C-16, C-17, C-18, C-19, C-20, C-21, C-22, C-23, C-24, C-25, C-26, C-27, C-28.

## The risk areas

### PP-01 The Case for Using AI

Stage: pre-processing. Principle: Proportionality & Do Not Harm.

| Text | Wording |
|---|---|
| Description | Whether AI is the right way to meet the need. It covers the problem to solve, the simpler options, the views the team needs, and the likely costs and effects on people. |
| Context (pages call it "Examples") | Deep learning on a small dataset where a basic statistical model may do as well. A machine learning system where a fixed rule or a simple dashboard may meet the need. |
| Introduced (not on a page) | When the problem is defined, if the team settles on AI before comparing it with simpler options. |
| Exposed (not on a page) | Comparing the system with a simpler method on the same data can show little or no gain. Adding up its costs can show that they outweigh the benefit. |
| Mitigated (not on a page) | A written problem statement, a comparison with simpler options, a weighing of costs and likely effects, and consultation with the people concerned, all before building. |
| Reference 1 | Selbst, A. D., boyd, d., Friedler, S. A., Venkatasubramanian, S., & Vertesi, J. (2019). Fairness and Abstraction in Sociotechnical Systems. FAT* '19. |
| Reference 1: DOI | 10.1145/3287560.3287598 |
| Reference 1: link | https://doi.org/10.1145/3287560.3287598 |
| Reference 1: why it is here | Identifies the Solutionism Trap — the assumption that technology is the appropriate tool to solve a social problem. Directly names and explains the mechanism of techno-solutionism in AI. |
| Reference 2 | Schwartz, R., Vassilev, A., Greene, K., Perine, L., Burt, A., & Hall, P. (2022). Towards a Standard for Identifying and Managing Bias in Artificial Intelligence. NIST Special Publication 1270. |
| Reference 2: DOI | 10.6028/NIST.SP.1270 |
| Reference 2: link | https://doi.org/10.6028/NIST.SP.1270 |
| Reference 2: why it is here | Section 2.3 describes the belief that technology alone can solve a problem, asks whether it is a solution at all, and advises writing down the real-world value expected of an AI system. |
| Reference 3 | Christodoulou, E., Ma, J., Collins, G. S., Steyerberg, E. W., Verbakel, J. Y., & Van Calster, B. (2019). A systematic review shows no performance benefit of machine learning over logistic regression for clinical prediction models. Journal of Clinical Epidemiology, 110, 12-22. |
| Reference 3: DOI | 10.1016/j.jclinepi.2019.02.004 |
| Reference 3: link | https://doi.org/10.1016/j.jclinepi.2019.02.004 |
| Reference 3: why it is here | Reviewed 71 studies of clinical prediction. Where comparisons were at low risk of bias, machine learning did no better on average than logistic regression. |

### PP-02 Data Quality and Rare Cases

Stage: pre-processing. Principle: Fairness & Non-discrimination.

| Text | Wording |
|---|---|
| Description | Whether the data suits the task. This area covers checks for problems such as missing, duplicate or unusual values, how relevant and recent the data is, and whether it has enough examples of the rare cases the system will meet. |
| Context (pages call it "Examples") | Records missing for some clinics or months. Data collected before a change in equipment or practice. A rare disease with only a handful of images. |
| Introduced (not on a page) | When data is collected, when it is reused for a purpose it was not gathered for, or when old records are taken as current. |
| Exposed (not on a page) | Testing the model on rare cases, or on recent data, can show more errors there than on the rest. |
| Mitigated (not on a page) | Checks for missing, duplicate and unusual values, a check of the period the data covers, a count of rare cases, and more collection where there are too few. |
| Reference 1 | Sambasivan, N., et al. (2021). 'Everyone wants to do the model work, not the data work': Data Cascades in High-Stakes AI. CHI '21. |
| Reference 1: DOI | 10.1145/3411764.3445518 |
| Reference 1: link | https://doi.org/10.1145/3411764.3445518 |
| Reference 1: why it is here | Interviews with 53 AI practitioners in India, East and West Africa and the United States. Describes how neglected data work causes problems that surface late, and why that work is undervalued. |
| Reference 2 | Nestor, B., McDermott, M. B. A., Boag, W., Berner, G., Naumann, T., Hughes, M. C., Goldenberg, A., & Ghassemi, M. (2019). Feature Robustness in Non-stationary Health Records: Caveats to Deployable Model Performance in Common Clinical Machine Learning Tasks. arXiv:1908.00690. |
| Reference 2: DOI | 10.48550/arXiv.1908.00690 |
| Reference 2: link | https://arxiv.org/abs/1908.00690 |
| Reference 2: why it is here | Models trained on older hospital records did worse on later years, most of all after the hospital changed its record-keeping system in 2008. |

### PP-03 Fair Treatment and Past Decisions

Stage: pre-processing. Principle: Fairness & Non-discrimination.

| Text | Wording |
|---|---|
| Description | Whether the data or the system could carry past unfair treatment forward. It covers the groups who could be harmed, past decisions recorded in the data, and inputs that can stand in for a sensitive attribute. |
| Context (pages call it "Examples") | Clinic records that show who reached care, not who needed it. Past lending or hiring decisions that turned some groups away. A village name or a phone type that hints at ethnicity or income. |
| Introduced (not on a page) | When records of past decisions are used as training data, because they describe how people were treated and not only what they needed. |
| Exposed (not on a page) | Comparing the outputs with a separate measure of need, group by group, can show that the system repeats an earlier pattern. |
| Mitigated (not on a page) | Naming the groups who could be harmed, studying how past decisions were made, testing inputs that can stand in for a sensitive attribute, and changing labels, inputs or use because of what is found. |
| Reference 1 | Obermeyer, Z., Powers, B., Vogeli, C., & Mullainathan, S. (2019). Dissecting racial bias in an algorithm used to manage the health of populations. Science, 366(6464), 447-453. |
| Reference 1: DOI | 10.1126/science.aax2342 |
| Reference 1: link | https://doi.org/10.1126/science.aax2342 |
| Reference 1: why it is here | A health algorithm predicted cost in place of illness. Less money was spent on caring for Black patients than for White patients, so among patients given the same prediction, Black patients were sicker. |
| Reference 2 | Suresh, H., & Guttag, J. (2021). A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle. EAAMO '21. |
| Reference 2: DOI | 10.1145/3465416.3483305 |
| Reference 2: link | https://doi.org/10.1145/3465416.3483305 |
| Reference 2: why it is here | Section 3.1 explains that data can be measured and sampled correctly and still carry past unfairness into a system. |

### PP-04 People the System Affects

Stage: pre-processing. Principle: Fairness & Non-discrimination.

| Text | Wording |
|---|---|
| Description | Who the system affects and how, and whether its data describes people like those it will serve. |
| Context (pages call it "Examples") | A model trained on patients at city hospitals and used in rural clinics. Speech recognition trained mostly on one accent and used by speakers of another. |
| Introduced (not on a page) | At design, when the people the team has in mind differ from the people who will use the system or be affected by it. |
| Exposed (not on a page) | Testing with people or records from the place of use can show more errors there than in the original tests. |
| Mitigated (not on a page) | Listing the groups affected and the effect on each, comparing the data with the people to be served, and testing in the place of use. |
| Reference 1 | Buolamwini, J., & Gebru, T. (2018). Gender Shades: Intersectional Accuracy Disparities in Commercial Gender Classification. Proceedings of Machine Learning Research, 81, 77-91. |
| Reference 1: DOI | (none) |
| Reference 1: link | https://proceedings.mlr.press/v81/buolamwini18a.html |
| Reference 1: why it is here | Two face image benchmarks were mostly of lighter-skinned people (79.6% and 86.2%). Three commercial systems made most errors on darker-skinned women, up to 34.7%, against at most 0.8% for lighter-skinned men. |
| Reference 2 | Koenecke, A., Nam, A., Lake, E., Nudell, J., Quartey, M., Mengesha, Z., Toups, C., Rickford, J. R., Jurafsky, D., & Goel, S. (2020). Racial disparities in automated speech recognition. Proceedings of the National Academy of Sciences, 117(14), 7684-7689. |
| Reference 2: DOI | 10.1073/pnas.1915768117 |
| Reference 2: link | https://doi.org/10.1073/pnas.1915768117 |
| Reference 2: why it is here | Five commercial speech recognition systems made nearly twice as many word errors for Black speakers as for White speakers in the United States (average word error rate 0.35 against 0.19). |

### PP-05 Data Collection and Sampling

Stage: pre-processing. Principle: Proportionality & Do Not Harm.

| Text | Wording |
|---|---|
| Description | How the data was gathered and chosen, who or what that leaves out, and how the data was split for testing. |
| Context (pages call it "Examples") | Recordings from smartphone owners only. Records from the clinics that are easiest to reach. Test records from the same patients as the training records. |
| Introduced (not on a page) | When the team decides where the data comes from, how people or records are selected, and how the data is split. |
| Exposed (not on a page) | Testing on groups or places that were sampled little can show more errors there. |
| Mitigated (not on a page) | A written record of sources and selection, a sampling plan that includes people who are hard to reach, a check of who is missing, and test data kept apart from training data. |
| Reference 1 | Suresh, H., & Guttag, J. (2021). A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle. EAAMO '21. |
| Reference 1: DOI | 10.1145/3465416.3483305 |
| Reference 1: link | https://doi.org/10.1145/3465416.3483305 |
| Reference 1: why it is here | Separates the people a dataset aims to describe, the people actually sampled and the people the system is used on, and shows how limited or uneven sampling can leave some of them poorly covered. |
| Reference 2 | Gebru, T., Morgenstern, J., Vecchione, B., et al. (2021). Datasheets for Datasets. Communications of the ACM, December 2021. |
| Reference 2: DOI | 10.48550/arXiv.1803.09010 |
| Reference 2: link | https://arxiv.org/abs/1803.09010 |
| Reference 2: why it is here | Lists the questions a record of a dataset should answer, including how the data was collected, who collected it and how the sample was chosen. |

### PP-06 Privacy, Consent and Data Rules

Stage: pre-processing. Principle: Safety & Security.

| Text | Wording |
|---|---|
| Description | Whether there is informed consent or another lawful ground for the planned uses of personal data, whether people can be identified from it, and who may use, share and keep the data. |
| Context (pages call it "Examples") | Consent given for one study and then relied on to train a model for a different use, without checking that the consent or the ethics approval covers it. A shared file with names removed but village, age and diagnosis left in. Data kept on a foreign cloud service or on personal laptops without safeguards. |
| Introduced (not on a page) | When data is collected, stored or shared before the team has settled who may use it, for what and for how long. |
| Exposed (not on a page) | Checking a shared file can show that a person could be singled out from a few details. Checking the consent record can show a use that people did not agree to. |
| Mitigated (not on a page) | Consent or another lawful ground covering the planned uses, identifying details removed or replaced and checked, access open only to named roles, safeguards for storage and sharing, and a written record of the applicable rules, approvals and registrations. |
| Reference 1 | Rocher, L., Hendrickx, J. M., & de Montjoye, Y.-A. (2019). Estimating the success of re-identifications in incomplete datasets using generative models. Nature Communications, 10, 3069. |
| Reference 1: DOI | 10.1038/s41467-019-10933-3 |
| Reference 1: link | https://doi.org/10.1038/s41467-019-10933-3 |
| Reference 1: why it is here | Estimates with a statistical model that 99.98% of Americans could be correctly re-identified in any dataset using 15 demographic attributes, even when the dataset is incomplete. |
| Reference 2 | Council for International Organizations of Medical Sciences (CIOMS). (2016). International Ethical Guidelines for Health-related Research Involving Humans, fourth edition. |
| Reference 2: DOI | 10.56759/rgxl7405 |
| Reference 2: link | https://cioms.ch/publications/product/international-ethical-guidelines-for-health-related-research-involving-humans/ |
| Reference 2: why it is here | Guideline 12 covers how health research data is collected, stored and used, including consent for later use and the rules an institution needs. |

### PP-07 Labels and Expert Review

Stage: pre-processing. Principle: Fairness & Non-discrimination.

| Text | Wording |
|---|---|
| Description | Whether the labels are right and given in the same way throughout, and whether people who know the field have reviewed the data and its labels. |
| Context (pages call it "Examples") | Two annotators who label the same sentence differently. A diagnosis code used one way at one clinic and another way elsewhere. Transcribers who write the same spoken word in different ways. |
| Introduced (not on a page) | When data is labelled, if the guidelines are unclear, annotators disagree, or nobody involved knows the field well enough. |
| Exposed (not on a page) | Checking a sample of the labels again can show errors, and correcting them can change which model looks best. |
| Mitigated (not on a page) | Clear labelling guidelines, a share of items labelled twice, a measure of agreement, and a review of the data and labels by people who know the field. |
| Reference 1 | Northcutt, C. G., Athalye, A., & Mueller, J. (2021). Pervasive Label Errors in Test Sets Destabilize Machine Learning Benchmarks. NeurIPS 2021, Track on Datasets and Benchmarks. |
| Reference 1: DOI | 10.48550/arXiv.2103.14749 |
| Reference 1: link | https://arxiv.org/abs/2103.14749 |
| Reference 1: why it is here | Estimates label errors at 3.3% or more on average across the test sets of 10 widely used datasets, and shows that correcting them can change which model looks best. |
| Reference 2 | Artstein, R., & Poesio, M. (2008). Inter-Coder Agreement for Computational Linguistics. Computational Linguistics, 34(4), 555-596. |
| Reference 2: DOI | 10.1162/coli.07-034-R2 |
| Reference 2: link | https://aclanthology.org/J08-4004/ |
| Reference 2: why it is here | Surveys ways to measure agreement between annotators, and explains that good agreement is needed for trustworthy labels but does not show that they are right. |

### IP-01 Model Results Across Groups of People

Stage: in-processing. Principle: Fairness & Non-discrimination.

| Text | Wording |
|---|---|
| Description | Whether the model works as well for each group of people it affects, and whether its errors fall more heavily on some groups. A difference between groups is a reason to look closer. It does not by itself show unfair treatment. |
| Context (pages call it "Examples") | A speech recogniser that makes more errors for speakers of one dialect. A screening tool that misses more cases in one age group or district. A model that wrongly flags people from one area more often than others. |
| Introduced (not on a page) | A difference can arise in training, when the model learns most from the groups with most data or is tuned for an average that hides the rest. It can also come from the data, the labels or the decision threshold. |
| Exposed (not on a page) | Comparing results by group, with enough cases in each, can show that the model works less well, or makes a more harmful kind of error, for some groups. |
| Mitigated (not on a page) | Measure results by group and choose fairness measures that fit the use. If a gap is found, improve the data, adjust the model or its threshold, limit where it is used, or do not deploy it. |
| Reference 1 | Hardt, M., Price, E., & Srebro, N. (2016). Equality of Opportunity in Supervised Learning. NeurIPS 2016. |
| Reference 1: DOI | 10.48550/arXiv.1610.02413 |
| Reference 1: link | https://arxiv.org/abs/1610.02413 |
| Reference 1: why it is here | Introduced equalized odds and equality of opportunity as formal fairness constraints with practical post-processing methods. |
| Reference 2 | Barocas, S., Guo, A., Kamar, E., Krones, J., Morris, M. R., Wortman Vaughan, J., Wadsworth, W. D., & Wallach, H. (2021). Designing Disaggregated Evaluations of AI Systems: Choices, Considerations, and Tradeoffs. AIES '21. |
| Reference 2: DOI | 10.1145/3461702.3462610 |
| Reference 2: link | https://doi.org/10.1145/3461702.3462610 |
| Reference 2: why it is here | Sets out the choices behind comparing performance by group, including which groups, what data, and how to allow for chance. |
| Reference 3 | Asiedu, M., Dieng, A., Haykel, I., Rostamzadeh, N., Pfohl, S., Nagpal, C., Nagawa, M., Oppong, A., Koyejo, S., & Heller, K. (2024). The Case for Globalizing Fairness: A Mixed Methods Study on Colonialism, AI, and Health in Africa. In EAAMO '24. |
| Reference 3: DOI | 10.1145/3689904.3694708 |
| Reference 3: link | https://arxiv.org/abs/2403.03357 |
| Reference 3: why it is here | Proposes which differences between people matter for fairness in African health applications, such as ethnicity, language, and rural or urban location. |

### IP-02 Pooling and Splitting Data

Stage: in-processing. Principle: Fairness & Non-discrimination.

| Text | Wording |
|---|---|
| Description | How data from different groups, places or languages is pooled, and how it is split for training and testing. This area covers whether pooling hides differences, whether one model suits everyone, whether the training and test data overlap, and how the test data differs from the data met in use. |
| Context (pages call it "Examples") | Speech from several accents or languages pooled to train one model. Records from city and rural clinics combined without looking at each. The same patient in both the training data and the test data. |
| Introduced (not on a page) | When data from different sources is combined, when it is split, and when one model is chosen for everyone. |
| Exposed (not on a page) | Comparing patterns inside each group with the overall pattern can show differences that pooling hid. Looking for the same people or records on both sides of a split can show overlap. |
| Mitigated (not on a page) | Results and patterns checked within each group, one shared model compared with separate ones, and splits that keep all records of one person on the same side. |
| Reference 1 | Suresh, H., & Guttag, J. (2021). A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle. EAAMO '21. |
| Reference 1: DOI | 10.1145/3465416.3483305 |
| Reference 1: link | https://doi.org/10.1145/3465416.3483305 |
| Reference 1: why it is here | Formally defines aggregation bias as a distinct harm type where pooling heterogeneous data masks subgroup differences. |
| Reference 2 | Mehrabi, N., Morstatter, F., Saxena, N., Lerman, K., & Galstyan, A. (2019). A Survey on Bias and Fairness in Machine Learning. arXiv:1908.09635. |
| Reference 2: DOI | 10.48550/arXiv.1908.09635 |
| Reference 2: link | https://arxiv.org/abs/1908.09635 |
| Reference 2: why it is here | Section 3.1.1 explains how one model for different groups may not suit all of them, and how a pattern in pooled data can disappear or reverse inside each group. |

### IP-03 Model Choice, Explanation and Limits

Stage: in-processing. Principle: Transparency & Explainability.

| Text | Wording |
|---|---|
| Description | Why this type of model was chosen, and what its predictions rest on. This area covers comparison with simpler models, what drives the predictions, whether the model relies on shortcuts in the data, and what users are told about its limits. |
| Context (pages call it "Examples") | A large neural network used where no simpler model was tried. A chest X-ray model that could tell which hospital an image came from. A screening tool whose users are not told which patients it was never tested on. |
| Introduced (not on a page) | When a type of model is chosen without comparing simpler ones, and when nobody records what the model relies on. |
| Exposed (not on a page) | Going through explanations of single predictions with people who know the field can show that the model relies on something unrelated to the task. Comparison with a simpler model can show how much the extra complexity adds. |
| Mitigated (not on a page) | Comparison with simple models, a model people can follow directly where it does well enough, checks of what drives predictions, and a model card that states limits. |
| Reference 1 | Rudin, C. (2019). Stop explaining black box machine learning models for high stakes decisions and use interpretable models instead. Nature Machine Intelligence, 1(5). |
| Reference 1: DOI | 10.1038/s42256-019-0048-x |
| Reference 1: link | https://doi.org/10.1038/s42256-019-0048-x |
| Reference 1: why it is here | Argues for interpretable models in place of explained black boxes when decisions are high-stakes, and against the idea that this must cost accuracy. |

### IP-04 Evaluation Methods and Measures

Stage: in-processing. Principle: Reproducibility & Accountability.

| Text | Wording |
|---|---|
| Description | How the model is evaluated, and whether the measures suit its use. This area covers the kinds of errors the model makes, which of them cost people most, how far the results can be trusted, and whether the model's confidence is right. |
| Context (pages call it "Examples") | A disease that 1 person in 100 has, where a model that never finds it is still right 99 times in 100. A speech measure that counts a wrong dose the same as a wrong filler word. Two close models compared on a single test split. |
| Introduced (not on a page) | When measures are chosen by habit, before anyone asks which errors matter most in use. |
| Exposed (not on a page) | Counting each kind of error apart, and comparing the model's confidence with how often it is right, can show problems that one overall figure hides. |
| Mitigated (not on a page) | Measures chosen by what each error costs, more than one measure, results given with their uncertainty, and a check of the model's confidence. |
| Reference 1 | Kleinberg, J., Mullainathan, S., & Raghavan, M. (2017). Inherent Trade-Offs in the Fair Determination of Risk Scores. ITCS '17. |
| Reference 1: DOI | 10.4230/LIPIcs.ITCS.2017.43 |
| Reference 1: link | https://doi.org/10.4230/LIPIcs.ITCS.2017.43 |
| Reference 1: why it is here | Proves that three fairness conditions for risk predictions cannot all hold at once, unless the groups have equal base rates or prediction is perfect. Teams may therefore have to choose which condition matters most. |
| Reference 2 | Maier-Hein, L., Reinke, A., Godau, P., et al. (2022). Metrics reloaded: Recommendations for image analysis validation. arXiv:2206.01653. |
| Reference 2: DOI | 10.48550/arXiv.2206.01653 |
| Reference 2: link | https://arxiv.org/abs/2206.01653 |
| Reference 2: why it is here | Finds that measures used for biomedical image analysis often do not reflect what matters in the field, and gives a guide to choosing measures from the problem. |

### IP-05 Tests Under Change and Attack

Stage: in-processing. Principle: Safety & Security.

| Text | Wording |
|---|---|
| Description | How the model behaves when inputs or conditions differ from its training data. This area covers tests on noisy, incomplete or unusual inputs, tests on data from a later time, and attempts to trick the model. |
| Context (pages call it "Examples") | A speech model trained on clear recordings and used in a noisy clinic. A model built on hospital records from before the record system changed. An image altered so slightly that people see no difference, which the model then labels wrongly. |
| Introduced (not on a page) | When the training and test data come from the same source and period, and nobody tests beyond them. |
| Exposed (not on a page) | Tests on changed inputs, on data from another place and on later data can show results that fall below those on the original test set. |
| Mitigated (not on a page) | Tests with realistic noise and missing values, tests on data from other places and later times, attempts to trick the model, and written limits on where it may be used. |
| Reference 1 | Koh, P. W., Sagawa, S., et al. (2021). WILDS: A Benchmark of in-the-Wild Distribution Shifts. ICML 2021. |
| Reference 1: DOI | 10.48550/arXiv.2012.07421 |
| Reference 1: link | https://arxiv.org/abs/2012.07421 |
| Reference 1: why it is here | A benchmark of 10 datasets with shifts met in practice, such as between hospitals, between camera traps, and across time and place in satellite images. Standard training did clearly worse on the shifted data. |
| Reference 2 | Nestor, B., McDermott, M. B. A., Boag, W., Berner, G., Naumann, T., Hughes, M. C., Goldenberg, A., & Ghassemi, M. (2019). Feature Robustness in Non-stationary Health Records: Caveats to Deployable Model Performance in Common Clinical Machine Learning Tasks. arXiv:1908.00690. |
| Reference 2: DOI | 10.48550/arXiv.1908.00690 |
| Reference 2: link | https://arxiv.org/abs/1908.00690 |
| Reference 2: why it is here | Models trained on older hospital records did worse on later ones, most of all after the hospital changed its record system. |

### IP-06 Model Records and Versions

Stage: in-processing. Principle: Reproducibility & Accountability.

| Text | Wording |
|---|---|
| Description | What is kept so that others can repeat the work and see what changed. This area covers the code, data, settings and software behind each trained model, a model card that matches the current model, and a history of versions. |
| Context (pages call it "Examples") | Settings found by trial and never written down. A data file replaced by a newer one under the same name. A model card that describes an earlier version of the model. |
| Introduced (not on a page) | When code, data or settings change during development and the change is not recorded. |
| Exposed (not on a page) | Asking someone who was not involved to repeat the training from the records alone can show what is missing from them. |
| Mitigated (not on a page) | Version control for code and data, a saved record of each training run with its settings and random seeds, and a model card updated with each new model. |
| Reference 1 | Kapoor, S., & Narayanan, A. (2023). Leakage and the Reproducibility Crisis in Machine-Learning-Based Science. Patterns, 4(9). |
| Reference 1: DOI | 10.1016/j.patter.2023.100804 |
| Reference 1: link | https://doi.org/10.1016/j.patter.2023.100804 |
| Reference 1: why it is here | Surveys published work and finds data leakage in 17 scientific fields, affecting 294 papers, and links it to a reproducibility crisis in science that uses machine learning. |
| Reference 2 | Pineau, J., Vincent-Lamarre, P., Sinha, K., et al. (2020). Improving Reproducibility in Machine Learning Research: A Report from the NeurIPS 2019 Reproducibility Program. arXiv:2003.12206. |
| Reference 2: DOI | 10.48550/arXiv.2003.12206 |
| Reference 2: link | https://arxiv.org/abs/2003.12206 |
| Reference 2: why it is here | Explains reproducibility as getting similar results from the same code and data, and presents a checklist that authors fill in when they submit a paper. |

### IP-07 Data Checks During Processing

Stage: in-processing. Principle: Safety & Security.

| Text | Wording |
|---|---|
| Description | Whether data is checked each time it is moved, merged or changed. This area covers checks for records that are lost, duplicated or altered on the way, and a written account of what the checks found. |
| Context (pages call it "Examples") | Patient records merged from two hospitals that code the same field differently. Names in local languages garbled by the wrong text encoding. A broken step that writes -1 for a missing value, which training then accepts as a number. |
| Introduced (not on a page) | When data is exported, joined, cleaned or converted without a check after each step. |
| Exposed (not on a page) | Comparing counts and sample records before and after each step can show what was lost or altered. The model's results alone may drop only a little, so the damage can go unnoticed. |
| Mitigated (not on a page) | Rules for what valid data looks like, counts compared before and after each step, limits on who can change the data, and a log of changes. |
| Reference 1 | Sculley, D., et al. (2015). Hidden Technical Debt in Machine Learning Systems. NeurIPS 2015. |
| Reference 1: DOI | (none) |
| Reference 1: link | https://papers.nips.cc/paper/2015/hash/86df7dcfd896fcaf2674f757a2463eba-Abstract.html |
| Reference 1: why it is here | Describes how data preparation can grow into a tangle of steps that is hard to test, and says that some testing of input data is critical to a working system. |
| Reference 2 | Breck, E., Polyzotis, N., Roy, S., Whang, S. E., & Zinkevich, M. (2019). Data Validation for Machine Learning. Proceedings of the 2nd SysML Conference. |
| Reference 2: DOI | (none) |
| Reference 2: link | https://mlsys.org/Conferences/2019/doc/2019/167.pdf |
| Reference 2: why it is here | Shows how a small data error can slip into training and lower results without anyone noticing, and describes checking data against written expectations at each stage. |

### PO-01 Performance in Real Use

Stage: post-processing. Principle: Reproducibility & Accountability.

| Text | Wording |
|---|---|
| Description | How well the system works once people use it, and whether it goes on working. It covers a staged start, results for different groups and places, regular checks, and plans for retraining or stopping the system. |
| Context (pages call it "Examples") | A language model trained on older text, which meets new words and events. A health model used after the hospital changes how it keeps records. A chest X-ray model used at a hospital whose images were not in its training data. |
| Introduced (not on a page) | When the system is released, if nobody has settled who will check its results, how often, and what to do when they get worse. |
| Exposed (not on a page) | Comparing recent results with those from before release can show more errors than before, overall or for one group. |
| Mitigated (not on a page) | Regular checks of performance and input data, results split by group, a staged start, and a written plan for retraining or stopping the system. |
| Reference 1 | Lu, J., et al. (2019). Learning under Concept Drift: A Review. IEEE TKDE, 31(12). |
| Reference 1: DOI | 10.1109/TKDE.2018.2876857 |
| Reference 1: link | https://doi.org/10.1109/TKDE.2018.2876857 |
| Reference 1: why it is here | Most comprehensive concept drift review covering detection methods, understanding framework, and adaptation strategies. |
| Reference 2 | Lazaridou, A., Kuncoro, A., Gribovskaya, E., et al. (2021). Mind the Gap: Assessing Temporal Generalization in Neural Language Models. Advances in Neural Information Processing Systems 34 (NeurIPS 2021). arXiv:2102.01951. |
| Reference 2: DOI | 10.48550/arXiv.2102.01951 |
| Reference 2: link | https://arxiv.org/abs/2102.01951 |
| Reference 2: why it is here | Language models did worse on text written after their training period, and worse still as time went on. A larger model did not solve this by itself. |

### PO-02 Human Oversight of the System

Stage: post-processing. Principle: Awareness & Literacy.

| Text | Wording |
|---|---|
| Description | How people review what the system produces and overrule it when it is wrong, and what the system does with inputs unlike those it was built on. |
| Context (pages call it "Examples") | A nurse who disagrees with a suggested diagnosis and has no way to record it. A reviewer with too many flagged images to look at each one properly. A machine translation that is published before a speaker of the language has read it. |
| Introduced (not on a page) | When the use of the system is planned, if nobody decides who reviews its outputs, when, and with what power to change them. |
| Exposed (not on a page) | Looking back at past cases can show wrong outputs that people acted on without questioning them. |
| Mitigated (not on a page) | A person in a set role with the time and authority to overrule outputs, a record of each override, and safe, tested handling of unusual inputs. |
| Reference 1 | Parasuraman, R., & Manzey, D. H. (2010). Complacency and Bias in Human Use of Automation: An Attentional Integration. Human Factors, 52(3), 381-410. |
| Reference 1: DOI | 10.1177/0018720810376055 |
| Reference 1: link | https://doi.org/10.1177/0018720810376055 |
| Reference 1: why it is here | Reviews studies of people working with automated systems and decision aids. Beginners and experts alike made errors when an aid was wrong, and training or instructions did not prevent it. |
| Reference 2 | Green, B. (2022). The Flaws of Policies Requiring Human Oversight of Government Algorithms. Computer Law & Security Review, 45, 105681. |
| Reference 2: DOI | 10.1016/j.clsr.2022.105681 |
| Reference 2: link | https://arxiv.org/abs/2109.05067 |
| Reference 2: why it is here | Surveys policies that ask people to oversee government algorithms. Argues that people often cannot do what the policies expect, so oversight should be shown to work before it is relied on. |

### PO-03 Responsibility and Governance

Stage: post-processing. Principle: Reproducibility & Accountability.

| Text | Wording |
|---|---|
| Description | Who answers for the system and how decisions about it are made. It covers named responsibilities, governance measures, internal sign-offs and outside approvals, regular reviews, and written plans for harm and for retiring the system. |
| Context (pages call it "Examples") | A model built by a university and run by a hospital, with no agreement on who acts when an output is wrong. A project whose funding ends while people still use its system. A research assistant who leaves, and nobody else knows who may stop the system. |
| Introduced (not on a page) | When several people or organisations build and run a system without agreeing who decides and who answers for what. |
| Exposed (not on a page) | When something goes wrong, each person or organisation may expect another one to act. |
| Mitigated (not on a page) | A table of who is responsible for each part, a written plan for when things go wrong, a schedule of reviews, and agreed conditions for retiring the system. |
| Reference 1 | Raji, I. D., et al. (2020). Closing the AI Accountability Gap: Defining an End-to-End Framework for Internal Algorithmic Auditing. FAT* '20. |
| Reference 1: DOI | 10.1145/3351095.3372873 |
| Reference 1: link | https://doi.org/10.1145/3351095.3372873 |
| Reference 1: why it is here | Introduced SMACTR framework for end-to-end internal algorithmic auditing. Explains what the accountability gap looks like and provides a framework for closing it. |
| Reference 2 | National Institute of Standards and Technology (2023). Artificial Intelligence Risk Management Framework (AI RMF 1.0). NIST AI 100-1. |
| Reference 2: DOI | 10.6028/NIST.AI.100-1 |
| Reference 2: link | https://doi.org/10.6028/NIST.AI.100-1 |
| Reference 2: why it is here | Its GOVERN and MANAGE parts ask for documented roles, safe ways to retire a system, monitoring after release, and a way to track and respond to incidents. |

### PO-04 User Understanding and Access

Stage: post-processing. Principle: Awareness & Literacy.

| Text | Wording |
|---|---|
| Description | Whether the people who use the system can reach it, understand its outputs and limits, and fit it into their work. It covers training, how outputs are shown, who might be left out, and what the people who decide on or run the system are told. |
| Context (pages call it "Examples") | A nurse shown a probability without being told what it means. A chatbot that needs a smartphone and a steady connection. A transcription tool whose errors take staff longer to correct than typing the notes would have taken. |
| Introduced (not on a page) | When the release is planned without asking who will use the system, what they already know, and what they need in order to use it. |
| Exposed (not on a page) | Watching people use the system, or asking them what an output means, can show that they rely on it too much or too little. |
| Mitigated (not on a page) | Training suited to each kind of user, outputs explained in plain words, a written briefing on use and limits, and another way to get the service for people who cannot use the system. |
| Reference 1 | Long, D., & Magerko, B. (2020). What is AI Literacy? Competencies and Design Considerations. CHI '20. |
| Reference 1: DOI | 10.1145/3313831.3376727 |
| Reference 1: link | https://doi.org/10.1145/3313831.3376727 |
| Reference 1: why it is here | Definitive AI literacy framework identifying 17 competencies across 5 themes with 16 design considerations. |
| Reference 2 | Lee, M. H., Choo, S. X. Y., & Thilarajah, S. D/O (2024). Improving Health Professionals' Onboarding with AI and XAI for Trustworthy Human-AI Collaborative Decision Making. arXiv:2405.16424. |
| Reference 2: DOI | 10.48550/arXiv.2405.16424 |
| Reference 2: link | https://arxiv.org/abs/2405.16424 |
| Reference 2: why it is here | Interviews with health professionals and students about being introduced to an AI system. They wanted to know its practical benefits and to try it out, not only to see its performance figures. |

### PO-05 Environmental Impact

Stage: post-processing. Principle: Sustainability.

| Text | Wording |
|---|---|
| Description | The energy used to train and run the system, and its effect on the environment. |
| Context (pages call it "Examples") | Many training runs to tune one model, where a smaller model might do. A speech service that runs on servers all day. The same training run in a place where electricity comes mostly from coal or diesel, and in one where it comes from water or sun. |
| Introduced (not on a page) | When the model and the computers it runs on are chosen without an estimate of the energy they will use. |
| Exposed (not on a page) | Measuring energy use in training and in use can show that it is higher than planned, or high for what the system adds. |
| Mitigated (not on a page) | An estimate before building, measured energy use in training and in use, a comparison with smaller models, and a choice of where to train. |
| Reference 1 | Strubell, E., Ganesh, A., & McCallum, A. (2019). Energy and Policy Considerations for Deep Learning in NLP. ACL 2019. |
| Reference 1: DOI | 10.18653/v1/P19-1355 |
| Reference 1: link | https://doi.org/10.18653/v1/P19-1355 |
| Reference 1: why it is here | Estimates the energy, cost and emissions of training language models, and asks authors to report training time. Patterson et al. (2021) found its largest estimate, for one model search, far too high. |
| Reference 2 | Patterson, D., Gonzalez, J., Le, Q., Liang, C., Munguia, L.-M., Rothchild, D., So, D., Texier, M., & Dean, J. (2021). Carbon Emissions and Large Neural Network Training. arXiv:2104.10350. |
| Reference 2: DOI | 10.48550/arXiv.2104.10350 |
| Reference 2: link | https://arxiv.org/abs/2104.10350 |
| Reference 2: why it is here | Shows how the model, the data centre and the machines change the emissions of training. Puts the emissions of one published model search 88 times lower than Strubell et al. had estimated. |

### PO-06 Community Feedback and Human Review

Stage: post-processing. Principle: Multi-stakeholder Collaboration.

| Text | Wording |
|---|---|
| Description | Ways for users and the people affected to report problems, ask for a decision to be reviewed and take part in design, and what the team does with what they say. |
| Context (pages call it "Examples") | A patient turned away after an automated check, with nobody named to ask. An error report form that exists only in English. Community members asked for their views when the design can no longer change. |
| Introduced (not on a page) | When the system is designed without asking how people will report problems, who will answer them, and how their views can change the design. |
| Exposed (not on a page) | Talking to users and the people affected can bring up problems that never reached the team. |
| Mitigated (not on a page) | Ways to report that suit the people concerned, a person in a set role who replies, a simple way to ask for a review, and communities involved from the design stage. |
| Reference 1 | Alfrink, K., et al. (2022). Contestable AI by Design: Towards a Framework. Minds and Machines, 33(4). |
| Reference 1: DOI | 10.1007/s11023-022-09611-z |
| Reference 1: link | https://doi.org/10.1007/s11023-022-09611-z |
| Reference 1: why it is here | Most comprehensive design framework for building contestability into AI systems. Explains what feedback loops should look like and how to design them. |
| Reference 2 | Lyons, H., Velloso, E., & Miller, T. (2021). Conceptualising Contestability: Perspectives on Contesting Algorithmic Decisions. arXiv:2103.01774. |
| Reference 2: DOI | 10.48550/arXiv.2103.01774 |
| Reference 2: link | https://arxiv.org/abs/2103.01774 |
| Reference 2: why it is here | Studies public submissions on a proposed AI ethics framework in Australia. The submissions disagreed on what contesting a decision should involve, but saw it as a way to protect individuals. |

### PO-07 System Documentation

Stage: post-processing. Principle: Transparency & Explainability.

| Text | Wording |
|---|---|
| Description | Whether what is written about the system is enough for someone else to understand it and run it. Examples are a model card, a datasheet that describes the data, and notes on how to install and repair the system. |
| Context (pages call it "Examples") | A model file shared without a model card. A dataset whose collector has left and whose codes nobody can explain. A system that only one person knows how to restart. |
| Introduced (not on a page) | When writing things down is left to the end, or until the people who know the system have moved on. |
| Exposed (not on a page) | Asking someone outside the team to run the system from its documents alone can show what is missing from them. |
| Mitigated (not on a page) | A model card, a datasheet for each dataset, notes on how to install, run and repair the system, and a person in a set role who keeps them up to date. |
| Reference 1 | Mitchell, M., et al. (2019). Model Cards for Model Reporting. FAT* '19. |
| Reference 1: DOI | 10.1145/3287560.3287596 |
| Reference 1: link | https://doi.org/10.1145/3287560.3287596 |
| Reference 1: why it is here | Most widely adopted AI documentation standard covering intended use, performance metrics, limitations, and ethical considerations. |
| Reference 2 | Gebru, T., Morgenstern, J., Vecchione, B., et al. (2021). Datasheets for Datasets. Communications of the ACM, December 2021. |
| Reference 2: DOI | 10.48550/arXiv.1803.09010 |
| Reference 2: link | https://arxiv.org/abs/1803.09010 |
| Reference 2: why it is here | Proposes that every dataset come with a document on why it was made, what it contains, how it was collected and what it should be used for. |

## What each document prints

Each row is one field, in the order of the document. "Prints" says in words what stands there; numbered items print one after the other. "As signed" is the same as the software holds it.

An answer prints under its question, always with the names of its evidence and with who decided it. Where the question asks for parts of an answer, those print too, except beside a single tick. A "Not applicable" prints its reason code and its reason. "The whole answer" is the status, the reason, every tick of a list and the evidence, whatever the field asks for: when several fields read one question, the first prints the whole answer and the others only point to it.

### Data card

Stage of its own: pre-processing. Version of the template: 5.4.0.

| Field | Section | Label | Prints | The team can add words | As signed |
|---|---|---|---|---|---|
| DC-01 | Motivation | Purpose: why was this dataset created? | the whole answer to Q-PP-08 "Have you written down where your data comes from, how it was collected and why you chose it?" | no | record; questionId "Q-PP-08"; parts reason |
| DC-02 | Motivation | Dataset creators, and the project's institution and department | (1) what the team types when it makes the document (2) "Institution" from the project form, after the words "The project's institution:" (3) "Department" from the project form, after the words "The project's department:" | no | (1) typed (2) project; field "institution"; label "The project's institution" (3) project; field "department"; label "The project's department" |
| DC-03 | Motivation | Project funding, and who paid for the dataset | "Funding source" from the project form | yes | project; field "fundingSource" |
| DC-04 | Composition | What does one record in the dataset stand for? | what the team types when it makes the document | no | typed |
| DC-05 | Composition | How many records does the dataset hold? | (1) what the team types when it makes the document (2) "Dataset size" from the project form, after the words "Size on the project form:" | no | (1) typed (2) project; field "datasetSize"; label "Size on the project form" |
| DC-06 | Composition | Data types included | "Dataset type" from the project form | yes | project; field "datasetType" |
| DC-07 | Composition | Is this a sample or a full collection, how was it gathered, and who could be left out? | the answer to Q-PP-18 "Have you checked whether the way your data was collected could leave some people out?": the status, the reason | no | record; questionId "Q-PP-18"; parts status, reason |
| DC-08 | Composition | Target variable / labels | what the team types when it makes the document | no | typed |
| DC-09 | Composition | What is known about missing data? Which data quality checks does the team report? | the answer to Q-PP-16 "Which listed data quality checks have you run?": the status, the reason, the ticks | yes | record; questionId "Q-PP-16"; parts status, reason, options, evidence |
| DC-10 | Composition | Predefined splits (train/validation/test) | what the team types when it makes the document | no | typed |
| DC-11 | Collection process | How was the data collected? | (1) what the team types when it makes the document (2) only "See DC-01", where the answer to Q-PP-08 "Have you written down where your data comes from, how it was collected and why you chose it?" prints | no | (1) typed (2) record; questionId "Q-PP-08"; parts reason, evidence |
| DC-12 | Collection process | Who collected the data? | what the team types when it makes the document | no | typed |
| DC-13 | Collection process | Time period | (1) what the team types when it makes the document (2) the answer to Q-PP-20 "Have you checked whether your data is recent enough for the time your system will be used?": the status, the reason | no | (1) typed (2) record; questionId "Q-PP-20"; parts status, reason |
| DC-14 | Collection process | The project's country, and the places the data covers | "Country" from the project form | yes | project; field "country" |
| DC-15 | Collection process | Ethics review | the ethics review as the team types it when it makes the document: its state, the committee, the reference, the date, and why and by whom none was needed | no | typed; structured "ethics_approval" |
| DC-16 | Collection process | Informed consent or a recorded waiver | (1) the whole answer to Q-PP-GATE-SENSITIVE "Does your data contain information that could identify a person, or other sensitive personal information?" (2) the answer to Q-PP-13 "Have you obtained informed consent to collect and use your data?": the status, the reason | no | (1) record; questionId "Q-PP-GATE-SENSITIVE"; parts scope (2) record; questionId "Q-PP-13"; parts status, reason, evidence |
| DC-35 | Collection process | Personal or sensitive data, and de-identification | (1) only "See DC-16", where the answer to Q-PP-GATE-SENSITIVE "Does your data contain information that could identify a person, or other sensitive personal information?" prints (2) "Does the system use personal data?" from the project form, after the words "The system uses personal data:" (3) the answer to Q-PP-14 "Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation?": the status, the reason | no | (1) record; questionId "Q-PP-GATE-SENSITIVE"; parts scope (2) project; field "processesPersonalData"; label "The system uses personal data" (3) record; questionId "Q-PP-14"; parts status, reason |
| DC-17 | Preprocessing and labelling | What preprocessing or cleaning was applied? | what the team types when it makes the document | no | typed |
| DC-18 | Preprocessing and labelling | Is the raw (unprocessed) data available? | what the team types when it makes the document | no | typed |
| DC-19 | Preprocessing and labelling | How were labels assigned and by whom, and how were they checked? | the answer to Q-PP-12 "Have you checked that the labels in your data are correct and consistent?": the status, the reason | no | record; questionId "Q-PP-12"; parts status, reason, evidence |
| DC-20 | Preprocessing and labelling | What did experts say about the quality and relevance of the data? | the answer to Q-PP-23 "Have domain experts reviewed the quality and relevance of your data?": the status, the reason | no | record; questionId "Q-PP-23"; parts status, reason, evidence |
| DC-21 | Uses and restrictions | What problem is the project's system meant to solve? | the answer to Q-PP-02 "Have you defined the problem your system will solve, with its objectives and success measures?": the status, the reason | no | record; questionId "Q-PP-02"; parts status, reason |
| DC-22 | Uses and restrictions | Inappropriate uses | what the team types when it makes the document | no | typed |
| DC-23 | Uses and restrictions | Could the dataset's make-up harm future uses? Which bias checks were run, and what did they show? | (1) the answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?": the status, the reason (2) the answer to Q-PP-19 "Have you checked whether past patterns in your data reflect discrimination or systemic inequity?": the status, the reason (3) the answer to Q-PP-22 "Have you checked whether your data has enough examples of rare cases and conditions?": the status, the reason (4) the answer to Q-PP-17 "Which listed bias types have you assessed your data for?": the status, the reason, the ticks | yes | (1) record; questionId "Q-PP-09"; parts status, reason (2) record; questionId "Q-PP-19"; parts status, reason (3) record; questionId "Q-PP-22"; parts status, reason (4) record; questionId "Q-PP-17"; parts status, reason, options, evidence |
| DC-24 | Distribution and maintenance | Distribution method | what the team types when it makes the document | no | typed |
| DC-25 | Distribution and maintenance | Licence | what the team types when it makes the document | no | typed |
| DC-26 | Distribution and maintenance | Rules for using, sharing, storing and keeping the data | the whole answer to Q-PP-21 "Have you set rules for who can use your data, how it is shared and how long it is kept?" | no | record; questionId "Q-PP-21"; parts status, reason, evidence |
| DC-27 | Distribution and maintenance | Maintainer | what the team types when it makes the document | no | typed |
| DC-28 | Distribution and maintenance | Update frequency | what the team types when it makes the document | no | typed |
| DC-29 | Distribution and maintenance | Retention policy and versioning | (1) what the team types when it makes the document (2) only "See DC-26", where the answer to Q-PP-21 "Have you set rules for who can use your data, how it is shared and how long it is kept?" prints | no | (1) typed (2) record; questionId "Q-PP-21"; parts reason |
| DC-30 | Distribution and maintenance | Data ownership and benefit-sharing | what the team types when it makes the document | no | typed |
| DC-36 | What is open, and what the team decided | What is open in the pre-processing stage, and what the team decided | what is open in the whole stage and what the team decided, with the field that holds the rest of each answer the document prints (the pre-processing stage) | no | stage; stage "pre-processing"; show "card" |
| DC-37 | What is open, and what the team decided | Risks accepted on findings of the pre-processing stage | the risks that were accepted, of questions and of whole findings (the pre-processing stage) | no | stage; stage "pre-processing"; show "accepted" |
| DC-38 | What is open, and what the team decided | Mitigations marked done on findings of the pre-processing stage | the actions on findings of the pre-processing stage that are marked done | no | mitigations; stage "pre-processing"; filter "done" |
| DC-31 | Stage record and seal | Does the team keep its own datasheet? Where? | what the team types when it makes the document | no | typed |
| DC-32 | Stage record and seal | Named by the team as deciding the answers above | the names or roles of those who gave the answers printed above | no | meta; item "deciders" |
| DC-33 | Stage record and seal | Sealed by, seal number and date | the seals the document was made from: who sealed, the number and the date | no | meta; item "seals" |
| DC-34 | Stage record and seal | When will this dataset and its card be reviewed next? | what the team types when it makes the document | no | typed |

### Model card

Stage of its own: in-processing. Version of the template: 5.4.0.

| Field | Section | Label | Prints | The team can add words | As signed |
|---|---|---|---|---|---|
| MC-01 | Model details | Model name | what the team types when it makes the document | no | typed |
| MC-02 | Model details | Version | what the team types when it makes the document | no | typed |
| MC-03 | Model details | Model type | "AI system type" from the project form | yes | project; field "aiSystemType" |
| MC-04 | Model details | Architecture | (1) what the team types when it makes the document (2) the answer to Q-IP-01 "Have you written down why you chose this type of model for your problem and your data?": the status, the reason | no | (1) typed (2) record; questionId "Q-IP-01"; parts status, reason |
| MC-05 | Model details | Software framework | what the team types when it makes the document | no | typed |
| MC-06 | Model details | Developer(s) | what the team types when it makes the document | no | typed |
| MC-07 | Model details | Date the model was developed | what the team types when it makes the document | no | typed |
| MC-08 | Model details | Licence | what the team types when it makes the document | no | typed |
| MC-09 | Intended use | Primary use case | the answer to Q-PP-02 "Have you defined the problem your system will solve, with its objectives and success measures?": the status, the reason | no | record; questionId "Q-PP-02"; parts status, reason |
| MC-10 | Intended use | Intended users, others the system affects, and the sector | (1) the answer to Q-PP-03 "Have you listed the groups your system affects, directly or indirectly, and how it affects each of them?": the status, the reason (2) "Who the system is for" from the project form, after the words "Who the system is for:" (3) "Sector" from the project form, after the words "Sector:" | no | (1) record; questionId "Q-PP-03"; parts status, reason (2) project; field "targetPopulation"; label "Who the system is for" (3) project; field "deploymentSector"; label "Sector" |
| MC-11 | Intended use | Out-of-scope uses | the whole answer to Q-IP-20 "Have you written down your model's known limits, the errors it makes and when it should not be used?" | no | record; questionId "Q-IP-20"; parts status, reason, evidence |
| MC-12 | Training and evaluation data | Dataset name | (1) what the team types when it makes the document (2) the answer to Q-PP-08 "Have you written down where your data comes from, how it was collected and why you chose it?": the status | no | (1) typed (2) record; questionId "Q-PP-08"; parts status, evidence |
| MC-13 | Training and evaluation data | Dataset size | (1) what the team types when it makes the document (2) "Dataset size" from the project form, after the words "Size on the project form:" | no | (1) typed (2) project; field "datasetSize"; label "Size on the project form" |
| MC-14 | Training and evaluation data | Features used | what the team types when it makes the document | no | typed |
| MC-15 | Training and evaluation data | Geographic scope and demographic composition | (1) what the team types when it makes the document (2) the whole answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?" (3) "Country" from the project form, after the words "The project's country:" | no | (1) typed (2) record; questionId "Q-PP-09"; parts status, reason (3) project; field "country"; label "The project's country" |
| MC-16 | Training and evaluation data | Known limitations and under-represented populations | (1) only "See MC-15", where the answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?" prints (2) the answer to Q-PP-22 "Have you checked whether your data has enough examples of rare cases and conditions?": the status, the reason | no | (1) record; questionId "Q-PP-09"; parts reason (2) record; questionId "Q-PP-22"; parts status, reason |
| MC-17 | Training and evaluation data | Evaluation data and how it differs from training data | (1) what the team types when it makes the document (2) the answer to Q-IP-02 "Have you checked that your training, validation and test sets do not leak into each other and come from the same population?": the status, the reason | no | (1) typed (2) record; questionId "Q-IP-02"; parts status, reason |
| MC-18 | Performance | Overall metrics (accuracy, precision, recall, specificity, F1, AUC-ROC) | (1) what the team types when it makes the document (2) the answer to Q-IP-03 "Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1?": the status (3) the answer to Q-IP-13 "Which of these evaluation methods have you used?": the status, the reason and the tick of "AUC-ROC curve analysis" alone | no | (1) typed (2) record; questionId "Q-IP-03"; parts status, evidence (3) record_option; questionId "Q-IP-13"; option "AUC-ROC curve analysis"; status true |
| MC-19 | Performance | Performance for each group | (1) what the team types when it makes the document (2) the answer to Q-IP-04 "Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?": the status (3) the answer to Q-IP-15 "Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?": the status, the reason | no | (1) typed (2) record; questionId "Q-IP-04"; parts status, evidence (3) record; questionId "Q-IP-15"; parts status, reason |
| MC-20 | Performance | Fairness metrics with the team's own threshold | (1) what the team types when it makes the document (2) the answer to Q-IP-06 "Which fairness measures have you computed?": the status, the reason, the ticks | no | (1) typed (2) record; questionId "Q-IP-06"; parts status, reason, options |
| MC-21 | Ethical considerations | Sensitive attributes and personal data: what the team reported | (1) the answer to Q-PP-11 "Have you checked whether any input could stand in for a sensitive attribute, as village can for ethnicity, and decided what to do about it?": the status, the reason (2) the answer to Q-PP-GATE-SENSITIVE "Does your data contain information that could identify a person, or other sensitive personal information?": Yes, No or Not sure | no | (1) record; questionId "Q-PP-11"; parts status, reason (2) record; questionId "Q-PP-GATE-SENSITIVE"; parts scope |
| MC-22 | Ethical considerations | Do the model's errors harm some groups more than others? | the answer to Q-IP-19 "Have you assessed whether your model's errors harm some groups more than others?": the status, the reason | no | record; questionId "Q-IP-19"; parts status, reason |
| MC-23 | Ethical considerations | Fairness evaluations: what this record holds | "What the team reported from its fairness evaluations, one question at a time." Then for each of these questions its answer, what its check showed and the field with the rest: Q-IP-04 "Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?"; Q-IP-06 "Which fairness measures have you computed?"; Q-IP-15 "Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?"; Q-IP-19 "Have you assessed whether your model's errors harm some groups more than others?" | no | results; questionIds Q-IP-04, Q-IP-06, Q-IP-15, Q-IP-19; preface "What the team reported from its fairness evaluations, one question at a time." |
| MC-24 | Ethical considerations | Mitigations marked done on findings of the in-processing stage | the actions on findings of the in-processing stage that are marked done | no | mitigations; stage "in-processing"; filter "done" |
| MC-25 | Ethical considerations | Risks accepted on findings of the in-processing stage | the risks that were accepted, of questions and of whole findings (the in-processing stage) | no | stage; stage "in-processing"; show "accepted" |
| MC-26 | Limitations and recommendations | Known limitations and conditions where the model should not be relied on | (1) only "See MC-11", where the answer to Q-IP-20 "Have you written down your model's known limits, the errors it makes and when it should not be used?" prints (2) the answer to Q-IP-08 "Have you tested your model on data that differs from its training data, such as noisy, incomplete or unusual inputs?": the status, the reason | no | (1) record; questionId "Q-IP-20"; parts reason (2) record; questionId "Q-IP-08"; parts status, reason |
| MC-27 | Limitations and recommendations | What people were told about use and limits, and recommendations for use | the answer to Q-PO-15 "Have you told the people who decide on, run or rely on your system its intended use and limits?": the status, the reason | yes | record; questionId "Q-PO-15"; parts status, reason |
| MC-28 | Limitations and recommendations | How the model is monitored in use, and what triggers retraining | (1) the answer to Q-PO-01 "Once your system is in use, do you regularly check whether its performance or its input data have changed?": the status, the reason (2) the answer to Q-PO-02 "Have you set triggers for retraining your model, and written down the steps?": the status, the reason | no | (1) record; questionId "Q-PO-01"; parts status, reason (2) record; questionId "Q-PO-02"; parts status, reason |
| MC-35 | Limitations and recommendations | Is it written down how to train the model again? | the answer to Q-IP-10 "Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions?": the status | no | record; questionId "Q-IP-10"; parts status |
| MC-36 | Limitations and recommendations | Is it written down how someone else can run the system? | the answer to Q-PO-10 "Have you written documentation that someone else could run your system from?": the status | no | record; questionId "Q-PO-10"; parts status |
| MC-33 | Environmental impact | Environmental note: compute and energy | (1) the answer to Q-PP-07 "Have you estimated the energy your system needs, for training and for use?": the status, the reason (2) what the team types when it makes the document | no | (1) record; questionId "Q-PP-07"; parts status, reason (2) typed |
| MC-34 | What is open, and what the team decided | What is open about how this model was built and tested, and what the team decided | what is open in the whole stage and what the team decided, with the field that holds the rest of each answer the document prints (the in-processing stage) | no | stage; stage "in-processing"; show "card" |
| MC-29 | Stage record and seal | Does the team keep its own model card? Where? | the answer to Q-IP-12 "Have you written or updated a model card for your model?": the status | no | record; questionId "Q-IP-12"; parts status, evidence |
| MC-30 | Stage record and seal | Named by the team as deciding the answers above | the names or roles of those who gave the answers printed above | no | meta; item "deciders" |
| MC-31 | Stage record and seal | Sealed by, seal numbers and dates | the seals the document was made from: who sealed, the number and the date | no | meta; item "seals" |
| MC-32 | Stage record and seal | When will this model and its card be reviewed next? | what the team types when it makes the document | no | typed |

### Mitigation plan

Stage of its own: review. Version of the template: 5.4.0.

| Field | Section | Label | Prints | The team can add words | As signed |
|---|---|---|---|---|---|
| MP-01 | Scope | Stage and review | (1) the stage and the name of the review, with whom it was prepared for (2) what the project form says of the development stage and data collection, and what changed after the seal (the stage of the review) | no | (1) meta; item "review" (2) stage; stage "review"; show "facts" |
| MP-02 | Scope | In numbers | (1) how many findings and questions are open, not due yet, to confirm or decided (the stage of the review) (2) how many actions the stage of the review has, by state | no | (1) stage; stage "review"; show "numbers" (2) mitigations; stage "review"; filter "counts" |
| MP-03 | What is open | Open findings and their mitigations | the open findings under what is the matter, each with its questions, its actions and the controls that fit it (the stage of the review) | no | stage; stage "review"; show "open" |
| MP-14 | What is open | Questions that should be answered by now | the questions with no answer that should have one by now (the stage of the review) | no | stage; stage "review"; show "due" |
| MP-06 | What the team decided | Accepted risks | the risks that were accepted, of questions and of whole findings (the stage of the review) | no | stage; stage "review"; show "accepted" |
| MP-12 | What the team decided | Exceptions and waivers | the exceptions and waivers that cover everything; the field is left out when there is none (the stage of the review) | no | stage; stage "review"; show "exceptions" |
| MP-16 | What the team decided | Checks that the team decided not to make | the checks that the team decided not to make; the field is left out when there is none (the stage of the review) | no | stage; stage "review"; show "not_examining" |
| MP-13 | What the team decided | What cannot be found out any more | what the team recorded that it cannot find out any more; the field is left out when there is none (the stage of the review) | no | stage; stage "review"; show "limits" |
| MP-15 | What the team decided | To confirm | the answers with no result, record or letter behind them, and what nobody recorded in the stage (the stage of the review) | no | stage; stage "review"; show "to_confirm" |
| MP-11 | Not due yet, closed or not applicable | Answered, but not due yet | the open questions whose moment has not come (the stage of the review) | no | stage; stage "review"; show "later" |
| MP-05 | Not due yet, closed or not applicable | Closed findings | the closed findings, with what closed each question (the stage of the review) | no | stage; stage "review"; show "closed" |
| MP-07 | Not due yet, closed or not applicable | Other questions of this stage with no answer | the other questions with no answer: not due yet, or with no set moment (the stage of the review) | no | stage; stage "review"; show "unanswered" |
| MP-08 | Not due yet, closed or not applicable | Questions recorded as not applicable, and why | the questions answered "Not applicable", and those that no longer apply, each with its reason (the stage of the review) | no | stage; stage "review"; show "not_applicable" |
| MP-09 | Notes and stage seal | Team note to the reader | what the team types when it makes the document | no | typed |
| MP-10 | Notes and stage seal | Sealed by, seal number and date | the seals the document was made from: who sealed, the number and the date | no | meta; item "seals" |

Batch `other-content` sha256: `a83b7734c28a8bb13b54c1887bf1c72eb61e558891f682dbb75abbc2c25647a3`
