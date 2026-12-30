# Sitting: content 5.4.0, controls, help lines and reason codes (draft of 29 Dec 2026, not yet decided)

This file shows every control text, document help line, reason code, stage description and description of the platform that differs between content 5.3.0 and the draft 5.4.0, with both texts. A value that is not listed here is the same in both versions. It was generated from `data/content/5.3.0` and `data/content/5.4.0`. Nothing here is approved, and 5.3.0 is still the version that runs. **Not complete since 31 December 2026:** the boxes of an answer, the kind and source of a question, its due point, its lines on the list of open questions, 58 changed hints and the new document layouts came after this comparison was made. They stand in full in `texts/`. This file is made again before a sitting.

## Controls

A control can belong to areas of more than one stage, so each is shown once, here.

### C-01 Alternatives Analysis

In: PP-01, PO-05.

- **Link 2**
  - 5.3.0: title: Canada Algorithmic Impact Assessment (AIA) Tool; url: https://www.canada.ca/en/government/system/digital-government/digital-government-innovations/responsible-use-ai/algorithmic-impact-assessment.html; type: framework
  - 5.4.0: title: Canada Algorithmic Impact Assessment (AIA) Tool: asks why you are automating and what it does to people's rights; url: https://www.canada.ca/en/government/system/digital-government/digital-government-innovations/responsible-use-ai/algorithmic-impact-assessment.html; type: framework

### C-02 Cost-Benefit & Impact Assessment

In: PP-01, PO-05.

- **Link 2**
  - 5.3.0: title: WHO Ethics & Governance of AI for Health; url: https://www.who.int/publications/i/item/9789240029200; type: framework
  - 5.4.0: title: WHO: Ethics and governance of artificial intelligence for health (2021); url: https://www.who.int/publications/i/item/9789240029200; type: framework

### C-03 Data Quality & Representativeness Audit

In: PP-02, PP-04, PP-05, PP-07, IP-07.

- **Description**
  - 5.3.0: Check whether your training data is complete, accurate, and actually represents the people the model will affect.
  - 5.4.0: Check the quality of your data, including missing values, duplicate records and values that cannot be right, and compare who is in it with the people your system will serve.

### C-04 Bias Detection in Data

In: PP-03, PP-07.

- **Description**
  - 5.3.0: Look for biases baked into the data: how it was collected, who labeled it, and what got measured.
  - 5.4.0: Look for signs of bias in the data: outcomes that differ between groups, inputs that can stand in for a sensitive attribute, and labellers who disagree. Ask too how the data was collected, labelled and measured, and whether past unfair treatment shaped it.

### C-05 Data Distribution Analysis

In: PP-02, PP-04, PP-05.

- **Link 2**
  - 5.3.0: title: SciPy: statistics reference (scipy.stats); url: https://docs.scipy.org/doc/scipy/reference/stats.html; type: tool
  - 5.4.0: title: SciPy: chi-square test against expected counts (stats.chisquare); url: https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.chisquare.html; type: tool

### C-06 Identifying Groups Who Could Be Harmed

In: PP-03.

- **Name**
  - 5.3.0: Protected Group Identification
  - 5.4.0: Identifying Groups Who Could Be Harmed
- **Description**
  - 5.3.0: Who could be harmed by this system? Identify the protected and vulnerable groups in your specific deployment context.
  - 5.4.0: Who could be harmed by this system? List the groups of people it could harm in the place where it will be used.
  - You chose the name on 29 December 2026 ("Change and mark (Recommended)"). The new description follows the name; you have not seen its words before this sheet.
- **Link 3**
  - 5.3.0: title: Microsoft Fairlearn: Fairness Assessment & Mitigation; url: https://fairlearn.org/main/user_guide/index.html; type: tool
  - 5.4.0: title: Fairlearn: performing a fairness assessment, with a section on finding the groups that might be harmed; url: https://fairlearn.org/main/user_guide/assessment/perform_fairness_assessment.html; type: tool
- **Link 4 (new)**
  - 5.4.0: title: Uganda: National Equal Opportunities Policy 2022, with a table of vulnerable groups (PDF); url: https://eoc.go.ug/wp-content/uploads/2023/10/NATIONAL-EQUAL-OPPORTUNTIES-POLICY.pdf; type: guidance

