# The pre-processing texts of content 5.4.0

22 questions, in the order S-12 shows them.

## Q-PP-01

**Question:** Have you checked whether AI is the best approach, compared with simpler options such as a statistical model, a set of rules or a manual process?

| Text | Wording |
|---|---|
| Expected practice | Before building, your team compares the AI approach with at least one simpler method and one option that needs no computer, for the same problem. The comparison covers expected performance, cost, the skills and infrastructure each needs to keep running, and the risks to the people affected. Your team writes down its choice and why. |
| Why this is asked | An AI model that a rule or a manual process could match still costs money, energy and upkeep, and its errors fall on the people it serves. |
| Answer label, done | Yes, we compared the options |
| Answer label, partly | Partly, more to compare or write down |
| Answer label, not_yet | Not yet compared |
| Answer label, not_applicable | No comparison of options applies |
| Answer prompt, done | Name the options you compared, what decided the choice and where the full comparison is kept. This text is your team's record and prints in no document. |
| Answer prompt, partly | Name the options compared so far, what you compared them on and what is still to do or write down. This is your team's record and prints in no document. |
| Answer prompt, not_yet | Say when you will compare the options and who will do it, by role. |
| Answer prompt, not_applicable | Explain why your project has no simpler option to weigh against AI. A manual process counts as one. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete written comparison of AI with simpler options, including the choice and why. |
| Source (not on a page) | NIST, AI Risk Management Framework 1.0 (NIST AI 100-1), Core, MANAGE 2.1 and MAP 3.2 (costs, money and other); UNESCO, Recommendation on the Ethics of Artificial Intelligence (2021), text on unesco.org, paragraph 26. The number of options, one of each sort, is the platform's own floor and is in none of them. |
| An open item can wait | until data collection has started or development begins |
| Open item, not known yet | Not settled in writing yet: whether a simpler option would do as well as AI. |
| Controls not suggested | C-20 Multi-stakeholder Consultation |
| Evidence example 1 | an alternatives analysis (C-01), filled in |
| Evidence example 2 | the protocol section with the comparison |
| Evidence example 3 | minutes of the meeting where you made the choice, with people's names taken out |

## Q-PP-02

**Question:** Have you defined the problem your system will solve, with its objectives and success measures?

| Text | Wording |
|---|---|
| Expected practice | Your team has a written problem statement that names who has the problem, what decision or task your system will support, and what success looks like. It states success in terms you can check later: the measure, the target you set, and what would count as not good enough. |
| Why this is asked | Without a written problem statement, it is hard to tell later whether your system helped, and the work can drift towards whatever the available data allows. |
| Answer label, done | Yes, we defined the problem |
| Answer label, partly | Partly, some parts are still to write |
| Answer label, not_yet | Not yet defined |
| Answer label, not_applicable | No problem statement applies |
| Answer prompt, done | State the problem, who has it, the decision or task your system will support, your success measures and target, and where the full statement is kept. This prints in the data card and the model card. |
| Answer prompt, partly | State the problem and the decision or task your system will support, as far as you have settled them, then say what is still missing. This prints in the data card and the model card. |
| Answer prompt, not_yet | Say that the problem statement is not yet written, what you know of the problem so far, and when you will write it. This prints in the data card and the model card. |
| Answer prompt, not_applicable | Explain why your project needs no defined problem or success measures. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | record |
| Risk area it belongs to | PP-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete, written problem statement that says what success looks like. |
| No control covers it | yes |
| Source (not on a page) | NIST AI Risk Management Framework 1.0, Core, MAP 1.1, for purpose; Passi and Barocas (2019), Problem Formulation and Fairness, arXiv:1901.02547, section 5, on turning a broad goal into a problem that can be worked on. Neither source asks for a stated point of failure; that part is the platform's own. |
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
| Evidence example 1 | the problem statement in the protocol or concept note |
| Evidence example 2 | a one-page project brief with objectives and success measures |
| Evidence example 3 | minutes that write out the agreed problem and success measures, with people's names taken out |

## Q-PP-03

**Question:** Have you listed the groups your system affects, directly or indirectly, and how it affects each of them?

| Text | Wording |
|---|---|
| Expected practice | Your team has a list of the groups your system affects: the people who use its outputs, the people the outputs are about, the people whose data trains it, and others who carry its costs or benefits. For each group, the list says how your system affects it. |
| Why this is asked | Harm to a group left off the list is easily missed, and the later questions on groups, consent and consultation all build on this list. |
| Answer label, done | Yes, we listed the groups affected |
| Answer label, partly | Partly, some groups or effects so far |
| Answer label, not_yet | Not yet listed |
| Answer label, not_applicable | No list of those affected applies |
| Answer prompt, done | Name each group by role or category, never as individuals, starting with the people who use the outputs, and how each is affected. Say where the list is kept; this prints in the model card. |
| Answer prompt, partly | Name the groups listed so far by role or category, never as individuals, users of the outputs first, and how each is affected. Say what is still missing; this prints in the model card. |
| Answer prompt, not_yet | Say who will use the outputs, by role and never by name, and when you will list the other groups your system affects. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your system affects no group of people that needs listing. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Kind (not on a page) | record |
| Risk area it belongs to | PP-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete list of the groups the system affects and the effect on each. |
| Source (not on a page) | Friedman, Kahn and Borning, Value Sensitive Design and Information Systems (undated author copy at vsd.ccs.neu.edu, forthcoming in Zhang and Galletta (Eds.)), section 6.2 (identify direct and indirect stakeholders) and section 6.3 (benefits and harms for each group). |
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
| Controls not suggested | C-03 Data Quality & Representativeness Audit; C-05 Data Distribution Analysis |
| Evidence example 1 | a stakeholder list or map in the protocol |
| Evidence example 2 | a stakeholder impact map (C-07), filled in |
| Evidence example 3 | meeting notes that hold the list of groups, with people's names taken out |

## Q-PP-04

**Question:** Have you assessed how your system might affect groups who could be harmed, for example by gender, age, ethnicity, disability or income?

