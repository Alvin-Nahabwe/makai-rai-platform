# ADR-0024: The third seal format names the rows that every state is worked out from

**Status:** Accepted · **Date:** 2027-01-01 · **Deciders:** owner (the assessment method, approved 23 Dec 2026; one release for all of it, 29 Dec 2026); the format itself is the controller's design

## Context

An answer can hold parts (a result, a limit, groups), and a finding is a list of open items: one question, in one type, from the
answer that raised it. What becomes of an item is never stored. `lib/findings/itemState.mjs` works it out from the question's
answers, the decisions on it, the project's facts and a time. A seal is kept for as long as the record is, and the check (FR-REV-06)
rebuilds its manifest from the database years later, on a host without the application. `makrai.seal/2` has no place for an item.

## Decision

- `makrai.seal/3` is `/2`'s manifest plus the parts of each answer, `items`, `answers`, `itemDecisions` and `facts`, and for an
  action who holds it and who confirmed it. `docs/formats/seal-3.schema.json` lists every field.
- It names, by id and number, every row that a state rests on, and holds the state too. The check works the state out again from the
  rows with the same function and compares. The time in the rule is the seal's own.
- Typed text is never in a manifest. Each text is held as a salted digest, so an erasure leaves the seal valid and says that a text
  was erased. Codes, days and people's ids are held as they are.
- The rows of one question or project are numbered without gaps, and the check reports a gap below the last number a seal names. A
  row beyond the last, received before the seal, is a warning and no broken seal: a save that was still running looks the same.
- Every seal of a stage takes this format when the running content asks for parts or raises items in any stage, or the stage holds an
  item. Otherwise it takes `/2`. Formats 1 and 2 keep their own rules, and a later format does not change them.
- The format is fixed by the sixteen examples in `docs/formats/seal-3-vectors`. A change to any byte of them is another format with
  another number. `UNFINISHED_SEAL_FORMATS` in `lib/seal/manifest.ts` is empty from here on; a new format goes into it until its own
  examples are published, and the release command refuses content that would seal in it.

## Consequences

- A fault found in the state rule after a release is corrected in a fourth format. Seals of the third still read by the rule they
  were made with, so that rule stays in the code.
- The host's check needs `lib/findings/itemState.mjs` beside the files it has. A checker without it does not load, and every nightly
  check fails until it is installed (`ops/host/README.md`).
- The check trusts what it cannot see in the rows: a question's kind, its rule mark and its due point come from the content, and the
  plan carries them from the manifest.
- A seal is larger, by every version of each question that holds an item.

## Alternatives rejected

- Hold the states alone. Rejected: a changed answer or a removed decision under the seal would pass the check.
- Name the rows and hold no state. Rejected: a later change of the rule would change what an old seal says without a sign.
- One digest over every row of the stage. Rejected: an erasure breaks it, and a difference cannot be named.
- Keep `/2` and leave items out. Rejected: a sealed document would print states that its seal does not hold.
