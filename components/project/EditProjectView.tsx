import type { ReactElement } from 'react';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import ProjectForm, { type ProjectFormValues } from '@/components/project/ProjectForm';
import { PageHeader } from '@/components/ui/PageHeader';
import type { FormPreview } from '@/lib/project/form/preview';
import type { FormOnUse } from '@/lib/question/needsUse';
import { PROJECT_COPY } from '@/lib/project/copy';

/** S-09 in edit mode (FR-PRJ-01): the form for a live project; for an archived one only the banner, and no form (UX-31). */
export function EditProjectView({ data }: { data: { orgSlug: string; projectId: string; archived: boolean; initial: ProjectFormValues; preview?: FormPreview; use?: FormOnUse } }): ReactElement {
  if (data.archived) {
    return (
      <div className="page-content">
        <PageHeader title={PROJECT_COPY.editArchivedHeading} />
        <ArchivedBanner archived />
      </div>
    );
  }
  return <ProjectForm mode="edit" projectId={data.projectId} initial={data.initial} preview={data.preview} use={data.use} />;
}
