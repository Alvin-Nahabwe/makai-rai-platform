# To sign: content 5.4.0, controls, help lines, reason codes and documents

This sheet shows each text and setting that belongs to no single stage that differs between content 5.3.0 and content 5.4.0, in both wordings. What is not listed here is the same in both, except for two things that only `texts/` shows: a changed order of questions, modules or document fields, and the codes that stand behind a document field whose words changed. The sheet was made to be read before the signing. Nothing in it was signed then, and people used 5.3.0.

The texts were written and read with AI tools. No person outside that work has checked them. Where a text touches people's data, consent or the law, no legal reader and no advocate has read it.

A mark "(new)" means that the earlier version has no such text. "(not on a page)" means that no page shows it. `texts/` holds every text of the version in full.

## Controls

### C-01 Alternatives Analysis

- **Link 2**
  - 5.3.0: Canada Algorithmic Impact Assessment (AIA) Tool
  - 5.4.0: Canada Algorithmic Impact Assessment (AIA) Tool: asks why you are automating and what it does to people's rights

### C-02 Cost-Benefit & Impact Assessment

- **Link 2**
  - 5.3.0: WHO Ethics & Governance of AI for Health
  - 5.4.0: WHO: Ethics and governance of artificial intelligence for health (2021)

### C-03 Data Quality & Representativeness Audit

- **Description**
  - 5.3.0: Check whether your training data is complete, accurate, and actually represents the people the model will affect.
  - 5.4.0: Check the quality of your data, including missing values, duplicate records and values that cannot be right, and compare who is in it with the people your system will serve.

### C-04 Bias Detection in Data

- **Description**
  - 5.3.0: Look for biases baked into the data: how it was collected, who labeled it, and what got measured.
  - 5.4.0: Look for signs of bias in the data: outcomes that differ between groups, inputs that can stand in for a sensitive attribute, and labellers who disagree. Ask too how the data was collected, labelled and measured, and whether past unfair treatment shaped it.

### C-05 Data Distribution Analysis

- **Link 2**
  - 5.3.0: SciPy: statistics reference (scipy.stats)
  - 5.4.0: SciPy: chi-square test against expected counts (stats.chisquare)
- **Link 2: address**
  - 5.3.0: https://docs.scipy.org/doc/scipy/reference/stats.html
  - 5.4.0: https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.chisquare.html

### C-06 Identifying Groups Who Could Be Harmed

- **Name**
  - 5.3.0: Protected Group Identification
  - 5.4.0: Identifying Groups Who Could Be Harmed
- **Description**
  - 5.3.0: Who could be harmed by this system? Identify the protected and vulnerable groups in your specific deployment context.
  - 5.4.0: Who could be harmed by this system? List the groups of people it could harm in the place where it will be used.
- **Link 3**
  - 5.3.0: Microsoft Fairlearn: Fairness Assessment & Mitigation
  - 5.4.0: Fairlearn: performing a fairness assessment, with a section on finding the groups that might be harmed
- **Link 3: address**
  - 5.3.0: https://fairlearn.org/main/user_guide/index.html
  - 5.4.0: https://fairlearn.org/main/user_guide/assessment/perform_fairness_assessment.html
- **Link 4 (new)**
  - 5.4.0: Uganda: National Equal Opportunities Policy 2022, with a table of vulnerable groups (PDF)
- **Link 4: address (new)**
  - 5.4.0: https://eoc.go.ug/wp-content/uploads/2023/10/NATIONAL-EQUAL-OPPORTUNTIES-POLICY.pdf
- **Link 4: kind (new)**
  - 5.4.0: guidance

### C-07 Stakeholder Impact Mapping

- **Link 2**
  - 5.3.0: OECD AI Principles: Inclusive Growth & Stakeholder Engagement
  - 5.4.0: OECD AI Principle 1.1: inclusive growth, sustainable development and well-being
- **Link 2: address**
  - 5.3.0: https://oecd.ai/en/ai-principles
  - 5.4.0: https://oecd.ai/en/dashboards/ai-principles/P5

### C-08 Sampling Strategy Design

- **Description**
  - 5.3.0: Document how you will sample data to avoid over- or under-representing any group.
  - 5.4.0: Plan how people or records will be chosen for your data: who could be left out, and how many you need from each group you want results for. Write the plan down.
- **Link 1**
  - 5.3.0: scikit-learn: Cross-validation & Stratified Sampling
  - 5.4.0: scikit-learn: cross-validation, with splits that keep class shares and keep each person in one set
- **Link 3 (new)**
  - 5.4.0: United Nations: Designing Household Survey Samples, Practical Guidelines (PDF)
- **Link 3: address (new)**
  - 5.4.0: https://unstats.un.org/unsd/demographic/sources/surveys/Series_F98en.pdf
- **Link 3: kind (new)**
  - 5.4.0: guidance

### C-09 Data Governance Framework

- **Link 2**
  - 5.3.0: OECD AI Principles: Data Governance & Stewardship
  - 5.4.0: OECD AI Principles: overview, including privacy and accountability