| Text | Wording |
|---|---|
| Expected practice | Your team has named the groups who could be harmed or left out where your system will be used, including groups marginalised locally. For each, it has written down how your system could affect it and what you will check or change because of it. |
| Why this is asked | Harms from AI systems can fall hardest on groups already disadvantaged or underrepresented in the data, and which groups those are depends on the setting. |
| Answer label, done | Yes, we assessed the effects |
| Answer label, partly | Partly, more to assess or write down |
| Answer label, not_yet | Not yet assessed |
| Answer label, not_applicable | No assessment of group effects applies |
| Answer prompt, done | Name the groups you considered, the main effect on each, what you decided about the largest risk and where this is written down. Describe groups, never individuals, and upload no records about them. |
| Answer prompt, partly | Name the groups assessed so far, the main effect on each, and what is still to assess, decide or write down. Describe groups, never individuals, and upload no records about them. |
| Answer prompt, not_yet | Say which groups you expect to assess and when. Describe groups, never individuals, and upload no records about them. |
| Answer prompt, not_applicable | Explain why your project does not need to assess effects on different groups of people. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-03 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of effects on groups who could be harmed and the planned response. |
| Source (not on a page) | UNESCO, Recommendation on the Ethics of Artificial Intelligence (2021), paragraphs 28 and 50; CIOMS (2016), International Ethical Guidelines for Health-related Research Involving Humans, commentary on Guideline 15, on context; Asiedu et al. (2024), The Case for Globalizing Fairness, arXiv:2403.03357, abstract, on colonial history, country of origin and national income level. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: how the system could affect groups who could be harmed. |
| Open item, a check found a problem | An assessment found an effect that concerns the team, for at least one group. |
| Part result (choice), on the form | What did the assessment of effects on groups show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the assessment of effects on groups showed |
| Part result (choice), choice `none` | No effect that concerns us |
| Part result (choice), choice `none`, a document prints | On the groups it assessed, the team saw no effect that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | An effect that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found an effect on at least one group that concerned it and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | An effect that concerns us, for at least one group |
| Part result (choice), choice `concern`, a document prints | For at least one group, the team found an effect that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one group, the team had too little information to say how that group could be affected. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, no one from one of the groups was asked, or nothing is written about how similar systems affected it. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | This document does not list the groups that were assessed. |
| Controls not suggested | C-03 Data Quality & Representativeness Audit |
| Evidence example 1 | the section on effects by group in the protocol or in a stakeholder impact map (C-07) |
| Evidence example 2 | notes from a consultation with group representatives, with names and identifying details taken out |
| Evidence example 3 | a written analysis of effects by group |

## Q-PP-05

**Question:** Have you assessed how your system could affect human rights?

| Text | Wording |
|---|---|
| Expected practice | In proportion to the risk, your team has assessed how your system could affect people's rights, such as privacy, fair treatment, access to services and the chance to challenge a decision. For a low-stakes tool this can be a short written note; for a system that decides about people, it is a fuller assessment. |
| Why this is asked | Some harms fall on everyone your system touches, such as a lost chance to appeal or a withheld service; this question asks about those rights, and a separate question asks about particular groups. |
| Answer label, done | Yes, we assessed it |
| Answer label, partly | Partly, more to assess or write down |
| Answer label, not_yet | Not yet assessed |
| Answer label, not_applicable | No assessment of rights applies |
| Answer prompt, done | Say which rights you assessed, any effect found, what you changed and where this is kept, naming reviewers by role. If a short note was enough, say why the risk is low. |
| Answer prompt, partly | Say which rights you have looked at so far, any effect you found, and what is still to assess or write down. |
| Answer prompt, not_yet | Say when you will assess the rights at stake and who will do it, by role. |
| Answer prompt, not_applicable | Explain why your project needs no assessment of effects on people's rights, not even a short note. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-01 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written assessment of effects on people's rights, in proportion to the system's risk. |
| Source (not on a page) | UNESCO, Recommendation on the Ethics of Artificial Intelligence (2021), paragraphs 25, 26, 38 and 50; Government of Canada, Algorithmic Impact Assessment page (canada.ca), section 2.2, for depth in proportion to impact. No source was found for a short note as the lower level. EU AI Act, Article 27, describes one assessment for certain deployers of high-risk systems, with a template to simplify it. |
| An open item can wait | until data collection has started or development begins |
| Open item, not known yet | Not fully known yet: how the system could affect people's rights. |
| Open item, a check found a problem | An assessment found an effect on people's rights that concerns the team. |
| Part result (choice), on the form | What did the assessment of rights show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the assessment of rights showed |
| Part result (choice), choice `none` | No effect that concerns us |
| Part result (choice), choice `none`, a document prints | On the rights it assessed, the team saw no effect that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | An effect that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found an effect on at least one right that concerned it and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | An effect that concerns us, for at least one right |
| Part result (choice), choice `concern`, a document prints | For at least one right, the team found an effect that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one right, the team had too little information to say how that right could be affected. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, it was not settled how a person could question a decision, or who would see their data. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Controls not suggested | C-03 Data Quality & Representativeness Audit; C-20 Multi-stakeholder Consultation |
| Evidence example 1 | the rights assessment, or its section of the impact assessment (C-02) |
| Evidence example 2 | an ethics committee's comments on rights |
| Evidence example 3 | the decision note on changes made |

## Q-PP-24

**Question:** Have you checked which perspectives the problem needs (disciplines, lived experience, gender, language and culture of the people affected) and brought in the ones your team lacks?

| Text | Wording |
|---|---|
| Expected practice | Your team lists the perspectives the problem needs and compares them with the people it has. It fills the gaps it finds, for example with a domain adviser, a community representative or a reviewer from another discipline. The list says who fills each gap, by role, and how they take part. |
| Why this is asked | People who share a background can miss the same things. Checking can show which perspectives are missing and need bringing in, for example through multi-stakeholder consultation. |
| Answer label, done | Yes, we checked and filled any gaps |
| Answer label, partly | Partly, more to do or write down |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of perspectives applies |
| Answer prompt, done | Name any missing perspectives, the team or role providing each, and where the list is kept. Record no one's gender, nationality or other personal details. |
| Answer prompt, partly | Name the gaps filled, by team or role, and what is left to do. Record no one's gender, nationality or other personal details. |
| Answer prompt, not_yet | Name the perspectives you think are missing and when you will bring them in. Record no personal details about anyone. |
| Answer prompt, not_applicable | Explain why your team does not need to know which perspectives the problem calls for. Record no personal details about anyone. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | PP-01 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete list of the perspectives needed, any gaps, and who fills each and how. |
| Open item, open | No complete check of the perspectives the problem needs, with the gaps filled. |
| Controls not suggested | C-01 Alternatives Analysis; C-02 Cost-Benefit & Impact Assessment; C-03 Data Quality & Representativeness Audit; C-04 Bias Detection in Data; C-05 Data Distribution Analysis; C-06 Identifying Groups Who Could Be Harmed |
| Evidence example 1 | the list of perspectives, by team or role and without names |
| Evidence example 2 | terms of reference for an advisory group |
| Evidence example 3 | notes from a review by an outside adviser, with people's names taken out |

## Q-PP-07

**Question:** Have you estimated the energy your system needs, for training and for use?

