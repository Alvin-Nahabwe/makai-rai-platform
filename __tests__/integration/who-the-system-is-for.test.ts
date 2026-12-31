import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Identity } from '@/lib/auth/identity';
import { buildLoadedContent } from '@/lib/content/loader';
import { PROJECT_FORM_COPY } from '@/lib/project/form/copy';
import { draftSnapshot, readDraftRecord } from '@/lib/data/documents';
import { withOrg } from '@/lib/data/tenant';
import { PERSONAL_DATA_DIFFERS_DRAFT } from '@/lib/documents/copy';
import { resolveFields } from '@/lib/documents/resolve';
import type { FieldMap } from '@/types/documents';
import { loadQuestionPanel } from '@/lib/question/panel';
import { WHO_FOR_COPY } from '@/lib/question/scope/copy';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { gate } from '../helpers/itemSave';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/** FR-PRJ-01, FR-DEC-01: whom the system is for, as the project form names them, stands beside the groups that a team compared. The team compares the two. */
let fx: OrgFixture;
let p: string;
const WHO = 'Adults in Uganda who speak Luganda or "Runyankole"';
const form = (targetPopulation: string | null) => testDb.projectMetadata.upsert({ where: { orgId_projectId: { orgId: fx.org.id, projectId: p } }, create: { orgId: fx.org.id, projectId: p, targetPopulation }, update: { targetPopulation } });
const parts = async (questionId: string, stage: 'pre-processing' | 'in-processing' = 'pre-processing') => {
  const d = await loadQuestionPanel(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId } as Identity, { projectId: p, stage, questionId });
  return new Map((d.runningQuestion.answerParts ?? []).map((x) => [x.id, x]));
};

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe('the line under the hint of the group rows', () => {
  it('gives the form\'s own text, and only on the box that the content names', async () => {
    const before = await parts('Q-PP-18');
    await form(` ${WHO} `);
    const now = await parts('Q-PP-18');
    expect(now.get('groups')!.hint).toBe(`${before.get('groups')!.hint} ${WHO_FOR_COPY.line(WHO)}`);
    expect(now.get('missing')).toEqual(before.get('missing'));
    expect([...(await parts('Q-PP-16')).values()].some((x) => x.hint?.includes(WHO))).toBe(false);
  });
  it.each([[null], [''], ['  ']])('says nothing for a form that names nobody (%j)', async (empty) => {
    const before = await parts('Q-PP-18');
    await form(empty);
    expect(await parts('Q-PP-18')).toEqual(before);
  });
  it('the content\'s key does not reach the page', async () => {
    await form(WHO);
    expect((await parts('Q-PP-18')).get('groups')).not.toHaveProperty('besideForm');
  });
});

describe('content 5.4.0', () => {
  const file = (f: string) => readFileSync(`data/content/5.4.0/${f}`);
  it('names the two boxes, and prints the text on the model card', () => {
    const c = buildLoadedContent('5.4.0', file);
    const named = [...c.questions.values()].flatMap((q) => (q.answerParts ?? []).filter((x) => x.besideForm !== undefined).map((x) => [q.id, x.id, x.besideForm]));
    expect(named).toEqual([['Q-PP-09', 'groups', 'targetPopulation'], ['Q-IP-04', 'groups', 'targetPopulation']]);
    const card = JSON.parse(file('fieldmaps/model_card.json').toString()) as { fields: Array<{ fieldId: string; sources: unknown[] }> };
    expect(card.fields.filter((f) => f.sources.some((s) => (s as { field?: string }).field === 'targetPopulation')).map((f) => f.fieldId)).toEqual(['MC-10']);
  });
  it('names each of the project\'s own texts in the field, and says once where they come from', async () => {
    const map = JSON.parse(file('fieldmaps/model_card.json').toString()) as FieldMap;
    const entry = map.fields.find((f) => f.fieldId === 'MC-10')!;
    // Beside texts that have a name, the gap says which question it is about.
    const OPEN = 'Q-PP-03: not recorded yet';
    const lines = async () => {
      const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, { userId: fx.members.owner.userId, role: 'owner' }), { isolationLevel: 'RepeatableRead' });
      return (resolveFields({ ...map, fields: [entry] }, draftSnapshot(record, 'model_card', 'in-processing'), {}).fields[0].text ?? '').split('\n');
    };
    await form(WHO);
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { deploymentSector: 'healthcare' } });
    expect(await lines()).toEqual([OPEN, `Who the system is for: ${WHO}`, 'Sector: healthcare', expect.stringContaining('From the project details as they were')]);
    await form(null);
    expect(await lines()).toEqual([OPEN, 'Sector: healthcare', expect.stringContaining('From the project details as they were')]);
    await form(WHO);
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { deploymentSector: null } });
    expect((await lines()).slice(0, 3)).toEqual([OPEN, `Who the system is for: ${WHO}`, expect.stringContaining('From the project details as they were')]);
  });
  it('counts the field as not recorded while its question has no answer, and says beside a named answer that the two personal data answers differ', async () => {
    await form(WHO);
    const record = async () => draftSnapshot(await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, { userId: fx.members.owner.userId, role: 'owner' }), { isolationLevel: 'RepeatableRead' }), 'model_card', 'in-processing');
    const map = JSON.parse(file('fieldmaps/model_card.json').toString()) as FieldMap;
    const entry = map.fields.find((f) => f.fieldId === 'MC-10')!;
    expect(resolveFields({ ...map, fields: [entry] }, await record(), {}).notRecordedFields).toEqual(['MC-10']);
    // Beside a project text without a name, as in the maps before 5.4.0, a gap keeps the words that it had.
    const unnamed = { ...entry, sources: entry.sources.map((s) => (s.kind === 'project' ? { kind: s.kind, field: s.field } : s)) };
    const gaps = async (e: typeof entry) => resolveFields({ ...map, fields: [e as typeof entry] }, await record(), {}).fields[0].text!.split('\n');
    expect((await gaps(entry))[0]).toBe('Q-PP-03: not recorded yet');
    expect((await gaps(unnamed as typeof entry)).some((l) => l.startsWith('Q-'))).toBe(false);
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: true } });
    await gate(fx, p, 'no');
    const named = { ...entry, sources: [{ kind: 'project' as const, field: 'processesPersonalData', label: 'Personal data' }] };
    const text = resolveFields({ ...map, fields: [named] }, await record(), {}).fields[0].text!.split('\n');
    expect(text).toEqual(['Personal data: Yes', PERSONAL_DATA_DIFFERS_DRAFT, expect.stringContaining('From the project details as they were')]);
  });
  it('the form says that the card prints it', () => {
    expect(PROJECT_FORM_COPY.labels.targetPopulation).toBe('Who the system is for');
    expect(PROJECT_FORM_COPY.help.targetPopulation).toContain('The model card can print this');
  });
});
