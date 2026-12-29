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
| Answer prompt, done | Say what is checked, how often, the thresholds and who acts, by role. This prints in the model card. |
| Answer prompt, partly | Say which checks are set so far, with their thresholds and who acts, by role, and what is still missing. This prints in the model card. |
| Answer prompt, not_yet | Say when your system will be in use, if it is not yet, then what you will check and how often, the thresholds, who will act, by role, and when the checks start. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your system will stay within the study. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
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
| Answer prompt, done | Name the triggers and the thresholds you set, then the steps and who decides, by role. This prints in the model card. |
| Answer prompt, partly | Name the triggers and steps set so far, who decides, by role, and what is still to set or write down. This prints in the model card. |
| Answer prompt, not_yet | Say when your system will be in use, if it is not yet, then name the triggers you expect to use and when you will write down the steps. This prints in the model card. |
| Answer prompt, not_applicable | Explain why your system needs no plan for retraining its model. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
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
| Answer prompt, done | Name the settings compared, your findings, any change or stated limit, and where it is recorded. |
| Answer prompt, partly | Name the settings compared, what you found, and what is still to compare, write down or act on. |
| Answer prompt, not_yet | Name the settings you will compare, and when. |
| Answer prompt, not_applicable | Explain why your system's results need no comparison across places, languages or kinds of user. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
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
| Answer prompt, done | Describe workflow changes you found, how you found them and what you changed, naming staff by role. Say where this is recorded. |
| Answer prompt, partly | Describe the changes found so far, naming staff by role, and what is still to check, record or act on. |
| Answer prompt, not_yet | Say how and when you will try your system in the real workflow. |
| Answer prompt, not_applicable | Explain why no one uses your system as part of their work. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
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
| Answer prompt, done | Name the groups checked, what you found, what you changed and where it is recorded. |
| Answer prompt, partly | Name the groups checked, your findings, and what is left to check, record or change. |
| Answer prompt, not_yet | Name the groups whose access you will check, and when. |
| Answer prompt, not_applicable | Explain why your system needs no check of who can reach or use it. |
| Practice same as | 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 |
| Marked as changed since 5.0.0, 5.1.0 | for every answer: the question |
| Evidence example 1 | results of testing on basic phones or offline, without names, small counts grouped or left out |
| Evidence example 2 | notes from people with limited access, with names and identifying details taken out |
| Evidence example 3 | a note on the changes made |

Batch `post-processing` sha256: `5559865d469531319318894f483ace7ed39724cd4de68b3e12e15f684ffc44a4`
