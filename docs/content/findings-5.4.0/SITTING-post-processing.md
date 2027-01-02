# To sign: content 5.4.0, post-processing

This sheet shows each text and setting of this stage's questions and risk areas that differs between content 5.3.0 and content 5.4.0, in both wordings. What is not listed here is the same in both, except for two things that only `texts/` shows: a changed order of questions, modules or document fields, and the codes that stand behind a document field whose words changed. The sheet was made to be read before the signing. Nothing in it was signed then, and people used 5.3.0.

The texts were written and read with AI tools. No person outside that work has checked them. Where a text touches people's data, consent or the law, no legal reader and no advocate has read it.

A mark "(new)" means that the earlier version has no such text. "(not on a page)" means that no page shows it. `texts/` holds every text of the version in full.

The texts of the controls are in `SITTING-controls-help-and-codes.md`.

## Questions

23 questions, 23 with a change.

### Q-PO-01

Once your system is in use, do you regularly check whether its performance or its input data have changed?

- **Why this is asked**
  - 5.3.0: Data changes with seasons, new clinics, new phones and new policies. A system nobody watches gets worse unnoticed, often until it harms the people it serves.
  - 5.4.0: Data changes with seasons, new clinics, new phones and new policies. If nobody checks, a system can get worse unnoticed and harm the people it serves.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, checks not all set up or written
- **Answer prompt, done**
  - 5.3.0: Say what is checked, how often, the thresholds and who acts, by role. This prints in the model card.
  - 5.4.0: Say why the checks you run and their thresholds fit your project. This prints in the model card.
- **Answer prompt, partly**
  - 5.3.0: Say which checks are set so far, with their thresholds and who acts, by role, and what is still missing. This prints in the model card.
  - 5.4.0: Say what is still missing, and what the present checks do not cover. This prints in the model card.
- **Answer prompt, not_yet**
  - 5.3.0: If your system is not in use yet, say when it will be, then what you will check, the thresholds, who will act, by role, and when the checks start. This prints in the model card.
  - 5.4.0: Say when your system will be in use, if it is not yet, then what you will check and how often, the thresholds, who will act, by role, and when the checks start. This prints in the model card.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full, scheduled check of whether the system's performance or input data have changed.
  - 5.4.0: No full, scheduled checks of performance and input data, with thresholds and actions written down.
- **Source (not on a page) (new)**
  - 5.4.0: NIST, AI Risk Management Framework 1.0 (NIST AI 100-1), MEASURE 2.4. Keeping Medical AI Healthy and Trustworthy (review of detection and correction methods), arXiv:2506.17442, sections II-C, X-A1 and X-B2, on thresholds, false alarms, late or missing true outcomes and harmless shifts.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, not in place (new)**
  - 5.4.0: No complete, written set of scheduled checks on performance and input data.
- **Part in_place (text), on the form (new)**
  - 5.4.0: Which checks are in place, and which role runs them?
- **Part in_place (text), hint (new)**
  - 5.4.0: Say what is checked, how often, the threshold for each check, which role runs it, and which role acts when a threshold is crossed. Name a general job function (for example, "a designated triage nurse" or "the clinical lead on duty"), not a person's name. If only one person at a single named site holds that role, leave out the site name or broaden the role so it does not point to one individual.
- **Part in_place (text), where it is read (new)**
  - 5.4.0: Checks in place, and who runs them
- **Part basis (choice), on the form (new)**
  - 5.4.0: What does this answer rest on?
- **Part basis (choice), hint (new)**
  - 5.4.0: If more than one is true, choose the last one that is.
- **Part basis (choice), where it is read (new)**
  - 5.4.0: What this answer rests on
- **Part basis (choice), choice `statement` (new)**
  - 5.4.0: Our own statement
- **Part basis (choice), choice `statement`, a document prints (new)**
  - 5.4.0: The team's own statement.
- **Part basis (choice), choice `record` (new)**
  - 5.4.0: A record someone else can check
- **Part basis (choice), choice `record`, help (new)**
  - 5.4.0: Add it, or a link to it, under Evidence below.
- **Part basis (choice), choice `record`, a document prints (new)**
  - 5.4.0: The team says there is a record that someone else can check.
- **Part basis (choice), choice `independent` (new)**
  - 5.4.0: A check by someone who did not do the work
- **Part basis (choice), choice `independent`, a document prints (new)**
  - 5.4.0: The team says that someone who did not do the work checked it.
- **Controls not suggested (new)**
  - 5.4.0: C-23 A/B Testing & Canary Deployment
- **Evidence example 2**
  - 5.3.0: a link to the dashboard or check script
  - 5.4.0: a link to the log of past checks, or to the dashboard if only those who need it can open it

### Q-PO-02

Have you set triggers for retraining your model, and written down the steps?

- **Why this is asked**
  - 5.3.0: Without agreed triggers and written steps, a model keeps running after it stops working well, or is retrained and put in use without checks.
  - 5.4.0: Without agreed triggers and written steps, a model can keep running after it stops working well, or be retrained and used without checks.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to set or write down
- **Answer prompt, done**
  - 5.3.0: Name the triggers and the thresholds you set, then the steps and who decides, by role. This prints in the model card.
  - 5.4.0: Name what triggers retraining, with any threshold or date you set. This prints in the model card.
- **Answer prompt, partly**
  - 5.3.0: Name the triggers and steps set so far, who decides, by role, and what is still to set. This prints in the model card.
  - 5.4.0: Name the triggers set so far, with any threshold or date, and what is still to set or write down. This prints in the model card.
- **Answer prompt, not_yet**
  - 5.3.0: If your system is not in use yet, say when it will be, then name the triggers you expect to use and when you will write down the steps. This prints in the model card.
  - 5.4.0: Say when your system will be in use, if it is not yet, then name the triggers you expect to use and when you will write down the steps. This prints in the model card.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete written triggers and steps for retraining the model.
  - 5.4.0: No complete written plan for when and how to retrain the model and who decides.
- **Source (not on a page) (new)**
  - 5.4.0: Keeping Medical AI Healthy and Trustworthy (review of detection and correction methods), arXiv:2506.17442, sections VIII-B1, VIII-D, VIII-E and X-A3, on recalibration and on the harm of too many updates. Google Cloud Architecture Center, MLOps: Continuous delivery and automation pipelines in machine learning, on validation of the new model.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Open item, not in place (new)**
  - 5.4.0: No complete written plan for when and how to retrain the model and who decides.
- **Part in_place (text), on the form (new)**
  - 5.4.0: Which steps for retraining are in place, and which role decides to retrain?
- **Part in_place (text), hint (new)**
  - 5.4.0: Name the written steps, and how the new model is checked before it is used. If no such check is planned, say so. Name a general job function (for example, "a designated triage nurse" or "the clinical lead on duty"), not a person's name. If only one person at a single named site holds that role, leave out the site name or broaden the role so it does not point to one individual.
- **Part in_place (text), where it is read (new)**
  - 5.4.0: Steps for retraining, and who decides
- **Part basis (choice), on the form (new)**
  - 5.4.0: What does this answer rest on?
- **Part basis (choice), hint (new)**
  - 5.4.0: If more than one is true, choose the last one that is.
- **Part basis (choice), where it is read (new)**
  - 5.4.0: What this answer rests on
