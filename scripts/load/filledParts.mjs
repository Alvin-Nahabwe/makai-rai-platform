/**
 * The boxes of a "Yes" or "Partly" for the load scripts, each one filled, so that sizes and times are those of answers
 * that hold them. A question that has boxes refuses a save without the set (FR-DEC-01). Undefined where the answer has none.
 *
 * A "Yes" found nothing; a "Partly" had too little information, which also shows the box on what was missing.
 *
 * @param {Pick<import('../../types/content').LoadedQuestion, 'answerParts'>} question
 * @param {'done' | 'partly' | 'not_yet' | 'not_applicable' | null} status
 * @returns {{ codes: Record<string, string>, texts: Record<string, string> } | undefined}
 */
export function filledParts(question, status) {
  const parts = question.answerParts ?? [];
  if ((status !== 'done' && status !== 'partly') || parts.length === 0) return undefined;
  const meaning = status === 'done' ? 'none' : 'too_little';
  /** @type {Record<string, string>} */
  const codes = {};
  /** @type {Record<string, string>} */
  const texts = {};
  for (const p of parts) {
    if (p.showsAfter !== undefined && p.showsAfter.meaning !== meaning) continue;
    if (p.choices !== undefined) codes[p.id] = (p.choices.find((c) => c.meaning === meaning) ?? p.choices[0]).code;
    else if (p.id === 'groups') texts[p.id] = ['Women\t420\t0.81', 'Men\t380\t0.88', 'People over 60\tfewer than 10\t'].join('\n');
    else texts[p.id] = `Load measurement text for the box "${p.label}": what was checked, and where it is kept.`;
  }
  return { codes, texts };
}

/**
 * The first answer to a question of a new project, as the report burst saves it, with every box of the question filled.
 *
 * @param {{ requestId: string, stage: string, question: Pick<import('../../types/content').LoadedQuestion, 'id' | 'type' | 'options' | 'answerParts'>, contentSemver: string, status: 'done' | 'partly' | 'not_yet' | null, n: number }} a
 */
export function firstDecisionBody({ requestId, stage, question, contentSemver, status, n }) {
  const parts = filledParts(question, status);
  return {
    requestId, stage, questionId: question.id, baseVersionNumber: null, contentSemver, status, scopeAnswer: question.type === 'gate' ? 'yes' : null,
    optionsInPlace: question.type === 'checklist' ? (question.options ?? []).slice(0, 2) : [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null,
    reason: `Load measurement reason ${n} for ${question.id}: what was done, where it is kept, and who can confirm it.`,
    decidedBy: { kind: 'outside_role', role: 'principal_investigator' }, declaredDate: '2026-10-30', evidenceIds: [],
    ...(parts === undefined ? {} : { parts }),
  };
}