- **Link 3**
  - 5.3.0: DAMA International: Data Management Body of Knowledge (DMBOK)
  - 5.4.0: DAMA International: overview of the Data Management Body of Knowledge (the book is ordered separately)
- **Link 4 (new)**
  - 5.4.0: Digital Curation Centre: Checklist for a Data Management Plan
- **Link 4: address (new)**
  - 5.4.0: https://www.dcc.ac.uk/resources/data-management-plans/checklist
- **Link 4: kind (new)**
  - 5.4.0: guidance

### C-10 Privacy & Anonymisation Protocols

- **Description**
  - 5.3.0: Remove or mask personal identifiers so individuals cannot be re-identified from the data.
  - 5.4.0: Remove, replace or coarsen details that identify people, then check who could still be singled out. This makes identifying someone harder, not impossible.
- **Link 3 (new)**
  - 5.4.0: UK Data Service: anonymising text, audio, images and tables
- **Link 3: address (new)**
  - 5.4.0: https://ukdataservice.ac.uk/learning-hub/research-data-management/anonymisation/
- **Link 3: kind (new)**
  - 5.4.0: guidance

### C-11 Informed Consent Framework

- **Link 1**
  - 5.3.0: WHO Ethics & Governance of AI for Health: Consent Guidance
  - 5.4.0: WHO: Ethics and governance of artificial intelligence for health (2021)
- **Link 2**
  - 5.3.0: UNESCO Recommendation on Ethics of AI: Informed Participation
  - 5.4.0: UNESCO Recommendation on the Ethics of Artificial Intelligence
- **Link 3**
  - 5.3.0: GDPR Articles 13-14: Information Requirements for Consent
  - 5.4.0: EU GDPR Article 13: information to be provided where personal data are collected from the data subject
- **Link 4**
  - 5.3.0: Regulation (EU) 2016/679 (GDPR), official text
  - 5.4.0: EU GDPR Article 14: information to be provided where personal data have not been obtained from the data subject
- **Link 4: address**
  - 5.3.0: https://eur-lex.europa.eu/eli/reg/2016/679/oj
  - 5.4.0: https://gdpr-info.eu/art-14-gdpr/
- **Link 5 (new)**
  - 5.4.0: Regulation (EU) 2016/679 (GDPR), official text
- **Link 5: address (new)**
  - 5.4.0: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- **Link 5: kind (new)**
  - 5.4.0: framework

### C-12 Labelling Quality Assurance

- **Name**
  - 5.3.0: Labeling Quality Assurance
  - 5.4.0: Labelling Quality Assurance
- **Description**
  - 5.3.0: When humans label data, check that different labelers agree. Write clear guidelines and measure inter-rater reliability.
  - 5.4.0: Write clear labelling guidelines, have some items labelled by at least two people, and measure how often labellers agree. Agreement does not show that the labels are right.
- **Link 3**
  - 5.3.0: Label Studio: Open-Source Data Annotation Platform
  - 5.4.0: Label Studio: open-source labelling tool for text, audio and images (its free edition does not measure agreement)

### C-15 Bias Mitigation Techniques

- **Description**
  - 5.3.0: Use techniques like reweighting, adversarial debiasing, or fairness constraints to reduce bias during model training.
  - 5.4.0: If you have measured a gap between groups, try to reduce it: adjust the data before training, add fairness constraints during training, or set decision thresholds afterwards. Then measure every group again. A smaller gap does not by itself make the system fair.

### C-16 Stratified Model Evaluation

- **Description**
  - 5.3.0: Sometimes one model cannot serve everyone well. Check whether separate models or stratified approaches would be fairer.
  - 5.4.0: One model may not serve every group equally well. Compare one model for everyone with separate models or stratified approaches, and check the results for each group before you choose.
- **Link 3 (new)**
  - 5.4.0: scikit-learn: StratifiedGroupKFold
- **Link 3: address (new)**
  - 5.4.0: https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html
- **Link 3: kind (new)**
  - 5.4.0: tool

### C-17 Model Documentation (Model Card)

- **Link 2**
  - 5.3.0: Google Model Card Toolkit
  - 5.4.0: Hugging Face: Annotated Model Card Template
- **Link 2: address**
  - 5.3.0: https://github.com/tensorflow/model-card-toolkit
  - 5.4.0: https://huggingface.co/docs/hub/model-card-annotated
- **Link 2: kind**
  - 5.3.0: tool
  - 5.4.0: guidance
- **Link 7**
  - 5.3.0: EQUATOR Network: reporting guidelines library
  - 5.4.0: EQUATOR Network: reporting guidelines library for health research

### C-18 Explainability Analysis

- **Description**
  - 5.3.0: Use SHAP, LIME, or feature importance to understand why the model makes the decisions it does.
  - 5.4.0: Use SHAP or feature importance to understand which inputs the model relies on, and ask people who know the field whether they make sense. This explains the model. It does not show what causes the outcome.