- **Part basis (choice), choice `statement` (new)**
  - 5.4.0: Our own statement
- **Part basis (choice), choice `statement`, a document prints (new)**
  - 5.4.0: The team's own statement.
- **Part basis (choice), choice `record` (new)**
  - 5.4.0: A record someone else can check
- **Part basis (choice), choice `record`, help (new)**
  - 5.4.0: Add it, or a link to it, under Evidence below.
- **Part basis (choice), choice `record`, a document prints (new)**
  - 5.4.0: The team says there is a record that someone else can check.
- **Part basis (choice), choice `independent` (new)**
  - 5.4.0: A check by someone who did not do the work
- **Part basis (choice), choice `independent`, a document prints (new)**
  - 5.4.0: The team says that someone who did not do the work checked it.

### Q-PO-03

Can a person review and overrule your system's outputs before they are acted on?

- **Why this is asked**
  - 5.3.0: A person who can check and override your system catches errors before they harm someone, but only if the way to override is clear and people use it.
  - 5.4.0: A person who can override your system may catch errors before they harm someone, but only if they check outputs carefully and know how to override them.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete, written way to review and overrule outputs before anyone acts on them.
  - 5.4.0: No full, written and followed way to review and overrule outputs before anyone acts.
- **Source (not on a page) (new)**
  - 5.4.0: NIST AI 100-1, AI Risk Management Framework 1.0, MAP 3.5 (oversight processes defined, assessed and documented) and Appendix C (some systems may need no oversight).
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Open item, not in place (new)**
  - 5.4.0: No complete, written and followed way to review and overrule outputs before anyone acts.
- **Evidence example 2**
  - 5.3.0: a log or summary of overrides
  - 5.4.0: a summary of overrides, with names and case details taken out

### Q-PO-04

Have you written down who is responsible for each part of your system's outcomes?

- **Answer prompt, partly**
  - 5.3.0: List the responsibilities assigned so far, by role and organisation, never by name, and those still open.
  - 5.4.0: List responsibilities assigned so far, by role and organisation, never by name, and those still open, not agreed or not written down.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete record of who is responsible for each part of the system's outcomes.
  - 5.4.0: No complete, agreed record of who is responsible for each part of the system's outcomes.
- **Open item, open (new)**
  - 5.4.0: No complete, agreed record of who is responsible for each part of the system's outcomes.
- **Evidence example 3**
  - 5.3.0: minutes of the meeting where the roles were agreed
  - 5.4.0: minutes of the meeting where the roles were agreed, with people's names taken out

### Q-PO-05

Do you have a written plan for when your system causes or may cause harm?

- **Why this is asked**
  - 5.3.0: Harm from a system in use needs a fast response that planning in the moment cannot give, and a written plan shows the people affected that you take problems seriously.
  - 5.4.0: Harm from a system in use needs a fast response, which is harder without a plan. Following a written plan can show the people affected that you take problems seriously.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Source (not on a page) (new)**
  - 5.4.0: NIST SP 800-61r3, 2025, section 2.3, bullets on authority and on ranking incidents; NIST AI 100-1, AI Risk Management Framework 1.0, MANAGE 4.3, on affected communities.
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Open item, not in place (new)**
  - 5.4.0: No complete written plan for when the system causes or may cause harm.
- **Evidence example 2**
  - 5.3.0: the record of an exercise or a real incident
  - 5.4.0: the record of an exercise or a real incident, with names and case details taken out

### Q-PO-06

Have you trained the people who use your system, or given them guidance?

- **Why this is asked**
  - 5.3.0: Users who do not understand a system either trust it too much or ignore it, and short, practical training is often the cheapest safeguard.
  - 5.4.0: Users who misunderstand a system may trust it too much or ignore it. Training can help, but trained users can still miss errors.
- **Answer prompt, partly**
  - 5.3.0: Say who has been trained so far, by role, how, and who still needs training.
  - 5.4.0: Say who has been trained so far, by role and how, and the users, topics or languages still to cover.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete training or guidance for the people who use the system.
  - 5.4.0: No complete, suitable training or guidance for all the people who use the system.
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, open (new)**
  - 5.4.0: No complete, suitable training or guidance for all the people who use the system.
- **Evidence example 3**
  - 5.3.0: feedback from trained users
  - 5.4.0: feedback from trained users, by role

### Q-PO-07

Can your users understand each output, how confident it is and its limits?

- **Why this is asked**
  - 5.3.0: An output that users misread is as harmful as a wrong one, and seeing the confidence and the reasons lets a user decide when to question the system.
  - 5.4.0: An output that users misread can be as harmful as a wrong one. Seeing the confidence and reasons can help a user decide when to question the system.
- **Practice same as**
  - 5.3.0: 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full check that users understand each output, its confidence and its limits.
  - 5.4.0: No full, checked way for users to understand each output, its confidence and its limits.
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, open (new)**
  - 5.4.0: No complete explanation, checked with users, of each output, its confidence and its limits.
- **Evidence example 1**
  - 5.3.0: screenshots of the output screen
  - 5.4.0: screenshots of the output screen, made with test cases
- **Evidence example 2**
  - 5.3.0: results of testing with users
  - 5.4.0: results of testing with users, without names, small counts grouped or left out

### Q-PO-16

Have you introduced your system in stages, for example at one site first, before using it everywhere?

- **Answer prompt, partly**
  - 5.3.0: Describe the stages so far, the sites by type and what you compared, and what is still to come.
  - 5.4.0: Describe the stages so far, the sites by type, what you compared, and what is still to do or was left out.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full, staged introduction with a set result to meet before wider use.
  - 5.4.0: No complete staged introduction with outcomes compared and a written result to reach before expanding.
- **Source (not on a page) (new)**
  - 5.4.0: Google, Site Reliability Workbook, Canarying Releases (sre.google/workbook/canarying-releases), on choosing metrics and defining acceptable behaviour for each. The guide does not say that the level must be set before the start: that part is the platform's own standard. NIST AI 100-1, AI Risk Management Framework 1.0, Core, MANAGE 1.1.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, not in place (new)**
  - 5.4.0: No complete introduction in stages, with outcomes compared and a written target for going further.
- **Evidence example 2**
  - 5.3.0: results from the first site
  - 5.4.0: results from the first site, small counts grouped or left out

### Q-PO-17

Once your system is in use, do you check results for each group as well as overall accuracy?

- **Why this is asked**
  - 5.3.0: Fairness can get worse in use even when overall accuracy holds, because the people served change, and only results per group show it.
  - 5.4.0: Fairness can get worse in use even when overall accuracy holds, for example when the people served change, and only results per group show it.
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why your system's inputs and outputs involve no groups of people.
  - 5.4.0: Explain why your system will never be used outside the study, or why its inputs and outputs involve no groups of people.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 (new)**
  - 5.4.0: for an answer not_yet: the help for not_applicable
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full check of results for each group while the system is in use.
  - 5.4.0: No full, scheduled checks of results for each group, with thresholds and actions written down.
- **Source (not on a page) (new)**
  - 5.4.0: NIST AI 100-1, AI Risk Management Framework 1.0, Core, MANAGE 4.1 and MEASURE 2.11; arXiv:2402.07586, on drift that hits one group while overall accuracy looks steady; arXiv:2509.01060, on bias that grows when groups drift differently.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, not in place (new)**
  - 5.4.0: No complete, written set of scheduled checks of results for each group.
