import type { ReactElement } from 'react';
import { ListLink } from '@/components/ui/ListLink';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { PROJECT_COPY } from '@/lib/project/copy';
import type { FollowUpItem } from '@/types/api';

type Counts = { openFindings: number; openQuestions?: number };

/** After a count of open findings: how many questions they are about. Nothing before findings have types, or for a count of findings that name no question. */
export function AboutQuestions({ counts: { openQuestions: n } }: { counts: Counts }): ReactElement | null {
  return n === undefined || n === 0 ? null : <>{PROJECT_COPY.stage.aboutQuestions(n)}</>;
}

/** Once on a page that counts open findings: from which version on they are counted by what is the matter. */
export function CountingNote({ counts }: { counts: readonly Counts[] }): ReactElement | null {
  return counts.some((c) => c.openQuestions !== undefined && c.openFindings > 0) ? <p className="text-muted">{FINDING_ITEMS_COPY.list.counting}</p> : null;
}

/** Whether the finding of planned work is over. */
export const isOver = (i: FollowUpItem): boolean => i.stands !== undefined;

/** Beside planned work whose finding is over: what became of it, and the newer finding where there is one alone. `base` is the project's address. */
export function OverNote({ item, base }: { item: FollowUpItem; base: string }): ReactElement | null {
  const F = PROJECT_COPY.followUp;
  if (item.stands === undefined) return null;
  if (item.stands === 'nothing_open') return <>{F.nothingOpen}</>;
  return <>{F.moved}{item.movedTo === undefined ? null : <>{' '}<ListLink href={`${base}/findings/${item.movedTo}`}>{F.movedLink}</ListLink></>}</>;
}