### C-19 Dataset Documentation (Datasheet)

- **Link 3**
  - 5.3.0: EQUATOR Network: reporting guidelines library
  - 5.4.0: EQUATOR Network: reporting guidelines library for health research

### C-20 Multi-stakeholder Consultation

- **Link 3**
  - 5.3.0: AU Continental AI Strategy: Multi-stakeholder Governance
  - 5.4.0: African Union: Continental Artificial Intelligence Strategy
- **Link 4 (new)**
  - 5.4.0: Partnership on AI: Guidance for Inclusive AI, for teams new to public engagement
- **Link 4: address (new)**
  - 5.4.0: https://partnershiponai.org/guidance-for-inclusive-ai-new-practitioners/
- **Link 4: kind (new)**
  - 5.4.0: guidance

### C-21 Monitoring & Drift Detection

- **Description**
  - 5.3.0: Models degrade over time. Set up monitoring to catch performance drops and data drift before they cause harm.
  - 5.4.0: Set up monitoring to catch performance drops and data drift, and compare performance for each group as well as overall. Decide in advance who looks at the results, how often, and what they do when the results get worse.

### C-22 Scheduled Retraining Protocols

- **Description**
  - 5.3.0: Define when to retrain: what performance thresholds trigger it, who approves it, and how you validate the new version.
  - 5.4.0: Define when to retrain: what triggers it (such as performance thresholds, a change in the people served, or a set date), who approves it, and how you validate the new version.

### C-23 A/B Testing & Canary Deployment

- **Description**
  - 5.3.0: Roll out gradually. Canary deployments and A/B tests catch problems before they reach everyone.
  - 5.4.0: Roll out gradually. Start with one site or a small group of users (a canary deployment), compare the results with what is used today (as an A/B test does), and decide in advance what result lets you go further.

### C-25 Feedback & Redress Mechanisms

- **Description**
  - 5.3.0: Give people a way to challenge AI decisions that affect them, and make the process accessible.
  - 5.4.0: Give people a way to report problems and to challenge AI decisions that affect them, and make the process accessible, including to people without a phone or an internet connection.
- **Link 4 (new)**
  - 5.4.0: NIST AI RMF Playbook, GOVERN 5.1: collecting and using feedback from people outside the team
- **Link 4: address (new)**
  - 5.4.0: https://airc.nist.gov/airmf-resources/playbook/govern/
- **Link 4: kind (new)**
  - 5.4.0: framework

### C-27 User Training & Literacy Programmes

- **Name**
  - 5.3.0: User Training & Literacy Programs
  - 5.4.0: User Training & Literacy Programmes
- **Link 1**
  - 5.3.0: OECD AI Policy Observatory: AI Literacy & Education
  - 5.4.0: OECD AI Principles: overview, including building human capacity
- **Link 4 (new)**
  - 5.4.0: NIST AI RMF Playbook, MAP 3.4: operator and practitioner proficiency
- **Link 4: address (new)**
  - 5.4.0: https://airc.nist.gov/airmf-resources/playbook/map/
- **Link 4: kind (new)**
  - 5.4.0: framework

### C-28 Deployment Documentation

- **Name**
  - 5.3.0: Codebook & Deployment Documentation
  - 5.4.0: Deployment Documentation

## Help lines of the documents, and reason codes

### Document help lines

- **data_card**
  - 5.3.0: Teams use this as the description of the data in a data transfer agreement, or as dataset documentation for a conference or repository. Check what the person asking for it needs.
  - 5.4.0: You can use this as the description of the data in a data transfer agreement, or as dataset documentation for a conference or repository. Check what the person asking for it needs.
- **model_card**
  - 5.3.0: Teams paste this into a model card on a repository such as Hugging Face, or use it to answer a conference or journal checklist. It can help with a regulator's technical file, but it is not one.
  - 5.4.0: You can paste this into a model card on a repository such as Hugging Face, or use it to answer a conference or journal checklist. It can help with a regulator's technical file, but it is not one.
- **mitigation_plan**
  - 5.3.0: Teams use this where a protocol, a data protection impact assessment or a funder asks for the risks and the measures against them. If you seal the stage again later, the new plan can go with an annual renewal or an amendment. The platform does not estimate likelihood or impact: if your template asks for them, add them outside the platform.
  - 5.4.0: You can use this where a protocol, a data protection impact assessment or a funder asks for the risks and the measures against them. It is not a complete impact assessment by itself. It covers one stage. Its findings and accepted risks are only those recorded for that stage, so other risks may be missing. If you seal the stage again later, the new plan can go with an annual renewal or an amendment. The platform does not estimate likelihood or impact, or ask whether the use of the data is necessary and in proportion: if your template asks for them, add them outside the platform.

### Reason codes

- **`na_no_personal_data`: use it when**
  - 5.3.0: The project holds no information that could identify a person. The platform chooses this for you when you answer "no" to the question on personal data.
  - 5.4.0: The project holds no information that could identify a person.
