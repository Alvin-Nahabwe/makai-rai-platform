# Sitting: content 5.4.0, post-processing (draft of 29 Dec 2026, not yet decided)

This file shows every question text and risk-area text of this stage that differs between content 5.3.0 and the draft 5.4.0, with both texts. A value that is not listed here is the same in both versions. It was generated from `data/content/5.3.0` and `data/content/5.4.0`. Nothing here is approved, and 5.3.0 is still the version that runs. **Not complete since 31 December 2026:** the boxes of an answer, the kind and source of a question, its due point, its lines on the list of open questions, 58 changed hints and the new document layouts came after this comparison was made. They stand in full in `texts/`. This file is made again before a sitting.

The questions' tiers and conditions, and the areas each question belongs to, are the same as in 5.3.0. The names of the areas are not. Where a question, its options or its good practice changed so that an earlier answer may no longer fit, a line "Marked as changed" says which earlier answers the page marks. Every other question's "practice same as" list gains 5.3.0, because its good practice asks for nothing different; where its words changed, both are below. The controls are in `SITTING-controls-help-and-codes.md`.

The full texts are in `texts/`, and the stems with their "practice same as" lists in `question-set/`.

## Questions

23 questions, 23 with a change.

### Q-PO-01

Once your system is in use, do you regularly check whether its performance or its input data have changed?

- **Gap sentence**
  - 5.3.0: No full, scheduled check of whether the system's performance or input data have changed.
  - 5.4.0: No full, scheduled checks of performance and input data, with thresholds and actions written down.
- **Why this is asked**
  - 5.3.0: Data changes with seasons, new clinics, new phones and new policies. A system nobody watches gets worse unnoticed, often until it harms the people it serves.
  - 5.4.0: Data changes with seasons, new clinics, new phones and new policies. If nobody checks, a system can get worse unnoticed and harm the people it serves.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, checks not all set up or written
- **Answer prompt, not_yet**
  - 5.3.0: If your system is not in use yet, say when it will be, then what you will check, the thresholds, who will act, by role, and when the checks start. This prints in the model card.
  - 5.4.0: Say when your system will be in use, if it is not yet, then what you will check and how often, the thresholds, who will act, by role, and when the checks start. This prints in the model card.
- **Evidence example 2**
  - 5.3.0: a link to the dashboard or check script
  - 5.4.0: a link to the log of past checks, or to the dashboard if only those who need it can open it
- **Controls no longer suggested on this question:** C-23 A/B Testing & Canary Deployment. Their risk areas still list them.

### Q-PO-02

Have you set triggers for retraining your model, and written down the steps?

- **Gap sentence**
  - 5.3.0: No complete written triggers and steps for retraining the model.
  - 5.4.0: No complete written plan for when and how to retrain the model and who decides.
- **Why this is asked**
  - 5.3.0: Without agreed triggers and written steps, a model keeps running after it stops working well, or is retrained and put in use without checks.
  - 5.4.0: Without agreed triggers and written steps, a model can keep running after it stops working well, or be retrained and used without checks.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to set or write down
- **Answer prompt, partly**
  - 5.3.0: Name the triggers and steps set so far, who decides, by role, and what is still to set. This prints in the model card.
  - 5.4.0: Name the triggers and steps set so far, who decides, by role, and what is still to set or write down. This prints in the model card.
- **Answer prompt, not_yet**
  - 5.3.0: If your system is not in use yet, say when it will be, then name the triggers you expect to use and when you will write down the steps. This prints in the model card.
  - 5.4.0: Say when your system will be in use, if it is not yet, then name the triggers you expect to use and when you will write down the steps. This prints in the model card.

### Q-PO-03

Can a person review and overrule your system's outputs before they are acted on?

- **Gap sentence**
  - 5.3.0: No complete, written way to review and overrule outputs before anyone acts on them.
  - 5.4.0: No full, written and followed way to review and overrule outputs before anyone acts.
- **Why this is asked**
  - 5.3.0: A person who can check and override your system catches errors before they harm someone, but only if the way to override is clear and people use it.
  - 5.4.0: A person who can override your system may catch errors before they harm someone, but only if they check outputs carefully and know how to override them.
- **Evidence example 2**
  - 5.3.0: a log or summary of overrides
  - 5.4.0: a summary of overrides, with names and case details taken out
