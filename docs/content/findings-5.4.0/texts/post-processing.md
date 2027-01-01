# The post-processing texts of content 5.4.0

23 questions, in the order S-12 shows them.

## Q-PO-01

**Question:** Once your system is in use, do you regularly check whether its performance or its input data have changed?

| Text | Wording |
|---|---|
| Expected practice | Once your system is in use, a named person checks on a set schedule whether its inputs and its performance have moved away from what it was tested on. Your team writes down the checks, their thresholds and who acts when a threshold is crossed. |
| Why this is asked | Data changes with seasons, new clinics, new phones and new policies. If nobody checks, a system can get worse unnoticed and harm the people it serves. |
| Answer label, done | Yes, we check on a set schedule |
| Answer label, partly | Partly, checks not all set up or written |
| Answer label, not_yet | Not yet checked in use |
| Answer label, not_applicable | It will never be used outside the study |
| Answer prompt, done | Say why the checks you run and their thresholds fit your project. This prints in the model card. |
| Answer prompt, partly | Say what is still missing, and what the present checks do not cover. This prints in the model card. |
| Answer prompt, not_yet | Say when your system will be in use, if it is not yet, then what you will check and how often, the thresholds, who will act, by role, and when the checks start. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your system will stay within the study. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-01 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full, scheduled checks of performance and input data, with thresholds and actions written down. |
| Source (not on a page) | NIST, AI Risk Management Framework 1.0 (NIST AI 100-1), MEASURE 2.4. Keeping Medical AI Healthy and Trustworthy (review of detection and correction methods), arXiv:2506.17442, sections II-C, X-A1 and X-B2, on thresholds, false alarms, late or missing true outcomes and harmless shifts. |
| An open item can wait | until the system is in use |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, not in place | No complete, written set of scheduled checks on performance and input data. |
| Part in_place (text), on the form | Which checks are in place, and which role runs them? |
| Part in_place (text), hint | Say what is checked, how often, the threshold for each check, which role runs it, and which role acts when a threshold is crossed. Name a general job function (for example, "a designated triage nurse" or "the clinical lead on duty"), not a person's name. If only one person at a single named site holds that role, leave out the site name or broaden the role so it does not point to one individual. |
| Part in_place (text), where it is read | Checks in place, and who runs them |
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
| Controls not suggested | C-23 A/B Testing & Canary Deployment |
| Evidence example 1 | the monitoring plan |
| Evidence example 2 | a link to the log of past checks, or to the dashboard if only those who need it can open it |
| Evidence example 3 | the summary from the monitoring and drift detection notebook (C-21), used to set thresholds |

## Q-PO-02

**Question:** Have you set triggers for retraining your model, and written down the steps?

| Text | Wording |
|---|---|
| Expected practice | Your team writes down what triggers retraining, such as a monitored measure crossing a threshold it set, a change in the people your system serves or a set date. It also writes down the steps to retrain and check the new model, and who decides, by role. |
| Why this is asked | Without agreed triggers and written steps, a model can keep running after it stops working well, or be retrained and used without checks. |
| Answer label, done | Yes, we set triggers and steps |
| Answer label, partly | Partly, more to set or write down |
| Answer label, not_yet | Not yet set |
| Answer label, not_applicable | No retraining of the model ever applies |
| Answer prompt, done | Name what triggers retraining, with any threshold or date you set. This prints in the model card. |
| Answer prompt, partly | Name the triggers set so far, with any threshold or date, and what is still to set or write down. This prints in the model card. |
| Answer prompt, not_yet | Say when your system will be in use, if it is not yet, then name the triggers you expect to use and when you will write down the steps. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your system needs no plan for retraining its model. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-01 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written plan for when and how to retrain the model and who decides. |
| Source (not on a page) | Keeping Medical AI Healthy and Trustworthy (review of detection and correction methods), arXiv:2506.17442, sections VIII-B1, VIII-D, VIII-E and X-A3, on recalibration and on the harm of too many updates. Google Cloud Architecture Center, MLOps: Continuous delivery and automation pipelines in machine learning, on validation of the new model. |
| An open item can wait | until the system is in use |
| Open item, not in place | No complete written plan for when and how to retrain the model and who decides. |
| Part in_place (text), on the form | Which steps for retraining are in place, and which role decides to retrain? |
| Part in_place (text), hint | Name the written steps, and how the new model is checked before it is used. If no such check is planned, say so. Name a general job function (for example, "a designated triage nurse" or "the clinical lead on duty"), not a person's name. If only one person at a single named site holds that role, leave out the site name or broaden the role so it does not point to one individual. |
| Part in_place (text), where it is read | Steps for retraining, and who decides |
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
| Evidence example 1 | the retraining procedure |
| Evidence example 2 | the monitoring plan with its thresholds |
| Evidence example 3 | the record of a past retraining |

## Q-PO-03

**Question:** Can a person review and overrule your system's outputs before they are acted on?