### C-07 Stakeholder Impact Mapping

In: PP-04.

- **Link 2**
  - 5.3.0: title: OECD AI Principles: Inclusive Growth & Stakeholder Engagement; url: https://oecd.ai/en/ai-principles; type: framework
  - 5.4.0: title: OECD AI Principle 1.1: inclusive growth, sustainable development and well-being; url: https://oecd.ai/en/dashboards/ai-principles/P5; type: framework

### C-08 Sampling Strategy Design

In: PP-05.

- **Description**
  - 5.3.0: Document how you will sample data to avoid over- or under-representing any group.
  - 5.4.0: Plan how people or records will be chosen for your data: who could be left out, and how many you need from each group you want results for. Write the plan down.
- **Link 1**
  - 5.3.0: title: scikit-learn: Cross-validation & Stratified Sampling; url: https://scikit-learn.org/stable/modules/cross_validation.html; type: tool
  - 5.4.0: title: scikit-learn: cross-validation, with splits that keep class shares and keep each person in one set; url: https://scikit-learn.org/stable/modules/cross_validation.html; type: tool
- **Link 3 (new)**
  - 5.4.0: title: United Nations: Designing Household Survey Samples, Practical Guidelines (PDF); url: https://unstats.un.org/unsd/demographic/sources/surveys/Series_F98en.pdf; type: guidance

### C-09 Data Governance Framework

In: PP-06, IP-07.

- **Link 2**
  - 5.3.0: title: OECD AI Principles: Data Governance & Stewardship; url: https://oecd.ai/en/ai-principles; type: framework
  - 5.4.0: title: OECD AI Principles: overview, including privacy and accountability; url: https://oecd.ai/en/ai-principles; type: framework
- **Link 3**
  - 5.3.0: title: DAMA International: Data Management Body of Knowledge (DMBOK); url: https://www.dama.org/cpages/body-of-knowledge; type: framework
  - 5.4.0: title: DAMA International: overview of the Data Management Body of Knowledge (the book is ordered separately); url: https://www.dama.org/cpages/body-of-knowledge; type: framework
- **Link 4 (new)**
  - 5.4.0: title: Digital Curation Centre: Checklist for a Data Management Plan; url: https://www.dcc.ac.uk/resources/data-management-plans/checklist; type: guidance

### C-10 Privacy & Anonymisation Protocols

In: PP-06.

- **Description**
  - 5.3.0: Remove or mask personal identifiers so individuals cannot be re-identified from the data.
  - 5.4.0: Remove, replace or coarsen details that identify people, then check who could still be singled out. This makes identifying someone harder, not impossible.
- **Link 3 (new)**
  - 5.4.0: title: UK Data Service: anonymising text, audio, images and tables; url: https://ukdataservice.ac.uk/learning-hub/research-data-management/anonymisation/; type: guidance

### C-11 Informed Consent Framework

In: PP-06.

- **Link 1**
  - 5.3.0: title: WHO Ethics & Governance of AI for Health: Consent Guidance; url: https://www.who.int/publications/i/item/9789240029200; type: framework
  - 5.4.0: title: WHO: Ethics and governance of artificial intelligence for health (2021); url: https://www.who.int/publications/i/item/9789240029200; type: framework
- **Link 2**
  - 5.3.0: title: UNESCO Recommendation on Ethics of AI: Informed Participation; url: https://www.unesco.org/en/artificial-intelligence/recommendation-ethics; type: framework
  - 5.4.0: title: UNESCO Recommendation on the Ethics of Artificial Intelligence; url: https://www.unesco.org/en/artificial-intelligence/recommendation-ethics; type: framework
- **Link 3**
  - 5.3.0: title: GDPR Articles 13-14: Information Requirements for Consent; url: https://gdpr-info.eu/art-13-gdpr/; type: framework
  - 5.4.0: title: EU GDPR Article 13: information to be provided where personal data are collected from the data subject; url: https://gdpr-info.eu/art-13-gdpr/; type: framework
- **Link 4 (new; the earlier link 4 is now link 5)**
  - 5.4.0: title: EU GDPR Article 14: information to be provided where personal data have not been obtained from the data subject; url: https://gdpr-info.eu/art-14-gdpr/; type: framework

### C-12 Labelling Quality Assurance

In: PP-07.