- **Controls not suggested (new)**
  - 5.4.0: C-15 Bias Mitigation Techniques; C-23 A/B Testing & Canary Deployment
- **Evidence example 2**
  - 5.3.0: a link to the monitoring dashboard
  - 5.4.0: a link to the monitoring dashboard, open only to those who need it
- **Evidence example 3**
  - 5.3.0: a monitoring report by group
  - 5.4.0: a monitoring report by group, small counts grouped or left out

### Q-PO-18

Have you set thresholds at which your system is flagged for review or stopped?

- **Why this is asked**
  - 5.3.0: A system that keeps running after it has degraded can harm many people before anyone acts. A set threshold makes the decision quick and clear.
  - 5.4.0: A system that keeps running after it has degraded can harm many people before anyone acts. A threshold set beforehand says when to act.
- **Answer prompt, partly**
  - 5.3.0: Give the thresholds set so far and what happens when each is crossed, and what is still to set.
  - 5.4.0: Give each threshold set so far and what follows when it is crossed. Say what is still open, such as decisions while stopped.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete thresholds for flagging the system for review or stopping it.
  - 5.4.0: No complete written thresholds and plan for when the system is flagged or stopped.
- **Source (not on a page) (new)**
  - 5.4.0: NIST AI 100-1, AI Risk Management Framework 1.0, MANAGE 2.4 and 4.1; Davis et al. 2022, https://doi.org/10.3389/fdgth.2022.958284, which treats acceptable ranges and when to pause as open questions; Davis et al. 2024, https://doi.org/10.1093/jamia/ocae036.
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Open item, not in place (new)**
  - 5.4.0: No complete written plan, with thresholds, for when to review or stop the system.

### Q-PO-08

Can users and the people affected report problems to you?

- **Why this is asked**
  - 5.3.0: People affected by a system often see its problems first, and a channel they can use, with visible action on what they say, keeps the system accountable.
  - 5.4.0: People affected by a system can see problems its team misses. A channel they can use, with visible action on reports, helps keep the system accountable.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete channel for users and the people affected to report problems.
  - 5.4.0: No complete way, with records, for users and people affected to report problems.
- **Source (not on a page) (new)**
  - 5.4.0: UN Guiding Principle 31 as restated by IPIECA (web page); Kagwanja et al. 2024, https://doi.org/10.1371/journal.pgph.0002814 (35 interviews and 4 group discussions in one county); NIST AI 100-1, AI Risk Management Framework 1.0, GOVERN 5.1.
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Open item, not in place (new)**
  - 5.4.0: No complete way, with records, for users and people affected to report problems.
- **Evidence example 2**
  - 5.3.0: a summary of the reports received and the actions taken
  - 5.4.0: a summary, by type and without case details, of the reports received and the actions taken

### Q-PO-09

Can people challenge a decision made with your system's help?

- **Why this is asked**
  - 5.3.0: A person who cannot challenge a decision about them has no remedy for an error, and review by a person catches what the system got wrong.
  - 5.4.0: Without a way to challenge a decision, a person may have to live with an error that a second look could have found.
- **Answer prompt, partly**
  - 5.3.0: Describe the parts in place so far, who reviews, by role, and what is still missing. Give numbers, never personal details.
  - 5.4.0: Describe the parts in place so far, who reviews, by role, and what is still missing. Give any counts of requests and outcomes, never personal details.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete way for the people affected to challenge a decision the system supports.
  - 5.4.0: No complete way, with records, for people affected to challenge decisions the system supports.
- **Source (not on a page) (new)**
  - 5.4.0: Lyons, Velloso and Miller 2021, arXiv:2103.01774; UN Guiding Principle 31 as restated by IPIECA (web page).
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, not in place (new)**
  - 5.4.0: No complete way, with records, for people affected to challenge decisions the system supports.
- **Evidence example 3**
  - 5.3.0: a summary of requests and outcomes
  - 5.4.0: a summary, by type and without case details, of requests and outcomes

### Q-PO-10

Have you written documentation that someone else could run your system from?

- **Why this is asked**
  - 5.3.0: When the person who built a system leaves, the documentation keeps it running safely. Systems in low-resource settings often stop because a dependency was never written down.
  - 5.4.0: When the person who built a system leaves, documentation helps someone else keep it running. Listing what it needs, such as power and connectivity, shows what could stop it.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0, 5.2.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: record
- **Source (not on a page) (new)**
  - 5.4.0: Avelino et al. 2016, arXiv:1604.06766, on the loss of key developers; NIST AI 100-1, AI Risk Management Framework 1.0, section 5.1, on documentation; a review of 12 studies (2022), https://doi.org/10.3389/fdgth.2022.1014375, for power, connectivity and staff loss.
- **Evidence example 1**
  - 5.3.0: the codebook and deployment document (C-28)
  - 5.4.0: the deployment document (C-28)

### Q-PO-11

Which of these governance measures do you have in place?

- **Why this is asked**
  - 5.3.0: Governance measures keep a system's use responsible after the build team moves on, and which ones fit depends on the risk and the setting.
  - 5.4.0: Governance measures help keep a system's use responsible after the build team leaves, and which ones fit depends on the risk and setting.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: Needed governance measures not all in place.
  - 5.4.0: No complete, written set of the governance measures the setting needs.
- **Source (not on a page) (new)**
  - 5.4.0: NIST AI 100-1, AI Risk Management Framework 1.0, GOVERN 1.1; Raji, Xu et al. 2022, https://doi.org/10.1145/3514094.3534181, who argue that audits need access, standards and follow-up.
- **An open item can wait (new)**
  - 5.4.0: until data collection has started or development begins
- **Open item, not in place (new)**
  - 5.4.0: No complete, written set of the governance measures the system needs in its setting.
- **Evidence example 3**
  - 5.3.0: approval letters or registrations, with their references
  - 5.4.0: approval letters or registrations with their references, private contact details taken out

### Q-PO-12

Have you compared your system's results across places, languages and kinds of user?

- **Why this is asked**
  - 5.3.0: A system tested in one place or language often works worse in another, and users there carry the cost unless someone checks.
  - 5.4.0: A system tested in one place or language can work worse in another, and users there carry the cost.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to compare, write or act on
- **Answer prompt, done**
  - 5.3.0: Name the settings compared, your findings, any change or stated limit, and where it is recorded.
  - 5.4.0: Name the settings compared, any difference you found, any change or stated limit, and where this is recorded.
- **Answer prompt, partly**
  - 5.3.0: Name the settings compared so far, what you found and which are still to compare.
  - 5.4.0: Name the settings compared, any difference you found, and what is still to compare, write down or act on.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: examination
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full comparison of results across places, languages and kinds of user.
  - 5.4.0: No complete account of results by place, language and kind of user, and the response.
- **Source (not on a page) (new)**
  - 5.4.0: Mitchell et al., Model Cards for Model Reporting, arXiv:1810.03993, sections 4.3.2 (devices) and 4.3.3 (conditions such as light and humidity). AfriSpeech-200, arXiv:2310.00274, sections 5.7 to 6, for accents. Wilson et al. 2024, a systematic review, https://doi.org/10.1038/s41746-024-01177-7, for digital literacy and schooling. Zech et al. 2018, https://doi.org/10.1371/journal.pmed.1002683, for results that can be worse at another hospital.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Open item, not known yet (new)**
  - 5.4.0: Not fully known yet: whether results differ across places, languages and kinds of user.