| Text | Wording |
|---|---|
| Expected practice | People who use your system can review each output before anyone acts on it, or a sample in proportion to the risk, and can override it. Your team writes down how to override, who may do it, by role, and how overrides are recorded, and follows these steps. |
| Why this is asked | A person who can override your system may catch errors before they harm someone, but only if they check outputs carefully and know how to override them. |
| Answer label, done | Yes, we can review and overrule outputs |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet able to overrule |
| Answer label, not_applicable | No review by a person applies |
| Answer prompt, done | Say who reviews outputs, by role, when, and how they override them. Say how often overrides happen and where they are recorded. |
| Answer prompt, partly | Say who reviews outputs so far, by role, how they override them, and what is still missing. |
| Answer prompt, not_yet | Say who will review outputs, by role, and when the way to override will be in place. |
| Answer prompt, not_applicable | Explain why your system's outputs need no review by a person. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-02 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full, written and followed way to review and overrule outputs before anyone acts. |
| Source (not on a page) | NIST AI 100-1, AI Risk Management Framework 1.0, MAP 3.5 (oversight processes defined, assessed and documented) and Appendix C (some systems may need no oversight). |
| An open item can wait | until testing begins |
| Open item, not in place | No complete, written and followed way to review and overrule outputs before anyone acts. |
| Evidence example 1 | the workflow showing the review step |
| Evidence example 2 | a summary of overrides, with names and case details taken out |
| Evidence example 3 | the user guide section on overriding |

## Q-PO-04

**Question:** Have you written down who is responsible for each part of your system's outcomes?

| Text | Wording |
|---|---|
| Expected practice | Your team writes down who is responsible, by role and organisation, for each part of your system's outcomes, including deciding to deploy it, monitoring it, responding to harm, fixing errors and deciding to stop it. The people in those roles have agreed. |
| Why this is asked | When several organisations share a system, harms can go unaddressed because each thinks another is responsible. Named roles make clear who acts. |
| Answer label, done | Yes, we wrote down who is responsible |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet written down |
| Answer label, not_applicable | No record of responsibilities applies |
| Answer prompt, done | List who holds each responsibility, by role and organisation, never by name. Say how they agreed and where it is written down. |
| Answer prompt, partly | List responsibilities assigned so far, by role and organisation, never by name, and those still open, not agreed or not written down. |
| Answer prompt, not_yet | Say who will agree the roles, by role, and when. |
| Answer prompt, not_applicable | Explain why no one needs to be responsible for your system's outcomes. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | PO-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete, agreed record of who is responsible for each part of the system's outcomes. |
| Open item, open | No complete, agreed record of who is responsible for each part of the system's outcomes. |
| Evidence example 1 | a governance and accountability matrix (C-26) |
| Evidence example 2 | a memorandum of understanding naming the roles |
| Evidence example 3 | minutes of the meeting where the roles were agreed, with people's names taken out |

## Q-PO-05

**Question:** Do you have a written plan for when your system causes or may cause harm?

| Text | Wording |
|---|---|
| Expected practice | Your team has a written plan for when your system causes or may cause harm. It says how a problem is reported, who is alerted, by role, and how the system is paused or limited. It also says how the people affected are told and helped, and how the cause is found and fixed. |
| Why this is asked | Harm from a system in use needs a fast response, which is harder without a plan. Following a written plan can show the people affected that you take problems seriously. |
| Answer label, done | Yes, we have a written plan |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet written |
| Answer label, not_applicable | No plan for responding to harm applies |
| Answer prompt, done | Describe how harm is reported and what happens next, naming roles, not people. Say where the plan is kept and whether you have used or rehearsed it. |
| Answer prompt, partly | Describe the parts of the plan written so far, naming roles, not people, and what is still missing. |
| Answer prompt, not_yet | Say who will write the plan, by role, and when. |
| Answer prompt, not_applicable | Explain why your system will never be used where it could affect people. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written plan for when the system causes or may cause harm. |
| Source (not on a page) | NIST SP 800-61r3, 2025, section 2.3, bullets on authority and on ranking incidents; NIST AI 100-1, AI Risk Management Framework 1.0, MANAGE 4.3, on affected communities. |
| An open item can wait | until testing begins |
| Open item, not in place | No complete written plan for when the system causes or may cause harm. |
| Evidence example 1 | the incident response plan |
| Evidence example 2 | the record of an exercise or a real incident, with names and case details taken out |
| Evidence example 3 | the contact route shown to users |

## Q-PO-06

**Question:** Have you trained the people who use your system, or given them guidance?

| Text | Wording |
|---|---|
| Expected practice | Your team trains or guides the people who use your system's outputs, in a language and form that suits them. It covers what the outputs mean, how far to trust them, when not to rely on them and how to report a problem. |
| Why this is asked | Users who misunderstand a system may trust it too much or ignore it. Training can help, but trained users can still miss errors. |
| Answer label, done | Yes, we trained the users |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet trained |
| Answer label, not_applicable | No training of users applies |
| Answer prompt, done | Say who was trained, by role, how, in which languages, where it is recorded and how you checked it worked. |
| Answer prompt, partly | Say who has been trained so far, by role and how, and the users, topics or languages still to cover. |
| Answer prompt, not_yet | Say who you will train, by role, and when. |
| Answer prompt, not_applicable | Explain why the people who use your system's outputs need no training or guidance. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | PO-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete, suitable training or guidance for all the people who use the system. |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, open | No complete, suitable training or guidance for all the people who use the system. |
| Evidence example 1 | the training materials or user guide |
| Evidence example 2 | a record of the training sessions, by role and number |
| Evidence example 3 | feedback from trained users, by role |

## Q-PO-07

**Question:** Can your users understand each output, how confident it is and its limits?

