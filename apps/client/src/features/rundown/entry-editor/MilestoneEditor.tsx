import { OntimeMilestone } from 'ontime-types';
import { ReactNode, useCallback } from 'react';

import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import Input from '../../../common/components/input/input/Input';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import ColourSelect from './composite/ColourSelect';
import CustomFieldsSection from './composite/CustomFieldsSection';
import EditorSection from './composite/EditorSection';
import EventTextArea from './composite/EventTextArea';
import EntryEditorTextInput from './composite/EventTextInput';

import style from './EntryEditor.module.scss';

// cue + title + colour + custom field labels
export type MilestoneEditorUpdateTextFields = 'cue' | 'title' | 'colour' | string;

interface MilestoneEditorProps {
  milestone: OntimeMilestone;
  menu?: ReactNode;
}
export default function MilestoneEditor({ milestone, menu }: MilestoneEditorProps) {
  const { updateEntry } = useEntryActionsContext();

  const handleSubmit = useCallback(
    (field: MilestoneEditorUpdateTextFields, value: string) => {
      // Handle custom fields
      if (typeof field === 'string' && field.startsWith('custom-')) {
        const fieldLabel = field.split('custom-')[1];
        updateEntry({ id: milestone.id, custom: { [fieldLabel]: value } });
        return;
      }
      // all other strings are text fields
      return updateEntry({ id: milestone.id, [field]: value });
    },
    [milestone.id, updateEntry],
  );

  return (
    <>
      <EditorSection title='Milestone' action={menu}>
        <EntryEditorTextInput field='title' label='Title' initialValue={milestone.title} submitHandler={handleSubmit} />
        <div className={style.row2}>
          <EntryEditorTextInput
            field='cue'
            label='Cue'
            initialValue={milestone.cue}
            submitHandler={handleSubmit}
            maxLength={10}
          />
          <ColourSelect value={milestone.colour} handleChange={handleSubmit} />
        </div>
        <EventTextArea field='note' label='Note' initialValue={milestone.note} submitHandler={handleSubmit} />
      </EditorSection>

      <CustomFieldsSection entries={[milestone]} handleSubmit={handleSubmit} />

      <EditorSection>
        <div>
          <Editor.Label htmlFor='entryId'>Milestone ID (read only)</Editor.Label>
          <Input id='entryId' data-testid='input-textfield' value={milestone.id} readOnly fluid />
        </div>
      </EditorSection>
    </>
  );
}
