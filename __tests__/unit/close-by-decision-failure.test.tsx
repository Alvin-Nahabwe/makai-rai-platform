import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { KEPT_IN_FORM, writeFailure } from '@/lib/findings/formRules';
import { decode } from '@/__tests__/helpers/markup';

/**
 * Route 11's close button shows a plain 422's field sentence in its alert, never the count line that says typed words are kept
 * (task-8-review Minor 3; coordinator's fix round 1, item 2). The write hook is replaced so the static render holds a failure.
 */
let failure: ReturnType<typeof writeFailure> = null;
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }) }));
vi.mock('@/components/findings/FindingActions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/findings/FindingActions')>()),
  useFindingWrite: () => ({ phase: 'idle', failure, send: async () => null, clearFailure() {} }),
}));
const { CloseByDecisionButton } = await import('@/components/findings/CloseByDecisionButton');

const render = (field: string, message: string) => {
  failure = writeFailure({ kind: 'rejected', status: 422, body: { error: 'x', code: 'validation', fields: [{ field, message }] } }, KEPT_IN_FORM);
  return decode(renderToStaticMarkup(<CloseByDecisionButton orgSlug="o" projectId="p" findingId="f" findingTitle="Data validation" lines={[]} />));
};

describe('the close button\'s alert after a refused close', () => {
  it('shows the field sentence of a still-short line set and of each shape refusal', () => {
    const F = FINDINGS_COPY.fields;
    for (const [field, message] of [['lines', F.closingLines], ['decisionVersionId', F.closeShapeArea], ['lines', F.closeShapeShortfall]] as const) {
      const html = render(field, message);
      expect(html).toMatch(new RegExp(`role="alert"[^>]*>${message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}<`));
      expect(html).not.toContain(KEPT_IN_FORM);
    }
  });
});