| Text | Wording |
|---|---|
| Expected practice | Your system shows users each output with how confident it is and its main limits, in words they understand, and your team checks that users read them correctly. In proportion to the risk, an output about a person shows the user the main reasons for it. Telling stakeholders the limits in general is a separate question (Q-PO-15). |
| Why this is asked | An output that users misread can be as harmful as a wrong one. Seeing the confidence and reasons can help a user decide when to question the system. |
| Answer label, done | Yes, we made outputs clear to users |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet clear to users |
| Answer label, not_applicable | No output shown to users applies |
| Answer prompt, done | Describe what users see with each output and how you checked they read it correctly. Say whether outputs about a person show the main reasons, and where this is recorded. |
| Answer prompt, partly | Describe what users see with each output so far, and what is still missing or unchecked. |
| Answer prompt, not_yet | Say what users will see with each output, and when you will check that they read it correctly. |
| Answer prompt, not_applicable | Explain why no user sees your system's outputs. |
| Practice same as | 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | PO-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full, checked way for users to understand each output, its confidence and its limits. |
| No control covers it | yes |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, open | No complete explanation, checked with users, of each output, its confidence and its limits. |
| Evidence example 1 | screenshots of the output screen, made with test cases |
| Evidence example 2 | results of testing with users, without names, small counts grouped or left out |
| Evidence example 3 | the user guide section on reading outputs |

## Q-PO-16

**Question:** Have you introduced your system in stages, for example at one site first, before using it everywhere?

| Text | Wording |
|---|---|
| Expected practice | Your team introduces the system in stages, for example at one site or with one group first, and compares outcomes with the existing practice before expanding. It writes down the measures and the result needed to go further. |
| Why this is asked | Problems that testing missed show up in real use, and starting small limits who is affected while they are found. |
| Answer label, done | Yes, we introduced it in stages |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet introduced in stages |
| Answer label, not_applicable | No introduction in stages applies |
| Answer prompt, done | Describe the stages, sites by type, what you compared, the result needed to expand, whether it was reached and where it is recorded. |
| Answer prompt, partly | Describe the stages so far, the sites by type, what you compared, and what is still to do or was left out. |
| Answer prompt, not_yet | Describe the stages you plan, and the result you will need before expanding. |
| Answer prompt, not_applicable | Explain why your system does not need to be introduced in stages. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0 | for every answer: the question |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete staged introduction with outcomes compared and a written result to reach before expanding. |
| Source (not on a page) | Google, Site Reliability Workbook, Canarying Releases (sre.google/workbook/canarying-releases), on choosing metrics and defining acceptable behaviour for each. The guide does not say that the level must be set before the start: that part is the platform's own standard. NIST AI 100-1, AI Risk Management Framework 1.0, Core, MANAGE 1.1. |
| An open item can wait | until the system is in use |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, not in place | No complete introduction in stages, with outcomes compared and a written target for going further. |
| Evidence example 1 | the rollout plan |
| Evidence example 2 | results from the first site, small counts grouped or left out |
| Evidence example 3 | the decision note to expand or to stop |

## Q-PO-17

**Question:** Once your system is in use, do you check results for each group as well as overall accuracy?

| Text | Wording |
|---|---|
| Expected practice | Once your system is in use, a person in a set role checks on a schedule whether results for each group that matters stay within your team's thresholds. Your team writes down the groups, the measures, the checks and who acts when a threshold is crossed. |
| Why this is asked | Fairness can get worse in use even when overall accuracy holds, for example when the people served change, and only results per group show it. |
| Answer label, done | Yes, we check results by group |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet checked by group |
| Answer label, not_applicable | No monitoring by group ever applies |
| Answer prompt, done | Say which groups and measures are checked, how often, the thresholds, who acts, by role, and where this is written down. |
| Answer prompt, partly | Say which groups and measures are checked so far, with their thresholds, and what is still missing. |
| Answer prompt, not_yet | If your system is not in use yet, say when it will be. Say which groups and measures you will check, and when. |
| Answer prompt, not_applicable | Explain why your system will never be used outside the study, or why its inputs and outputs involve no groups of people. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer not_yet: the help for not_applicable |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No full, scheduled checks of results for each group, with thresholds and actions written down. |
| Source (not on a page) | NIST AI 100-1, AI Risk Management Framework 1.0, Core, MANAGE 4.1 and MEASURE 2.11; arXiv:2402.07586, on drift that hits one group while overall accuracy looks steady; arXiv:2509.01060, on bias that grows when groups drift differently. |
| An open item can wait | until the system is in use |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, not in place | No complete, written set of scheduled checks of results for each group. |
| Controls not suggested | C-15 Bias Mitigation Techniques; C-23 A/B Testing & Canary Deployment |
| Evidence example 1 | the monitoring plan with its group measures |
| Evidence example 2 | a link to the monitoring dashboard, open only to those who need it |
| Evidence example 3 | a monitoring report by group, small counts grouped or left out |

## Q-PO-18

**Question:** Have you set thresholds at which your system is flagged for review or stopped?

