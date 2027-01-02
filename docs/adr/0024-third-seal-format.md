# ADR-0024: The third seal format names the rows that every state is worked out from

**Status:** Accepted · **Date:** 2027-01-01 · **Deciders:** owner (the assessment method, approved 23 Dec 2026; one release for all of it, 29 Dec 2026); the format itself is the controller's design

## Context

An answer can hold parts (a result, a limit, groups), and a finding is a list of open items: one question, in one type, from the
answer that raised it. What becomes of an item is never stored. `lib/findings/itemState.mjs` works it out from the question's
answers, the decisions on it, the project's facts and a time. A seal is kept for as long as the record is, and the check (FR-REV-06)
rebuilds its manifest from the database years later, on a host without the application. `makrai.seal/2` has no place for an item.

## Decision

- `makrai.seal/3` is `/2`'s manifest plus the parts of each answer, `items`, `answers`, `itemDecisions` and `facts`. A finding adds
  its type, the day it was raised, who reported it, and where its questions went. Its events, its actions and an older acceptance add
  their times, and an action adds who holds it, who confirmed it and which answer closed it. A linked record adds the time it was
  added to the platform, by which a document orders the records. The seal adds the number of its review.
  `docs/formats/seal-3.schema.json` lists every field.
- What a document prints of an answer, a finding or an action is in the seal, with the exceptions under Consequences. `answers` therefore holds what an earlier answer chose and said, because a
  document prints both for a problem that a later answer did not settle.
- It names every row that the state of an item rests on, and holds the state too. The check works the state out again from the
  rows with the same function and compares. The time in the rule is the seal's own.
- Typed text is never in a manifest. Each text is held as a salted digest, so an erasure leaves the seal valid and says that a text
  was erased. Codes, days and people's ids are held as they are.
- The items of a question, its answers, the decisions on it, and the stages, statements on use and archiving of a project are numbered
  without gaps. The builder refuses a gap and the check calls it a broken seal.
- Other omissions are warnings and no broken seal, because a save that was still running when the seal was taken looks the same: a
  later row of the stage that was received before the seal and is not named in it, and a record that the seal does not name, linked to
  the current answer or to the current version of an action. So is a number missing below the last one that the seal names, among the
  acts on a finding, the values of the other two facts or the answers to a question without an open item. An act removed from the end
  before the seal was taken leaves no sign. No later or missing answer is looked for on a question that another answer switches off,
  unless the seal holds its history. The nightly check prints one line for each seal that has a warning. A document prints only the
  linked records that the seal names.
- Every seal of a stage takes this format when the running content asks for parts or raises items in any stage, or the stage holds an
  item. Otherwise it takes `/2`. Formats 1 and 2 keep their own rules, and a later format does not change them.
- The format is fixed by the twenty examples in `docs/formats/seal-3-vectors`. A change to any byte of them is another format with
  another number. `UNFINISHED_SEAL_FORMATS` in `lib/seal/manifest.ts` is empty from here on; a new format goes into it until its own
  examples are published, and the release command refuses content that would seal in it.

## Consequences

- A fault found in the state rule after a release is corrected in a fourth format. Seals of the third still read by the rule they
  were made with, so that rule stays in the code.
- The host's check needs `lib/findings/itemState.mjs` beside the files it has. A checker without it does not load, and every nightly
  check fails until it is installed (`ops/host/README.md`).
- The check takes two things as the seal says them, because only the content knows them: the kind of the question that each answer was
  given to, and which answer switches a conditional question off. An item's own kind, rule mark and due point are rows and are compared.
- The lists of values (types, kinds of decision, due points, facts) are closed. One new value in any of them needs a fourth format.
- The schema does not give the rule of the states. Somebody who wants to work a state out without this code needs
  `lib/findings/itemState.mjs`, which the examples pin.
- "Valid" does not cover everything that a document prints. Outside the seal are the day on which a text was erased, which is most
  often later than the seal; the project's details and the text typed for the document, which it marks as not sealed; the project's
  name and the names behind ids, which it reads as they are on the day of issue, without a mark; and what changed since the seal.
- Nor does it cover these, which no document prints: who raised a finding, the code of a withdrawal, the type and size of a file, and
  what an earlier version of a confirmed action said.
- A seal is larger, by every version of each question that holds an item or is recorded as impossible to find out, and by the
  decisions and facts.

## Alternatives rejected

- Hold the states alone. Rejected: a changed answer or a removed decision under the seal would pass the check.
- Name the rows and hold no state. Rejected: a later change of the rule would change what an old seal says without a sign.
- One digest over every row of the stage. Rejected: an erasure breaks it, and a difference cannot be named.
- Keep `/2` and leave items out. Rejected: a sealed document would print states that its seal does not hold.
