import { runningContent } from '@/lib/content/loader';
import { areaFindingTitle, itemFindingTitle, unknownFindingSource } from '@/lib/findings/labels';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { PROJECT_COPY } from '@/lib/project/copy';
import type { FindingView } from '@/types/api';

/**
 * What a finding is called outside its own pages: the title that the team wrote (a title that is gone was erased, and says so), its area's
 * name, or the running words of the question it came from; the question's code where the running content no longer holds it.
 */
export function findingName(f: Pick<FindingView, 'id' | 'source' | 'title' | 'questionId' | 'area' | 'items'>): string {
  switch (f.source) {
    case 'team': return f.title ?? PROJECT_COPY.followUp.erased;
    case 'area': return areaFindingTitle(f);
    case 'item': return itemFindingTitle(f);
    case 'shortfall':
      if (f.questionId === null) throw new FindingIntegrityError(`findingName: shortfall finding ${f.id} names no question`);
      return runningContent().questions.get(f.questionId)?.text ?? f.questionId;
    default: return unknownFindingSource(f.source, 'findingName');
  }
}