| Text | Wording |
|---|---|
| Expected practice | Your team sets its own thresholds at which your system is flagged for review or stopped. It writes down how that happens, automatically or by a person in a set role, and how decisions are made while the system is stopped. |
| Why this is asked | A system that keeps running after it has degraded can harm many people before anyone acts. A threshold set beforehand says when to act. |
| Answer label, done | Yes, we set the thresholds |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet set |
| Answer label, not_applicable | No flag or stop threshold applies |
| Answer prompt, done | Give each threshold, what happens when it is crossed and how decisions are made while your system is stopped. Say where this is kept. |
| Answer prompt, partly | Give each threshold set so far and what follows when it is crossed. Say what is still open, such as decisions while stopped. |
| Answer prompt, not_yet | Say which measures you will set thresholds on, and when. |
| Answer prompt, not_applicable | Explain why your system will never run where a drop in performance could affect people. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-01 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written thresholds and plan for when the system is flagged or stopped. |
| No control covers it | yes |
| Source (not on a page) | NIST AI 100-1, AI Risk Management Framework 1.0, MANAGE 2.4 and 4.1; Davis et al. 2022, https://doi.org/10.3389/fdgth.2022.958284, which treats acceptable ranges and when to pause as open questions; Davis et al. 2024, https://doi.org/10.1093/jamia/ocae036. |
| An open item can wait | until testing begins |
| Open item, not in place | No complete written plan, with thresholds, for when to review or stop the system. |
| Evidence example 1 | the monitoring plan with the stop thresholds |
| Evidence example 2 | the fallback procedure |
| Evidence example 3 | the alert settings, described or linked |

## Q-PO-08

**Question:** Can users and the people affected report problems to you?

| Text | Wording |
|---|---|
| Expected practice | Users and the people affected have a way to report problems or concerns that suits them, such as a phone line, SMS or a community meeting. A person in a set role receives the reports, and your team records what it did about them. |
| Why this is asked | People affected by a system can see problems its team misses. A channel they can use, with visible action on reports, helps keep the system accountable. |
| Answer label, done | Yes, we set up a way to report |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet set up |
| Answer label, not_applicable | No channel for feedback applies |
| Answer prompt, done | Name the channels, who receives reports, by role, the number received and where actions are recorded. Upload nothing that identifies people. |
| Answer prompt, partly | Name the channels open so far, who receives reports, by role, and what is still missing. Upload nothing that identifies people. |
| Answer prompt, not_yet | Say which channels you will set up, who will receive reports, by role, and when. |
| Answer prompt, not_applicable | Explain why no one needs a way to report problems with your system. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-06 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete way, with records, for users and people affected to report problems. |
| Source (not on a page) | UN Guiding Principle 31 as restated by IPIECA (web page); Kagwanja et al. 2024, https://doi.org/10.1371/journal.pgph.0002814 (35 interviews and 4 group discussions in one county); NIST AI 100-1, AI Risk Management Framework 1.0, GOVERN 5.1. |
| An open item can wait | until testing begins |
| Open item, not in place | No complete way, with records, for users and people affected to report problems. |
| Evidence example 1 | a description of the feedback channels |
| Evidence example 2 | a summary, by type and without case details, of the reports received and the actions taken |
| Evidence example 3 | the notice telling people how to give feedback |

## Q-PO-09

**Question:** Can people challenge a decision made with your system's help?

| Text | Wording |
|---|---|
| Expected practice | When your system supports a decision, the people it affects are told they can ask for a review, and have a simple way to do so. A person in a set role reviews the case, and your team records the requests and their outcomes. |
| Why this is asked | Without a way to challenge a decision, a person may have to live with an error that a second look could have found. |
| Answer label, done | Yes, we offer a review on request |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet offered |
| Answer label, not_applicable | No review of decisions applies |
| Answer prompt, done | Describe how people learn they can ask for a review, how they ask and who reviews, by role. Give counts of requests and outcomes, never personal details, and where they are recorded. |
| Answer prompt, partly | Describe the parts in place so far, who reviews, by role, and what is still missing. Give any counts of requests and outcomes, never personal details. |
| Answer prompt, not_yet | Say how people will be able to ask for a review, who will review, by role, and when. |
| Answer prompt, not_applicable | Explain why your system supports no decision about a person. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-06 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete way, with records, for people affected to challenge decisions the system supports. |
| Source (not on a page) | Lyons, Velloso and Miller 2021, arXiv:2103.01774; UN Guiding Principle 31 as restated by IPIECA (web page). |
| An open item can wait | until testing begins |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, not in place | No complete way, with records, for people affected to challenge decisions the system supports. |
| Evidence example 1 | the review procedure |
| Evidence example 2 | the notice to the people affected |
| Evidence example 3 | a summary, by type and without case details, of requests and outcomes |

## Q-PO-10

**Question:** Have you written documentation that someone else could run your system from?

| Text | Wording |
|---|---|
| Expected practice | Your team writes documentation that someone else could run your system from. It covers what the system does, its parts and data flows, and how to install and update it. It also names the infrastructure it needs, for example power, connectivity and devices, its other dependencies and its known limits. |
| Why this is asked | When the person who built a system leaves, documentation helps someone else keep it running. Listing what it needs, such as power and connectivity, shows what could stop it. |
| Answer label, done | Yes, we wrote the documentation |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet written |
| Answer label, not_applicable | No documentation of the system applies |
| Answer prompt, done | Say what the documentation covers and where it is kept. Say whether someone outside the build team has used it. |
| Answer prompt, partly | Say what the documentation covers so far, where it is kept and what is still to write. |
| Answer prompt, not_yet | Say who will write the documentation, by role, and when. |
| Answer prompt, not_applicable | Explain why no one will need documentation to run your system. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0 | for every answer: the question |
| Kind (not on a page) | record |
| Risk area it belongs to | PO-07 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete documentation that someone else could run the system from. |
| Source (not on a page) | Avelino et al. 2016, arXiv:1604.06766, on the loss of key developers; NIST AI 100-1, AI Risk Management Framework 1.0, section 5.1, on documentation; a review of 12 studies (2022), https://doi.org/10.3389/fdgth.2022.1014375, for power, connectivity and staff loss. |
| Evidence example 1 | the deployment document (C-28) |
| Evidence example 2 | a link to the documentation in the repository |

