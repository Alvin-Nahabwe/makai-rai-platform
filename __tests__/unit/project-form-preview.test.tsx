// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FormPreview } from '@/lib/project/form/preview';

/** What the project form says before the save about the list of open questions (FR-PRJ-01, FR-FND-01). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({ slug: 'o' }) }));
const { default: ProjectForm } = await import('@/components/project/ProjectForm');
afterEach(cleanup);

const effect = { opens: 0, waits: 0, ends: [], back: 0 };
const preview: FormPreview = {
  'testing|': { ...effect, opens: 1 }, 'deployed|': { ...effect, opens: 2, ends: ['Has the team checked for bias?'] },
  '|': { ...effect, ends: ['Has the team checked for bias?'] }, 'concept|': { ...effect, waits: 3 }, 'concept|true': { ...effect, back: 1 },
};
const show = (p?: FormPreview) => render(<ProjectForm mode="edit" projectId="p1" initial={{ name: 'P', description: '', developmentStage: 'development' }} preview={p} />);
const choose = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });
const said = () => screen.getByTestId('form-preview').textContent;

describe('the project form', () => {
  it('says nothing until another choice changes the list, and then what it does', () => {
    show(preview);
    expect(said()).toBe('');
    choose('developmentStage', 'testing');
    expect(said()).toBe('If you save this: 1 question that waits now will be listed as open.');
    choose('developmentStage', 'concept');
    expect(said()).toBe('If you save this: 3 questions that are open now will wait again.');
    choose('dataCollectionStarted', 'true');
    expect(said()).toBe('If you save this: 1 decision will count again, and its question leaves the open ones.');
    choose('dataCollectionStarted', '');
    choose('developmentStage', 'development');
    expect(said()).toBe('');
  });

  it('names the questions whose decision ends, and says why', () => {
    show(preview);
    choose('developmentStage', 'deployed');
    expect(said()).toContain('2 questions that wait now will be listed as open.');
    expect(said()).toContain('1 decision will end, because the system is then in use. This question will be listed as open:');
    expect(screen.getByTestId('form-preview').querySelectorAll('li')).toHaveLength(1);
    choose('developmentStage', '');
    expect(said()).toContain('1 decision will not count while the form gives no development stage. This question will be listed as open:');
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