- **Name**
  - 5.3.0: Labeling Quality Assurance
  - 5.4.0: Labelling Quality Assurance
- **Description**
  - 5.3.0: When humans label data, check that different labelers agree. Write clear guidelines and measure inter-rater reliability.
  - 5.4.0: Write clear labelling guidelines, have some items labelled by at least two people, and measure how often labellers agree. Agreement does not show that the labels are right.
  - Your answer on the name spoke only of the spelling "labellers". This sentence goes further: the review had proposed it on 24 December 2026, and it waited for the name.
- **Link 3**
  - 5.3.0: title: Label Studio: Open-Source Data Annotation Platform; url: https://labelstud.io/; type: tool
  - 5.4.0: title: Label Studio: open-source labelling tool for text, audio and images (its free edition does not measure agreement); url: https://labelstud.io/; type: tool

### C-15 Bias Mitigation Techniques

In: IP-01.

- **Description**
  - 5.3.0: Use techniques like reweighting, adversarial debiasing, or fairness constraints to reduce bias during model training.
  - 5.4.0: If you have measured a gap between groups, try to reduce it: adjust the data before training, add fairness constraints during training, or set decision thresholds afterwards. Then measure every group again. A smaller gap does not by itself make the system fair.

### C-16 Stratified Model Evaluation

In: IP-02, IP-05.

- **Description**
  - 5.3.0: Sometimes one model cannot serve everyone well. Check whether separate models or stratified approaches would be fairer.
  - 5.4.0: One model may not serve every group equally well. Compare one model for everyone with separate models or stratified approaches, and check the results for each group before you choose.
- **Link 3 (new)**
  - 5.4.0: title: scikit-learn: StratifiedGroupKFold; url: https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html; type: tool

### C-17 Model Documentation (Model Card)

In: IP-03, IP-04, IP-06, PO-07.

- **Link 2**
  - 5.3.0: title: Google Model Card Toolkit; url: https://github.com/tensorflow/model-card-toolkit; type: tool
  - 5.4.0: title: Hugging Face: Annotated Model Card Template; url: https://huggingface.co/docs/hub/model-card-annotated; type: guidance
- **Link 7**
  - 5.3.0: title: EQUATOR Network: reporting guidelines library; url: https://www.equator-network.org/reporting-guidelines/; type: guidance
  - 5.4.0: title: EQUATOR Network: reporting guidelines library for health research; url: https://www.equator-network.org/reporting-guidelines/; type: guidance

### C-18 Explainability Analysis

In: IP-03, IP-05.

- **Description**
  - 5.3.0: Use SHAP, LIME, or feature importance to understand why the model makes the decisions it does.
  - 5.4.0: Use SHAP or feature importance to understand which inputs the model relies on, and ask people who know the field whether they make sense. This explains the model. It does not show what causes the outcome.

### C-19 Dataset Documentation (Datasheet)

In: PP-05, IP-06, PO-07.

- **Link 3**
  - 5.3.0: title: EQUATOR Network: reporting guidelines library; url: https://www.equator-network.org/reporting-guidelines/; type: guidance
  - 5.4.0: title: EQUATOR Network: reporting guidelines library for health research; url: https://www.equator-network.org/reporting-guidelines/; type: guidance

### C-20 Multi-stakeholder Consultation

In: PP-01, PO-06.

- **Link 3**
  - 5.3.0: title: AU Continental AI Strategy: Multi-stakeholder Governance; url: https://au.int/en/documents/20240809/continental-artificial-intelligence-strategy; type: framework
  - 5.4.0: title: African Union: Continental Artificial Intelligence Strategy; url: https://au.int/en/documents/20240809/continental-artificial-intelligence-strategy; type: framework
- **Link 4 (new)**
  - 5.4.0: title: Partnership on AI: Guidance for Inclusive AI, for teams new to public engagement; url: https://partnershiponai.org/guidance-for-inclusive-ai-new-practitioners/; type: guidance

### C-21 Monitoring & Drift Detection

In: IP-05, PO-01.

- **Description**
  - 5.3.0: Models degrade over time. Set up monitoring to catch performance drops and data drift before they cause harm.
  - 5.4.0: Set up monitoring to catch performance drops and data drift, and compare performance for each group as well as overall. Decide in advance who looks at the results, how often, and what they do when the results get worse.