| Text | Wording |
|---|---|
| Expected practice | Before building, your team estimates the computing needed to train and run your system, and the energy it uses, then weighs that cost against the expected benefit. An estimate can come from hardware hours times the device's power draw, or from a short trial run measured with a tool such as CodeCarbon. Your team writes down the estimate and its choice. |
| Why this is asked | Large models can need more money than small projects have and more power than unreliable grids supply, and an early estimate leaves time to choose a lighter method. |
| Answer label, done | Yes, we estimated the energy use |
| Answer label, partly | Partly, the estimate is not finished |
| Answer label, not_yet | Not yet estimated |
| Answer label, not_applicable | No energy estimate applies |
| Answer prompt, done | Give your estimate of the energy and the computing hours it rests on, how you made it and what you chose because of it. This prints in the model card. |
| Answer prompt, partly | Give the energy estimate you have so far, the computing hours it rests on, how you made it and what is missing. This prints in the model card. |
| Answer prompt, not_yet | Say when you will estimate computing hours and energy, and how. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your project needs no estimate of computing or energy. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-01 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No finished estimate of the energy the system needs. |
| Source (not on a page) | CodeCarbon documentation (docs.codecarbon.io/latest), methodology page (power sampled every 15 seconds during a run) and output page; Strubell et al. (2019), Energy and Policy Considerations for Deep Learning in NLP, arXiv:1906.02243, section 2, for hours times power draw. |
| An open item can wait | until data collection has started or development begins |
| Open item, not known yet | Not fully known yet: how much energy it takes to train and use the system. |
| Open item, a check found a problem | An estimate found an energy need that concerns the team. |
| Part result (choice), on the form | What did the energy estimate show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if a change of plan removed the concern, choose the answer that says so. |
| Part result (choice), where it is read | What the energy estimate showed |
| Part result (choice), choice `none` | An energy need that does not concern us |
| Part result (choice), choice `none`, a document prints | The team estimated an energy need that does not concern it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A need that concerned us until we changed the plan |
| Part result (choice), choice `fixed`, a document prints | The team estimated an energy need that concerned it, changed its plan, and says the need no longer concerns it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | A need that still concerns us |
| Part result (choice), choice `concern`, a document prints | The team estimated an energy need that still concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say how much energy the system needs. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, no trial run was made, or it is not known how often the system will be used. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What energy need or cost would have concerned you? |
| Part threshold (text), hint | Think of your budget, your power supply or how long training may run. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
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
| Not asked, groups: a document prints | The questions used here ask for one estimate, so training and use may not be given apart. |
| Controls not suggested | C-20 Multi-stakeholder Consultation |
| Evidence example 1 | the estimate in the protocol or impact assessment (C-02) |
| Evidence example 2 | CodeCarbon's output file (emissions.csv) from a short trial run |
| Evidence example 3 | a note comparing the energy use of two candidate methods |

## Q-PP-08

**Question:** Have you written down where your data comes from, how it was collected and why you chose it?

| Text | Wording |
|---|---|
| Expected practice | For each data source, your team has written down where the data came from, who collected it, how and when, and why it was chosen for this problem. The record is kept with the data, for example as a datasheet, so that someone outside your team could judge whether the data fits the use. |
| Why this is asked | Without a record of how the data was gathered, it is hard for others to judge whether it fits a use, repeat the work or see its limits. |
| Answer label, done | Yes, we recorded the data sources |
| Answer label, partly | Partly, some sources or facts recorded |
| Answer label, not_yet | Not yet recorded |
| Answer label, not_applicable | No data source applies |
| Answer prompt, done | Name each source, why it was gathered, why you chose it, who (by role) collected it, how, where and when; the data card prints this. Attach or link the datasheet for the model card, never the data. |
| Answer prompt, partly | For the sources recorded so far, say why the data was gathered, who (by role) collected it and how, why you chose it, and what is missing; this prints in the data card. Never upload the data itself. |
| Answer prompt, not_yet | Say why the data was or will be gathered, and which sources you will record and when; this prints in the data card. Never upload the data itself. |
| Answer prompt, not_applicable | Explain why your project uses no data that needs a record of where it came from. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | record |
| Risk area it belongs to | PP-05 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete record of how the data was sourced, collected and chosen. |
| Source (not on a page) | Gebru et al. (2021), Datasheets for Datasets, arXiv:1803.09010, section 3.3 for who, how and when, and section 3.5 for judging whether the data fits a use. |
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
| Controls not suggested | C-03 Data Quality & Representativeness Audit; C-05 Data Distribution Analysis; C-17 Model Documentation (Model Card); C-28 Deployment Documentation |
| Evidence example 1 | a datasheet for the dataset (C-19) |
| Evidence example 2 | the publisher's documentation, for a dataset you did not collect |
| Evidence example 3 | the data collection section of the protocol |
| Evidence example 4 | a link to the data-access agreement |

## Q-PP-09

**Question:** Have you checked whether your data represents the people your system will serve?

| Text | Wording |
|---|---|
| Expected practice | Your team compares the make-up of its data with the people your system will serve, group by group, for example by sex, age group, district, language, or rural and urban. It uses a source such as census or clinic figures, and writes down which groups are under-represented and what it does about them. |
| Why this is asked | A model learns from the people in its data, who may differ from those it will serve, and it can work less well for groups with few examples without anyone noticing. |
| Answer label, done | Yes, we checked who the data represents |
| Answer label, partly | Partly, some groups compared so far |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of representation applies |
| Answer prompt, done | Say which places the data covers, what you compared it with and what you did about any group it under-represents. This prints in the model card and the data card. |
| Answer prompt, partly | Say which places the data covers, what you compared it with and which groups are still to check. This prints in the model card and the data card. |
| Answer prompt, not_yet | Say which groups you already expect the data to under-represent, and when you will compare it with the people your system will serve. This prints in the model card and the data card. |
| Answer prompt, not_applicable | Explain why your data need not match any population, for example because it describes machines, not people. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-04 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No full comparison of the system's data with the people it will serve. |
| Source (not on a page) | Suresh and Guttag (2021), A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle, arXiv:1901.10002, section 3.2, first case (a target population that does not reflect the use population); notebooks C-03 (stop and decide) and C-05 (step 4), which warn that a census can be the wrong reference. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the data represents the people the system will serve. |
| Open item, a check found a problem | A check found at least one group under-represented in the data. |
| Part result (choice), on the form | What did the comparison of groups show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the comparison of groups showed |
| Part result (choice), choice `none` | No under-represented group that concerns us |
| Part result (choice), choice `none`, a document prints | Among the groups it compared, the team saw no under-represented group that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A group under-represented at first, which we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found at least one group under-represented in the data and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | At least one group is under-represented, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found at least one group under-represented in the data in a way that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the data represents the people the system will serve. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the data does not record age or language, or no recent census or clinic figures exist for the area. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What size of difference would have concerned you? |
| Part threshold (text), hint | Give the difference between a group's share of the data and its share of the people you will serve. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare with the people you will serve? |
| Part groups (text), hint | The number is the people in the data from the group. As the figure, write both shares: of the data, and of the people you will serve. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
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
| Controls not suggested | C-07 Stakeholder Impact Mapping |
| Evidence example 1 | the summary file from the data distribution notebook (C-05) |
| Evidence example 2 | a summary of the comparison with the population, small counts grouped or left out |
| Evidence example 3 | the section of a report or paper that gives the comparison |