- **Open item, a check found a problem (new)**
  - 5.4.0: A check found that results are worse for some place, language or kind of user.
- **Part result (choice), on the form (new)**
  - 5.4.0: What did the comparison of places, languages and users show?
- **Part result (choice), hint (new)**
  - 5.4.0: If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was put right, choose the answer that says so.
- **Part result (choice), where it is read (new)**
  - 5.4.0: What the comparison of places, languages and users showed
- **Part result (choice), choice `none` (new)**
  - 5.4.0: No difference that concerns us
- **Part result (choice), choice `none`, a document prints (new)**
  - 5.4.0: The team saw no difference that concerns it between the places, languages or kinds of user it compared.
- **Part result (choice), choice `none`, means (new)**
  - 5.4.0: none
- **Part result (choice), choice `fixed` (new)**
  - 5.4.0: Worse results somewhere, now put right
- **Part result (choice), choice `fixed`, a document prints (new)**
  - 5.4.0: The team found worse results for at least one place, language or kind of user and says that it has put them right.
- **Part result (choice), choice `fixed`, means (new)**
  - 5.4.0: fixed
- **Part result (choice), choice `concern` (new)**
  - 5.4.0: Worse results for a place, language or kind of user, and it concerns us
- **Part result (choice), choice `concern`, a document prints (new)**
  - 5.4.0: The team found worse results that concern it, for at least one place, language or kind of user.
- **Part result (choice), choice `concern`, means (new)**
  - 5.4.0: concern
- **Part result (choice), choice `too_little` (new)**
  - 5.4.0: Too little information to say
- **Part result (choice), choice `too_little`, a document prints (new)**
  - 5.4.0: For at least one place, language or kind of user, the team had too little information to say whether results are worse.
- **Part result (choice), choice `too_little`, means (new)**
  - 5.4.0: too_little
- **Part missing (text, shown after a result that means too_little), on the form (new)**
  - 5.4.0: What was missing for a firm answer?
- **Part missing (text, shown after a result that means too_little), hint (new)**
  - 5.4.0: For example, there were too few cases in one language, or nobody recorded which device was used. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details.
- **Part missing (text, shown after a result that means too_little), where it is read (new)**
  - 5.4.0: What was missing
- **Not asked, threshold: a document prints (new)**
  - 5.4.0: The questions used here did not ask what would have concerned the team.
- **Not asked, groups: a document prints (new)**
  - 5.4.0: This document does not list the places, languages and kinds of user that were compared.
- **Evidence example 1**
  - 5.3.0: results by setting
  - 5.4.0: results by setting, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: notes from field testing at different sites
  - 5.4.0: notes from field testing at different sites, with names and identifying details taken out
- **Evidence example 3**
  - 5.3.0: results of testing with users in each language
  - 5.4.0: results of testing with users in each language, without names, small counts grouped or left out

### Q-PO-13

Have you planned when and how your system will be retired or replaced?

- **Why this is asked**
  - 5.3.0: Systems left running after their purpose ends keep using money and energy and drift without oversight. Planning the end at the start means someone decides when to stop.
  - 5.4.0: Systems left running after their purpose ends keep using money and energy, and may drift unnoticed. Planning early makes it someone's job to decide when to stop.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete written plan for when and how the system will be retired.
  - 5.4.0: No complete written plan for when and how the system will be retired or replaced.
- **Source (not on a page) (new)**
  - 5.4.0: Glerean, Fundamentals of Secure AI Systems with Personal Data, chapter 9; RAND, AI security guide, Retire; Luccioni et al. 2024, arXiv:2311.16863; Frimpong 2026, arXiv:2606.12432 (an unreviewed preprint), on duties that outlast the system; NIST AI 100-1, GOVERN 2.1, for the person who decides.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Open item, not in place (new)**
  - 5.4.0: No complete written plan for when and how the system will be retired or replaced.

### Q-PO-14

Does your system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer?

- **Why this is asked**
  - 5.3.0: Every system meets inputs it was not built for, and a safe one flags them for a person to decide.
  - 5.4.0: Any system can meet inputs it was not built for, and a model can answer them wrongly with high confidence.
- **Answer label, done**
  - 5.3.0: Yes, we handle unusual inputs safely
  - 5.4.0: Yes, handled, tested and written down
- **Answer prompt, partly**
  - 5.3.0: Describe what is in place so far for unusual inputs, and what is still to build or test.
  - 5.4.0: Describe what is in place so far for unusual inputs, and what is still to build, test or write down.
- **Answer prompt, not_yet**
  - 5.3.0: Say how you plan to detect unusual inputs, and when.
  - 5.4.0: Say how and when you plan to detect unusual inputs, and what your system will then do.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0 (new)**
  - 5.4.0: for an answer done: the label of done
- **Kind (not on a page) (new)**
  - 5.4.0: safeguard
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full, tested handling that flags unusual inputs for a person.
  - 5.4.0: No full handling of unusual inputs that is safe, tested and written down.
- **Source (not on a page) (new)**
  - 5.4.0: NIST AI 100-1, AI Risk Management Framework 1.0, MEASURE 2.6; Nguyen, Yosinski and Clune 2014, arXiv:1412.1897; Ovadia et al. 2019, arXiv:1906.02530; Ulmer, Meijerink and Cina 2020, arXiv:2011.03274; Hendrycks and Gimpel 2016, arXiv:1610.02136, which found that confidence does carry some signal and can be improved on.
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Open item, not in place (new)**
  - 5.4.0: No complete, tested and written way to handle unusual inputs safely.

### Q-PO-15

Have you told the people who decide on, run or rely on your system its intended use and limits?

- **Why this is asked**
  - 5.3.0: Limits that only the build team knows protect nobody, so decision-makers and partners need them in writing before they rely on the system.
  - 5.4.0: People not told a system's limits may trust it too far. They need them in writing before relying on it.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to tell, write or record
- **Answer prompt, partly**
  - 5.3.0: Say who has been told so far and who has not, by role or organisation. This prints in the model card, so state the intended use and main limits first.
  - 5.4.0: State the intended use and main limits, then who was and was not told, by role or organisation, and what is missing. This prints in the model card.
- **Practice same as**
  - 5.3.0: 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0, 5.2.0 (new)**
  - 5.4.0: for every answer: the question
- **Gap sentence, on findings by risk area**
  - 5.3.0: No written statement of intended use and limits for everyone relying on the system.
  - 5.4.0: No complete written briefing on use and limits, with a record, for everyone needing it.
- **Open item, open (new)**
  - 5.4.0: No complete written briefing, with a record, on the system's intended use and limits.
- **Evidence example 3**
  - 5.3.0: minutes of the handover meeting
  - 5.4.0: minutes of the handover meeting that show who was told, by role

### Q-PO-20

Have you involved representatives of the communities affected in designing and evaluating your system?

- **Why this is asked**
  - 5.3.0: Communities know what will work and what will harm them in ways a project team cannot, and their review is an outside check on your team's blind spots.
  - 5.4.0: Communities can know what will work for them or harm them when a project team does not, and their review can show your team its blind spots.
