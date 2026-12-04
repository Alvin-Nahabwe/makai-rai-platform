import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const pathnameMock = vi.hoisted(() => vi.fn());
const addressMock = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ usePathname: () => pathnameMock() }));
vi.mock('next-auth/react', () => ({ signOut: vi.fn() }));
// AppShell reads the help address on the server; the real file is not what these cases are about.
vi.mock('@/lib/help/contact', () => ({ safeHelpEmail: () => addressMock() }));

import AppShell from '@/components/layout/AppShell';
import Rail from '@/components/layout/Rail';
import TopBar from '@/components/layout/TopBar';
import { ReportProblemDialog } from '@/components/layout/ReportProblemDialog';
import { Icon } from '@/components/ui/Icon';
import { SHELL_COPY } from '@/lib/shell/copy';
import type { ShellData } from '@/lib/shell/types';

/**
 * D-014: "Report a problem" in the signed-in shell. The trigger is in the rail's foot, shown only when there is an
 * address to write to; the dialog is the top bar's, outside the Menu panel (a popover) so opening it cannot close it.
 */

const R = SHELL_COPY.report;
const assessor: ShellData = {
  userId: 'u1', userName: 'A', platformLabel: null, roleLabels: { acme: 'Assessor' },
  orgs: [{ slug: 'acme', name: 'Acme Lab' }], homeSlug: null,
};
const admin: ShellData = { userId: 'a1', userName: 'A', platformLabel: 'MAK-AI administrator', roleLabels: {}, orgs: [], homeSlug: null };
const withoutPreloads = (html: string) => html.replace(/^(<link rel="preload"[^>]*>)+/, '');
const triggers = (html: string) => [...html.matchAll(/<button [^>]*class="shell-rail__report"/g)];

beforeEach(() => {
  pathnameMock.mockReset();
  pathnameMock.mockReturnValue('/orgs/acme/projects');
  addressMock.mockReset();
});

describe('the trigger and the dialog in the shell', () => {
  it('TopBar with an address shows the trigger', () => {
    const html = renderToStaticMarkup(<TopBar shell={assessor} reportEmail="help@makrai.org" />);
    expect(html).toContain(R.trigger);
    expect(triggers(html)).toHaveLength(1);
  });

  it('TopBar with a null address shows no trigger and no dialog', () => {
    const html = renderToStaticMarkup(<TopBar shell={assessor} reportEmail={null} />);
    expect(html).not.toContain(R.trigger);
    expect(html).not.toContain('<dialog');
  });

  it('TopBar with no address given is the same as null', () => {
    const html = renderToStaticMarkup(<TopBar shell={assessor} />);
    expect(html).not.toContain(R.trigger);
    expect(html).not.toContain('<dialog');
  });

  it('the dialog is mounted only while open, so a page holds no second <dialog> until it is asked for', () => {
    const html = renderToStaticMarkup(<TopBar shell={assessor} reportEmail="help@makrai.org" />);
    expect(html).not.toContain('<dialog');
    expect(html).not.toContain('help@makrai.org');
  });

  it('the dialog is the top bar\'s and is not a descendant of the Menu panel (showModal closes an open popover)', () => {
    const html = withoutPreloads(renderToStaticMarkup(<TopBar shell={assessor} reportEmail="help@makrai.org" initialReportOpen />));
    const dialog = html.indexOf('<dialog');
    expect(dialog).toBeGreaterThan(-1);
    const panel = html.indexOf('id="shell-menu"');
    expect(panel).toBeGreaterThan(-1);
    // Walk the markup from the panel's opening tag to its matching </div>: the dialog must come after that point.
    let depth = 0;
    let end = -1;
    for (const m of html.slice(html.lastIndexOf('<div', panel)).matchAll(/<div\b|<\/div>/g)) {
      depth += m[0] === '</div>' ? -1 : 1;
      if (depth === 0) { end = html.lastIndexOf('<div', panel) + m.index + m[0].length; break; }
    }
    expect(end).toBeGreaterThan(panel);
    expect(html.slice(panel, end)).toContain('shell-rail__report');
    expect(html.slice(panel, end)).not.toContain('<dialog');
    expect(dialog).toBeGreaterThanOrEqual(end);
  });

  it('the trigger sits in the rail foot\'s action row between Sign out and the theme switch', () => {
    const html = withoutPreloads(renderToStaticMarkup(<Rail shell={assessor} reportEmail="help@makrai.org" />));
    const actions = html.indexOf('class="shell-rail__actions"');
    const signOut = html.indexOf('class="shell-rail__signout"');
    const trigger = html.indexOf('class="shell-rail__report"');
    const theme = html.indexOf('class="shell-theme"');
    expect(actions).toBeGreaterThan(-1);
    expect(signOut).toBeGreaterThan(actions);
    expect(trigger).toBeGreaterThan(signOut);
    expect(theme).toBeGreaterThan(trigger);
  });

  it('the trigger is an icon button: the mail icon, the words as a visually hidden label (its name) and a tooltip of the same words', () => {
    const html = withoutPreloads(renderToStaticMarkup(<Rail shell={assessor} reportEmail="help@makrai.org" />));
    const button = /<button [^>]*class="shell-rail__report"[^>]*>.*?<\/button>/.exec(html)?.[0];
    expect(button).toBeDefined();
    expect(button).toContain('aria-haspopup="dialog"');
    expect(button).toContain(renderToStaticMarkup(<Icon name="mail" />));
    expect(button).toContain(`<span class="shell-rail__report-label">${R.trigger}</span>`);
    // No ARIA on the hint beyond hiding it: the name is said once, and there is no description or live region.
    expect(button).not.toMatch(/aria-describedby|aria-live|role="(status|alert|tooltip)"/);
    // The tooltip repeats the words for sight only: it is hidden from assistive technology, so the name is said once.
    expect(button).toContain(`<span class="shell-rail__report-tip" aria-hidden="true">${R.trigger}</span>`);
    expect(button!.split(R.trigger)).toHaveLength(3);
  });

  it('the Rail alone has no trigger without an address', () => {
    expect(triggers(renderToStaticMarkup(<Rail shell={assessor} />))).toHaveLength(0);
    expect(triggers(renderToStaticMarkup(<Rail shell={assessor} reportEmail={null} />))).toHaveLength(0);
  });
});

