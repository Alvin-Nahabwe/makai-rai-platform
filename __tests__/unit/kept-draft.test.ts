import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KeptDraft } from '@/components/decision/KeptDraft';
import { keptDraftPanel, type KeptDraftProps } from '@/components/decision/KeptDraftPanel';
import { openDraftStore, type DraftKey, type DraftStore } from '@/lib/client/drafts';
import { stampDraft } from '@/lib/question/draft';

/**
 * What the question page shows of an answer this browser still holds for a question the personal data answer switched off:
 * read-only, everything the person chose and typed, until the day the browser keeps it.
 */
const key: DraftKey = { userId: 'u1', orgId: 'o1', projectId: 'p1', target: { kind: 'question', questionId: 'Q-PP-13' } };
const NOW = new Date('2026-10-15T07:42:00.000Z');
const PROPS: KeptDraftProps = {
  draftKey: key, canSave: true, currentVersionNumber: 3, currentEvidenceIds: ['old'], failed: createElement('p', null, 'could not show it'), unreadable: createElement('p', null, 'cannot read it'),
  labels: { status: { done: 'Done', partly: 'In part', not_yet: 'Not yet', not_applicable: 'Not applicable' }, statusOf: {}, reasonCode: { ny_time: 'No time yet' }, person: { u1: 'Amina N.', u2: 'Joseph K.' } },
};
const VALUE = {
  status: 'partly', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: '', decidedBy: { kind: 'member', userId: 'u1' },
  date: { day: '12', month: '10', year: '2026' }, evidenceIds: ['old'], notUploaded: [], href: '/x', whoWhenChanged: false, dateChanged: false,
};
/** The record as this build writes it, unless `over` says otherwise: from the current version, and stamped (`stampDraft`). */
function store(value: unknown, at: DraftKey = key, over: object = {}): DraftStore {
  const held = new Map<string, string>();
  const s = openDraftStore({
    get length() { return held.size; }, key: (i) => [...held.keys()][i] ?? null, getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => { held.set(k, v); }, removeItem: (k) => { held.delete(k); }, clear: () => { held.clear(); },
  })!;
  s.write(at, { ...stampDraft({ baseVersionNumber: 3, value, savedAt: '2026-10-12T07:42:00.000Z', savePressedAt: null, retry: { requestId: null, sentBody: null } }), ...over });
  return s;
}
const html = (value: unknown, over: object = {}, props = PROPS): string => renderToStaticMarkup(keptDraftPanel(props, store(value, key, over), NOW));

