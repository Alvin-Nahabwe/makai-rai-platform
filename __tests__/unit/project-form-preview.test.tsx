// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FormPreview } from '@/lib/project/form/preview';

/** What the project form says before the save about the list of open questions (FR-PRJ-01, FR-FND-01). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({ slug: 'o' }) }));
const { default: ProjectForm, initialState, submissionOf } = await import('@/components/project/ProjectForm');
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

  describe('asks whether anybody uses the system', () => {
    const CHOICES = ['Not chosen', 'Yes', 'No, nobody has and nobody will', 'Not decided yet'];
    const ask = (initial: Record<string, string>, everInUse = false) => render(<ProjectForm mode="edit" projectId="p1" initial={{ name: 'P', description: '', ...initial }} preview={{}} use={{ everInUse }} />);
    const [MARKED, AGAIN, STAYS, NO_EFFECT, FROM_THEN] = ['Questions that need a user and have nothing recorded on them will be marked "Does not apply".', 'Questions that need a user will be asked again.',
      'This stays so, also if you change the development status back.', 'The answer "No, nobody has and nobody will" has no effect: the development status shows, or showed before, that the system was used. So the questions that need a user are asked.',
      'From then on, questions that need a user are always asked, also if you change the development status back.'];

    it('only where the questions in use depend on it', () => {
      show(preview);
      expect(document.getElementById('useOfSystem')).toBeNull();
      choose('developmentStage', 'deployed');
      expect(said()).not.toContain('that need a user');
      cleanup(); ask({});
      expect([...document.querySelectorAll<HTMLOptionElement>('#useOfSystem option')].map((o) => o.textContent)).toEqual(CHOICES);
      const described = document.getElementById('useOfSystem')!.getAttribute('aria-describedby')!.split(' ');
      expect(described).toEqual(['useOfSystem-hint', screen.getByTestId('form-preview').id]);
      expect(document.getElementById('useOfSystem-hint')!.textContent).toBe('A trial counts as use, also a trial by your own team. So does a system that acts by itself, and giving the model or the software to others. If nobody has and nobody will, questions that need a user and have nothing recorded on them are marked "Does not apply".');
    });

    it('and says before the save what the answer does, as far as the development status allows', () => {
      ask({ developmentStage: 'testing' });
      choose('useOfSystem', 'nobody');
      expect(said()).toBe(`If you save this: ${MARKED}`);
      choose('developmentStage', 'deployed');
      expect(said()).toBe(`This changes nothing on your list of findings.${NO_EFFECT} ${STAYS}`);
      choose('developmentStage', 'testing'); choose('useOfSystem', 'undecided');
      expect(said()).toBe('This changes nothing on your list of findings.');
      // It did not count before, so nothing comes back.
      cleanup(); ask({ developmentStage: 'testing', useOfSystem: 'nobody' }, true);
      choose('useOfSystem', 'yes');
      expect(said()).toBe('This changes nothing on your list of findings.');
      cleanup(); ask({ developmentStage: 'testing', useOfSystem: 'nobody' });
      expect(said()).toBe('');
      choose('useOfSystem', 'yes');
      expect(said()).toBe(`If you save this: ${AGAIN}`);
      choose('useOfSystem', 'nobody'); choose('developmentStage', 'deployed');
      expect(said()).toBe(`If you save this: ${AGAIN} ${STAYS}`);
      cleanup(); ask({ developmentStage: 'testing' }, true);
      choose('useOfSystem', 'nobody');
      expect(said()).toBe(`This changes nothing on your list of findings.${NO_EFFECT}`);
    });

    it('says that a saved "nobody" has no effect as long as that is so, and not on any other answer', () => {
      ask({ developmentStage: 'testing', useOfSystem: 'nobody' }, true);
      expect(said()).toBe(NO_EFFECT);
      choose('dataCollectionStarted', 'true');
      expect(said()).toBe(`This changes nothing on your list of findings.${NO_EFFECT}`);
      cleanup(); ask({ developmentStage: 'testing', useOfSystem: 'undecided' }, true);
      expect(said()).toBe('');
    });

    it.each([[''], ['undecided']])('says of the first "Deployed" that it is for good, with the answer "%s"', (use) => {
      ask({ developmentStage: 'testing', useOfSystem: use });
      choose('developmentStage', 'deployed');
      expect(said()).toBe(`If you save this: ${FROM_THEN}`);
      // Also where the same save takes back a "nobody" that counted.
      cleanup(); ask({ developmentStage: 'testing', useOfSystem: 'nobody' });
      choose('useOfSystem', use); choose('developmentStage', 'deployed');
      expect(said()).toBe(`If you save this: ${AGAIN} ${FROM_THEN}`);
      cleanup(); ask({ developmentStage: 'testing', useOfSystem: use }, true);
      choose('developmentStage', 'deployed');
      expect(said()).toBe('This changes nothing on your list of findings.');
      cleanup(); ask({ developmentStage: 'testing', useOfSystem: 'yes' });
      choose('developmentStage', 'deployed');
      expect(said()).toBe('This changes nothing on your list of findings.');
    });

    describe('and lists the questions that were answered "Not yet"', () => {
      const TWO = [{ id: 'Q-PO-06', stage: 'post-processing' as const, text: 'Have you trained the users?' }, { id: 'Q-PO-16', stage: 'post-processing' as const, text: 'Have you introduced it in stages?' }];
      const withThem = (initial: Record<string, string>, notYet = TWO, everInUse = false) => render(<ProjectForm mode="edit" projectId="p1" initial={{ name: 'P', description: '', ...initial }} preview={{}} use={{ everInUse, notYet }} />);
      const list = () => document.getElementById('useOfSystem-not-yet');

      it('in a number before the save, without a link that would lose what was typed', () => {
        withThem({ developmentStage: 'testing' });
        expect(said()).toBe('');
        choose('useOfSystem', 'nobody');
        expect(said()).toBe(`If you save this: ${MARKED} 2 questions answered "Not yet" will still be asked. After you save, open this form again to see them.`);
        expect(list()).toBeNull();
        cleanup(); withThem({ developmentStage: 'testing' }, TWO.slice(0, 1));
        choose('useOfSystem', 'nobody');
        expect(said()).toBe(`If you save this: ${MARKED} 1 question answered "Not yet" will still be asked. After you save, open this form again to see it.`);
      });

      it('by name and with a link after it, as long as the statement counts', () => {
        withThem({ developmentStage: 'testing', useOfSystem: 'nobody' });
        expect(said()).toBe('');
        expect(list()!.querySelector('ul')!.getAttribute('aria-labelledby')).toBe(list()!.querySelector('p')!.id);
        expect(list()!.querySelector('p')!.textContent).toBe('These 2 questions are still asked, because the answer to each is "Not yet". For each that does not apply to your project, open it, choose the last answer, which counts as "Not applicable", and give the reason. Where the page does not offer that answer, ask an Owner or Admin.');
        expect([...list()!.querySelectorAll('li a')].map((a) => [a.getAttribute('href'), a.textContent])).toEqual(TWO.map((q) => [`/orgs/o/projects/p1/stages/post-processing/questions/${q.id}`, q.text]));
        expect(list()!.closest('[role="status"]')).toBeNull();
        for (const [id, value] of [['useOfSystem', 'yes'], ['developmentStage', 'deployed']] as const) {
          const was = (document.getElementById(id) as HTMLSelectElement).value;
          choose(id, value); expect(list(), id).toBeNull();
          choose(id, was); expect(list(), id).not.toBeNull();
        }
        cleanup(); withThem({ developmentStage: 'testing', useOfSystem: 'nobody' }, TWO.slice(0, 1));
        expect(list()!.querySelector('p')!.textContent).toBe('This question is still asked, because the answer to it is "Not yet". If it does not apply to your project, open it, choose the last answer, which counts as "Not applicable", and give the reason. Where the page does not offer that answer, ask an Owner or Admin.');
      });

      it('not where the statement has no effect', () => {
        withThem({ developmentStage: 'testing', useOfSystem: 'nobody' }, TWO, true);
        expect([list(), said()]).toEqual([null, NO_EFFECT]);
        cleanup(); ask({ developmentStage: 'testing', useOfSystem: 'nobody' });
        expect(list()).toBeNull();
      });
    });

    it('in a new project too, and sends the answer only where it is asked', () => {
      render(<ProjectForm mode="create" use={{ everInUse: false }} />);
      choose('useOfSystem', 'nobody');
      expect(said()).toBe(`If you save this: ${MARKED}`);
      choose('useOfSystem', ''); choose('developmentStage', 'testing');
      expect(said()).toBe('');
      const form = initialState({ mode: 'edit', projectId: 'p1', initial: { name: 'P', description: '', useOfSystem: 'nobody' }, use: { everInUse: false } });
      expect(submissionOf(form, true)).toMatchObject({ body: { useOfSystem: 'nobody' } });
      expect(submissionOf({ ...form, useOfSystem: '' }, true)).toMatchObject({ body: { useOfSystem: null } });
      const { body } = submissionOf(initialState({ mode: 'edit', projectId: 'p1', initial: { name: 'P', description: '' } }), true) as { body: object };
      expect(body).not.toHaveProperty('useOfSystem');
    });
  });
});