- **`na_no_personal_data`: the reason must say**
  - 5.3.0: How you know: which data you checked.
  - 5.4.0: Say how you know: which data you checked.
- **`na_no_people_affected`: use it when**
  - 5.3.0: Its outputs are about things (crops, roads, weather) and no person is judged by them.
  - 5.4.0: Its outputs are about things (roads, weather) and no person is judged by them.
- **`na_no_people_affected`: the reason must say**
  - 5.3.0: Who uses the outputs, and why no person is affected. Use carefully: a crop model's errors still fall on farmers.
  - 5.4.0: Say who uses the outputs, and why no person is affected. Use carefully: a crop model's errors still fall on farmers.
- **`na_no_deployment`: the reason must say**
  - 5.3.0: What would change this, for example a plan to hand the model to a ministry.
  - 5.4.0: Say what would change this, for example a plan to hand the model to a ministry.
- **`na_not_this_kind_of_system`: the reason must say**
  - 5.3.0: What kind of system it is.
  - 5.4.0: Say what kind of system it is.
- **`na_other`: the reason must say**
  - 5.3.0: Why the practice does not apply.
  - 5.4.0: Say why the practice does not apply.
- **`ny_planned_later`: the reason must say**
  - 5.3.0: When it is planned.
  - 5.4.0: Say when it is planned.
- **`ny_awaiting_ethics`: the reason must say**
  - 5.3.0: Which body, and when you applied.
  - 5.4.0: Say which body, and when you applied.
- **`ny_awaiting_data_access`: the reason must say**
  - 5.3.0: From whom.
  - 5.4.0: Say which organisation or office you are waiting for, and for what.
- **`ny_awaiting_partner`: the reason must say**
  - 5.3.0: Who, by role.
  - 5.4.0: Say who has to act first, by role.
- **`ny_needs_resources`: the reason must say**
  - 5.3.0: What is missing.
  - 5.4.0: Say what is missing.
- **`ny_needs_skills`: use it when**
  - 5.3.0: The team does not yet know how. The suggestions, templates and notebooks are aimed at this case.
  - 5.4.0: The team does not yet know how. Where there are suggestions, templates or notebooks, they are aimed at this case.
- **`ny_needs_skills`: the reason must say**
  - 5.3.0: What the team needs to learn.
  - 5.4.0: Say what the team needs to learn.
- **`ny_first_considered`: the reason must say**
  - 5.3.0: Nothing more; this is an honest answer.
  - 5.4.0: You can say the question was new to your team, then say what you will do next.
- **`ny_other`: the reason must say**
  - 5.3.0: Why the practice is not yet in place.
  - 5.4.0: Say why the practice is not yet in place.
- **`na_answered_elsewhere`: status (gone)**
  - 5.3.0: not_applicable
- **`na_answered_elsewhere`: label (gone)**
  - 5.3.0: Answered under another question
- **`na_answered_elsewhere`: use it when (gone)**
  - 5.3.0: Another question already records the same practice.
- **`na_answered_elsewhere`: the reason must say (gone)**
  - 5.3.0: The other question's id.

## The platform, the stages, the settings and what each document prints

### The platform, the stages and the modules

- **Description of the platform (not on a page)**
  - 5.3.0: A structured assessment for evaluating AI systems across the development lifecycle against established responsible AI principles.
  - 5.4.0: A place where your team records its decisions about each AI system, tracks what is open and makes documents.
- **Stage pre-processing: description (not on a page)**
  - 5.3.0: Problem formulation, data collection, and data preparation — laying the groundwork for responsible AI.
  - 5.4.0: Problem formulation, effects on people, data collection and quality, bias in the data, consent, and privacy.
- **Stage in-processing: description (not on a page)**
  - 5.3.0: Model selection, training, evaluation, and fairness analysis — building the model responsibly.
  - 5.4.0: Model selection, training, evaluation, fairness, explanations, documentation, reproducibility, and resistance to manipulation.
- **Stage post-processing: description (not on a page)**
  - 5.3.0: Deployment, monitoring, accountability, and user engagement — sustaining responsible AI in production.
  - 5.4.0: Approvals, deployment, human oversight, monitoring, accountability, documentation, work with users and affected communities, barriers to access, and retirement.

### What kind of question each one is

- **Q-IP-06: options**
  - 5.3.0: Statistical Parity; Conditional Statistical Parity; Predictive Parity; False Positive Error Rate Balance; False Negative Error Rate Balance; Overall Accuracy Equality; Treatment Equality; Conditional Use Accuracy Equality; Test Fairness / Well-Calibration
  - 5.4.0: Share predicted positive, compared by group (statistical parity); Share predicted positive among people alike on stated factors, compared by group (conditional statistical parity); Precision, compared by group (predictive parity); False positive rate, compared by group (false positive error rate balance); False negative rate, compared by group (false negative error rate balance); Accuracy, compared by group (overall accuracy equality); Ratio of false negatives to false positives, compared by group (treatment equality); How often positive predictions and negative predictions are each right, compared by group (conditional use accuracy equality); What the same predicted probability or risk number means, compared by group (test fairness, or calibration by group); Quality of transcribed, translated or generated output, compared by group, such as word error rate
