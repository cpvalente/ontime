import { OntimeEvent } from 'ontime-types';

import CopyTag from '../../../../common/components/copy-tag/CopyTag';
import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import Input from '../../../../common/components/input/input/Input';
import EditorSection from './EditorSection';

import style from '../EntryEditor.module.scss';

export default function EventEditorFooter({ event }: { event: OntimeEvent }) {
  const loadById = `/ontime/load/id "${event.id}"`;
  const loadByCue = `/ontime/load/cue "${event.cue}"`;

  return (
    <EditorSection title='Load from outside'>
      <div>
        <Editor.Label htmlFor='eventId'>Event ID (read only)</Editor.Label>
        <Input id='eventId' data-testid='input-textfield' value={event.id} readOnly fluid />
      </div>
      <div className={style.commands}>
        <CopyTag copyValue={loadById}>{loadById}</CopyTag>
        <CopyTag copyValue={loadByCue}>{loadByCue}</CopyTag>
      </div>
    </EditorSection>
  );
}