## Q-PP-11

**Question:** Have you checked whether any input could stand in for a sensitive attribute, as village can for ethnicity, and decided what to do about it?

| Text | Wording |
|---|---|
| Expected practice | Your team checks which inputs could stand in for a sensitive attribute in its setting, such as village for ethnicity or phone type for income. Where it has the data, it tests how strongly they are linked. It writes down what it decides for each: keep, remove or monitor. |
| Why this is asked | Removing a sensitive attribute does not stop your model using it when another variable, such as place, language or name, carries the same information. |
| Answer label, done | Yes, we checked for stand-in inputs |
| Answer label, partly | Partly, checks or decisions still to do |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check for stand-in inputs applies |
| Answer prompt, done | Say whether your model uses or predicts a sensitive attribute, then which inputs you tested, how, and what you decided for each. This prints in the model card; record no one's attributes. |
| Answer prompt, partly | Say whether your model uses or predicts a sensitive attribute, what you decided for each input checked, and what is still to do. This prints in the model card; record no one's attributes. |
| Answer prompt, not_yet | Say whether your model uses or predicts a sensitive attribute, and when you will check its inputs. This prints in the model card. |
| Answer prompt, not_applicable | Say whether your model uses or predicts a sensitive attribute, and why no input in your setting could stand in for one. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-03 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No full check and decision on inputs that could stand in for sensitive attributes. |
| Source (not on a page) | NIST SP 1270 (2022), section 3.1.1 and section 3.2.2, last paragraph (avoiding strong correlation among inputs; it does not describe testing an input against an attribute); Blumenstock, Cadamuro and On (2015), Science 350(6264), correlation of 0.68 between predicted and reported wealth of phone subscribers; notebook C-04, steps 2 and 3. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether any input could stand in for a sensitive attribute. |
| Open item, a check found a problem | A check found an input that could stand in for a sensitive attribute. |
| Part result (choice), on the form | What did the check of the inputs show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of the inputs showed |
| Part result (choice), choice `none` | No link to a sensitive attribute that concerns us |
| Part result (choice), choice `none`, a document prints | Among the inputs it checked, the team saw no link to a sensitive attribute that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A link that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found at least one input that could stand in for a sensitive attribute and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | An input could stand in for a sensitive attribute, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found at least one input that could stand in for a sensitive attribute, and this concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether an input could stand in for a sensitive attribute. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the data does not record the sensitive attribute, so the link could not be tested. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | How strong a link to a sensitive attribute would have concerned you? |
| Part threshold (text), hint | You can use a figure or plain words, such as being able to guess a person's group from the input. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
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
| Not asked, groups: a document prints | This document has no table of the inputs checked. |
| Evidence example 1 | the output of a check on links between inputs and sensitive attributes, with no rows about single people |
| Evidence example 2 | a decision note listing possible stand-in variables and choices |
| Evidence example 3 | the feature list with notes |

## Q-PP-12

**Question:** Have you checked that the labels in your data are correct and consistent?

| Text | Wording |
|---|---|
| Expected practice | Your team writes labelling guidelines, has a share of items labelled twice, measures how often the labellers agree, and resolves or records the disagreements. Where labels come from routine records, it checks a sample against the source. Your team sets and writes down the share and the agreement it accepts. |
| Why this is asked | Your model can learn the mistakes in its labels, and when one site or language is labelled differently, the errors can fall on the people from it. |
| Answer label, done | Yes, we checked the labels |
| Answer label, partly | Partly, some label checks done |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No label check applies |
| Answer prompt, done | Say who assigned the labels, by role, and how, then how you checked them and any problem you found; this prints in the data card. Attach the agreement results, as totals. |
| Answer prompt, partly | Say how labels were assigned and by whom, by role, which checks are done, any problem found and which checks remain; this prints in the data card. Attach any agreement results you have, as totals. |
| Answer prompt, not_yet | Say how labels were assigned, by role, and when you will check them. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your data carries no labels, for example because neither training nor testing uses any. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer not_applicable: the help for not_applicable |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-07 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full check that the data's labels are correct and consistent. |
| Source (not on a page) | Artstein and Poesio (2008), Inter-Coder Agreement for Computational Linguistics, ACL Anthology J08-4004, sections 2.1 and 4.1.3; WHO, Data quality review toolkit, Module 1, Framework and metrics (version update December 2020), chapter 3, on data verification (recounting reported values from registers and patient files). |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the labels in the data are correct and consistent. |
| Open item, a check found a problem | A check found wrong or inconsistent labels that concern the team. |
| Part result (choice), on the form | What did the check of the labels show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of the labels showed |
| Part result (choice), choice `none` | No label problem that concerns us |
| Part result (choice), choice `none`, a document prints | In the labels it checked, the team saw no problem that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Wrong or inconsistent labels that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found wrong or inconsistent labels and says it has dealt with those it found. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Wrong or inconsistent labels that concern us |
| Part result (choice), choice `concern`, a document prints | The team found wrong or inconsistent labels that concern it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the labels are correct and consistent. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, too few items were labelled twice, or the source records could not be found. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What level of agreement would have been too low for you? |
| Part threshold (text), hint | Give a level of agreement between labellers, or a share of labels that match the source. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | Agreement the team would have found too low |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | For which languages, sites or groups did you check the labels? |
| Part groups (text), hint | The number is the items checked. The figure is the agreement, or the share of labels that match the source. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Languages, sites or groups checked |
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
| Controls not suggested | C-03 Data Quality & Representativeness Audit |
| Evidence example 1 | the labelling guidelines |
| Evidence example 2 | the agreement summary from the data bias notebook (C-04) |
| Evidence example 3 | a note on how disagreements were resolved |

## Q-PP-GATE-SENSITIVE

**Question:** Does your data contain information that could identify a person, or other sensitive personal information?

| Text | Wording |
|---|---|
| Expected practice | Your team checks every field and file it will hold, including free text, images and audio, for anything that could identify a person directly or in combination with other data, and records the answer. |
| Why this is asked | Personal data brings duties of consent and protection, and data can identify a person through a combination, such as a village, an age and a rare condition. |
| Reason prompt | Say which data you checked, field by field or file by file, and what you found. Describe the kinds of data, and never copy personal data here. What you write prints in the data card's field on consent; your Yes, No or Not sure also prints in the model card. If you answer Not sure, say what you still need to check. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Evidence example 1 | a data inventory saying for each field whether it can identify a person |
| Evidence example 2 | the data protection section of the protocol |

## Q-PP-13

**Question:** Have you obtained informed consent to collect and use your data?