- **Answer prompt, partly**
  - 5.3.0: Describe who has taken part so far, by group or role, and who you still need to involve. Do not upload lists of participants.
  - 5.4.0: Describe who has taken part, by group or role, and what is still to do, record or act on. Do not upload lists of participants.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full involvement of affected communities in designing and evaluating the system.
  - 5.4.0: No full involvement of affected communities in design and evaluation, with input and changes recorded.
- **Open item, open (new)**
  - 5.4.0: No complete, recorded involvement of affected communities in designing and evaluating the system.
- **Evidence example 1**
  - 5.3.0: notes from community review sessions
  - 5.4.0: notes from community review sessions, with names and identifying details taken out

### Q-PO-21

Have you checked how your system changes the work of its users?

- **Why this is asked**
  - 5.3.0: A system that adds work or confusion gets used badly or not at all, and staff may start to rely on it in ways nobody planned.
  - 5.4.0: A system that adds work or confusion can go unused or be used badly, and staff may rely on it in ways nobody planned.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to check, record or act on
- **Answer prompt, done**
  - 5.3.0: Describe workflow changes you found, how you found them and what you changed, naming staff by role. Say where this is recorded.
  - 5.4.0: Describe any change found in users' work, how you found it and what you changed, for groups of staff. Say where this is recorded.
- **Answer prompt, partly**
  - 5.3.0: Describe the changes found so far, naming staff by role, and what is still to check.
  - 5.4.0: Describe any change you found in users' work so far, and what is still to check, record or act on. Describe groups, not individuals.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Kind (not on a page) (new)**
  - 5.4.0: examination
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full check of how the system changes the work of its users.
  - 5.4.0: No full, recorded check of how the system changes its users' work, and the response.
- **Source (not on a page) (new)**
  - 5.4.0: Beede et al. 2020, a field study in 11 clinics, doi.org/10.1145/3313831.3376718 (abstract, on the authors' institution's page). Abstracts, according to PubMed: Ash, Berg and Coiera 2004, doi.org/10.1197/jamia.M1471; Wenderott et al. 2024, a systematic review, doi.org/10.1038/s41746-024-01248-9; Parasuraman and Manzey 2010, a review, doi.org/10.1177/0018720810376055.
- **An open item can wait (new)**
  - 5.4.0: until the system is in use
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, not known yet (new)**
  - 5.4.0: Not fully known yet: how the system changes the work of its users.
- **Open item, a check found a problem (new)**
  - 5.4.0: A check found a change in users' work that concerns the team.
- **Part result (choice), on the form (new)**
  - 5.4.0: What did the check on users' work show?
- **Part result (choice), hint (new)**
  - 5.4.0: If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was dealt with, choose the answer that says so.
- **Part result (choice), where it is read (new)**
  - 5.4.0: What the check on users' work showed
- **Part result (choice), choice `none` (new)**
  - 5.4.0: No change in their work that concerns us
- **Part result (choice), choice `none`, a document prints (new)**
  - 5.4.0: Among the users it looked at, the team saw no change in their work that concerns it.
- **Part result (choice), choice `none`, means (new)**
  - 5.4.0: none
- **Part result (choice), choice `fixed` (new)**
  - 5.4.0: A change in their work that we have dealt with
- **Part result (choice), choice `fixed`, a document prints (new)**
  - 5.4.0: The team found at least one change in users' work that concerned it and says it has dealt with it.
- **Part result (choice), choice `fixed`, means (new)**
  - 5.4.0: fixed
- **Part result (choice), choice `concern` (new)**
  - 5.4.0: Some change in their work concerns us
- **Part result (choice), choice `concern`, a document prints (new)**
  - 5.4.0: The team found at least one change in users' work that concerns it.
- **Part result (choice), choice `concern`, means (new)**
  - 5.4.0: concern
- **Part result (choice), choice `too_little` (new)**
  - 5.4.0: Too little information to say
- **Part result (choice), choice `too_little`, a document prints (new)**
  - 5.4.0: For at least one kind of user, the team had too little information to say how the system changes their work.
- **Part result (choice), choice `too_little`, means (new)**
  - 5.4.0: too_little
- **Part missing (text, shown after a result that means too_little), on the form (new)**
  - 5.4.0: What was missing for a firm answer?
- **Part missing (text, shown after a result that means too_little), hint (new)**
  - 5.4.0: For example, the trial was too short, or only one kind of user took part. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details.
- **Part missing (text, shown after a result that means too_little), where it is read (new)**
  - 5.4.0: What was missing
- **Not asked, threshold: a document prints (new)**
  - 5.4.0: The questions used here did not ask what would have concerned the team.
- **Not asked, groups: a document prints (new)**
  - 5.4.0: nothing: it does not fit this question
- **Evidence example 1**
  - 5.3.0: notes from a trial in the workflow
  - 5.4.0: notes from a trial in the workflow, with names and case details taken out

### Q-PO-22

Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require?

- **Practice same as**
  - 5.3.0: 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: duty
- **Gap sentence, on findings by risk area**
  - 5.3.0: No complete set of approvals and registrations required by data protection and ethics rules.
  - 5.4.0: No complete record of the rules that apply and the approvals and registrations held.
- **Source (not on a page) (new)**
  - 5.4.0: Uganda National Council for Science and Technology, National Guidelines for Research involving Humans as Research Participants, September 2025, sections 3.2 and 3.5.1; Uganda, Data Protection and Privacy Act, Cap. 97, section 29; UNESCO, Recommendation on the Ethics of Artificial Intelligence, paragraphs 32 to 34 on data protection.
- **A rule stands behind it (not on a page) (new)**
  - 5.4.0: yes, and nobody can grant an exception
- **An open item can wait (new)**
  - 5.4.0: until data collection has started or development begins
- **Open item, a rule stands behind it and it is not settled (new)**
  - 5.4.0: Not settled yet: data protection, ethics and sector approvals and registrations that may be needed.
- **Evidence example 1**
  - 5.3.0: approval letters
  - 5.4.0: approval letters, with private contact details taken out

### Q-PO-23

Do you regularly review whether your system works well and is still needed?

- **Why this is asked**
  - 5.3.0: Monitoring watches the numbers, but only a review on a set date asks whether the system should still be used as it is.
  - 5.4.0: Monitoring watches the numbers. A review on a set date also asks whether the system should still be used as it is.
- **Answer prompt, partly**
  - 5.3.0: Say which reviews are set so far, who takes part, by role, and what is still to set.
  - 5.4.0: Say which reviews are set or held, who takes part, by role, and what is still to set, cover, record or act on.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full, scheduled review of whether the system works well and is still needed.
  - 5.4.0: No full, scheduled review of the system, with its decisions recorded and acted on.
- **Open item, open (new)**
  - 5.4.0: No complete, regular review of whether the system works well and is still needed.
- **Evidence example 2**
  - 5.3.0: minutes of the last review
  - 5.4.0: minutes of the last review, with people's names taken out

### Q-PO-24

Have you checked who might be unable to reach or use your system?

- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to check, record or act on
- **Answer prompt, done**
  - 5.3.0: Name the groups checked, what you found, what you changed and where it is recorded.
  - 5.4.0: Name the groups checked, any access gap, what you changed and where this is recorded.
- **Answer prompt, partly**
  - 5.3.0: Name the groups checked so far and what you found, and those still to check.
  - 5.4.0: Name the groups checked, any access gap, and anything still to check, record or change.
