import { listedContents, loadContent } from '@/lib/content/loader';
import type { ItemType } from '@/lib/findings/itemState';
import { questionOfAnswer } from '@/lib/question/changedSince';
import type { LoadedContent } from '@/types/content';

/** The question itself, as the running version asks it, for an item that is over: what was the matter with it does not hold any more. */
export function itemQuestion(content: LoadedContent, i: { questionId: string; semver: string }): string | undefined {
  const [now, then] = [content.questions.get(i.questionId), loadContent(i.semver).questions.get(i.questionId)];
  return (questionOfAnswer(now, then, i.semver, null) ?? now ?? then)?.text;
}

/**
 * What is the matter with an item, in the words that `content` has for its question; in those of the answer that raised it where the question
 * asks something else since, or is no longer there. Content that raises items has a sentence for every type (`checkTypedFindings`). An item can
 * also be raised from an answer that is older than findings with types: where `content` has no sentence of its type any more, it reads as in the
 * newest version that has one. Undefined where none has. `semver`: of the answer that raised it.
 */
export function itemSentence(content: LoadedContent, i: { type: ItemType; questionId: string; semver: string }): string | undefined {
  const [now, then] = [content.questions.get(i.questionId), loadContent(i.semver).questions.get(i.questionId)];
  return [questionOfAnswer(now, then, i.semver, null), now, then].map((q) => q?.findingSentences?.[i.type]).find((x) => x !== undefined)
    ?? listedContents().map((c) => c.questions.get(i.questionId)?.findingSentences?.[i.type]).find((x) => x !== undefined);
}
