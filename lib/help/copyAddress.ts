/**
 * The "Copy address" press (D-014): writes the help address to the clipboard and says whether it worked. The clipboard is
 * passed in so the caller hands over `navigator.clipboard`, which is missing on a page that is not a secure context and
 * refuses a write when permission is denied; either answer is `'failed'`, never a throw.
 */
export async function copyAddress(text: string, clipboard: Pick<Clipboard, 'writeText'> | undefined): Promise<'copied' | 'failed'> {
  if (clipboard === undefined) return 'failed';
  try {
    await clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
