import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '@/lib/content/loader';

// The real bundle, not the fixture that the setup file swaps in.
vi.unmock('@/lib/content/root');

/**
 * What an answer given under 5.3.0, the version people used before, is marked for once 5.4.0 runs. A mark that is lost leaves an old
 * answer standing for a question that now asks something else, and no page shows that it is missing.
 */
describe('the answers of 5.3.0 under 5.4.0', () => {
  const questions = [...loadContent('5.4.0').questions.values()];

  it('are marked as given for another practice on these three questions', () => {
    const marked = questions.filter((q) => q.practiceSameAs !== undefined && !q.practiceSameAs.includes('5.3.0')).map((q) => q.id);
    expect(marked.sort()).toEqual(['Q-IP-04', 'Q-IP-06', 'Q-IP-19']);
  });

  it('are marked as asked otherwise on these questions, for these answers', () => {
    const marked = questions.flatMap((q) => (q.askedOtherwise ?? []).filter((m) => m.in.includes('5.3.0')).map((m) => `${q.id} ${m.answers?.join(', ') ?? 'every answer'}: ${m.changed.join(', ')}`));
    expect(marked.sort()).toEqual([
      'Q-IP-02 every answer: text',
      'Q-IP-04 every answer: text',
      'Q-IP-13 done: answerLabels.done',
      'Q-IP-13 every answer: text',
      'Q-IP-13 not_applicable: answerLabels.not_applicable',
      'Q-IP-15 every answer: text',
      'Q-IP-22 not_applicable: answerPrompts.not_applicable',
      'Q-PO-14 done: answerLabels.done',
      'Q-PO-17 not_yet: answerPrompts.not_applicable',
      'Q-PP-03 every answer: text',
      'Q-PP-04 every answer: text',
      'Q-PP-07 every answer: text',
      'Q-PP-12 not_applicable: answerPrompts.not_applicable',
      'Q-PP-13 done: answerLabels.done',
      'Q-PP-14 done: answerLabels.done',
    ]);
  });
});