## Q-PO-11

**Question:** Which of these governance measures do you have in place?

| Text | Wording |
|---|---|
| Expected practice | Your team has the governance measures its setting needs, usually data governance, an ethics review process, logging, version control and access control, and writes down how each works. A tick on national data protection laws means your team identified the law and holds what it requires. Outside reviews and a community board fit higher-risk systems. |
| Why this is asked | Governance measures help keep a system's use responsible after the build team leaves, and which ones fit depends on the risk and setting. |
| Answer label, done | Every measure our setting needs |
| Answer label, partly | Some of the measures our setting needs |
| Answer label, not_yet | No measures in place yet |
| Answer label, not_applicable | No governance measure applies |
| Answer prompt, done | Tick the measures in place and say how each works, naming bodies and roles, not people, and where it is written down. Say why each unticked one does not fit. |
| Answer prompt, partly | Tick the measures in place so far and say how each works, naming bodies and roles, not people. Say whether each unticked one does not fit or is still to do. |
| Answer prompt, not_yet | Name the measures your setting needs, and when you will put them in place. |
| Answer prompt, not_applicable | Explain why your system needs none of these governance measures. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete, written set of the governance measures the setting needs. |
| No control covers it | yes |
| Source (not on a page) | NIST AI 100-1, AI Risk Management Framework 1.0, GOVERN 1.1; Raji, Xu et al. 2022, https://doi.org/10.1145/3514094.3534181, who argue that audits need access, standards and follow-up. |
| An open item can wait | until data collection has started or development begins |
| Open item, not in place | No complete, written set of the governance measures the system needs in its setting. |
| Evidence example 1 | the terms of reference of the governance or ethics body |
| Evidence example 2 | the access control policy |
| Evidence example 3 | approval letters or registrations with their references, private contact details taken out |

## Q-PO-12

**Question:** Have you compared your system's results across places, languages and kinds of user?

| Text | Wording |
|---|---|
| Expected practice | Your team checks results separately for the places, languages and kinds of user where your system is used, for example districts, dialects, devices or literacy. It writes down where the system works less well and what it does about it. |
| Why this is asked | A system tested in one place or language can work worse in another, and users there carry the cost. |
| Answer label, done | Yes, we compared the settings |
| Answer label, partly | Partly, more to compare, write or act on |
| Answer label, not_yet | Not yet compared |
| Answer label, not_applicable | No comparison of settings applies |
| Answer prompt, done | Name the settings compared, any difference you found, any change or stated limit, and where this is recorded. |
| Answer prompt, partly | Name the settings compared, any difference you found, and what is still to compare, write down or act on. |
| Answer prompt, not_yet | Name the settings you will compare, and when. |
| Answer prompt, not_applicable | Explain why your system's results need no comparison across places, languages or kinds of user. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | PO-01 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of results by place, language and kind of user, and the response. |
| Source (not on a page) | Mitchell et al., Model Cards for Model Reporting, arXiv:1810.03993, sections 4.3.2 (devices) and 4.3.3 (conditions such as light and humidity). AfriSpeech-200, arXiv:2310.00274, sections 5.7 to 6, for accents. Wilson et al. 2024, a systematic review, https://doi.org/10.1038/s41746-024-01177-7, for digital literacy and schooling. Zech et al. 2018, https://doi.org/10.1371/journal.pmed.1002683, for results that can be worse at another hospital. |
| An open item can wait | until the system is in use |
| Open item, not known yet | Not fully known yet: whether results differ across places, languages and kinds of user. |
| Open item, a check found a problem | A check found that results are worse for some place, language or kind of user. |
| Part result (choice), on the form | What did the comparison of places, languages and users show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was put right, choose the answer that says so. |
| Part result (choice), where it is read | What the comparison of places, languages and users showed |
| Part result (choice), choice `none` | No difference that concerns us |
| Part result (choice), choice `none`, a document prints | The team saw no difference that concerns it between the places, languages or kinds of user it compared. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | Worse results somewhere, now put right |
| Part result (choice), choice `fixed`, a document prints | The team found worse results for at least one place, language or kind of user and says that it has put them right. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Worse results for a place, language or kind of user, and it concerns us |
| Part result (choice), choice `concern`, a document prints | The team found worse results that concern it, for at least one place, language or kind of user. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one place, language or kind of user, the team had too little information to say whether results are worse. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, there were too few cases in one language, or nobody recorded which device was used. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | This document does not list the places, languages and kinds of user that were compared. |
| Evidence example 1 | results by setting, small counts grouped or left out |
| Evidence example 2 | notes from field testing at different sites, with names and identifying details taken out |
| Evidence example 3 | results of testing with users in each language, without names, small counts grouped or left out |

## Q-PO-13

**Question:** Have you planned when and how your system will be retired or replaced?