describe('the kept answer on a switched-off question', () => {
  it('starts in the server\'s markup as an empty status container, so a line put in it later is announced', () => {
    expect(renderToStaticMarkup(createElement(KeptDraft, PROPS))).toBe('<div role="status"></div>');
    // Empty, it takes no room: the next card keeps the space it had directly under the question.
    expect(readFileSync('components/question/workspace.css', 'utf8'))
      .toMatch(/\.question-workspace__main > \[data-region="question"\] \+ \[role="status"\]:empty \+ \* \{\s*margin-block-start: 0;\s*\}/);
  });

  it('says it cannot be saved and until when it is kept, under its own heading, and offers no control', () => {
    const h = html({ ...VALUE, reason: 'Half of the records.' });
    expect(h).toMatch(/<section data-region="kept-draft" aria-labelledby="s12-kept-draft"[^>]*><div[^>]*><h2 id="s12-kept-draft">Your unsaved answer<\/h2><\/div>/);
    expect(h).toContain('<p>You cannot save it while this question does not apply. This browser keeps it until 19 Oct 2026 at the latest. Signing out here, or another person signing in on this browser, removes it. Copy anything you need now.</p>');
    expect(h).not.toMatch(/<(button|input|textarea|select|form|a)\b/);
  });

  it('shows the answer in the question\'s own words and the typed text, as text and with its line breaks', () => {
    const h = html({ ...VALUE, reason: 'First line.\n<b>Second</b> line.' });
    expect(h).toContain('<p>Status: In part</p>');
    expect(h).toContain('<p>Reason:</p><blockquote class="reading-decision__reason">First line.\n&lt;b&gt;Second&lt;/b&gt; line.</blockquote>');
  });

  it('names an answer that a body waived it as the question does', () => {
    const own = { done: 'Yes', partly: 'Some of it', not_yet: 'No', not_applicable: 'Never' };
    const props = { ...PROPS, labels: { ...PROPS.labels, statusOf: { '1.0.0': own }, waivedOf: { '1.0.0': 'No, a body waived it' } } };
    const h = (v: object) => html({ ...VALUE, status: 'not_yet', contentSemver: '1.0.0', ...v }, {}, props);
    expect(h({ waived: true })).toContain('Status: No, a body waived it');
    expect(h({})).toContain('Status: No<');
  });

  it('names the status as the version it was typed under did, and by the shared word when the page does not know that version', () => {
    const own = { done: 'Yes', partly: 'Some of it', not_yet: 'No', not_applicable: 'Never' };
    const props = { ...PROPS, labels: { ...PROPS.labels, statusOf: { '1.0.0': own } } };
    expect(html({ ...VALUE, contentSemver: '1.0.0' }, {}, props)).toContain('Status: Some of it');
    expect(html({ ...VALUE, contentSemver: '0.9.0' }, {}, props)).toContain('Status: In part');
    expect(html(VALUE, {}, props)).toContain('Status: In part');
  });

  it('shows everything else the person chose: options, main reason, who and when, evidence and files that did not upload', () => {
    const h = html({ ...VALUE, status: 'not_yet', optionsInPlace: ['Consent form', 'Notice'], reasonCode: 'ny_time', decidedBy: { kind: 'member', userId: 'u2' },
      whoWhenChanged: true, dateChanged: true, evidenceIds: ['old', 'n1', 'n2'], notUploaded: ['scan.pdf'] });
    for (const line of ['Status: Not yet', 'Which of these are in place? Consent form; Notice', 'Main reason: No time yet', 'Decided by: Joseph K.', 'Decided on: 12 Oct 2026',
      'Files or links added: 2', 'Files that did not upload: scan.pdf']) expect(h, line).toContain(`<p>${line}</p>`);
  });

  it('shows the parts of the answer: a choice in its words, every typed text to copy, and what a change of version took out', () => {
    const partsOf = { '1.0.0': [{ id: 'result', label: 'What did it show?', choices: [{ code: 'concern', label: 'Something of concern' }] }, { id: 'threshold', label: 'What size would concern you?' }] };
    const props = { ...PROPS, labels: { ...PROPS.labels, partsOf } };
    const parts = { codes: { result: 'concern' }, texts: { threshold: 'Five points.\nOr <b>more</b>.' } };
    const h = html({ ...VALUE, contentSemver: '1.0.0', parts }, {}, props);
    expect(h).toContain('<p>What did it show? Something of concern</p>');
    expect(h).toContain('<p>What size would concern you?</p><blockquote class="reading-decision__reason">Five points.\nOr &lt;b&gt;more&lt;/b&gt;.</blockquote>');
    const sinceTyped = { outdated: false, lost: [], lostParts: [{ id: 'in_place', text: 'A weekly report.' }, { id: 'before', part: 'Was it done before?', code: 'yes', choice: 'Before' }] };
    const other = html({ ...VALUE, contentSemver: '0.9.0', parts, sinceTyped }, {}, props);
    for (const text of ['Five points.', 'A weekly report.', '<p>Was it done before? Before</p>', '<p>Text typed in a box:</p>', '<p>A choice that this page has no words for</p>']) expect(other, text).toContain(text);
    expect(html({ ...VALUE, parts: { codes: {}, texts: { threshold: ' ', groups: '\t\t' } } }, {}, props)).not.toContain('blockquote');
    expect(html({ ...VALUE, parts: { codes: {}, texts: { groups: 'Women\t7\t0.8' } } }, {}, props)).toContain('Women (7 cases): 0.8');
  });

  it('leaves out what the person did not choose: the form\'s own decider and date, and the current decision\'s evidence', () => {
    const h = html(VALUE);
    for (const gone of ['Decided by', 'Decided on', 'Files', 'Main reason', 'Reason:', 'in place']) expect(h, gone).not.toContain(gone);
  });

  it('a person who could not save here anyway (a reader, an archived project) is not told that it depends on the question', () => {
    const h = html(VALUE, {}, { ...PROPS, canSave: false });
    expect(h).toContain('<p>You cannot save it. This browser keeps it until 19 Oct 2026 at the latest. Signing out here, or another person signing in on this browser, removes it. Copy anything you need now.</p>');
    expect(h).not.toContain('does not apply');
  });

  it('a name that holds text direction controls cannot turn the rest of its line around', () => {
    const h = html({ ...VALUE, decidedBy: { kind: 'member', userId: 'u2' }, whoWhenChanged: true, notUploaded: ['a\u202Efdp.exe'] }, {}, { ...PROPS, labels: { ...PROPS.labels, person: { u2: '\u2067Joseph K.\u202E' } } });
    expect(h).toContain('<p>Decided by: Joseph K.</p>');
    expect(h).toContain('<p>Files that did not upload: afdp.exe</p>');
  });

  it('gives the date only when it is the person\'s own, by the rule a restored form keeps it by', () => {
    const who = { ...VALUE, decidedBy: { kind: 'member', userId: 'u2' }, whoWhenChanged: true };
    const date = '<p>Decided on: 12 Oct 2026</p>';
    expect(html(who)).toContain('<p>Decided by: Joseph K.</p>');
    expect(html(who)).not.toContain('Decided on');                           // only the decider was changed
    expect(html({ ...who, dateChanged: true })).toContain(date);
    expect(html(who, { dateChangedCurrent: undefined })).toContain(date);    // an older build wrote it last, and may have typed the date
    const { whoWhenChanged: _w, dateChanged: _d, ...v090 } = VALUE;
    expect(html(v090, { dateChangedCurrent: undefined })).toContain(date);   // v0.9.0: its date always opened empty
  });

  it('counts the evidence the draft removed from the decision it started from, or only those in it when another version is current', () => {
    const gone = '<p>Files or links removed: 1</p>';
    expect(html({ ...VALUE, evidenceIds: [] })).toContain(gone);
    const swapped = html({ ...VALUE, evidenceIds: ['n1'] });
    for (const line of ['<p>Files or links added: 1</p>', gone]) expect(swapped).toContain(line);
    // Its base's files were withdrawn or replaced since, so neither count can be known: one that is true either way.
    const moved = html({ ...VALUE, evidenceIds: ['old'] }, { baseVersionNumber: 1 }, { ...PROPS, currentVersionNumber: 2, currentEvidenceIds: [] });
    expect(moved).toContain('<p>Files or links in it: 1</p>');
    expect(moved).not.toMatch(/links (added|removed)/);
    expect(html({ ...VALUE, evidenceIds: ['old', 'n1'] }, { baseVersionNumber: null })).toContain('<p>Files or links in it: 2</p>');
    expect(html({ ...VALUE, evidenceIds: [] }, { baseVersionNumber: 2 })).not.toContain('Files');
    expect(swapped).not.toContain('in it:');
    expect(html(VALUE)).not.toContain('removed');
  });

  it('never drops a choice it has no word for: an unknown reason code, a person the page cannot name, a date not finished', () => {
    const h = html({ ...VALUE, reasonCode: 'ny_gone', decidedBy: { kind: 'member', userId: 'left' }, date: { day: '', month: '13', year: '2026' }, whoWhenChanged: true, dateChanged: true });
    for (const line of ['Main reason: ny_gone', 'Decided by: Another person', 'Decided on: 13/2026']) expect(h, line).toContain(`<p>${line}</p>`);
    expect(html({ ...VALUE, decidedBy: { kind: 'outside_role', role: 'supervisor' }, whoWhenChanged: true })).toContain('(no platform account)');
  });

  it('shows a web address that was typed and not added, with its name; one that was all the person typed stands alone', () => {
    const typedLink = { url: 'https://example.org/guide', label: 'Guide' };
    const both = html({ ...VALUE, reason: 'Half.', typedLink });
    expect(both).toContain('<p>Web address typed and not added: https://example.org/guide</p><p>Name typed for a link: Guide</p>');
    expect(both).toContain('Status: In part');
    expect(both).not.toContain('href="https://example.org');
    const alone = html({ ...VALUE, reason: 'The saved reason.', typedLink: { ...typedLink, label: '' } }, { linkOnly: true });
    expect(alone).toContain('<p>Web address typed and not added: https://example.org/guide</p>');
    expect(alone).not.toContain('Name typed for a link');
    expect(alone).not.toContain('Status:');
    expect(alone).not.toContain('The saved reason.');
  });

  it('a draft from which everything was cleared says so', () => {
    expect(html({ ...VALUE, status: null })).toContain('<p>Nothing is chosen or typed in it.</p>');
  });

  it('shows nothing for no store, no draft, another question\'s draft, an expired one, or a value that is not a draft', () => {
    expect(keptDraftPanel(PROPS, null, NOW)).toBeNull();
    expect(keptDraftPanel(PROPS, store(VALUE, { ...key, target: { kind: 'question', questionId: 'Q-PP-14' } }), NOW)).toBeNull();
    expect(keptDraftPanel(PROPS, store(VALUE), new Date('2026-10-20T07:42:00.000Z'))).toBeNull();
    expect(keptDraftPanel(PROPS, store({ reason: 'x' }), NOW)).toBeNull();
  });
});