### C-22 Scheduled Retraining Protocols

In: PO-01.

- **Description**
  - 5.3.0: Define when to retrain: what performance thresholds trigger it, who approves it, and how you validate the new version.
  - 5.4.0: Define when to retrain: what triggers it (such as performance thresholds, a change in the people served, or a set date), who approves it, and how you validate the new version.

### C-23 A/B Testing & Canary Deployment

In: PO-01.

- **Description**
  - 5.3.0: Roll out gradually. Canary deployments and A/B tests catch problems before they reach everyone.
  - 5.4.0: Roll out gradually. Start with one site or a small group of users (a canary deployment), compare the results with what is used today (as an A/B test does), and decide in advance what result lets you go further.

### C-25 Feedback & Redress Mechanisms

In: PO-03, PO-06.

- **Description**
  - 5.3.0: Give people a way to challenge AI decisions that affect them, and make the process accessible.
  - 5.4.0: Give people a way to report problems and to challenge AI decisions that affect them, and make the process accessible, including to people without a phone or an internet connection.
- **Link 4 (new)**
  - 5.4.0: title: NIST AI RMF Playbook, GOVERN 5.1: collecting and using feedback from people outside the team; url: https://airc.nist.gov/airmf-resources/playbook/govern/; type: framework

### C-27 User Training & Literacy Programmes

In: PO-04.

- **Name**
  - 5.3.0: User Training & Literacy Programs
  - 5.4.0: User Training & Literacy Programmes
- **Link 1**
  - 5.3.0: title: OECD AI Policy Observatory: AI Literacy & Education; url: https://oecd.ai/en/ai-principles; type: framework
  - 5.4.0: title: OECD AI Principles: overview, including building human capacity; url: https://oecd.ai/en/ai-principles; type: framework
- **Link 4 (new)**
  - 5.4.0: title: NIST AI RMF Playbook, MAP 3.4: operator and practitioner proficiency; url: https://airc.nist.gov/airmf-resources/playbook/map/; type: framework

### C-28 Deployment Documentation

In: IP-06, PO-03, PO-07.

- **Name**
  - 5.3.0: Codebook & Deployment Documentation
  - 5.4.0: Deployment Documentation

The template of this control carries the old name in its title and its heading. The changed template is `templates/C-28_codebook-deployment.html` beside this file. It needs its own review, as every template does, and replaces the present one when 5.4.0 is released. Its address stays the same, so links that teams saved still open it.

The notebook of C-21 names this control too, in its last cell. That cell is written by hand, so it must be changed to "C-28 Deployment Documentation" for the release, and the notebook reviewed again.

Documents made from earlier seals keep the earlier names of all three controls.

No text changed in C-13, C-14, C-24, C-26.

## Stage descriptions

### pre-processing

- **Description**
  - 5.3.0: Problem formulation, data collection, and data preparation — laying the groundwork for responsible AI.
  - 5.4.0: Problem formulation, effects on people, data collection and quality, bias in the data, consent, and privacy.

### in-processing

- **Description**
  - 5.3.0: Model selection, training, evaluation, and fairness analysis — building the model responsibly.
  - 5.4.0: Model selection, training, evaluation, fairness, explanations, documentation, reproducibility, and resistance to manipulation.

### post-processing

- **Description**
  - 5.3.0: Deployment, monitoring, accountability, and user engagement — sustaining responsible AI in production.
  - 5.4.0: Approvals, deployment, human oversight, monitoring, accountability, documentation, work with users and affected communities, barriers to access, and retirement.

## Description of the platform

No page reads this value. The same words are the definition of the platform's name in `data/vocabulary.json`, and Home shows them from there.

- **Description** (`projectConfig.json`)
  - 5.3.0: A structured assessment for evaluating AI systems across the development lifecycle against established responsible AI principles.
  - 5.4.0: A place where your team records its decisions about each AI system, tracks what is open and makes documents.

The group `other-content` holds this description. It also holds the names and descriptions of the stages; the principle, description, context, introduced, exposed, mitigated and references of each risk area; the title, description and kinds of bias of each module; the module, kind, options, condition and principle of each question; the order of the questions and of the controls; and the list of stages that apply to a project. Of these, the modules, the kinds, conditions and principles of the questions, both orders and the list of stages are the same as in 5.3.0.

