/** Whether a person is still at `from`, or nowhere: a form that comes later may take the focus then, and not from somebody who has gone on to another box. */
export function stayedAt(from: Element | null): boolean {
  const now = document.activeElement;
  return now === null || now === document.body || now === from;
}