| Text | Wording |
|---|---|
| Expected practice | The people whose data your team uses were told, in a language and form they understand, what it is for and that it may be used to build an AI system. They were also told who will use it, how long it is kept and how to withdraw, and they agreed to the uses now planned. Where others collected the data, or an ethics committee waived consent, your team holds the record of that. |
| Why this is asked | Consent for one purpose does not automatically cover training a model, and uses beyond it can stop the work and lose the trust of those who shared the data. |
| Answer label, done | Yes, consent covers all data and uses |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet obtained |
| Answer label, not_applicable | No consent step applies |
| Answer prompt, done | Say how consent was obtained, in which languages and how it covers AI and sharing; this prints in the data card. Attach the blank form, never signed ones. |
| Answer prompt, partly | Say which uses and groups your consent covers so far and which it does not; this prints in the data card. Attach the blank form, never signed ones. |
| Answer prompt, not_yet | Say how and when you will seek consent or a waiver. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your data needs neither consent nor a waiver. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer done: the label of done |
| Kind (not on a page) | duty |
| Risk area it belongs to | PP-06 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No consent or recorded waiver that covers every planned use of the data. |
| Source (not on a page) | Data Protection and Privacy Act, Cap. 97 (Uganda), sections 7(1), 7(2) and 9 (consent and its exceptions), 13(1)(a) to (i) (what people are told) and 2, 'consent'; Uganda National Council for Science and Technology, National Guidelines for Research Involving Humans (September 2025), sections 4.5.7 and 5.4.1 (waiver) and 5.1; CIOMS, International Ethical Guidelines (2016), Guidelines 9, 10 and 12. |
| A rule stands behind it (not on a page) | yes, and the body that made it can grant an exception |
| An open item can wait | until data collection has started or development begins |
| Open item, a rule stands behind it and it is not settled | Not settled yet: consent for all data and all planned uses. |
| Fifth answer, a waiver: label | No, a body with the authority waived it |
| Fifth answer, a waiver: prompt | Say why people were not asked for consent, and whether and how they are told about the use of their data. This prints in the data card. |
| Part basis (choice), on the form | What does this answer rest on? |
| Part basis (choice), hint | If more than one is true, choose the last one that is. |
| Part basis (choice), where it is read | What this answer rests on |
| Part basis (choice), choice `statement` | Our own statement |
| Part basis (choice), choice `statement`, a document prints | The team's own statement. |
| Part basis (choice), choice `record` | A record someone else can check |
| Part basis (choice), choice `record`, help | Add the blank form or the approval, never signed forms, under Evidence below. |
| Part basis (choice), choice `record`, a document prints | The team says there is a record that someone else can check. |
| Part basis (choice), choice `independent` | A check by someone who did not do the work |
| Part basis (choice), choice `independent`, a document prints | The team says that someone who did not do the work checked it. |
| Evidence example 1 | blank consent form and information sheet |
| Evidence example 2 | the ethics approval letter, or the waiver, or its reference, with private contact details taken out |
| Evidence example 3 | the consent clause of a data-access agreement |

## Q-PP-14

**Question:** Have you removed or replaced the details in your data that could identify a person, by anonymisation or pseudonymisation?

| Text | Wording |
|---|---|
| Expected practice | Before analysis, your team removes or replaces direct identifiers and coarsens details that could identify a person in combination, such as exact dates, small villages or rare conditions. It checks the result for people who could still be singled out. Any key that links codes to people is kept apart from the data, open only to set roles. |
| Why this is asked | Removing names is not enough when a few details together point to one person, and if the data leaks or is shared, the people in it should not be recognisable. |
| Answer label, done | Yes, removed or replaced, and checked |
| Answer label, partly | Partly, removal or checks still to do |
| Answer label, not_yet | Not yet removed or replaced |
| Answer label, not_applicable | No anonymisation step applies |
| Answer prompt, done | Say how you checked whether others, without the key, could tell who someone is, and what it showed; if so, answer Partly. This prints in the data card; never describe a person or give a linking key. |
| Answer prompt, partly | Say which identifiers remain, whether you checked if others could tell who someone is, and what it showed; this prints in the data card. Never describe a person or give a linking key. |
| Answer prompt, not_yet | Say which identifiers the data holds and when you will remove or replace them. This prints in the data card. |
| Answer prompt, not_applicable | Explain why no detail in your data, alone or combined with others, could identify a person. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer done: the label of done |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PP-06 |
| Tier | must-have |
| Gap sentence, on findings by risk area | Identifying details not fully removed or replaced, or the result not checked. |
| Source (not on a page) | Uganda National Council for Science and Technology, National Guidelines for Research Involving Humans (September 2025), sections 4.5.7 and 16.2, for the rule; Article 29 Working Party, Opinion 05/2014 (WP216), sections 3 and 4.2, and EDPB Guidelines 02/2026, consultation version (July 2026), summary, for the tests; CIOMS, International Ethical Guidelines (2016), Guideline 12, on the key. |
| A rule stands behind it (not on a page) | yes, and the body that made it can grant an exception |
| An open item can wait | until data collection has started or development begins |
| Open item, a rule stands behind it and it is not settled | Not settled yet: removing or replacing details that could identify people, and checking the result. |
| Part in_place (text), on the form | What did you do to make people harder to identify, and which role keeps any key? |
| Part in_place (text), hint | Name the kinds of detail you removed, replaced or made less exact, and the role that keeps any key linking codes to people. Never give the key itself. Name a general job function (for example, "a designated triage nurse" or "the clinical lead on duty"), not a person's name. If only one person at a single named site holds that role, leave out the site name or broaden the role so it does not point to one individual. |
| Part in_place (text), where it is read | Steps taken to make people harder to identify |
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
| Controls not suggested | C-11 Informed Consent Framework |
| Evidence example 1 | the anonymisation steps in the data management plan |
| Evidence example 2 | the summary file from the anonymisation notebook (C-10) |
| Evidence example 3 | a report of how you checked for people who could be singled out, never naming or describing them |

## Q-PP-16

**Question:** Which listed data quality checks have you run?

