import { MaybeNumber, OntimeGroup } from 'ontime-types';
import { millisToString } from 'ontime-utils';
import { ReactNode, useCallback } from 'react';

import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { cx, enDash } from '../../../common/utils/styleUtils';
import { formatDuration, formatTime } from '../../../common/utils/time';
import ColourSelect from './composite/ColourSelect';
import CustomFieldsSection from './composite/CustomFieldsSection';
import EditorSection from './composite/EditorSection';
import EventTextArea from './composite/EventTextArea';
import EntryEditorTextInput from './composite/EventTextInput';
import TargetDurationInput from './composite/TargetDurationInput';

import style from './EntryEditor.module.scss';

// title + colour + custom field labels
export type GroupEditorUpdateTextFields = 'title' | 'colour' | string;
export type GroupEditorUpdateMaybeNumberFields = 'targetDuration';

interface GroupEditorProps {
  group: OntimeGroup;
  menu?: ReactNode;
}

export default function GroupEditor({ group, menu }: GroupEditorProps) {
  const { updateEntry } = useEntryActionsContext();

  const handleSubmit = useCallback(
    (field: GroupEditorUpdateTextFields | GroupEditorUpdateMaybeNumberFields, value: string | MaybeNumber) => {
      // Handle custom fields
      if (typeof field === 'string' && field.startsWith('custom-')) {
        const fieldLabel = field.split('custom-')[1];
        updateEntry({ id: group.id, custom: { [fieldLabel]: value as string } });
        return;
      }

      if (field === 'targetDuration') {
        return updateEntry({ id: group.id, targetDuration: value as MaybeNumber });
      }

      // all other strings are text fields
      return updateEntry({ id: group.id, [field]: value as string });
    },
    [group.id, updateEntry],
  );

  const planOffset = group.targetDuration === null ? null : group.duration - group.targetDuration;

  return (
    <>
      <EditorSection title='Group' action={menu}>
        <EntryEditorTextInput field='title' label='Title' initialValue={group.title} submitHandler={handleSubmit} />
        <div className={style.row2}>
          <ColourSelect value={group.colour} handleChange={handleSubmit} />
          <div>
            <Editor.Label>Entries</Editor.Label>
            <div className={style.readOnly}>{group.entries.length}</div>
          </div>
        </div>
        <EventTextArea field='note' label='Note' initialValue={group.note} submitHandler={handleSubmit} />
      </EditorSection>

      <EditorSection title='Time'>
        <div className={style.row3}>
          <div>
            <Editor.Label>First start</Editor.Label>
            <div className={style.readOnly}>{formatTime(group.timeStart)}</div>
          </div>
          <div>
            <Editor.Label>Last end</Editor.Label>
            <div className={style.readOnly}>{formatTime(group.timeEnd)}</div>
          </div>
          <div>
            <Editor.Label>Duration</Editor.Label>
            <div className={style.readOnly}>{millisToString(group.duration, { fallback: enDash })}</div>
          </div>
        </div>
        <div className={style.row2}>
          <TargetDurationInput
            duration={group.duration}
            targetDuration={group.targetDuration}
            submitHandler={handleSubmit}
          />
          <div>
            <Editor.Label>Plan offset</Editor.Label>
            <div className={cx([style.readOnly, Boolean(planOffset) && style.offset])}>
              {getPlanOffsetLabel(planOffset)}
            </div>
          </div>
        </div>
      </EditorSection>

      <CustomFieldsSection entries={[group]} handleSubmit={handleSubmit} />
    </>
  );
}

function getPlanOffsetLabel(offset: number | null): string {
  if (offset === null) return enDash;
  if (offset === 0) return formatDuration(0);
  return `${formatDuration(Math.abs(offset), false)} ${offset > 0 ? 'over' : 'under'}`;
}