- **Q-PO-01: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-06: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-07: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-16: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-17: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-09: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-21: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system
- **Q-PO-24: asked**
  - 5.3.0: always
  - 5.4.0: unless nobody uses the system

### Data card

- **Line**
  - 5.3.0: Stage of its own: pre-processing. Version of the template: 5.1.0.
  - 5.4.0: Stage of its own: pre-processing. Version of the template: 5.4.0.
- **DC-02: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) "Institution" from the project form (3) "Department" from the project form
  - 5.4.0: (1) what the team types when it makes the document (2) "Institution" from the project form, after the words "The project's institution:" (3) "Department" from the project form, after the words "The project's department:"
- **DC-04: label**
  - 5.3.0: What do the instances represent?
  - 5.4.0: What does one record in the dataset stand for?
- **DC-04: prints**
  - 5.3.0: the description of the dataset kept with the project, which the project form does not ask for
  - 5.4.0: what the team types when it makes the document
- **DC-04: the team can add words**
  - 5.3.0: yes
  - 5.4.0: no
- **DC-05: label**
  - 5.3.0: Total instance count
  - 5.4.0: How many records does the dataset hold?
- **DC-05: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) "Dataset size" from the project form
  - 5.4.0: (1) what the team types when it makes the document (2) "Dataset size" from the project form, after the words "Size on the project form:"
- **DC-07: label**
  - 5.3.0: Is this a sample or complete collection? How was the sample chosen?
  - 5.4.0: Is this a sample or a full collection, how was it gathered, and who could be left out?
- **DC-09: prints**
  - 5.3.0: the whole answer to Q-PP-16 "Which listed data quality checks have you run?"
  - 5.4.0: the answer to Q-PP-16 "Which listed data quality checks have you run?": the status, the reason, the ticks
- **DC-11: prints**
  - 5.3.0: only "See DC-01", where the answer to Q-PP-08 "Have you written down where your data comes from, how it was collected and why you chose it?" prints
  - 5.4.0: (1) what the team types when it makes the document (2) only "See DC-01", where the answer to Q-PP-08 "Have you written down where your data comes from, how it was collected and why you chose it?" prints
- **DC-35: prints**
  - 5.3.0: (1) only "See DC-16", where the answer to Q-PP-GATE-SENSITIVE "Does your data contain information that could identify a person, or other sensitive personal information?" prints (2) "Does the system use personal data?" from the project form (3) the whole answer to Q-PP-14 "Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation?"
  - 5.4.0: (1) only "See DC-16", where the answer to Q-PP-GATE-SENSITIVE "Does your data contain information that could identify a person, or other sensitive personal information?" prints (2) "Does the system use personal data?" from the project form, after the words "The system uses personal data:" (3) the answer to Q-PP-14 "Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation?": the status, the reason
- **DC-17: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) only "See DC-35", where the answer to Q-PP-14 "Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation?" prints (3) only "See DC-09", where the answer to Q-PP-16 "Which listed data quality checks have you run?" prints
  - 5.4.0: what the team types when it makes the document
- **DC-19: label**
  - 5.3.0: How were labels assigned? By whom?
  - 5.4.0: How were labels assigned and by whom, and how were they checked?
- **DC-19: prints**
  - 5.3.0: the whole answer to Q-PP-12 "Have you checked that the labels in your data are correct and consistent?"
  - 5.4.0: the answer to Q-PP-12 "Have you checked that the labels in your data are correct and consistent?": the status, the reason
- **DC-20: label**
  - 5.3.0: What quality checks were applied to labels? Which bias types does the team report assessing?
  - 5.4.0: What did experts say about the quality and relevance of the data?
- **DC-20: prints**
  - 5.3.0: (1) only "See DC-19", where the answer to Q-PP-12 "Have you checked that the labels in your data are correct and consistent?" prints (2) the answer to Q-PP-23 "Have domain experts reviewed the quality and relevance of your data?": the status, the reason (3) the whole answer to Q-PP-17 "Which listed bias types have you assessed your data for?"
  - 5.4.0: the answer to Q-PP-23 "Have domain experts reviewed the quality and relevance of your data?": the status, the reason
- **DC-23: prints**
  - 5.3.0: (1) the answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?": the status, the reason (2) the answer to Q-PP-19 "Have you checked whether past patterns in your data reflect discrimination or systemic inequity?": the status, the reason (3) the answer to Q-PP-22 "Have you checked whether your data has enough examples of rare cases and conditions?": the status, the reason (4) only "See DC-20", where the answer to Q-PP-17 "Which listed bias types have you assessed your data for?" prints (5) every finding, withdrawn ones too of the pre-processing stage, in the risk areas PP-02 Data Scarcity & Availability Bias; PP-03 Historical & Societal Bias; PP-04 Population Bias; PP-05 Sampling & Generalization Bias; PP-07 Labeling Bias. Before them: "Findings raised from the team's answers show where a practice was not reported as done. They do not show what a check found.". When there is none: "No finding is listed here."
  - 5.4.0: (1) the answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?": the status, the reason (2) the answer to Q-PP-19 "Have you checked whether past patterns in your data reflect discrimination or systemic inequity?": the status, the reason (3) the answer to Q-PP-22 "Have you checked whether your data has enough examples of rare cases and conditions?": the status, the reason (4) the answer to Q-PP-17 "Which listed bias types have you assessed your data for?": the status, the reason, the ticks