| Text | Wording |
|---|---|
| Expected practice | Before training a model, your team runs the quality checks its data needs and writes down what each found. For most tabular data that means all eight checks listed. For images, text or audio, the reason says which checks do not fit and what was done instead. |
| Why this is asked | Quality problems found after training are far harder to trace. Records missing for some places or periods, for example, can go unnoticed until the model is in use. |
| Answer label, done | Every check our data needs |
| Answer label, partly | Some of the checks our data needs |
| Answer label, not_yet | No checks run yet |
| Answer label, not_applicable | No check of data quality applies |
| Answer prompt, done | Tick the checks you ran and say what each found, then why any you left out does not fit your data. Your ticks and this text print in the data card. |
| Answer prompt, partly | Tick the checks you ran and say what each found, then say which of the rest do not fit your data and which are still to do. Your ticks and this text print in the data card. |
| Answer prompt, not_yet | Say which checks your data needs and when you will run them. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your project uses no data that these checks could apply to. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-02 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | Not every quality check that the data needs has been run. |
| Source (not on a page) | WHO, Data quality review toolkit, Module 1, Framework and metrics (version update December 2020), chapter 4, on completeness, outliers and consistency; Kapoor and Narayanan, Leakage and the Reproducibility Crisis in ML-based Science, arXiv:2207.07048, section 2.4. No opened source sets these eight checks as a standard. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the data has quality problems that matter. |
| Open item, a check found a problem | A check found a problem in the quality of the data. |
| Part result (choice), on the form | What did the quality checks show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the quality checks showed |
| Part result (choice), choice `none` | No problem that concerns us |
| Part result (choice), choice `none`, a document prints | In the quality checks it ran, the team saw no problem that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Problems that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found problems in the data and says it has dealt with all those it found. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | At least one open problem that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found at least one problem in the data that is still open and concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the data has quality problems. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, no one could say why values were missing, or the history of the records was not kept. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What result from these checks would have concerned you? |
| Part threshold (text), hint | Answer for the check that matters most, such as how much missing data would have been too much. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | For which groups did you compare the result of a check? |
| Part groups (text), hint | The number is the records checked; the figure is the result of one check, named with it. For a group you could not measure, add a row with no figure. If you compared no groups, leave this empty. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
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
| Controls not suggested | C-07 Stakeholder Impact Mapping; C-28 Deployment Documentation |
| Evidence example 1 | the summary file from the data quality notebook (C-03) |
| Evidence example 2 | a data-quality report |

## Q-PP-17

**Question:** Which listed bias types have you assessed your data for?

| Text | Wording |
|---|---|
| Expected practice | Your team checks its data for each type of bias that fits how the data was made, and writes down what it found. Most projects need checks for historical, population, sampling, measurement and exclusion bias, for labelling bias where people assigned labels, and for survey and survivorship bias where those apply. The reason says why each unticked type does not fit. |
| Why this is asked | Each type of bias enters data in its own way, so each needs its own check. |
| Answer label, done | Every type that fits our data |
| Answer label, partly | Some of the types that fit |
| Answer label, not_yet | No types checked yet |
| Answer label, not_applicable | No bias check applies |
| Answer prompt, done | Tick the types you checked and say what you found for each, then why any type you left out does not fit your data. Your ticks and this text print in the data card. |
| Answer prompt, partly | Tick the types you checked and say what you found for each, then say which of the rest do not fit your data and which are still to do. Your ticks and this text print in the data card. |
| Answer prompt, not_yet | Say which types of bias fit your data and when you will check them. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your project uses no data that could carry these biases. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | Not every type of bias that fits the data has been checked and written up. |
| Source (not on a page) | Suresh and Guttag (2021), A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle, arXiv:1901.10002, sections 3.1 to 3.3; NIST SP 1270 (2022), Towards a Standard for Identifying and Managing Bias in Artificial Intelligence, section 3.1.1 and glossary. No opened source divides the eight types into usual and occasional. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the data carries a bias that matters. |
| Open item, a check found a problem | A check found a bias in the data. |
| Part result (choice), on the form | What did the bias checks show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the bias checks showed |
| Part result (choice), choice `none` | No bias that concerns us |
| Part result (choice), choice `none`, a document prints | For the types of bias it checked, the team saw none that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Bias that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found bias in the data and says it has dealt with all the bias it found. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | At least one open bias that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found at least one bias in the data that is still open and concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the data carries a bias. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the data does not show who refused to take part, or how each site recorded its cases. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What sign of bias would have concerned you? |
| Part threshold (text), hint | Answer for the type that matters most, such as one site recording the same illness in another way. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare to look for bias? |
| Part groups (text), hint | The number is the records of the group. The figure is the result of one bias check; name the type of bias with it. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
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
| Evidence example 1 | the bias assessment notes |
| Evidence example 2 | the summary file from the data bias notebook (C-04) |
| Evidence example 3 | a data-quality report with a section on bias |

## Q-PP-18

**Question:** Have you checked whether the way your data was collected could leave some people out?

| Text | Wording |
|---|---|
| Expected practice | Your team describes how people or records came into the data and who could be missing, such as people without phones, those who do not attend clinics, or areas without coverage. It writes down how it measured or corrected for that. |
| Why this is asked | Data gathered only from people who are easy to reach leaves out the rest, so your model may work least well for those already hardest to serve. |
| Answer label, done | Yes, we checked who is left out |
| Answer label, partly | Partly, more to do on who is left out |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of who is left out applies |
| Answer prompt, done | Say whether the data is a sample or a full collection, how it was gathered, who it could miss and what you did about that. This prints in the data card. |
| Answer prompt, partly | Say whether the data is a sample or a full collection, how it was gathered, who it could miss and what is still to do. This prints in the data card. |
| Answer prompt, not_yet | Say whether the data is a sample or a full collection, how it was gathered, and when you will check who it misses. This prints in the data card. |
| Answer prompt, not_applicable | Explain why no one eligible could be missing from your data. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-05 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of who the data may miss and what was done about it. |
| Source (not on a page) | Suresh and Guttag (2021), arXiv:1901.10002, section 3.2, points 2 and 3; Gebru et al. (2021), Datasheets for Datasets, arXiv:1803.09010, sections 3.2 and 3.3. The phone example is the platform's own: Blumenstock, Cadamuro and On (2015), Science 350(6264), found that leaving out people without phones does not always spoil a result. |
| An open item can wait | until data collection has started or development begins |
| Open item, not known yet | Not fully known yet: who the data leaves out because of how it was collected. |
| Open item, a check found a problem | A check found that the way the data was collected leaves some people out. |
| Part result (choice), on the form | What did the check of who is left out show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of who is left out showed |
| Part result (choice), choice `none` | No one left out in a way that concerns us |
| Part result (choice), choice `none`, a document prints | Among the groups it checked, the team saw none left out of the data in a way that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | People left out at first, which we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found that some people were left out of the data and says it has dealt with this. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Some people are left out in a way that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found that some people are left out of the data in a way that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one group, the team had too little information to say whether the data leaves it out. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, no one counted the people who were asked and refused, or those who never came to the clinic. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | How many people left out, or which ones, would have concerned you? |
| Part threshold (text), hint | Give a number or a group, such as most of the people without a phone. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you check, and how many of each are in the data? |
| Part groups (text), hint | The figure can be the share of the group that the data reached, or "none reached". For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Groups checked for people left out |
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
| Evidence example 1 | the sampling section of the protocol |
| Evidence example 2 | a summary of who is in the data and who was eligible, small counts grouped or left out |
| Evidence example 3 | a note on corrections made |

## Q-PP-19

**Question:** Have you checked whether past patterns in your data reflect discrimination or systemic inequity?