| Text | Wording |
|---|---|
| Expected practice | Your team writes down when your system should be retired or replaced, for example when the need ends, a better method exists or upkeep costs too much. It also writes down how: who decides, how users and data are handled, and what replaces it. The plan counts the computing and energy the system uses while running, estimated from hardware hours and power draw. |
| Why this is asked | Systems left running after their purpose ends keep using money and energy, and may drift unnoticed. Planning early makes it someone's job to decide when to stop. |
| Answer label, done | Yes, we planned its retirement |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet planned |
| Answer label, not_applicable | No plan for retirement applies |
| Answer prompt, done | Say what would trigger retirement, who decides, by role, and where the plan is kept. Estimate the computing and energy your system uses while running. |
| Answer prompt, partly | Say which parts of the plan are set so far and which are missing. Give any estimate of the computing and energy your system uses. |
| Answer prompt, not_yet | Say who will plan the retirement, by role, and when. |
| Answer prompt, not_applicable | Explain why your system needs no plan for when and how it is retired. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written plan for when and how the system will be retired or replaced. |
| No control covers it | yes |
| Source (not on a page) | Glerean, Fundamentals of Secure AI Systems with Personal Data, chapter 9; RAND, AI security guide, Retire; Luccioni et al. 2024, arXiv:2311.16863; Frimpong 2026, arXiv:2606.12432 (an unreviewed preprint), on duties that outlast the system; NIST AI 100-1, GOVERN 2.1, for the person who decides. |
| An open item can wait | until the system is in use |
| Open item, not in place | No complete written plan for when and how the system will be retired or replaced. |
| Evidence example 1 | the retirement section of the deployment plan |
| Evidence example 2 | the running cost estimate, with energy |

## Q-PO-14

**Question:** Does your system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer?

| Text | Wording |
|---|---|
| Expected practice | Your system detects inputs unlike those it was built on, for example by checking value ranges or the model's confidence. It then handles them safely: it flags them, asks a person to decide or falls back to the earlier practice. Your team tests this and writes down how it works. |
| Why this is asked | Any system can meet inputs it was not built for, and a model can answer them wrongly with high confidence. |
| Answer label, done | Yes, handled, tested and written down |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet handled |
| Answer label, not_applicable | No handling of unusual inputs applies |
| Answer prompt, done | Describe how unusual inputs are detected and what your system does then. Say how you tested it and where this is written down. |
| Answer prompt, partly | Describe what is in place so far for unusual inputs, and what is still to build, test or write down. |
| Answer prompt, not_yet | Say how and when you plan to detect unusual inputs, and what your system will then do. |
| Answer prompt, not_applicable | Explain why your system needs no way to handle unusual inputs. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 | for an answer done: the label of done |
| Kind (not on a page) | safeguard |
| Risk area it belongs to | PO-02 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full handling of unusual inputs that is safe, tested and written down. |
| No control covers it | yes |
| Source (not on a page) | NIST AI 100-1, AI Risk Management Framework 1.0, MEASURE 2.6; Nguyen, Yosinski and Clune 2014, arXiv:1412.1897; Ovadia et al. 2019, arXiv:1906.02530; Ulmer, Meijerink and Cina 2020, arXiv:2011.03274; Hendrycks and Gimpel 2016, arXiv:1610.02136, which found that confidence does carry some signal and can be improved on. |
| An open item can wait | until testing begins |
| Open item, not in place | No complete, tested and written way to handle unusual inputs safely. |
| Evidence example 1 | the design note on handling unusual inputs |
| Evidence example 2 | test results with unusual inputs |
| Evidence example 3 | the fallback procedure |

## Q-PO-15

**Question:** Have you told the people who decide on, run or rely on your system its intended use and limits?

| Text | Wording |
|---|---|
| Expected practice | Your team tells the people who decide on, run or rely on your system what it is for, where it may not be used and its main limits. It does so in writing and in their language, and keeps a record of who was told, by role. How each output is shown to users is a separate question (Q-PO-07). |
| Why this is asked | People not told a system's limits may trust it too far. They need them in writing before relying on it. |
| Answer label, done | Yes, we shared its use and limits |
| Answer label, partly | Partly, more to tell, write or record |
| Answer label, not_yet | Not yet shared |
| Answer label, not_applicable | No briefing on use and limits applies |
| Answer prompt, done | Say who was told, by role or organisation, what and how. This prints in the model card, so state the intended use and the main limits first. |
| Answer prompt, partly | State the intended use and main limits, then who was and was not told, by role or organisation, and what is missing. This prints in the model card. |
| Answer prompt, not_yet | Say who you will tell, by role or organisation, and when. This prints in the model card, so state the intended use and main limits first. |
| Answer prompt, not_applicable | Explain why no one needs to be told your system's intended use and limits. |
| Practice same as | 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0, 5.2.0 | for every answer: the question |
| Risk area it belongs to | PO-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No complete written briefing on use and limits, with a record, for everyone needing it. |
| No control covers it | yes |
| Open item, open | No complete written briefing, with a record, on the system's intended use and limits. |
| Evidence example 1 | the briefing note to partners |
| Evidence example 2 | the model card or its limitations section |
| Evidence example 3 | minutes of the handover meeting that show who was told, by role |

## Q-PO-20

**Question:** Have you involved representatives of the communities affected in designing and evaluating your system?