- **DC-29: prints**
  - 5.3.0: (1) only "See DC-26", where the answer to Q-PP-21 "Have you set rules for who can use your data, how it is shared and how long it is kept?" prints (2) only "See DC-09", where the answer to Q-PP-16 "Which listed data quality checks have you run?" prints
  - 5.4.0: (1) what the team types when it makes the document (2) only "See DC-26", where the answer to Q-PP-21 "Have you set rules for who can use your data, how it is shared and how long it is kept?" prints
- **DC-29: the team can add words**
  - 5.3.0: yes
  - 5.4.0: no
- **DC-36: section (new)**
  - 5.4.0: What is open, and what the team decided
- **DC-36: label (new)**
  - 5.4.0: What is open in the pre-processing stage, and what the team decided
- **DC-36: prints (new)**
  - 5.4.0: what is open in the whole stage and what the team decided, with the field that holds the rest of each answer the document prints (the pre-processing stage)
- **DC-36: the team can add words (new)**
  - 5.4.0: no
- **DC-37: section (new)**
  - 5.4.0: What is open, and what the team decided
- **DC-37: label (new)**
  - 5.4.0: Risks accepted on findings of the pre-processing stage
- **DC-37: prints (new)**
  - 5.4.0: the risks that were accepted, of questions and of whole findings (the pre-processing stage)
- **DC-37: the team can add words (new)**
  - 5.4.0: no
- **DC-38: section (new)**
  - 5.4.0: What is open, and what the team decided
- **DC-38: label (new)**
  - 5.4.0: Mitigations marked done on findings of the pre-processing stage
- **DC-38: prints (new)**
  - 5.4.0: the actions on findings of the pre-processing stage that are marked done
- **DC-38: the team can add words (new)**
  - 5.4.0: no
- **DC-32: label**
  - 5.3.0: Decisions above were made by
  - 5.4.0: Named by the team as deciding the answers above
- **DC-34: label**
  - 5.3.0: Next review date
  - 5.4.0: When will this dataset and its card be reviewed next?

### Model card

- **Line**
  - 5.3.0: Stage of its own: in-processing. Version of the template: 5.1.0.
  - 5.4.0: Stage of its own: in-processing. Version of the template: 5.4.0.
- **MC-05: label**
  - 5.3.0: Framework
  - 5.4.0: Software framework
- **MC-07: label**
  - 5.3.0: Date
  - 5.4.0: Date the model was developed
- **MC-10: prints**
  - 5.3.0: (1) the answer to Q-PP-03 "Have you listed the groups your system affects, directly or indirectly?": the status, the reason (2) "Sector" from the project form
  - 5.4.0: (1) the answer to Q-PP-03 "Have you listed the groups your system affects, directly or indirectly, and how it affects each of them?": the status, the reason (2) "Who the system is for" from the project form, after the words "Who the system is for:" (3) "Sector" from the project form, after the words "Sector:"
- **MC-13: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) "Dataset size" from the project form
  - 5.4.0: (1) what the team types when it makes the document (2) "Dataset size" from the project form, after the words "Size on the project form:"
- **MC-15: prints**
  - 5.3.0: (1) the whole answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?" (2) "Country" from the project form
  - 5.4.0: (1) what the team types when it makes the document (2) the whole answer to Q-PP-09 "Have you checked whether your data represents the people your system will serve?" (3) "Country" from the project form, after the words "The project's country:"
- **MC-17: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) the answer to Q-IP-02 "Have you checked that your training, validation and test sets come from the same population?": the status, the reason
  - 5.4.0: (1) what the team types when it makes the document (2) the answer to Q-IP-02 "Have you checked that your training, validation and test sets do not leak into each other and come from the same population?": the status, the reason
- **MC-18: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) the answer to Q-IP-03 "Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1?": the status (3) the answer to Q-IP-13 "Which other evaluation methods have you used?": the status, the reason and the tick of "AUC-ROC curve analysis" alone
  - 5.4.0: (1) what the team types when it makes the document (2) the answer to Q-IP-03 "Have you measured the different kinds of error your model makes, for example with a confusion matrix, precision, recall, specificity and F1?": the status (3) the answer to Q-IP-13 "Which of these evaluation methods have you used?": the status, the reason and the tick of "AUC-ROC curve analysis" alone
