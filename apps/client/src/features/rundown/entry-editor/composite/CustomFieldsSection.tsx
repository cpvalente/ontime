import { OntimeEvent, OntimeGroup, OntimeMilestone } from 'ontime-types';

import AppLink from '../../../../common/components/link/app-link/AppLink';
import useCustomFields from '../../../../common/hooks-query/useCustomFields';
import type { EventEditorUpdateFields } from '../EventEditor';
import EditorSection from './EditorSection';
import EntryEditorCustomFields from './EventEditorCustomFields';

interface CustomFieldsSectionProps {
  entries: (OntimeEvent | OntimeGroup | OntimeMilestone)[];
  handleSubmit: (field: EventEditorUpdateFields, value: string) => void;
}

export default function CustomFieldsSection({ entries, handleSubmit }: CustomFieldsSectionProps) {
  const { data: customFields } = useCustomFields();
  const isEditor = window.location.pathname.includes('editor');

  return (
    <EditorSection
      title='Custom fields'
      action={isEditor && <AppLink search='settings=rundown__custom'>Manage</AppLink>}
    >
      <EntryEditorCustomFields customFields={customFields} handleSubmit={handleSubmit} entries={entries} />
    </EditorSection>
  );
}