| Text | Wording |
|---|---|
| Expected practice | Representatives of the communities affected take part in designing and evaluating your system, for example through a community advisory group or review sessions. Your team records their input and writes down what it changed because of it. Participants are described by role or group. |
| Why this is asked | Communities can know what will work for them or harm them when a project team does not, and their review can show your team its blind spots. |
| Answer label, done | Yes, we involved the communities |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet involved |
| Answer label, not_applicable | No involvement of communities applies |
| Answer prompt, done | Describe who took part, by group or role, how and when, what their input changed and where it is recorded. Do not upload lists of participants. |
| Answer prompt, partly | Describe who has taken part, by group or role, and what is still to do, record or act on. Do not upload lists of participants. |
| Answer prompt, not_yet | Say which communities you will involve, how and when. |
| Answer prompt, not_applicable | Explain why your system affects no community. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | PO-06 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full involvement of affected communities in design and evaluation, with input and changes recorded. |
| Open item, open | No complete, recorded involvement of affected communities in designing and evaluating the system. |
| Evidence example 1 | notes from community review sessions, with names and identifying details taken out |
| Evidence example 2 | the terms of reference of a community advisory group |
| Evidence example 3 | a note of the changes made after their input |

## Q-PO-21

**Question:** Have you checked how your system changes the work of its users?

| Text | Wording |
|---|---|
| Expected practice | Your team looks at how your system changes the work of the people who use it, such as extra steps, time and responsibilities, and tries it in the real workflow. It writes down the problems found and what it changed. |
| Why this is asked | A system that adds work or confusion can go unused or be used badly, and staff may rely on it in ways nobody planned. |
| Answer label, done | Yes, we checked the effect on work |
| Answer label, partly | Partly, more to check, record or act on |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of the workflow applies |
| Answer prompt, done | Describe any change found in users' work, how you found it and what you changed, for groups of staff. Say where this is recorded. |
| Answer prompt, partly | Describe any change you found in users' work so far, and what is still to check, record or act on. Describe groups, not individuals. |
| Answer prompt, not_yet | Say how and when you will try your system in the real workflow. |
| Answer prompt, not_applicable | Explain why no one uses your system as part of their work. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Kind (not on a page) | examination |
| Risk area it belongs to | PO-04 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full, recorded check of how the system changes its users' work, and the response. |
| No control covers it | yes |
| Source (not on a page) | Beede et al. 2020, a field study in 11 clinics, doi.org/10.1145/3313831.3376718 (abstract, on the authors' institution's page). Abstracts, according to PubMed: Ash, Berg and Coiera 2004, doi.org/10.1197/jamia.M1471; Wenderott et al. 2024, a systematic review, doi.org/10.1038/s41746-024-01248-9; Parasuraman and Manzey 2010, a review, doi.org/10.1177/0018720810376055. |
| An open item can wait | until the system is in use |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, not known yet | Not fully known yet: how the system changes the work of its users. |
| Open item, a check found a problem | A check found a change in users' work that concerns the team. |
| Part result (choice), on the form | What did the check on users' work show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so. |
| Part result (choice), where it is read | What the check on users' work showed |
| Part result (choice), choice `none` | No change in their work that concerns us |
| Part result (choice), choice `none`, a document prints | Among the users it looked at, the team saw no change in their work that concerns it. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A change in their work that we have dealt with |
| Part result (choice), choice `fixed`, a document prints | The team found at least one change in users' work that concerned it and says it has dealt with it. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Some change in their work concerns us |
| Part result (choice), choice `concern`, a document prints | The team found at least one change in users' work that concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one kind of user, the team had too little information to say how the system changes their work. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, the trial was too short, or only one kind of user took part. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | nothing: it does not fit this question |
| Evidence example 1 | notes from a trial in the workflow, with names and case details taken out |
| Evidence example 2 | feedback from users, by role |
| Evidence example 3 | the updated workflow description |

## Q-PO-22

**Question:** Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require?

| Text | Wording |
|---|---|
| Expected practice | Your team identifies which data protection, research ethics and sector rules apply where your system is built and where it is used, for example the national data protection law and research ethics guidelines of each country involved. It obtains the approvals and registrations they require, and keeps a record of each with its reference and date. |
| Why this is asked | Approvals are easy to lose track of when research moves into use, and a missing one can stop a deployment and expose the people whose data is used. |
| Answer label, done | Yes, we hold the approvals needed |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet obtained |
| Answer label, not_applicable | No data or ethics rule applies |
| Answer prompt, done | List each rule you identified and the approval or registration you hold for it: body, reference, date and where it is kept. The platform records your statement and makes no judgement of it. |
| Answer prompt, partly | List the approvals you hold, with body, reference and date, and those you are still waiting for. The platform records your statement and makes no judgement of it. |
| Answer prompt, not_yet | Say when you will identify the rules that apply, or what is blocking it. |
| Answer prompt, not_applicable | Explain why your system falls under no data protection, research ethics or sector rule. |
| Practice same as | 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Kind (not on a page) | duty |
| Risk area it belongs to | PO-03 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete record of the rules that apply and the approvals and registrations held. |
| No control covers it | yes |
| Source (not on a page) | Uganda National Council for Science and Technology, National Guidelines for Research involving Humans as Research Participants, September 2025, sections 3.2 and 3.5.1; Uganda, Data Protection and Privacy Act, Cap. 97, section 29; UNESCO, Recommendation on the Ethics of Artificial Intelligence, paragraphs 32 to 34 on data protection. |
| A rule stands behind it (not on a page) | yes, and nobody can grant an exception |
| An open item can wait | until data collection has started or development begins |
| Open item, a rule stands behind it and it is not settled | Not settled yet: data protection, ethics and sector approvals and registrations that may be needed. |
| Evidence example 1 | approval letters, with private contact details taken out |
| Evidence example 2 | registration documents |
| Evidence example 3 | a data protection impact assessment |
| Evidence example 4 | a note from the institution's data protection officer |

