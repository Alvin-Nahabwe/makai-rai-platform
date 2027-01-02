import { describe, expect, it } from 'vitest';
import { checkFindingFields } from '@/lib/content/validate';
import { loadContent } from '@/lib/content/loader';
import type { ContentQuestion } from '@/types/content';

/** Q-IP-04 has a result that can name a problem, and its primary area IP-01 lists C-13, C-14 and C-15. */
const c = loadContent('0.0.8-fixture');
const problems = (id: string, over: Partial<ContentQuestion> | Record<string, unknown>): string => {
  const out: string[] = [];
  checkFindingFields({ ...c.questions.get(id)!, ...over } as never, c.areas, true, (x) => out.push(x));
  return out.join('\n');
};

describe('controlsForProblem in the content check', () => {
  it('passes for controls of the primary area that leave it another one', () => {
    expect(problems('Q-IP-04', { controlsForProblem: ['C-15'] })).toBe('');
    expect(problems('Q-IP-04', { controlsForProblem: ['C-15'], controlsNotSuggested: ['C-14'] })).toBe('');
  });
  it('refuses a wrong shape, a repeat, a control of another area, one that is left out as well, and leaving the area none', () => {
    for (const v of ['C-15', [], [5]]) expect(problems('Q-IP-04', { controlsForProblem: v }), JSON.stringify(v)).toBe('question Q-IP-04: controlsForProblem is not a list of control ids (leave it out when there is none)');
    expect(problems('Q-IP-04', { controlsForProblem: ['C-15', 'C-15'] })).toBe('question Q-IP-04: controlsForProblem names C-15 twice');
    // C-16 is a control of IP-02, the question's other area: the problem stands under the primary one.
    expect(problems('Q-IP-04', { controlsForProblem: ['C-16'] })).toBe('question Q-IP-04: controlsForProblem names C-16, which IP-01, its primary area, does not list');
    expect(problems('Q-IP-04', { controlsForProblem: ['C-15'], controlsNotSuggested: ['C-15'] })).toBe('question Q-IP-04: controlsForProblem names C-15, which controlsNotSuggested leaves out');
    expect(problems('Q-IP-04', { controlsForProblem: ['C-15'], controlsNotSuggested: ['C-13', 'C-14'] })).toBe('question Q-IP-04: controlsNotSuggested and controlsForProblem leave no control of IP-01, its primary area');
  });
  it('refuses it where no answer can name a problem, on the gate and beside noControlCovers', () => {
    expect(problems('Q-IP-05', { controlsForProblem: ['C-15'] })).toBe('question Q-IP-05: controlsForProblem on a question whose answer can name no problem');
    expect(problems('Q-IP-04', { controlsForProblem: ['C-15'], noControlCovers: true })).toContain('question Q-IP-04: controlsForProblem beside noControlCovers, which suggests none');
    expect(problems('Q-PP-GATE-SENSITIVE', { controlsForProblem: ['C-15'] })).toContain('a gate carries no primaryArea');
  });
});