**On no page:** the description of the platform, the names and descriptions of the stages, the description and kinds of bias of a module, the principle of a question, and what a risk area says under introduced, exposed and mitigated.

## Document help lines

- **data_card**
  - 5.3.0: Teams use this as the description of the data in a data transfer agreement, or as dataset documentation for a conference or repository. Check what the person asking for it needs.
  - 5.4.0: You can use this as the description of the data in a data transfer agreement, or as dataset documentation for a conference or repository. Check what the person asking for it needs.

- **model_card**
  - 5.3.0: Teams paste this into a model card on a repository such as Hugging Face, or use it to answer a conference or journal checklist. It can help with a regulator's technical file, but it is not one.
  - 5.4.0: You can paste this into a model card on a repository such as Hugging Face, or use it to answer a conference or journal checklist. It can help with a regulator's technical file, but it is not one.

- **mitigation_plan**
  - 5.3.0: Teams use this where a protocol, a data protection impact assessment or a funder asks for the risks and the measures against them. If you seal the stage again later, the new plan can go with an annual renewal or an amendment. The platform does not estimate likelihood or impact: if your template asks for them, add them outside the platform.
  - 5.4.0: You can use this where a protocol, a data protection impact assessment or a funder asks for the risks and the measures against them. It is not a complete impact assessment by itself. It covers one stage. Its findings and accepted risks are only those recorded for that stage, so other risks may be missing. If you seal the stage again later, the new plan can go with an annual renewal or an amendment. The platform does not estimate likelihood or impact, or ask whether the use of the data is necessary and in proportion: if your template asks for them, add them outside the platform.

## Reason codes

### na_no_personal_data

- **Use when**
  - 5.3.0: The project holds no information that could identify a person. The platform chooses this for you when you answer "no" to the question on personal data.
  - 5.4.0: The project holds no information that could identify a person.

### na_no_people_affected

- **Use when**
  - 5.3.0: Its outputs are about things (crops, roads, weather) and no person is judged by them.
  - 5.4.0: Its outputs are about things (roads, weather) and no person is judged by them.

### na_answered_elsewhere

- **Taken out.** 5.4.0 no longer offers this reason. It was a reason for Not applicable. An answer already saved with it keeps it, and documents print it as before. A team that saves such an answer again chooses another reason.
  - Label in 5.3.0: Answered under another question
  - Use when, in 5.3.0: Another question already records the same practice.
  - Reason must say, in 5.3.0: The other question's id.

### ny_needs_skills

- **Use when**
  - 5.3.0: The team does not yet know how. The suggestions, templates and notebooks are aimed at this case.
  - 5.4.0: The team does not yet know how. Where there are suggestions, templates or notebooks, they are aimed at this case.

### ny_first_considered

- **Reason must say**
  - 5.3.0: Nothing more; this is an honest answer.
  - 5.4.0: You can say the question was new to your team, then say what you will do next.

**Texts that still wait for a legal reader.** Links 3 and 4 of C-11 and the help line of the mitigation plan follow, with changes, an answer of 29 December 2026 that was made with an AI tool. The name of C-06 was chosen by the platform's owner after that answer. The answer says that it is not formal legal advice. No legal reader and no advocate has read these texts.

## What you sign

You sign content 5.4.0 in nine groups. Nothing is signed yet. Each group below has a code (its hash), worked out from its texts. If one text or setting in the group changes after the signing, the code changes, and the release tool refuses the version until the group is signed again.

**To be signed in the group `other-content`:** the three stage descriptions and the description of the platform in this file. The ninth group is new in 5.4.0. It holds everything else that a page or a rule reads, and what each of the three documents prints under which label, so signing it also approves texts that did not change since 5.3.0 and that nobody has signed before. `texts/other-content.md` shows all of it.

| Group | Code (hash) |
|---|---|
| `help-and-reason-codes` | `6c202408c2f9a7a230a0646ac4c284b055932e661bfa1cb23cf9a55bee16c55d` |
| `risk-mapping` | `3434558bdc4eba3d299239138e65c5883d82f7f699c1a4f984ddeb22704477bd` |
| `other-content` | `f71fbb87aaed4ff2aeb8e1d5be202637bf8e49679b02e08d46870635eb8b9710` |
