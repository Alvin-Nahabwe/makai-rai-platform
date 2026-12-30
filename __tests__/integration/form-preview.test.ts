import { beforeEach, describe, expect, it } from 'vitest';
import { formPreview, type FormPreview } from '@/lib/data/formPreview';
import { runningContent } from '@/lib/content/loader';
import { resetDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, decide, itemsOf, stageIs } from '../helpers/itemSave';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** What saving the project form with another stage, or another answer about data collection, does to the list of open questions (FR-PRJ-01, FR-FND-01). */
let fx: OrgFixture;
let p: { id: string };
beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = await addProject(fx); });
const preview = async (): Promise<FormPreview | null> => formPreview(ctxFor(fx, 'owner'), p.id);
const own = { bearer: 'project' as const, inCharge: null, onBehalfOf: null, decidedOn: null };

describe('the preview of the project form', () => {
  it('counts what opens, what waits again and the decisions that end, for each choice', async () => {
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-IP-21', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-PO-01', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'concern' });
    await decide(fx, p.id, 'Q-PP-11', 'accepted', own);
    const at = (await preview())!;
    const q = runningContent().questions.get('Q-PP-11')!.text;
    expect(at['development|']).toBeUndefined();
    expect(at['testing|']).toEqual({ opens: 1, waits: 0, ends: [], back: 0 });
    expect(at['deployed|']).toEqual({ opens: 2, waits: 0, ends: [q], back: 0 });
    expect(at['|']).toEqual({ opens: 2, waits: 0, ends: [q], back: 0 });
    expect(at['concept|']).toEqual({ opens: 0, waits: 1, ends: [], back: 0 });
    expect(at['concept|true']).toBeUndefined();
  });

  it('says that a decision counts again when a stage is given', async () => {
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'concern' });
    await decide(fx, p.id, 'Q-PP-11', 'accepted', own);
    await stageIs(fx, p.id, null);
    expect((await preview())!['testing|']).toEqual({ opens: 0, waits: 0, ends: [], back: 1 });
    expect((await preview())!['deployed|']).toBeUndefined();
  });

  it('keeps in mind that the system was in use once: a decision that ended then does not count again', async () => {
    await stageIs(fx, p.id, 'development');
    await answer(fx, p.id, 'Q-PP-11', { status: 'done', result: 'concern' });
    await decide(fx, p.id, 'Q-PP-11', 'accepted', own);
    await stageIs(fx, p.id, 'deployed');
    expect((await preview())!['testing|']).toBeUndefined();
  });

  it('agrees with the list after the save', async () => {
    await stageIs(fx, p.id, 'concept');
    await answer(fx, p.id, 'Q-PP-09', { status: 'not_yet' });
    await answer(fx, p.id, 'Q-IP-04', { status: 'not_yet' });
    expect((await preview())!['testing|true']).toMatchObject({ opens: 2 });
    await stageIs(fx, p.id, 'testing');
    expect((await itemsOf(fx, p.id)).map((i) => [i.questionId, i.state.state]).sort()).toEqual([['Q-IP-04', 'open'], ['Q-PP-09', 'open']]);
  });

  it('is none before findings have types, and none where nothing would change', async () => {
    expect(await preview()).toEqual({});
    await publishFixtureContent('0.0.3-fixture');
    expect(await preview()).toBeNull();
  });
});