- **MC-19: prints**
  - 5.3.0: (1) what the team types when it makes the document (2) the answer to Q-IP-04 "Have you measured your model's performance separately for each group that matters, such as age, gender or ethnicity?": the status (3) the answer to Q-IP-15 "Have you checked that tuning your model's settings, such as the decision threshold, does not make results worse for some groups?": the status, the reason
  - 5.4.0: (1) what the team types when it makes the document (2) the answer to Q-IP-04 "Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?": the status (3) the answer to Q-IP-15 "Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?": the status, the reason
- **MC-22: label**
  - 5.3.0: Potential consequences of model errors
  - 5.4.0: Do the model's errors harm some groups more than others?
- **MC-23: prints**
  - 5.3.0: the findings that are open or closed, not the withdrawn ones of the in-processing stage, in the risk areas IP-01 Algorithmic Discrimination; IP-02 Aggregation Bias; IP-04 Metric Selection Bias. Before them: "This record shows whether the team reported doing fairness evaluations. Findings raised from the team's answers do not show what an evaluation found.". When there is none: "No open or closed finding is listed here."
  - 5.4.0: "What the team reported from its fairness evaluations, one question at a time." Then for each of these questions its answer, what its check showed and the field with the rest: Q-IP-04 "Have you measured your model's performance separately for each group that matters where it will be used, such as sex, age group, language or district?"; Q-IP-06 "Which fairness measures have you computed?"; Q-IP-15 "Have you checked whether tuning your model's settings, such as the decision threshold, makes results worse for some groups?"; Q-IP-19 "Have you assessed whether your model's errors harm some groups more than others?"
- **MC-25: prints**
  - 5.3.0: the risks accepted on findings of the in-processing stage, with who accepted them and why
  - 5.4.0: the risks that were accepted, of questions and of whole findings (the in-processing stage)
- **MC-27: label**
  - 5.3.0: Deployment recommendations
  - 5.4.0: What people were told about use and limits, and recommendations for use
- **MC-28: label**
  - 5.3.0: Monitoring requirements and retraining triggers
  - 5.4.0: How the model is monitored in use, and what triggers retraining
- **MC-35: section (new)**
  - 5.4.0: Limitations and recommendations
- **MC-35: label (new)**
  - 5.4.0: Is it written down how to train the model again?
- **MC-35: prints (new)**
  - 5.4.0: the answer to Q-IP-10 "Have you recorded everything needed to train the same model again, including its settings, random seeds, code and software versions?": the status
- **MC-35: the team can add words (new)**
  - 5.4.0: no
- **MC-36: section (new)**
  - 5.4.0: Limitations and recommendations
- **MC-36: label (new)**
  - 5.4.0: Is it written down how someone else can run the system?
- **MC-36: prints (new)**
  - 5.4.0: the answer to Q-PO-10 "Have you written documentation that someone else could run your system from?": the status
- **MC-36: the team can add words (new)**
  - 5.4.0: no
- **MC-33: prints**
  - 5.3.0: (1) the answer to Q-PP-07 "Have you estimated the energy use and carbon cost of your system?": the status, the reason (2) what the team types when it makes the document
  - 5.4.0: (1) the answer to Q-PP-07 "Have you estimated the energy your system needs, for training and for use?": the status, the reason (2) what the team types when it makes the document
- **MC-34: section (new)**
  - 5.4.0: What is open, and what the team decided
- **MC-34: label (new)**
  - 5.4.0: What is open about how this model was built and tested, and what the team decided
- **MC-34: prints (new)**
  - 5.4.0: what is open in the whole stage and what the team decided, with the field that holds the rest of each answer the document prints (the in-processing stage)
- **MC-34: the team can add words (new)**
  - 5.4.0: no
- **MC-30: label**
  - 5.3.0: Decisions above were made by
  - 5.4.0: Named by the team as deciding the answers above
- **MC-32: label**
  - 5.3.0: Next review date
  - 5.4.0: When will this model and its card be reviewed next?

### Mitigation plan

- **Line**
  - 5.3.0: Stage of its own: review. Version of the template: 5.1.0.
  - 5.4.0: Stage of its own: review. Version of the template: 5.4.0.
- **MP-01: prints**
  - 5.3.0: the stage and the name of the review, with whom it was prepared for
  - 5.4.0: (1) the stage and the name of the review, with whom it was prepared for (2) what the project form says of the development stage and data collection, and what changed after the seal (the stage of the review)
- **MP-02: label**
  - 5.3.0: Number of findings and mitigations
  - 5.4.0: In numbers
- **MP-02: prints**
  - 5.3.0: (1) how many findings the stage of the review has, by state (2) how many actions the stage of the review has, by state
  - 5.4.0: (1) how many findings and questions are open, not due yet, to confirm or decided (the stage of the review) (2) how many actions the stage of the review has, by state
- **MP-03: section**
  - 5.3.0: Open findings and accepted risks
  - 5.4.0: What is open
- **MP-03: prints**
  - 5.3.0: (1) the open findings of the stage of the review (2) the actions on findings of the stage of the review
  - 5.4.0: the open findings under what is the matter, each with its questions, its actions and the controls that fit it (the stage of the review)