- **Practice same as**
  - 5.3.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1
  - 5.4.0: 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0
- **Marked as changed since 5.0.0, 5.1.0 (new)**
  - 5.4.0: for every answer: the question
- **Kind (not on a page) (new)**
  - 5.4.0: examination
- **Gap sentence, on findings by risk area**
  - 5.3.0: No full check of who might be unable to reach or use the system.
  - 5.4.0: No complete account of who might not reach or use the system, and the response.
- **Source (not on a page) (new)**
  - 5.4.0: UNESCO, Recommendation on the Ethics of Artificial Intelligence, paragraph 28 and following, which names people with disabilities. Wilson et al. 2024, npj Digital Medicine 7:173, a systematic review of qualitative studies, https://doi.org/10.1038/s41746-024-01177-7, for devices, connectivity and language (its literacy is digital literacy, not reading; all its studies were in high-income countries).
- **An open item can wait (new)**
  - 5.4.0: until testing begins
- **Asked (new)**
  - 5.4.0: not where the project says that nobody has used the system and nobody will, while nothing was ever recorded on the question
- **Open item, not known yet (new)**
  - 5.4.0: Not fully known yet: who might be unable to reach or use the system.
- **Open item, a check found a problem (new)**
  - 5.4.0: A check found that some people cannot easily reach or use the system.
- **Part result (choice), on the form (new)**
  - 5.4.0: What did the check on access show?
- **Part result (choice), hint (new)**
  - 5.4.0: If more than one fits, choose a problem that is still open. If there is none, but a check you made gave no clear result, choose "Too little information to say". Otherwise, if every problem was put right or covered another way, choose the answer that says so.
- **Part result (choice), where it is read (new)**
  - 5.4.0: What the check on access showed
- **Part result (choice), choice `none` (new)**
  - 5.4.0: No gap in access that concerns us
- **Part result (choice), choice `none`, a document prints (new)**
  - 5.4.0: The team saw no gap in access that concerns it among the groups it checked.
- **Part result (choice), choice `none`, means (new)**
  - 5.4.0: none
- **Part result (choice), choice `fixed` (new)**
  - 5.4.0: A gap in access, now put right or covered another way
- **Part result (choice), choice `fixed`, a document prints (new)**
  - 5.4.0: The team found that some people could not easily reach or use the system and says that it has put this right or gives them another way to get the service.
- **Part result (choice), choice `fixed`, means (new)**
  - 5.4.0: fixed
- **Part result (choice), choice `concern` (new)**
  - 5.4.0: Some people cannot easily use it, and that concerns us
- **Part result (choice), choice `concern`, a document prints (new)**
  - 5.4.0: The team found that some people cannot easily reach or use the system, and this concerns it.
- **Part result (choice), choice `concern`, means (new)**
  - 5.4.0: concern
- **Part result (choice), choice `too_little` (new)**
  - 5.4.0: Too little information to say
- **Part result (choice), choice `too_little`, a document prints (new)**
  - 5.4.0: For at least one group, the team had too little information to say whether that group can reach and use the system.
- **Part result (choice), choice `too_little`, means (new)**
  - 5.4.0: too_little
- **Part missing (text, shown after a result that means too_little), on the form (new)**
  - 5.4.0: What was missing for a firm answer?
- **Part missing (text, shown after a result that means too_little), hint (new)**
  - 5.4.0: For example, nobody with an older phone or a poor connection took part in the check. Report groups of 10 or more people only. For any group under 10, combine groups, omit the clinic/district, or write "fewer than 10" without giving a rate or a total from which the exact number can be worked out. Never write names or case details.
- **Part missing (text, shown after a result that means too_little), where it is read (new)**
  - 5.4.0: What was missing
- **Not asked, threshold: a document prints (new)**
  - 5.4.0: The questions used here did not ask what would have concerned the team.
- **Not asked, groups: a document prints (new)**
  - 5.4.0: This document does not list the groups that were checked.
- **Evidence example 1**
  - 5.3.0: results of testing on basic phones or offline
  - 5.4.0: results of testing on basic phones or offline, without names, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: notes from users with limited access
  - 5.4.0: notes from people with limited access, with names and identifying details taken out

## Risk areas

7 risk areas, 7 with a change.

### PO-01 Performance in Real Use

- **Name**
  - 5.3.0: Deployment Drift
  - 5.4.0: Performance in Real Use
- **Description**
  - 5.3.0: Model performance degrades over time as real-world conditions drift from what the training data represented.
  - 5.4.0: How well the system works once people use it, and whether it goes on working. It covers a staged start, results for different groups and places, regular checks, and plans for retraining or stopping the system.
- **Context (pages call it "Examples")**
  - 5.3.0: Changing population characteristics, economic conditions, or user behavior while models remain static. Seasonal or structural shifts in the underlying data distribution.
  - 5.4.0: A language model trained on older text, which meets new words and events. A health model used after the hospital changes how it keeps records. A chest X-ray model used at a hospital whose images were not in its training data.
- **Introduced (not on a page)**
  - 5.3.0: Post-deployment — models are not monitored for performance changes over time.
  - 5.4.0: When the system is released, if nobody has settled who will check its results, how often, and what to do when they get worse.
- **Exposed (not on a page)**
  - 5.3.0: Model predictions become increasingly inaccurate in production.
  - 5.4.0: Comparing recent results with those from before release can show more errors than before, overall or for one group.
- **Mitigated (not on a page)**
  - 5.3.0: Continuous monitoring dashboards, scheduled retraining, and drift detection alerts.
  - 5.4.0: Regular checks of performance and input data, results split by group, a staged start, and a written plan for retraining or stopping the system.
- **Reference 1: why it is here**
  - 5.3.0: Most comprehensive concept drift review covering detection methods, understanding framework, and adaptation strategies.
  - 5.4.0: A review of research on learning when patterns in the data change over time.
- **Reference 2 (new)**
  - 5.4.0: Lazaridou, A., Kuncoro, A., Gribovskaya, E., et al. (2021). Mind the Gap: Assessing Temporal Generalization in Neural Language Models. Advances in Neural Information Processing Systems 34 (NeurIPS 2021). arXiv:2102.01951.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.48550/arXiv.2102.01951
- **Reference 2: link (new)**
  - 5.4.0: https://arxiv.org/abs/2102.01951
- **Reference 2: why it is here (new)**
  - 5.4.0: Language models did worse on text written after their training period, and worse still as time went on. A larger model did not solve this by itself.

### PO-02 Human Oversight of the System

- **Name**
  - 5.3.0: Lack of Human Oversight
  - 5.4.0: Human Oversight of the System
- **Description**
  - 5.3.0: AI-driven decisions deployed without adequate human review, validation, or override mechanisms.
  - 5.4.0: How people review what the system produces and overrule it when it is wrong, and what the system does with inputs unlike those it was built on.
- **Context (pages call it "Examples")**
  - 5.3.0: Automated recommendations accepted without expert review. Screening decisions made without a mechanism for human override or correction.
  - 5.4.0: A nurse who disagrees with a suggested diagnosis and has no way to record it. A reviewer with too many flagged images to look at each one properly. A machine translation that is published before a speaker of the language has read it.
- **Introduced (not on a page)**
  - 5.3.0: Deployment design — human oversight mechanisms are not incorporated.
  - 5.4.0: When the use of the system is planned, if nobody decides who reviews its outputs, when, and with what power to change them.
