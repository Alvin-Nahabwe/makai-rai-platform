import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ACCEPTED_KINDS } from '@/types/legal';

// The shipped registry, not the setup file's version-1 stubs: the summaries answer the texts actually published.
vi.mock('@/lib/legal/registry', async (importOriginal) => importOriginal());

const { legalTextHistory } = await import('@/lib/legal/registry');
const { LEGAL_CHANGE_SUMMARIES } = await import('@/lib/legal/copy');

/**
 * The plain summary of what changed in each published version after version 1, shown on S-05 to an account asked
 * to accept it. Copied exactly from the approved summaries (one paragraph per text) plus the approved privacy version 3
 * summary and three approved corrections: the second sentence for privacy version 2, where each company handles data
 * (privacy version 2), and what members, owners and admins can do (terms version 2). The pin below is the sha256 of the
 * object's JSON, so a reworded summary fails here.
 */
const APPROVED_SUMMARIES_SHA256 = '7ccd5a06ea6f0439a881b0bace0ac0b8d7a300cfd1443e9c1a67caf864f26142';

describe('LEGAL_CHANGE_SUMMARIES', () => {
  it('Review Focus 5: every published version after 1 of an accepted kind has an approved summary', () => {
    for (const k of ACCEPTED_KINDS) {
      expect(legalTextHistory(k).length, k).toBeGreaterThan(1);   // version 2 is published: the check is not empty
      for (const t of legalTextHistory(k).slice(1)) expect(LEGAL_CHANGE_SUMMARIES[k][t.version]?.trim(), `${k} ${t.version}`).toBeTruthy();
    }
  });

  it('summaries equal the approved pack', () => {
    expect(createHash('sha256').update(JSON.stringify(LEGAL_CHANGE_SUMMARIES)).digest('hex')).toBe(APPROVED_SUMMARIES_SHA256);
  });

  it('D-431: the privacy version 3 summary is the owner-approved wording of 4 December 2026', () => {
    expect(LEGAL_CHANGE_SUMMARIES.privacy['3']).toBe("MAK-AI now counts how far projects get, how long each stage takes, and which parts of the platform teams use, so it can improve the platform. Section 5 explains this new purpose and its lawful basis. The counts come from records the platform already keeps, show projects and organisations only as codes, and contain no names, email addresses or record text.");
  });

  it('D-359: the privacy version 2 summary does not say that download and deletion were new, in the words the owner approved on 28 December 2026', () => {
    expect(LEGAL_CHANGE_SUMMARIES.privacy['2']).toMatch(/^The earlier notice said you could not download your data or delete your account\. You can do both on the My account page, and the notice explains what stays after deletion and why\. It now says who is responsible for your data\. /);
  });

  it('the version 2 summaries say what the two texts hold: where each company handles data, and what every member can read', () => {
    expect(LEGAL_CHANGE_SUMMARIES.privacy['2']).toContain('It names every company that stores or carries your data, including the one that runs the server, and says where each one handles it. ');
    expect(LEGAL_CHANGE_SUMMARIES.terms['2']).toContain('They explain what it means to use the platform for your institution, what every member can read, what owners and admins can do, and what MAK-AI promises when it handles your team\'s records. ');
  });

  it('FR-ACC-02: the summaries of terms version 3 and privacy version 4 say what is allowed now and which promise is weaker than before', () => {
    expect(LEGAL_CHANGE_SUMMARIES.terms['3']).toBe('You may now type or attach results for groups of people, such as an error rate, where the platform asks for them. Datasets, and data about a single patient or participant, are still not allowed. If a group has fewer than 10 people or cases, merge it with another, or write "fewer than 10" and leave out its result. The terms now say which project details keep their history. They no longer promise that every owner and admin is emailed when someone signs in at the server\'s emergency console: at most 100 emails go out each time, so some people may get none.');
    expect(LEGAL_CHANGE_SUMMARIES.privacy['4']).toBe('The notice now covers results by group: when documents leave out the result of a group, and where it can still be seen. It says what teams may record about people outside the team, and whose names documents print. It names a new email, which tells owners and admins that a decision is due to end, and says how to turn it off. It says what is erased together, which project details keep their history, and what stays after you delete your account. It no longer promises that every owner and admin is emailed when someone signs in at the server\'s emergency console: at most 100 emails go out each time, so some people may get none.');
  });

  it('keys are the three accepted kinds, each summary one paragraph of plain text', () => {
    expect(Object.keys(LEGAL_CHANGE_SUMMARIES)).toEqual([...ACCEPTED_KINDS]);
    for (const k of ACCEPTED_KINDS) for (const s of Object.values(LEGAL_CHANGE_SUMMARIES[k])) expect(s).not.toMatch(/\n|<|\*|#/);
  });
});