| Text | Wording |
|---|---|
| Expected practice | Your team looks at whether past decisions recorded in the data, such as who was referred, treated or given credit, reflect unfair treatment of some groups. It writes down what it found and whether it changed the labels, the features or the use of your model because of it. |
| Why this is asked | A model trained on past decisions can learn to repeat them, including unfair ones, and records of who received a service can show access, not need. |
| Answer label, done | Yes, we checked past decisions |
| Answer label, partly | Partly, more to do on past decisions |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of past decisions applies |
| Answer prompt, done | Say which past decisions you examined, any pattern you found between groups and what you changed. This prints in the data card. |
| Answer prompt, partly | Say which past decisions you have examined so far, any pattern you found between groups and what is still to do. This prints in the data card. |
| Answer prompt, not_yet | Say which past decisions in your data you will examine, and when. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your data records no past decisions about people. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-03 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of whether past decisions were unfair and what was done about it. |
| Source (not on a page) | Suresh and Guttag (2021), A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle, arXiv:1901.10002, section 3.1 and its example of word embeddings; NIST SP 1270 (2022), Towards a Standard for Identifying and Managing Bias in Artificial Intelligence, on systemic bias in datasets. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether past decisions in the data may be unfair to groups. |
| Open item, a check found a problem | A check found past decisions in the data that may be unfair to some group. |
| Part result (choice), on the form | What did the check of past decisions show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of past decisions showed |
| Part result (choice), choice `none` | No pattern that concerns us |
| Part result (choice), choice `none`, a document prints | In the past decisions it examined, the team saw no pattern that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | An unfair pattern that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found a pattern in past decisions that may be unfair to at least one group and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | A pattern that may be unfair to some group |
| Part result (choice), choice `concern`, a document prints | The team found a pattern in past decisions that may be unfair to at least one group. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether past decisions may have been unfair. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the records show who was treated but not who needed treatment. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What pattern in past decisions would have concerned you? |
| Part threshold (text), hint | Describe it, such as one group being referred less often than another with the same need. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have concerned the team |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which groups did you compare in the past decisions? |
| Part groups (text), hint | The number is the past decisions about the group. The figure can be the share with one outcome, such as being referred. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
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
| Evidence example 1 | a summary of past decisions by group, small counts grouped or left out |
| Evidence example 2 | notes from a review with domain experts, with people's names taken out |
| Evidence example 3 | the decision note on changes made |

## Q-PP-20

**Question:** Have you checked whether your data is recent enough for the time your system will be used?

| Text | Wording |
|---|---|
| Expected practice | Your team records the period the data covers and checks whether conditions have changed since, for example new policies, seasons, outbreaks, prices or devices. It writes down whether the data still fits the period your system will be used in. |
| Why this is asked | Data describes the time it was collected, so a model built on old data may serve a situation that no longer exists. |
| Answer label, done | Yes, we checked the data's age |
| Answer label, partly | Partly, more to do on the data's age |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of the data's age applies |
| Answer prompt, done | Give the period covered, the changes since that matter and what you did about them. This prints in the data card. |
| Answer prompt, partly | Give the period the data covers and the changes checked so far, and say what is left to check. This prints in the data card. |
| Answer prompt, not_yet | Give the period the data covers, and say when you will check what has changed since. This prints in the data card. |
| Answer prompt, not_applicable | Explain why the age of your data cannot affect your system. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-02 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full check that the data is still recent enough for its use. |
| No control covers it | yes |
| Source (not on a page) | Gebru et al. (2021), Datasheets for Datasets, arXiv:1803.09010, section 3.3, for the period covered; Suresh and Guttag (2021), arXiv:1901.10002, section 3.2, point 1, and Nestor et al. (2019), Feature Robustness in Non-stationary Health Records, arXiv:1908.00690 (abstract only), for changes since then and whether the data still fits. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the data is recent enough for the time of use. |
| Open item, a check found a problem | A check found that the data does not fully fit the time of use. |
| Part result (choice), on the form | What did the check of the data's age show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check of the data's age showed |
| Part result (choice), choice `none` | No change that makes the data too old for us |
| Part result (choice), choice `none`, a document prints | Among the changes it checked for, the team saw none that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A change that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found a change since the data was collected and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | The data does not fully fit the time of use, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found that the data does not fully fit the time of use, and this concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the data still fits the time of use. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, there is no recent data to compare with, or the dates of some records are not known. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | What change would have made the data too old for you? |
| Part threshold (text), hint | Name a change, such as a new treatment policy or a new type of device. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | What would have made the data too old |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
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
| Not asked, groups: a document prints | The questions used here did not ask for a list of the periods compared. |
| Evidence example 1 | the data description with dates |
| Evidence example 2 | a note on changes since collection |
| Evidence example 3 | a comparison of older and recent data, small counts grouped or left out |

## Q-PP-21

**Question:** Have you set rules for who can use your data, how it is shared and how long it is kept?

| Text | Wording |
|---|---|
| Expected practice | Your team writes down who may use the data and how, the conditions for sharing it with partners, and where it is stored. It also sets how long the data is kept, how it is deleted and who decides, by role. In proportion to the risk, this can be a section of the data management plan. |
| Why this is asked | Data nobody governs can drift into copies on laptops and shared drives, outside the protections the people in it were promised and the project's agreements. |
| Answer label, done | Yes, we set the rules |
| Answer label, partly | Partly, written rules not complete |
| Answer label, not_yet | Not yet set |
| Answer label, not_applicable | No governance of the data applies |
| Answer prompt, done | Say why the rules you set fit the risk to the people in the data, and in which document they are written down. This prints in the data card. |
| Answer prompt, partly | Say which rules are still missing or not written down. This prints in the data card. |
| Answer prompt, not_yet | Say who holds the data now, by role, never by name, and when you will set the rules. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your project holds no data that needs rules on use, sharing or keeping. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PP-06 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete written rules for using, sharing and keeping the data. |
| Source (not on a page) | Uganda National Council for Science and Technology, National Guidelines for Research Involving Humans as Research Participants (September 2025), sections 16.3 (records kept at least 5 years, 20 for clinical trials; a local server), 16.4 (disposal goes to the ethics committee) and 17.3.2; Data Protection and Privacy Act, Cap. 97 (Uganda), section 18(1), (2)(f), (3), (4) and (5), and sections 19, 20 and 21. |
| A rule stands behind it (not on a page) | yes, and the body that made it can grant an exception |
| An open item can wait | until data collection has started or development begins |
| Open item, a rule stands behind it and it is not settled | Not settled yet: how the data is used, stored, shared, kept and deleted. |
| Part in_place (text), on the form | What rules are in place for the data, and which role runs them? |
| Part in_place (text), hint | Name the rules on use, sharing, keeping and deleting, and who decides. Say which has no rule yet. For storage, give the country or the type of storage, never an address or a link. Name a general job function (for example, "a designated triage nurse" or "the clinical lead on duty"), not a person's name. If only one person at a single named site holds that role, leave out the site name or broaden the role so it does not point to one individual. |
| Part in_place (text), where it is read | Rules in place for the data |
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
| Controls not suggested | C-25 Feedback & Redress Mechanisms |
| Evidence example 1 | the data management plan |
| Evidence example 2 | a data-sharing or data-access agreement |
| Evidence example 3 | the storage and access settings, described or linked |