describe('AppShell decides whether the shell offers it', () => {
  const page = (shell: ShellData) => withoutPreloads(renderToStaticMarkup(<AppShell shell={shell}><p>page</p></AppShell>));

  it('the platform administrator gets no trigger, and the address is not even read', () => {
    addressMock.mockReturnValue('help@makrai.org');
    const html = page(admin);
    expect(triggers(html)).toHaveLength(0);
    expect(html).not.toContain(R.trigger);
    expect(addressMock).not.toHaveBeenCalled();
  });

  it('a person in an organisation with a readable address gets exactly one trigger', () => {
    addressMock.mockReturnValue('help@makrai.org');
    const html = page(assessor);
    expect(triggers(html)).toHaveLength(1);
    expect(html).not.toContain('<dialog');
  });

  it('with no address (unset, or the file unreadable) there is no trigger and the page still renders', () => {
    addressMock.mockReturnValue(null);
    const html = page(assessor);
    expect(triggers(html)).toHaveLength(0);
    expect(html).not.toContain(R.trigger);
    expect(html).toContain('<p>page</p>');
  });
});

describe('ReportProblemDialog', () => {
  const dialog = () => withoutPreloads(renderToStaticMarkup(<ReportProblemDialog open email="help@makrai.org" onClose={() => undefined} />));

  it('shows the address as text, with Cancel, Copy address and Open email in that order', () => {
    const html = dialog();
    expect(html).toContain('help@makrai.org');
    const at = [R.cancel, R.copy, R.open].map((label) => html.indexOf(`>${label}<`));
    for (const p of at) expect(p).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html).toContain(R.title);
    expect(html).toContain(R.lead);
  });

  it('the title is "Report a problem", the same words as the trigger (owner ruling, 3 Dec 2026)', () => {
    expect(R.title).toBe('Report a problem');
    expect(R.title).toBe(R.trigger);
  });

  it('Open email is a link to the help address with the fixed subject and the page in the body', () => {
    const html = dialog();
    const href = /<a [^>]*href="(mailto:[^"]*)"/.exec(html)?.[1].replaceAll('&amp;', '&');
    expect(href).toBeDefined();
    expect(href!.startsWith('mailto:help@makrai.org?subject=Problem%20report&body=')).toBe(true);
    expect(R.subject).toBe('Problem report');
    // No window on the server: the body holds the path alone; the browser adds the origin once it knows it.
    expect(decodeURIComponent(href!.split('&body=')[1])).toBe('/orgs/acme/projects\r\n\r\n');
  });

  it('nothing focusable comes before Cancel, so the safe action takes focus', () => {
    const html = dialog();
    const firstControl = html.search(/<(a|button|input|textarea|select)\b|tabindex/i);
    expect(html.slice(firstControl)).toMatch(new RegExp(`^<button[^>]*>${R.cancel}<`));
  });

  it('the copy result goes to a polite status region that is in the page from the start', () => {
    expect(dialog()).toMatch(/role="status"/);
    expect(dialog()).not.toContain(R.copied);
    expect(dialog()).not.toContain(R.copyFailed);
  });
});