- **MP-14: section (new)**
  - 5.4.0: What is open
- **MP-14: label (new)**
  - 5.4.0: Questions that should be answered by now
- **MP-14: prints (new)**
  - 5.4.0: the questions with no answer that should have one by now (the stage of the review)
- **MP-14: the team can add words (new)**
  - 5.4.0: no
- **MP-06: section**
  - 5.3.0: Open findings and accepted risks
  - 5.4.0: What the team decided
- **MP-06: prints**
  - 5.3.0: the risks accepted on findings of the stage of the review, with who accepted them and why
  - 5.4.0: the risks that were accepted, of questions and of whole findings (the stage of the review)
- **MP-12: section (new)**
  - 5.4.0: What the team decided
- **MP-12: label (new)**
  - 5.4.0: Exceptions and waivers
- **MP-12: prints (new)**
  - 5.4.0: the exceptions and waivers that cover everything; the field is left out when there is none (the stage of the review)
- **MP-12: the team can add words (new)**
  - 5.4.0: no
- **MP-16: section (new)**
  - 5.4.0: What the team decided
- **MP-16: label (new)**
  - 5.4.0: Checks that the team decided not to make
- **MP-16: prints (new)**
  - 5.4.0: the checks that the team decided not to make; the field is left out when there is none (the stage of the review)
- **MP-16: the team can add words (new)**
  - 5.4.0: no
- **MP-13: section (new)**
  - 5.4.0: What the team decided
- **MP-13: label (new)**
  - 5.4.0: What cannot be found out any more
- **MP-13: prints (new)**
  - 5.4.0: what the team recorded that it cannot find out any more; the field is left out when there is none (the stage of the review)
- **MP-13: the team can add words (new)**
  - 5.4.0: no
- **MP-15: section (new)**
  - 5.4.0: What the team decided
- **MP-15: label (new)**
  - 5.4.0: To confirm
- **MP-15: prints (new)**
  - 5.4.0: the answers with no result, record or letter behind them, and what nobody recorded in the stage (the stage of the review)
- **MP-15: the team can add words (new)**
  - 5.4.0: no
- **MP-11: section (new)**
  - 5.4.0: Not due yet, closed or not applicable
- **MP-11: label (new)**
  - 5.4.0: Answered, but not due yet
- **MP-11: prints (new)**
  - 5.4.0: the open questions whose moment has not come (the stage of the review)
- **MP-11: the team can add words (new)**
  - 5.4.0: no
- **MP-05: section**
  - 5.3.0: Findings closed by a mitigation or a changed decision
  - 5.4.0: Not due yet, closed or not applicable
- **MP-05: label**
  - 5.3.0: What the team recorded about each closed finding
  - 5.4.0: Closed findings
- **MP-05: prints**
  - 5.3.0: (1) the findings closed by an action marked done or by a changed decision of the stage of the review (2) the actions on findings of the stage of the review that are marked done
  - 5.4.0: the closed findings, with what closed each question (the stage of the review)
- **MP-07: section**
  - 5.3.0: Questions left unanswered or recorded as not applicable
  - 5.4.0: Not due yet, closed or not applicable
- **MP-07: label**
  - 5.3.0: Questions of this stage with no decision
  - 5.4.0: Other questions of this stage with no answer
- **MP-07: prints**
  - 5.3.0: the questions of the stage that have no decision
  - 5.4.0: the other questions with no answer: not due yet, or with no set moment (the stage of the review)
- **MP-08: section**
  - 5.3.0: Questions left unanswered or recorded as not applicable
  - 5.4.0: Not due yet, closed or not applicable
- **MP-08: prints**
  - 5.3.0: the questions of the stage recorded as not applicable, each with its reason
  - 5.4.0: the questions answered "Not applicable", and those that nobody has to answer, each with its reason (the stage of the review)
- **MP-04: section (gone)**
  - 5.3.0: Open findings and accepted risks
- **MP-04: label (gone)**
  - 5.3.0: Controls the framework suggests for open findings
- **MP-04: prints (gone)**
  - 5.3.0: the controls that the framework suggests for each open finding
- **MP-04: the team can add words (gone)**
  - 5.3.0: no

## What you sign

You sign content 5.4.0 in nine groups. Each has a code, its hash, worked out from everything in the group. When one text or setting changes after the signing, the code changes, and the release command refuses the version until that group is signed again.

The group `other-content` also holds texts and settings that did not change and that nobody has signed before. All of them are in `texts/other-content.md`.

| Group | Code (hash) |
|---|---|
| `help-and-reason-codes` | `ec52348cd39919bd88e0264c94ca5881cebc764939d147f3db6af0b7c2488063` |
| `risk-mapping` | `79fdd0284601cc4fc088a549c48cf249d995d7ce105b25b299adc9aefdb4effd` |
| `other-content` | `3570c1241b283691f64bb139aabd843f93d4aefde3828cb97d04f83150ad83b5` |