## Q-PP-22

**Question:** Have you checked whether your data has enough examples of rare cases and conditions?

| Text | Wording |
|---|---|
| Expected practice | Your team lists the rare cases and conditions your system will meet in use and checks how many of each are in the data. It writes down which are too few to learn from and how it handled them, for example by collecting more, grouping them or stating them as a limit. |
| Why this is asked | Rare cases, such as a severe illness or an unusual pest, often have the most at stake, and a model that has seen too few of them tends to make more errors on them. |
| Answer label, done | Yes, we counted the rare cases |
| Answer label, partly | Partly, more to do on rare cases |
| Answer label, not_yet | Not yet counted |
| Answer label, not_applicable | No check of rare cases applies |
| Answer prompt, done | Say how you chose the rare cases to count, and what you did about those too few to learn from. This prints in the data card and the model card. |
| Answer prompt, partly | Name any rare cases still to check, and say what is left to do about those too few to learn from. This prints in the data card and the model card. |
| Answer prompt, not_yet | Name the rare cases you expect your system to meet, and when you will count them. This prints in the data card and the model card. |
| Answer prompt, not_applicable | Explain why your system will meet no rare case that matters. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-02 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | Not all rare cases are counted, handled where too few, and written down. |
| No control covers it | yes |
| Source (not on a page) | Weiss (2004), Mining with Rarity: A Unifying Framework, SIGKDD Explorations 6(1), author copy at storm.cis.fordham.edu, section 2.2; Suresh and Guttag (2021), arXiv:1901.10002, section 3.2, point 2. Notebook C-05's second question at 'Stop and decide' offers nearly the same choices. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether the data has enough examples of rare cases. |
| Open item, a check found a problem | A count found too few examples of at least one rare case. |
| Part result (choice), on the form | What did the count of rare cases show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the count of rare cases showed |
| Part result (choice), choice `none` | No shortage of examples that concerns us |
| Part result (choice), choice `none`, a document prints | Among the rare cases it counted, the team saw no shortage of examples that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Too few examples at first, which we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found too few examples of at least one rare case and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Too few examples of at least one rare case, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found too few examples of at least one rare case, and that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team had too little information to say whether the data has enough examples of rare cases. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the records do not name the condition, or no one could say which rare cases to expect. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part threshold (text), on the form | How few examples of a rare case would have been too few for you? |
| Part threshold (text), hint | Give the number for the case that matters most. If you had not decided, leave this empty and say so below. |
| Part threshold (text), where it is read | Number of examples the team saw as too few |
| Part before (choice), on the form | Did you decide that before you saw the results? |
| Part before (choice), where it is read | When the team decided this |
| Part before (choice), choice `yes` | Yes |
| Part before (choice), choice `yes`, a document prints | Before it saw the results. |
| Part before (choice), choice `no` | No, after we saw them |
| Part before (choice), choice `no`, a document prints | After it saw the results. |
| Part before (choice), choice `not_decided` | We had not decided |
| Part before (choice), choice `not_decided`, a document prints | It had not decided this when it saw the results. |
| Part groups (text), on the form | Which rare cases did you count? |
| Part groups (text), hint | Give each rare case a row under "Group". The number is its examples in the data, and the figure can be its share of the data. For a case you could not count, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Rare cases counted |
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
| Evidence example 1 | a summary file with the counts of rare cases ("fewer than 10" for smaller counts) |
| Evidence example 2 | the summary file from a data profiling notebook |
| Evidence example 3 | a note on the cases stated as limits |

## Q-PP-23

**Question:** Have domain experts reviewed the quality and relevance of your data?

| Text | Wording |
|---|---|
| Expected practice | People who know the field the data comes from, such as clinicians, agronomists or teachers, have reviewed a sample of the data and its labels. They looked for errors and for meaning lost in recording, and your team wrote down what they found and what it changed. |
| Why this is asked | Domain experts can notice errors that checks by code miss, such as a diagnosis code used differently at one clinic. If they are brought in late, faults in the data may surface only after the model is built. |
| Answer label, done | Yes, we had experts review it |
| Answer label, partly | Partly, more to do on the review |
| Answer label, not_yet | Not yet reviewed |
| Answer label, not_applicable | No expert review applies |
| Answer prompt, done | Say who reviewed the data, by role, what they looked at, any problem they found and what you changed. This prints in the data card. |
| Answer prompt, partly | Say who has reviewed which part of the data so far, by role, any problem found, and what is still to do. This prints in the data card. |
| Answer prompt, not_yet | Say which experts, by role, you will ask to review the data, and when. This prints in the data card. |
| Answer prompt, not_applicable | Explain why your data needs no review by people who know the field it comes from. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PP-07 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No domain expert review of the data and labels is finished and fully written up. |
| No control covers it | yes |
| Source (not on a page) | Sambasivan et al. (2021), Data Cascades in High-Stakes AI (copy linked from research.google/pubs/pub49953), section 4.3.2; Suresh and Guttag (2021), A Framework for Understanding Sources of Harm throughout the Machine Learning Life Cycle, arXiv:1901.10002, section 3.4.1, where experts from a community read posts that general tools misread. |
| An open item can wait | until testing begins |
| Open item, not known yet | Not fully known yet: whether domain experts find the data correct and relevant. |
| Open item, a check found a problem | Domain experts found a problem in the data that matters for its use. |
| Part result (choice), on the form | What did the expert review show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the expert review showed |
| Part result (choice), choice `none` | No problem that matters for our use |
| Part result (choice), choice `none`, a document prints | The team says the experts found no problem that matters for its use of the data. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Problems that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team says the experts found at least one problem in the data, and that it has dealt with what they found. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | At least one problem that matters for our use |
| Part result (choice), choice `concern`, a document prints | The team says the experts found at least one problem that matters for its use of the data. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | The team says the review gave too little information to judge at least part of the data. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the experts saw only a few records, or no one who knows one of the languages took part. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Part groups (text), on the form | Which sites, languages or groups did the experts review? |
| Part groups (text), hint | The number is the records they read. The figure can be the share in which they found a problem. For a group you could not measure, add a row with no figure. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part groups (text), where it is read | Sites, languages or groups reviewed |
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
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Evidence example 1 | notes from the expert review, with people's names taken out |
| Evidence example 2 | a list of corrections made after the review |
| Evidence example 3 | terms of reference for the reviewers, saying what data they may see |

Batch `pre-processing` sha256: `9d48b568fbeb3234a4ec4d510133fe31f8a006aa35e430fe0efc996de00a711f`
