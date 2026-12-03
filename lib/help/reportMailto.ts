/**
 * The "Report a problem" link: a `mailto:` to the help address with a fixed subject and a body that opens with the
 * page's origin and path, then two blank lines for the person to write under. The query string and the fragment are cut
 * first, since they can carry a token or a record's name. The address goes in as it is: `readHelpEmail` already limits it
 * to characters that need no encoding.
 */
export function reportMailto(a: { email: string; subject: string; pageUrl: string }): string {
  const cut = a.pageUrl.search(/[?#]/);
  const url = cut === -1 ? a.pageUrl : a.pageUrl.slice(0, cut);
  return `mailto:${a.email}?subject=${encodeURIComponent(a.subject)}&body=${encodeURIComponent(url + '\r\n\r\n')}`;
}