## Q-PO-23

**Question:** Do you regularly review whether your system works well and is still needed?

| Text | Wording |
|---|---|
| Expected practice | Your team reviews your system on a set schedule, in proportion to the risk, looking at performance, results by group, user feedback and whether it is still needed. It records the decisions and acts on them. |
| Why this is asked | Monitoring watches the numbers. A review on a set date also asks whether the system should still be used as it is. |
| Answer label, done | Yes, we review it on a schedule |
| Answer label, partly | Partly, some of it in place |
| Answer label, not_yet | Not yet reviewed |
| Answer label, not_applicable | No regular review applies |
| Answer prompt, done | Say how often you review, who takes part, by role, and the last review's date and decision. Say where the minutes are kept. |
| Answer prompt, partly | Say which reviews are set or held, who takes part, by role, and what is still to set, cover, record or act on. |
| Answer prompt, not_yet | Say how often you will review your system, and when the first review is. |
| Answer prompt, not_applicable | Explain why your system needs no review on a set schedule. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Risk area it belongs to | PO-03 |
| Tier | good-practice |
| Gap sentence, on findings by risk area | No full, scheduled review of the system, with its decisions recorded and acted on. |
| No control covers it | yes |
| Open item, open | No complete, regular review of whether the system works well and is still needed. |
| Evidence example 1 | the review schedule |
| Evidence example 2 | minutes of the last review, with people's names taken out |
| Evidence example 3 | the decision record of a review |

## Q-PO-24

**Question:** Have you checked who might be unable to reach or use your system?

| Text | Wording |
|---|---|
| Expected practice | Your team checks whether people with less access can reach and use your system, such as those with older phones, poor connectivity, low literacy or another language. It writes down any gap in access and what it does about it. |
| Why this is asked | A service delivered through an AI system can leave out the people who most need it, and checking access shows who is left behind. |
| Answer label, done | Yes, we checked access |
| Answer label, partly | Partly, more to check, record or act on |
| Answer label, not_yet | Not yet checked |
| Answer label, not_applicable | No check of access applies |
| Answer prompt, done | Name the groups checked, any access gap, what you changed and where this is recorded. |
| Answer prompt, partly | Name the groups checked, any access gap, and anything still to check, record or change. |
| Answer prompt, not_yet | Name the groups whose access you will check, and when. |
| Answer prompt, not_applicable | Explain why your system needs no check of who can reach or use it. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Kind (not on a page) | examination |
| Risk area it belongs to | PO-04 |
| Tier | must-have |
| Gap sentence, on findings by risk area | No complete account of who might not reach or use the system, and the response. |
| No control covers it | yes |
| Source (not on a page) | UNESCO, Recommendation on the Ethics of Artificial Intelligence, paragraph 28 and following, which names people with disabilities. Wilson et al. 2024, npj Digital Medicine 7:173, a systematic review of qualitative studies, https://doi.org/10.1038/s41746-024-01177-7, for devices, connectivity and language (its literacy is digital literacy, not reading; all its studies were in high-income countries). |
| An open item can wait | until testing begins |
| Asked | not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question |
| Open item, not known yet | Not fully known yet: who might be unable to reach or use the system. |
| Open item, a check found a problem | A check found that some people cannot easily reach or use the system. |
| Part result (choice), on the form | What did the check on access show? |
| Part result (choice), hint | If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was put right or covered another way, choose the answer that says so. |
| Part result (choice), where it is read | What the check on access showed |
| Part result (choice), choice `none` | No gap in access that concerns us |
| Part result (choice), choice `none`, a document prints | The team saw no gap in access that concerns it among the groups it checked. |
| Part result (choice), choice `none`, means | none |
| Part result (choice), choice `fixed` | A gap in access, now put right or covered another way |
| Part result (choice), choice `fixed`, a document prints | The team found that some people could not easily reach or use the system and says that it has put this right or gives them another way to get the service. |
| Part result (choice), choice `fixed`, means | fixed |
| Part result (choice), choice `concern` | Some people cannot easily use it, and that concerns us |
| Part result (choice), choice `concern`, a document prints | The team found that some people cannot easily reach or use the system, and this concerns it. |
| Part result (choice), choice `concern`, means | concern |
| Part result (choice), choice `too_little` | Too little information to say |
| Part result (choice), choice `too_little`, a document prints | For at least one group, the team had too little information to say whether that group can reach and use the system. |
| Part result (choice), choice `too_little`, means | too_little |
| Part missing (text, shown after a result that means too_little), on the form | What was missing for a firm answer? |
| Part missing (text, shown after a result that means too_little), hint | For example, nobody with an older phone or a poor connection took part in the check. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details. |
| Part missing (text, shown after a result that means too_little), where it is read | What was missing |
| Not asked, threshold: a document prints | The questions used here did not ask what would have concerned the team. |
| Not asked, groups: a document prints | This document does not list the groups that were checked. |
| Evidence example 1 | results of testing on basic phones or offline, without names, small counts grouped or left out |
| Evidence example 2 | notes from people with limited access, with names and identifying details taken out |
| Evidence example 3 | a note on the changes made |

Batch `post-processing` sha256: `b2dc38a0ad1e37594f750574e3e6be77d9967fc6b7672ff84d0889406cd6f457`
