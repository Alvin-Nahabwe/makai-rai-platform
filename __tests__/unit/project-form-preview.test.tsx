// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FormPreview } from '@/lib/project/form/preview';

/** What the project form says before the save about the list of open questions (FR-PRJ-01, FR-FND-01). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({ slug: 'o' }) }));
const { default: ProjectForm } = await import('@/components/project/ProjectForm');
afterEach(cleanup);

const effect = { opens: 0, waits: 0, ends: [], back: 0, returns: 0, leaves: 0 };
const preview: FormPreview = {
  'testing||': { ...effect, opens: 1 }, 'deployed||': { ...effect, opens: 2, ends: ['Has the team checked for bias?'] },
  '||': { ...effect, ends: ['Has the team checked for bias?'] }, 'concept||': { ...effect, waits: 3 }, 'concept|true|': { ...effect, back: 1 },
  'development||true': { ...effect, returns: 2 }, 'testing||true': { ...effect, leaves: 1 },
};
const show = (p?: FormPreview) => render(<ProjectForm mode="edit" projectId="p1" initial={{ name: 'P', description: '', developmentStage: 'development' }} preview={p} />);
const choose = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });
const said = () => screen.getByTestId('form-preview').textContent;

describe('the project form', () => {
  it('says nothing until another choice changes the list, and then what it does', () => {
    show(preview);
    expect(said()).toBe('');
    choose('developmentStage', 'testing');
    expect(said()).toBe('If you save this: 1 question that is not due yet will be listed as open.');
    choose('developmentStage', 'concept');
    expect(said()).toBe('If you save this: 3 questions that are open now will be listed as not due yet.');
    choose('dataCollectionStarted', 'true');
    expect(said()).toBe('If you save this: 1 decision will count again, so what it is about will not be open.');
    choose('dataCollectionStarted', '');
    choose('developmentStage', 'development');
    expect(said()).toBe('');
  });

  it('says that nothing changes, where a person chose something else and the list stays as it is', () => {
    show(preview);
    choose('dataCollectionStarted', 'true');
    expect(said()).toBe('This changes nothing on your list of findings.');
    choose('dataCollectionStarted', '');
    expect(said()).toBe('');
  });

  it('speaks about the answer on personal data too', () => {
    show(preview);
    choose('processesPersonalData', 'true');
    expect(said()).toBe('If you save this: 2 questions about personal data will come back on your list, because the form then says that the system uses personal data.');
    choose('developmentStage', 'testing');
    expect(said()).toBe('If you save this: 1 question about personal data will leave your list, because your team then answers that the system uses none.');
    choose('developmentStage', 'development'); choose('processesPersonalData', 'false');
    expect(said()).toBe('This changes nothing on your list of findings.');
  });

  it('is named by the three questions that it is about', () => {
    show(preview);
    for (const id of ['processesPersonalData', 'developmentStage', 'dataCollectionStarted']) {
      expect(document.getElementById(id)!.getAttribute('aria-describedby')).toBe(screen.getByTestId('form-preview').id);
    }
    cleanup(); show();
    expect(document.getElementById('developmentStage')!.hasAttribute('aria-describedby')).toBe(false);
  });

  it('names the questions whose decision ends, and says why', () => {
    show(preview);
    choose('developmentStage', 'deployed');
    expect(said()).toContain('2 questions that are not due yet will be listed as open.');
    expect(said()).toContain('1 decision will end, because the system is then in use. What it was about counts as open:');
    expect(screen.getByTestId('form-preview').querySelectorAll('li')).toHaveLength(1);
    choose('developmentStage', '');
    expect(said()).toContain('1 decision will not count while the form gives no development status. What it was about counts as open:');
    expect(said()).toContain('Has the team checked for bias?');
  });

  it('stands in a status region that is there from the start, and only where there is a preview', () => {
    show(preview);
    expect(screen.getByTestId('form-preview').getAttribute('role')).toBe('status');
    cleanup();
    show();
    choose('developmentStage', 'deployed');
    expect(screen.queryByTestId('form-preview')).toBeNull();
  });
});