- **Exposed (not on a page)**
  - 5.3.0: Harmful automated decisions are made without human intervention or correction.
  - 5.4.0: Looking back at past cases can show wrong outputs that people acted on without questioning them.
- **Mitigated (not on a page)**
  - 5.3.0: Human-in-the-loop design, domain expert review protocols, and override mechanisms.
  - 5.4.0: A person in a set role with the time and authority to overrule outputs, a record of each override, and safe, tested handling of unusual inputs.
- **Reference 1**
  - 5.3.0: Parasuraman, R., & Manzey, D. H. (2010). Complacency and Bias in Human Use of Automation. Human Factors, 52(3).
  - 5.4.0: Parasuraman, R., & Manzey, D. H. (2010). Complacency and Bias in Human Use of Automation: An Attentional Integration. Human Factors, 52(3), 381-410.
- **Reference 1: why it is here**
  - 5.3.0: Integrates automation complacency and automation bias via attentional mechanisms — explains why human oversight systematically fails even when required.
  - 5.4.0: Reviews studies of people working with automated systems and decision aids. Beginners and experts alike made errors when an aid was wrong, and training or instructions did not prevent it.
- **Reference 2 (new)**
  - 5.4.0: Green, B. (2022). The Flaws of Policies Requiring Human Oversight of Government Algorithms. Computer Law & Security Review, 45, 105681.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.1016/j.clsr.2022.105681
- **Reference 2: link (new)**
  - 5.4.0: https://arxiv.org/abs/2109.05067
- **Reference 2: why it is here (new)**
  - 5.4.0: Surveys policies that ask people to oversee government algorithms. Argues that people often cannot do what the policies expect, so oversight should be shown to work before it is relied on.

### PO-03 Responsibility and Governance

- **Name**
  - 5.3.0: Accountability Gap
  - 5.4.0: Responsibility and Governance
- **Description**
  - 5.3.0: No clear ownership, liability, or accountability structure when the AI system produces harmful or incorrect outputs.
  - 5.4.0: Who answers for the system and how decisions about it are made. It covers named responsibilities, governance measures, internal sign-offs and outside approvals, regular reviews, and written plans for harm and for retiring the system.
- **Context (pages call it "Examples")**
  - 5.3.0: Unclear responsibility when AI-assisted decisions lead to adverse outcomes. No accountability framework for systems shared across multiple organisations.
  - 5.4.0: A model built by a university and run by a hospital, with no agreement on who acts when an output is wrong. A project whose funding ends while people still use its system. A research assistant who leaves, and nobody else knows who may stop the system.
- **Introduced (not on a page)**
  - 5.3.0: Governance structures fail to assign clear ownership of AI system outcomes.
  - 5.4.0: When several people or organisations build and run a system without agreeing who decides and who answers for what.
- **Exposed (not on a page)**
  - 5.3.0: Harmful AI decisions occur and no entity is accountable for remediation.
  - 5.4.0: When something goes wrong, each person or organisation may expect another one to act.
- **Mitigated (not on a page)**
  - 5.3.0: Governance frameworks, accountability matrices, incident response plans, and documentation.
  - 5.4.0: A table of who is responsible for each part, a written plan for when things go wrong, a schedule of reviews, and agreed conditions for retiring the system.
- **Reference 1: why it is here**
  - 5.3.0: Introduced SMACTR framework for end-to-end internal algorithmic auditing. Explains what the accountability gap looks like and provides a framework for closing it.
  - 5.4.0: Sets out a framework for an organisation to check its own AI systems from start to end.
- **Reference 2 (new)**
  - 5.4.0: National Institute of Standards and Technology (2023). Artificial Intelligence Risk Management Framework (AI RMF 1.0). NIST AI 100-1.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.6028/NIST.AI.100-1
- **Reference 2: link (new)**
  - 5.4.0: https://doi.org/10.6028/NIST.AI.100-1
- **Reference 2: why it is here (new)**
  - 5.4.0: Its GOVERN and MANAGE parts ask for documented roles, safe ways to retire a system, monitoring after release, and a way to track and respond to incidents.

### PO-04 User Understanding and Access

- **Name**
  - 5.3.0: User Literacy Deficit
  - 5.4.0: User Understanding and Access
- **Description**
  - 5.3.0: End-users who do not sufficiently understand the system's capabilities, limitations, and appropriate use.
  - 5.4.0: Whether the people who use the system can reach it, understand its outputs and limits, and fit it into their work. It covers training, how outputs are shown, who might be left out, and what the people who decide on or run the system are told.
- **Context (pages call it "Examples")**
  - 5.3.0: Frontline staff unable to interpret confidence scores. End-users misinterpreting AI-flagged alert levels or output categories.
  - 5.4.0: A nurse shown a probability without being told what it means. A chatbot that needs a smartphone and a steady connection. A transcription tool whose errors take staff longer to correct than typing the notes would have taken.
- **Introduced (not on a page)**
  - 5.3.0: Deployment plans do not include user training and education.
  - 5.4.0: When the release is planned without asking who will use the system, what they already know, and what they need in order to use it.
- **Exposed (not on a page)**
  - 5.3.0: End-users misuse, over-rely on, or distrust AI system outputs due to lack of understanding.
  - 5.4.0: Watching people use the system, or asking them what an output means, can show that they rely on it too much or too little.
- **Mitigated (not on a page)**
  - 5.3.0: User training programs, accessible documentation, contextual help systems, and literacy assessments.
  - 5.4.0: Training suited to each kind of user, outputs explained in plain words, a written briefing on use and limits, and another way to get the service for people who cannot use the system.
- **Reference 1: why it is here**
  - 5.3.0: Definitive AI literacy framework identifying 17 competencies across 5 themes with 16 design considerations.
  - 5.4.0: Sets out competencies and design considerations for AI literacy.
- **Reference 2 (new)**
  - 5.4.0: Lee, M. H., Choo, S. X. Y., & Thilarajah, S. D/O (2024). Improving Health Professionals' Onboarding with AI and XAI for Trustworthy Human-AI Collaborative Decision Making. arXiv:2405.16424.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.48550/arXiv.2405.16424
- **Reference 2: link (new)**
  - 5.4.0: https://arxiv.org/abs/2405.16424
- **Reference 2: why it is here (new)**
  - 5.4.0: Interviews with health professionals and students about being introduced to an AI system. They wanted to know its practical benefits and to try it out, not only to see its performance figures.

### PO-05 Environmental Impact

- **Description**
  - 5.3.0: Significant energy consumption and carbon footprint from training and running AI models.
  - 5.4.0: The energy used to train and run the system, and its effect on the environment.
- **Context (pages call it "Examples")**
  - 5.3.0: Carbon footprint of training large models in resource-constrained settings. Energy costs of continuous model inference at scale.
  - 5.4.0: Many training runs to tune one model, where a smaller model might do. A speech service that runs on servers all day. The same training run in a place where electricity comes mostly from coal or diesel, and in one where it comes from water or sun.
- **Introduced (not on a page)**
  - 5.3.0: Model architecture and deployment infrastructure decisions ignore environmental considerations.
  - 5.4.0: When the model and the computers it runs on are chosen without an estimate of the energy they will use.