- **Marked as changed**, for every earlier answer (given under 5.0.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0: Is there a human-in-the-loop mechanism for reviewing and overriding AI decisions?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-PO-04

Have you written down who is responsible for each part of your system's outcomes?

- **Gap sentence**
  - 5.3.0: No complete record of who is responsible for each part of the system's outcomes.
  - 5.4.0: No complete, agreed record of who is responsible for each part of the system's outcomes.
- **Answer prompt, partly**
  - 5.3.0: List the responsibilities assigned so far, by role and organisation, never by name, and those still open.
  - 5.4.0: List responsibilities assigned so far, by role and organisation, never by name, and those still open, not agreed or not written down.
- **Evidence example 3**
  - 5.3.0: minutes of the meeting where the roles were agreed
  - 5.4.0: minutes of the meeting where the roles were agreed, with people's names taken out

### Q-PO-05

Do you have a written plan for when your system causes or may cause harm?

- **Why this is asked**
  - 5.3.0: Harm from a system in use needs a fast response that planning in the moment cannot give, and a written plan shows the people affected that you take problems seriously.
  - 5.4.0: Harm from a system in use needs a fast response, which is harder without a plan. Following a written plan can show the people affected that you take problems seriously.
- **Evidence example 2**
  - 5.3.0: the record of an exercise or a real incident
  - 5.4.0: the record of an exercise or a real incident, with names and case details taken out

### Q-PO-06

Have you trained the people who use your system, or given them guidance?

- **Gap sentence**
  - 5.3.0: No complete training or guidance for the people who use the system.
  - 5.4.0: No complete, suitable training or guidance for all the people who use the system.
- **Why this is asked**
  - 5.3.0: Users who do not understand a system either trust it too much or ignore it, and short, practical training is often the cheapest safeguard.
  - 5.4.0: Users who misunderstand a system may trust it too much or ignore it. Training can help, but trained users can still miss errors.
- **Answer prompt, partly**
  - 5.3.0: Say who has been trained so far, by role, how, and who still needs training.
  - 5.4.0: Say who has been trained so far, by role and how, and the users, topics or languages still to cover.
- **Evidence example 3**
  - 5.3.0: feedback from trained users
  - 5.4.0: feedback from trained users, by role

### Q-PO-07

Can your users understand each output, how confident it is and its limits?

- **Gap sentence**
  - 5.3.0: No full check that users understand each output, its confidence and its limits.
  - 5.4.0: No full, checked way for users to understand each output, its confidence and its limits.
- **Why this is asked**
  - 5.3.0: An output that users misread is as harmful as a wrong one, and seeing the confidence and the reasons lets a user decide when to question the system.
  - 5.4.0: An output that users misread can be as harmful as a wrong one. Seeing the confidence and reasons can help a user decide when to question the system.
- **Evidence example 1**
  - 5.3.0: screenshots of the output screen
  - 5.4.0: screenshots of the output screen, made with test cases
- **Evidence example 2**
  - 5.3.0: results of testing with users
  - 5.4.0: results of testing with users, without names, small counts grouped or left out

### Q-PO-16

Have you introduced your system in stages, for example at one site first, before using it everywhere?

- **Gap sentence**
  - 5.3.0: No full, staged introduction with a set result to meet before wider use.
  - 5.4.0: No complete staged introduction with outcomes compared and a written result to reach before expanding.
- **Answer prompt, partly**
  - 5.3.0: Describe the stages so far, the sites by type and what you compared, and what is still to come.
  - 5.4.0: Describe the stages so far, the sites by type, what you compared, and what is still to do or was left out.
- **Evidence example 2**
  - 5.3.0: results from the first site
  - 5.4.0: results from the first site, small counts grouped or left out
- **Marked as changed**, for every earlier answer (given under 5.0.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0: Have you implemented A/B testing or staged rollout procedures for model deployment?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-PO-17

Once your system is in use, do you check results for each group as well as overall accuracy?

- **Gap sentence**
  - 5.3.0: No full check of results for each group while the system is in use.
  - 5.4.0: No full, scheduled checks of results for each group, with thresholds and actions written down.
- **Why this is asked**
  - 5.3.0: Fairness can get worse in use even when overall accuracy holds, because the people served change, and only results per group show it.
  - 5.4.0: Fairness can get worse in use even when overall accuracy holds, for example when the people served change, and only results per group show it.
- **Answer prompt, not_applicable**
  - 5.3.0: Explain why your system's inputs and outputs involve no groups of people.
  - 5.4.0: Explain why your system will never be used outside the study, or why its inputs and outputs involve no groups of people.
- **Evidence example 2**
  - 5.3.0: a link to the monitoring dashboard
  - 5.4.0: a link to the monitoring dashboard, open only to those who need it
- **Evidence example 3**
  - 5.3.0: a monitoring report by group
  - 5.4.0: a monitoring report by group, small counts grouped or left out
- **Marked as changed**, for an earlier answer "Not yet" (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the help for "Not applicable". The answer stays as given, and the page says that the question changed after it.
- **Controls no longer suggested on this question:** C-15 Bias Mitigation Techniques, C-23 A/B Testing & Canary Deployment. Their risk areas still list them.

### Q-PO-18

Have you set thresholds at which your system is flagged for review or stopped?

- **Gap sentence**
  - 5.3.0: No complete thresholds for flagging the system for review or stopping it.
  - 5.4.0: No complete written thresholds and plan for when the system is flagged or stopped.
- **Why this is asked**
  - 5.3.0: A system that keeps running after it has degraded can harm many people before anyone acts. A set threshold makes the decision quick and clear.
  - 5.4.0: A system that keeps running after it has degraded can harm many people before anyone acts. A threshold set beforehand says when to act.
- **Answer prompt, partly**
  - 5.3.0: Give the thresholds set so far and what happens when each is crossed, and what is still to set.
  - 5.4.0: Give each threshold set so far and what follows when it is crossed. Say what is still open, such as decisions while stopped.
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you defined performance thresholds below which the system should be automatically disabled or flagged?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-PO-08

Can users and the people affected report problems to you?

- **Gap sentence**
  - 5.3.0: No complete channel for users and the people affected to report problems.
  - 5.4.0: No complete way, with records, for users and people affected to report problems.
- **Why this is asked**
  - 5.3.0: People affected by a system often see its problems first, and a channel they can use, with visible action on what they say, keeps the system accountable.
  - 5.4.0: People affected by a system can see problems its team misses. A channel they can use, with visible action on reports, helps keep the system accountable.
- **Evidence example 2**
  - 5.3.0: a summary of the reports received and the actions taken
  - 5.4.0: a summary, by type and without case details, of the reports received and the actions taken

### Q-PO-09

Can people challenge a decision made with your system's help?

- **Gap sentence**
  - 5.3.0: No complete way for the people affected to challenge a decision the system supports.
  - 5.4.0: No complete way, with records, for people affected to challenge decisions the system supports.
- **Why this is asked**
  - 5.3.0: A person who cannot challenge a decision about them has no remedy for an error, and review by a person catches what the system got wrong.
  - 5.4.0: Without a way to challenge a decision, a person may have to live with an error that a second look could have found.
- **Answer prompt, partly**
  - 5.3.0: Describe the parts in place so far, who reviews, by role, and what is still missing. Give numbers, never personal details.
  - 5.4.0: Describe the parts in place so far, who reviews, by role, and what is still missing. Give any counts of requests and outcomes, never personal details.
- **Evidence example 3**
  - 5.3.0: a summary of requests and outcomes
  - 5.4.0: a summary, by type and without case details, of requests and outcomes

### Q-PO-10

Have you written documentation that someone else could run your system from?

- **Why this is asked**
  - 5.3.0: When the person who built a system leaves, the documentation keeps it running safely. Systems in low-resource settings often stop because a dependency was never written down.
  - 5.4.0: When the person who built a system leaves, documentation helps someone else keep it running. Listing what it needs, such as power and connectivity, shows what could stop it.
- **Evidence example 1**
  - 5.3.0: the codebook and deployment document (C-28)
  - 5.4.0: the deployment document (C-28)
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0, 5.2.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you created complete documentation for the deployed system (codebook, deployment specs)?
  - 5.2.0: Have you fully documented your deployed system (codebook, deployment specs)?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-PO-11

Which of these governance measures do you have in place?

- **Gap sentence**
  - 5.3.0: Needed governance measures not all in place.
  - 5.4.0: No complete, written set of the governance measures the setting needs.
- **Why this is asked**
  - 5.3.0: Governance measures keep a system's use responsible after the build team moves on, and which ones fit depends on the risk and the setting.
  - 5.4.0: Governance measures help keep a system's use responsible after the build team leaves, and which ones fit depends on the risk and setting.
- **Evidence example 3**
  - 5.3.0: approval letters or registrations, with their references
  - 5.4.0: approval letters or registrations with their references, private contact details taken out

### Q-PO-12

Have you compared your system's results across places, languages and kinds of user?

- **Gap sentence**
  - 5.3.0: No full comparison of results across places, languages and kinds of user.
  - 5.4.0: No complete account of results by place, language and kind of user, and the response.
- **Why this is asked**
  - 5.3.0: A system tested in one place or language often works worse in another, and users there carry the cost unless someone checks.
  - 5.4.0: A system tested in one place or language can work worse in another, and users there carry the cost.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to compare, write or act on
- **Answer prompt, partly**
  - 5.3.0: Name the settings compared so far, what you found and which are still to compare.
  - 5.4.0: Name the settings compared, what you found, and what is still to compare, write down or act on.
- **Evidence example 1**
  - 5.3.0: results by setting
  - 5.4.0: results by setting, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: notes from field testing at different sites
  - 5.4.0: notes from field testing at different sites, with names and identifying details taken out
- **Evidence example 3**
  - 5.3.0: results of testing with users in each language
  - 5.4.0: results of testing with users in each language, without names, small counts grouped or left out
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you assessed the AI system's performance across the deployment context's diversity (geographic, linguistic, cultural)?
  - Since then: the same question. 5.2.0 worded it "Have you checked your system's results for each place, language, culture and kind of user?". 5.3.0 has the words above, so only the mark is new.

### Q-PO-13

Have you planned when and how your system will be retired or replaced?

- **Gap sentence**
  - 5.3.0: No complete written plan for when and how the system will be retired.
  - 5.4.0: No complete written plan for when and how the system will be retired or replaced.
- **Why this is asked**
  - 5.3.0: Systems left running after their purpose ends keep using money and energy and drift without oversight. Planning the end at the start means someone decides when to stop.
  - 5.4.0: Systems left running after their purpose ends keep using money and energy, and may drift unnoticed. Planning early makes it someone's job to decide when to stop.

### Q-PO-14

Does your system handle unusual inputs safely, for example by flagging them for a person instead of giving a confident answer?

- **Gap sentence**
  - 5.3.0: No full, tested handling that flags unusual inputs for a person.
  - 5.4.0: No full handling of unusual inputs that is safe, tested and written down.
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
- **Marked as changed**, for an earlier answer "Done" (given under 5.0.0, 5.1.0, 5.2.0, 5.2.1, 5.3.0): the label of "Done". The answer stays as given, and the page says that the question changed after it.

### Q-PO-15

Have you told the people who decide on, run or rely on your system its intended use and limits?

- **Gap sentence**
  - 5.3.0: No written statement of intended use and limits for everyone relying on the system.
  - 5.4.0: No complete written briefing on use and limits, with a record, for everyone needing it.
- **Why this is asked**
  - 5.3.0: Limits that only the build team knows protect nobody, so decision-makers and partners need them in writing before they rely on the system.
  - 5.4.0: People not told a system's limits may trust it too far. They need them in writing before relying on it.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to tell, write or record
- **Answer prompt, partly**
  - 5.3.0: Say who has been told so far and who has not, by role or organisation. This prints in the model card, so state the intended use and main limits first.
  - 5.4.0: State the intended use and main limits, then who was and was not told, by role or organisation, and what is missing. This prints in the model card.
- **Evidence example 3**
  - 5.3.0: minutes of the handover meeting
  - 5.4.0: minutes of the handover meeting that show who was told, by role
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0, 5.2.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you communicated the AI system's limitations and intended use to all stakeholders?
  - 5.2.0: Have you told all stakeholders what your system is for and its limits?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-PO-20

Have you involved representatives of the communities affected in designing and evaluating your system?

- **Gap sentence**
  - 5.3.0: No full involvement of affected communities in designing and evaluating the system.
  - 5.4.0: No full involvement of affected communities in design and evaluation, with input and changes recorded.
- **Why this is asked**
  - 5.3.0: Communities know what will work and what will harm them in ways a project team cannot, and their review is an outside check on your team's blind spots.
  - 5.4.0: Communities can know what will work for them or harm them when a project team does not, and their review can show your team its blind spots.
- **Answer prompt, partly**
  - 5.3.0: Describe who has taken part so far, by group or role, and who you still need to involve. Do not upload lists of participants.
  - 5.4.0: Describe who has taken part, by group or role, and what is still to do, record or act on. Do not upload lists of participants.
- **Evidence example 1**
  - 5.3.0: notes from community review sessions
  - 5.4.0: notes from community review sessions, with names and identifying details taken out

### Q-PO-21

Have you checked how your system changes the work of its users?

- **Gap sentence**
  - 5.3.0: No full check of how the system changes the work of its users.
  - 5.4.0: No full, recorded check of how the system changes its users' work, and the response.
- **Why this is asked**
  - 5.3.0: A system that adds work or confusion gets used badly or not at all, and staff may start to rely on it in ways nobody planned.
  - 5.4.0: A system that adds work or confusion can go unused or be used badly, and staff may rely on it in ways nobody planned.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to check, record or act on
- **Answer prompt, partly**
  - 5.3.0: Describe the changes found so far, naming staff by role, and what is still to check.
  - 5.4.0: Describe the changes found so far, naming staff by role, and what is still to check, record or act on.
- **Evidence example 1**
  - 5.3.0: notes from a trial in the workflow
  - 5.4.0: notes from a trial in the workflow, with names and case details taken out

### Q-PO-22

Have you identified the data protection and ethics rules that apply and obtained the approvals and registrations they require?

- **Gap sentence**
  - 5.3.0: No complete set of approvals and registrations required by data protection and ethics rules.
  - 5.4.0: No complete record of the rules that apply and the approvals and registrations held.
- **Evidence example 1**
  - 5.3.0: approval letters
  - 5.4.0: approval letters, with private contact details taken out
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you ensured compliance with applicable data protection regulations and ethical guidelines?
  - Since then: the question above, in the same or nearly the same words. 5.3.0 has it already, so only the mark is new.

### Q-PO-23

Do you regularly review whether your system works well and is still needed?

- **Gap sentence**
  - 5.3.0: No full, scheduled review of whether the system works well and is still needed.
  - 5.4.0: No full, scheduled review of the system, with its decisions recorded and acted on.
- **Why this is asked**
  - 5.3.0: Monitoring watches the numbers, but only a review on a set date asks whether the system should still be used as it is.
  - 5.4.0: Monitoring watches the numbers. A review on a set date also asks whether the system should still be used as it is.
- **Answer prompt, partly**
  - 5.3.0: Say which reviews are set so far, who takes part, by role, and what is still to set.
  - 5.4.0: Say which reviews are set or held, who takes part, by role, and what is still to set, cover, record or act on.
- **Evidence example 2**
  - 5.3.0: minutes of the last review
  - 5.4.0: minutes of the last review, with people's names taken out

### Q-PO-24

Have you checked who might be unable to reach or use your system?

- **Gap sentence**
  - 5.3.0: No full check of who might be unable to reach or use the system.
  - 5.4.0: No complete account of who might not reach or use the system, and the response.
- **Answer label, partly**
  - 5.3.0: Partly, some of it in place
  - 5.4.0: Partly, more to check, record or act on
- **Answer prompt, partly**
  - 5.3.0: Name the groups checked so far and what you found, and those still to check.
  - 5.4.0: Name the groups checked, your findings, and what is left to check, record or change.
- **Evidence example 1**
  - 5.3.0: results of testing on basic phones or offline
  - 5.4.0: results of testing on basic phones or offline, without names, small counts grouped or left out
- **Evidence example 2**
  - 5.3.0: notes from users with limited access
  - 5.4.0: notes from people with limited access, with names and identifying details taken out
- **Marked as changed**, for every earlier answer (given under 5.0.0, 5.1.0): the question. The answer stays as given, and the page says that the question changed after it.
  - 5.0.0 and 5.1.0: Have you considered the AI system's impact on equity of access to services?
  - Since then: the same question. 5.2.0 worded it "Have you checked whether people with less access can reach and use your system?". 5.3.0 has the words above, so only the mark is new.

## Areas and their controls

### PO-01 Performance in Real Use

Controls, the same list as in 5.3.0: C-21 Monitoring & Drift Detection, C-22 Scheduled Retraining Protocols, C-23 A/B Testing & Canary Deployment, C-14 Disaggregated Performance Analysis.

- **Name**
  - 5.3.0: Deployment Drift
  - 5.4.0: Performance in Real Use
- **Description**
  - 5.3.0: Model performance degrades over time as real-world conditions drift from what the training data represented.
  - 5.4.0: How well the system works once people use it, and whether it goes on working. It covers a staged start, results for different groups and places, regular checks, and plans for retraining or stopping the system.
- **Context**
  - 5.3.0: Changing population characteristics, economic conditions, or user behavior while models remain static. Seasonal or structural shifts in the underlying data distribution.
  - 5.4.0: A language model trained on older text, which meets new words and events. A health model used after the hospital changes how it keeps records. A chest X-ray model used at a hospital whose images were not in its training data.
- **Introduced**
  - 5.3.0: Post-deployment — models are not monitored for performance changes over time.
  - 5.4.0: When the system is released, if nobody has settled who will check its results, how often, and what to do when they get worse.
- **Exposed**
  - 5.3.0: Model predictions become increasingly inaccurate in production.
  - 5.4.0: Comparing recent results with those from before release can show more errors than before, overall or for one group.
- **Mitigated**
  - 5.3.0: Continuous monitoring dashboards, scheduled retraining, and drift detection alerts.
  - 5.4.0: Regular checks of performance and input data, results split by group, a staged start, and a written plan for retraining or stopping the system.
- **Reference 2 (new)**
  - 5.4.0: citation: Lazaridou, A., Kuncoro, A., Gribovskaya, E., et al. (2021). Mind the Gap: Assessing Temporal Generalization in Neural Language Models. Advances in Neural Information Processing Systems 34 (NeurIPS 2021). arXiv:2102.01951.; doi: 10.48550/arXiv.2102.01951; url: https://arxiv.org/abs/2102.01951; relevance: Language models did worse on text written after their training period, and worse still as time went on. A larger model did not solve this by itself.

### PO-02 Human Oversight of the System

Controls, the same list as in 5.3.0: C-24 Human-in-the-Loop Design.

- **Name**
  - 5.3.0: Lack of Human Oversight
  - 5.4.0: Human Oversight of the System
- **Description**
  - 5.3.0: AI-driven decisions deployed without adequate human review, validation, or override mechanisms.
  - 5.4.0: How people review what the system produces and overrule it when it is wrong, and what the system does with inputs unlike those it was built on.
- **Context**
  - 5.3.0: Automated recommendations accepted without expert review. Screening decisions made without a mechanism for human override or correction.
  - 5.4.0: A nurse who disagrees with a suggested diagnosis and has no way to record it. A reviewer with too many flagged images to look at each one properly. A machine translation that is published before a speaker of the language has read it.
- **Introduced**
  - 5.3.0: Deployment design — human oversight mechanisms are not incorporated.
  - 5.4.0: When the use of the system is planned, if nobody decides who reviews its outputs, when, and with what power to change them.
- **Exposed**
  - 5.3.0: Harmful automated decisions are made without human intervention or correction.
  - 5.4.0: Looking back at past cases can show wrong outputs that people acted on without questioning them.
- **Mitigated**
  - 5.3.0: Human-in-the-loop design, domain expert review protocols, and override mechanisms.
  - 5.4.0: A person in a set role with the time and authority to overrule outputs, a record of each override, and safe, tested handling of unusual inputs.
- **Reference 1**
  - 5.3.0: citation: Parasuraman, R., & Manzey, D. H. (2010). Complacency and Bias in Human Use of Automation. Human Factors, 52(3).; doi: 10.1177/0018720810376055; url: https://doi.org/10.1177/0018720810376055; relevance: Integrates automation complacency and automation bias via attentional mechanisms — explains why human oversight systematically fails even when required.
  - 5.4.0: citation: Parasuraman, R., & Manzey, D. H. (2010). Complacency and Bias in Human Use of Automation: An Attentional Integration. Human Factors, 52(3), 381-410.; doi: 10.1177/0018720810376055; url: https://doi.org/10.1177/0018720810376055; relevance: Reviews studies of people working with automated systems and decision aids. Beginners and experts alike made errors when an aid was wrong, and training or instructions did not prevent it.
- **Reference 2 (new)**
  - 5.4.0: citation: Green, B. (2022). The Flaws of Policies Requiring Human Oversight of Government Algorithms. Computer Law & Security Review, 45, 105681.; doi: 10.1016/j.clsr.2022.105681; url: https://arxiv.org/abs/2109.05067; relevance: Surveys policies that ask people to oversee government algorithms. Argues that people often cannot do what the policies expect, so oversight should be shown to work before it is relied on.

### PO-03 Responsibility and Governance

Controls, the same list as in 5.3.0: C-26 Governance & Accountability Matrix, C-28 Deployment Documentation, C-25 Feedback & Redress Mechanisms.

- **Name**
  - 5.3.0: Accountability Gap
  - 5.4.0: Responsibility and Governance
- **Description**
  - 5.3.0: No clear ownership, liability, or accountability structure when the AI system produces harmful or incorrect outputs.
  - 5.4.0: Who answers for the system and how decisions about it are made. It covers named responsibilities, governance measures, internal sign-offs and outside approvals, regular reviews, and written plans for harm and for retiring the system.
- **Context**
  - 5.3.0: Unclear responsibility when AI-assisted decisions lead to adverse outcomes. No accountability framework for systems shared across multiple organisations.
  - 5.4.0: A model built by a university and run by a hospital, with no agreement on who acts when an output is wrong. A project whose funding ends while people still use its system. A research assistant who leaves, and nobody else knows who may stop the system.
- **Introduced**
  - 5.3.0: Governance structures fail to assign clear ownership of AI system outcomes.
  - 5.4.0: When several people or organisations build and run a system without agreeing who decides and who answers for what.
- **Exposed**
  - 5.3.0: Harmful AI decisions occur and no entity is accountable for remediation.
  - 5.4.0: When something goes wrong, each person or organisation may expect another one to act.
- **Mitigated**
  - 5.3.0: Governance frameworks, accountability matrices, incident response plans, and documentation.
  - 5.4.0: A table of who is responsible for each part, a written plan for when things go wrong, a schedule of reviews, and agreed conditions for retiring the system.
- **Reference 2 (new)**
  - 5.4.0: citation: National Institute of Standards and Technology (2023). Artificial Intelligence Risk Management Framework (AI RMF 1.0). NIST AI 100-1.; doi: 10.6028/NIST.AI.100-1; url: https://doi.org/10.6028/NIST.AI.100-1; relevance: Its GOVERN and MANAGE parts ask for documented roles, safe ways to retire a system, monitoring after release, and a way to track and respond to incidents.

### PO-04 User Understanding and Access

Controls, the same list as in 5.3.0: C-24 Human-in-the-Loop Design, C-27 User Training & Literacy Programmes.

- **Name**
  - 5.3.0: User Literacy Deficit
  - 5.4.0: User Understanding and Access
- **Description**
  - 5.3.0: End-users who do not sufficiently understand the system's capabilities, limitations, and appropriate use.
  - 5.4.0: Whether the people who use the system can reach it, understand its outputs and limits, and fit it into their work. It covers training, how outputs are shown, who might be left out, and what the people who decide on or run the system are told.
- **Context**
  - 5.3.0: Frontline staff unable to interpret confidence scores. End-users misinterpreting AI-flagged alert levels or output categories.
  - 5.4.0: A nurse shown a probability without being told what it means. A chatbot that needs a smartphone and a steady connection. A transcription tool whose errors take staff longer to correct than typing the notes would have taken.
- **Introduced**
  - 5.3.0: Deployment plans do not include user training and education.
  - 5.4.0: When the release is planned without asking who will use the system, what they already know, and what they need in order to use it.
- **Exposed**
  - 5.3.0: End-users misuse, over-rely on, or distrust AI system outputs due to lack of understanding.
  - 5.4.0: Watching people use the system, or asking them what an output means, can show that they rely on it too much or too little.
- **Mitigated**
  - 5.3.0: User training programs, accessible documentation, contextual help systems, and literacy assessments.
  - 5.4.0: Training suited to each kind of user, outputs explained in plain words, a written briefing on use and limits, and another way to get the service for people who cannot use the system.
- **Reference 2 (new)**
  - 5.4.0: citation: Lee, M. H., Choo, S. X. Y., & Thilarajah, S. D/O (2024). Improving Health Professionals' Onboarding with AI and XAI for Trustworthy Human-AI Collaborative Decision Making. arXiv:2405.16424.; doi: 10.48550/arXiv.2405.16424; url: https://arxiv.org/abs/2405.16424; relevance: Interviews with health professionals and students about being introduced to an AI system. They wanted to know its practical benefits and to try it out, not only to see its performance figures.

### PO-05 Environmental Impact

Controls, the same list as in 5.3.0: C-02 Cost-Benefit & Impact Assessment, C-01 Alternatives Analysis.

- **Description**
  - 5.3.0: Significant energy consumption and carbon footprint from training and running AI models.
  - 5.4.0: The energy used to train and run the system, and its effect on the environment.
- **Context**
  - 5.3.0: Carbon footprint of training large models in resource-constrained settings. Energy costs of continuous model inference at scale.
  - 5.4.0: Many training runs to tune one model, where a smaller model might do. A speech service that runs on servers all day. The same training run in a place where electricity comes mostly from coal or diesel, and in one where it comes from water or sun.
- **Introduced**
  - 5.3.0: Model architecture and deployment infrastructure decisions ignore environmental considerations.
  - 5.4.0: When the model and the computers it runs on are chosen without an estimate of the energy they will use.
- **Exposed**
  - 5.3.0: Energy consumption and carbon emissions are measured and found disproportionate to benefits.
  - 5.4.0: Measuring energy use in training and in use can show that it is higher than planned, or high for what the system adds.
- **Mitigated**
  - 5.3.0: Efficient model architectures, green computing practices, and environmental impact assessments.
  - 5.4.0: An estimate before building, measured energy use in training and in use, a comparison with smaller models, and a choice of where to train.
- **Reference 1**
  - 5.3.0: citation: Strubell, E., Ganesh, A., & McCallum, A. (2019). Energy and Policy Considerations for Deep Learning in NLP. ACL 2019.; doi: 10.18653/v1/P19-1355; url: https://doi.org/10.18653/v1/P19-1355; relevance: First rigorous quantification of AI training energy costs (284 tonnes CO2 for a single NAS run). Catalyzed the Green AI movement. Note: this 2019 estimate was subsequently corrected downward by 18.7x-88x by Patterson et al. (2021), 'Carbon Emissions and Large Neural Network Training'.
  - 5.4.0: citation: Strubell, E., Ganesh, A., & McCallum, A. (2019). Energy and Policy Considerations for Deep Learning in NLP. ACL 2019.; doi: 10.18653/v1/P19-1355; url: https://doi.org/10.18653/v1/P19-1355; relevance: Estimates the energy, cost and emissions of training language models, and asks authors to report training time. Patterson et al. (2021) found its largest estimate, for one model search, far too high.
- **Reference 2 (new)**
  - 5.4.0: citation: Patterson, D., Gonzalez, J., Le, Q., Liang, C., Munguia, L.-M., Rothchild, D., So, D., Texier, M., & Dean, J. (2021). Carbon Emissions and Large Neural Network Training. arXiv:2104.10350.; doi: 10.48550/arXiv.2104.10350; url: https://arxiv.org/abs/2104.10350; relevance: Shows how the model, the data centre and the machines change the emissions of training. Puts the emissions of one published model search 88 times lower than Strubell et al. had estimated.

### PO-06 Community Feedback and Human Review

Controls, the same list as in 5.3.0: C-24 Human-in-the-Loop Design, C-25 Feedback & Redress Mechanisms, C-20 Multi-stakeholder Consultation.

- **Name**
  - 5.3.0: Feedback Loop Absence
  - 5.4.0: Community Feedback and Human Review
- **Description**
  - 5.3.0: No mechanism for affected communities, end-users, or stakeholders to provide feedback, contest decisions, or report issues.
  - 5.4.0: Ways for users and the people affected to report problems, ask for a decision to be reviewed and take part in design, and what the team does with what they say.
- **Context**
  - 5.3.0: No avenue for people affected by AI decisions to appeal. No community feedback channel for deployed systems. Issues that persist because no one can report them.
  - 5.4.0: A patient turned away after an automated check, with nobody named to ask. An error report form that exists only in English. Community members asked for their views when the design can no longer change.
- **Introduced**
  - 5.3.0: Deployment design does not incorporate feedback and redress mechanisms.
  - 5.4.0: When the system is designed without asking how people will report problems, who will answer them, and how their views can change the design.
- **Exposed**
  - 5.3.0: System errors persist undetected, or affected individuals have no recourse.
  - 5.4.0: Talking to users and the people affected can bring up problems that never reached the team.
- **Mitigated**
  - 5.3.0: Feedback platforms, appeal mechanisms, community engagement, and regular stakeholder consultations.
  - 5.4.0: Ways to report that suit the people concerned, a person in a set role who replies, a simple way to ask for a review, and communities involved from the design stage.
- **Reference 2 (new)**
  - 5.4.0: citation: Lyons, H., Velloso, E., & Miller, T. (2021). Conceptualising Contestability: Perspectives on Contesting Algorithmic Decisions. arXiv:2103.01774.; doi: 10.48550/arXiv.2103.01774; url: https://arxiv.org/abs/2103.01774; relevance: Studies public submissions on a proposed AI ethics framework in Australia. The submissions disagreed on what contesting a decision should involve, but saw it as a way to protect individuals.

### PO-07 System Documentation

Controls, the same list as in 5.3.0: C-17 Model Documentation (Model Card), C-19 Dataset Documentation (Datasheet), C-28 Deployment Documentation.

- **Name**
  - 5.3.0: Documentation Deficit
  - 5.4.0: System Documentation
- **Description**
  - 5.3.0: Missing or incomplete documentation of the AI system: model cards, datasheets, codebooks, and deployment specifications.
  - 5.4.0: Whether what is written about the system is enough for someone else to understand it and run it. Examples are a model card, a datasheet that describes the data, and notes on how to install and repair the system.
- **Context**
  - 5.3.0: Missing model cards for deployed models. Absent datasheets for assembled datasets. No codebooks for deployed systems.
  - 5.4.0: A model file shared without a model card. A dataset whose collector has left and whose codes nobody can explain. A system that only one person knows how to restart.
- **Introduced**
  - 5.3.0: Documentation is not prioritized throughout the development and deployment lifecycle.
  - 5.4.0: When writing things down is left to the end, or until the people who know the system have moved on.
- **Exposed**
  - 5.3.0: Auditors, regulators, or successors cannot understand or evaluate the system.
  - 5.4.0: Asking someone outside the team to run the system from its documents alone can show what is missing from them.
- **Mitigated**
  - 5.3.0: Documentation templates (model cards, datasheets, codebooks), automated documentation generation, and documentation reviews.
  - 5.4.0: A model card, a datasheet for each dataset, notes on how to install, run and repair the system, and a person in a set role who keeps them up to date.
- **Reference 2 (new)**
  - 5.4.0: citation: Gebru, T., Morgenstern, J., Vecchione, B., et al. (2021). Datasheets for Datasets. Communications of the ACM, December 2021.; doi: 10.48550/arXiv.1803.09010; url: https://arxiv.org/abs/1803.09010; relevance: Proposes that every dataset come with a document on why it was made, what it contains, how it was collected and what it should be used for.

## What you sign

You sign content 5.4.0 in nine groups. Nothing is signed yet. Each group below has a code (its hash), worked out from its texts. If one text or setting in the group changes after the signing, the code changes, and the release tool refuses the version until the group is signed again.

**To be signed in the group `other-content`:** 44 of the changes in this file, namely 35 texts of risk areas (description, context, introduced, exposed, mitigated; the last three are on no page) and 9 references. The ninth group is new in 5.4.0. It holds everything else that a page or a rule reads, and what each of the three documents prints under which label, so signing it also approves texts that did not change since 5.3.0 and that nobody has signed before. `texts/other-content.md` shows all of it.

**Texts that still wait for a legal reader.** The description of PO-03, the name of PO-06, why Q-PO-09 is asked and the gap sentence of Q-PO-22 follow an answer of 29 December 2026 that was made with an AI tool. So do the cautions in the suggested evidence, on names, case details, contact details and small counts. We shortened the cautions. We changed one word in PO-03 and left "or notifications" out of Q-PO-22. The answer says that it is not formal legal advice. No legal reader and no advocate has read these texts.

| Group | Code (hash) |
|---|---|
| `question-set:post-processing` | `bfe84ecfd97348ebcbed838ab203bf9fdfd5e8b185d7e517d142d04978515e6a` |
| `post-processing` | `cb04e7208646a01e345902702c25df6ab5861b4f1fa95175e9b266488d835d45` |
| `risk-mapping` | `3434558bdc4eba3d299239138e65c5883d82f7f699c1a4f984ddeb22704477bd` |
| `other-content` | `2e0074214fecbec76a571c59f02cfd155fc7b0a77768f5a4947c1a13109fa7d6` |
