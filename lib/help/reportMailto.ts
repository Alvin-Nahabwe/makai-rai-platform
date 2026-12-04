/**
 * The "Report a problem" link: a `mailto:` to the help address with a fixed subject and a body that opens with the
 * page's origin and path, then two blank lines for the person to write under. The query string and the fragment are cut
 * first, since they can carry a token or a record's name. The address goes in with `%` written as `%25`: `readHelpEmail` lets
 * a `%` through in the local part, and in a `mailto:` address `%` starts an escape (RFC 6068), so a bare one would be read as
 * another character. The other characters it allows need no encoding there.
 */
export function reportMailto(a: { email: string; subject: string; pageUrl: string }): string {
  const cut = a.pageUrl.search(/[?#]/);
  const url = cut === -1 ? a.pageUrl : a.pageUrl.slice(0, cut);
  return `mailto:${a.email.replaceAll('%', '%25')}?subject=${encodeURIComponent(a.subject)}&body=${encodeURIComponent(url + '\r\n\r\n')}`;
}