- **Exposed (not on a page)**
  - 5.3.0: Energy consumption and carbon emissions are measured and found disproportionate to benefits.
  - 5.4.0: Measuring energy use in training and in use can show that it is higher than planned, or high for what the system adds.
- **Mitigated (not on a page)**
  - 5.3.0: Efficient model architectures, green computing practices, and environmental impact assessments.
  - 5.4.0: An estimate before building, measured energy use in training and in use, a comparison with smaller models, and a choice of where to train.
- **Reference 1: why it is here**
  - 5.3.0: First rigorous quantification of AI training energy costs (284 tonnes CO2 for a single NAS run). Catalyzed the Green AI movement. Note: this 2019 estimate was subsequently corrected downward by 18.7x-88x by Patterson et al. (2021), 'Carbon Emissions and Large Neural Network Training'.
  - 5.4.0: Estimates the energy, cost and emissions of training language models, and asks authors to report training time. Patterson et al. (2021) found its largest estimate, for one model search, far too high.
- **Reference 2 (new)**
  - 5.4.0: Patterson, D., Gonzalez, J., Le, Q., Liang, C., Munguia, L.-M., Rothchild, D., So, D., Texier, M., & Dean, J. (2021). Carbon Emissions and Large Neural Network Training. arXiv:2104.10350.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.48550/arXiv.2104.10350
- **Reference 2: link (new)**
  - 5.4.0: https://arxiv.org/abs/2104.10350
- **Reference 2: why it is here (new)**
  - 5.4.0: Shows how the model, the data centre and the machines change the emissions of training. Puts the emissions of one published model search 88 times lower than Strubell et al. had estimated.

### PO-06 Community Feedback and Human Review

- **Name**
  - 5.3.0: Feedback Loop Absence
  - 5.4.0: Community Feedback and Human Review
- **Description**
  - 5.3.0: No mechanism for affected communities, end-users, or stakeholders to provide feedback, contest decisions, or report issues.
  - 5.4.0: Ways for users and the people affected to report problems, ask for a decision to be reviewed and take part in design, and what the team does with what they say.
- **Context (pages call it "Examples")**
  - 5.3.0: No avenue for people affected by AI decisions to appeal. No community feedback channel for deployed systems. Issues that persist because no one can report them.
  - 5.4.0: A patient turned away after an automated check, with nobody named to ask. An error report form that exists only in English. Community members asked for their views when the design can no longer change.
- **Introduced (not on a page)**
  - 5.3.0: Deployment design does not incorporate feedback and redress mechanisms.
  - 5.4.0: When the system is designed without asking how people will report problems, who will answer them, and how their views can change the design.
- **Exposed (not on a page)**
  - 5.3.0: System errors persist undetected, or affected individuals have no recourse.
  - 5.4.0: Talking to users and the people affected can bring up problems that never reached the team.
- **Mitigated (not on a page)**
  - 5.3.0: Feedback platforms, appeal mechanisms, community engagement, and regular stakeholder consultations.
  - 5.4.0: Ways to report that suit the people concerned, a person in a set role who replies, a simple way to ask for a review, and communities involved from the design stage.
- **Reference 1**
  - 5.3.0: Alfrink, K., et al. (2022). Contestable AI by Design: Towards a Framework. Minds and Machines, 33(4).
  - 5.4.0: Alfrink, K., et al. (2023; online 2022). Contestable AI by Design: Towards a Framework. Minds and Machines, 33(4), 613-639.
- **Reference 1: why it is here**
  - 5.3.0: Most comprehensive design framework for building contestability into AI systems. Explains what feedback loops should look like and how to design them.
  - 5.4.0: Works towards a framework for designing AI systems that people can contest.
- **Reference 2 (new)**
  - 5.4.0: Lyons, H., Velloso, E., & Miller, T. (2021). Conceptualising Contestability: Perspectives on Contesting Algorithmic Decisions. arXiv:2103.01774.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.48550/arXiv.2103.01774
- **Reference 2: link (new)**
  - 5.4.0: https://arxiv.org/abs/2103.01774
- **Reference 2: why it is here (new)**
  - 5.4.0: Studies public submissions on a proposed AI ethics framework in Australia. The submissions disagreed on what contesting a decision should involve, but saw it as a way to protect individuals.

### PO-07 System Documentation

- **Name**
  - 5.3.0: Documentation Deficit
  - 5.4.0: System Documentation
- **Description**
  - 5.3.0: Missing or incomplete documentation of the AI system: model cards, datasheets, codebooks, and deployment specifications.
  - 5.4.0: Whether what is written about the system is enough for someone else to understand it and run it. Examples are a model card, a datasheet that describes the data, and notes on how to install and repair the system.
- **Context (pages call it "Examples")**
  - 5.3.0: Missing model cards for deployed models. Absent datasheets for assembled datasets. No codebooks for deployed systems.
  - 5.4.0: A model file shared without a model card. A dataset whose collector has left and whose codes nobody can explain. A system that only one person knows how to restart.
- **Introduced (not on a page)**
  - 5.3.0: Documentation is not prioritized throughout the development and deployment lifecycle.
  - 5.4.0: When writing things down is left to the end, or until the people who know the system have moved on.
- **Exposed (not on a page)**
  - 5.3.0: Auditors, regulators, or successors cannot understand or evaluate the system.
  - 5.4.0: Asking someone outside the team to run the system from its documents alone can show what is missing from them.
- **Mitigated (not on a page)**
  - 5.3.0: Documentation templates (model cards, datasheets, codebooks), automated documentation generation, and documentation reviews.
  - 5.4.0: A model card, a datasheet for each dataset, notes on how to install, run and repair the system, and a person in a set role who keeps them up to date.
- **Reference 1: why it is here**
  - 5.3.0: Most widely adopted AI documentation standard covering intended use, performance metrics, limitations, and ethical considerations.
  - 5.4.0: Proposes model cards: short documents that say what a model is for and how well it works in different conditions and for different groups.
- **Reference 2 (new)**
  - 5.4.0: Gebru, T., Morgenstern, J., Vecchione, B., et al. (2021). Datasheets for Datasets. Communications of the ACM, December 2021.
- **Reference 2: DOI (new)**
  - 5.4.0: 10.48550/arXiv.1803.09010
- **Reference 2: link (new)**
  - 5.4.0: https://arxiv.org/abs/1803.09010
- **Reference 2: why it is here (new)**
  - 5.4.0: Proposes that every dataset come with a document on why it was made, what it contains, how it was collected and what it should be used for.

## What you sign

You sign content 5.4.0 in nine groups. Each has a code, its hash, worked out from everything in the group. When one text or setting changes after the signing, the code changes, and the release command refuses the version until that group is signed again.

The group `other-content` also holds texts and settings that did not change and that nobody has signed before. All of them are in `texts/other-content.md`.

| Group | Code (hash) |
|---|---|
| `post-processing` | `b2dc38a0ad1e37594f750574e3e6be77d9967fc6b7672ff84d0889406cd6f457` |
| `question-set:post-processing` | `bfe84ecfd97348ebcbed838ab203bf9fdfd5e8b185d7e517d142d04978515e6a` |
| `risk-mapping` | `79fdd0284601cc4fc088a549c48cf249d995d7ce105b25b299adc9aefdb4effd` |
| `other-content` | `3570c1241b283691f64bb139aabd843f93d4aefde3828cb97d04f83150ad83b5` |
