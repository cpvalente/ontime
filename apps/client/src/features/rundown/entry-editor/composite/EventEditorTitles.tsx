import { OntimeEvent } from 'ontime-types';
import { ReactNode } from 'react';

import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import Switch from '../../../../common/components/switch/Switch';
import { getSharedValue, getSwitchLabel, multipleLabel } from '../entryEditor.utils';
import type { EventEditorSubmit } from '../EventEditor';
import ColourSelect from './ColourSelect';
import EditorSection from './EditorSection';
import EventTextArea from './EventTextArea';
import EntryEditorTextInput from './EventTextInput';

import style from '../EntryEditor.module.scss';

interface EventEditorTitlesProps {
  events: OntimeEvent[];
  handleSubmit: EventEditorSubmit;
  menu?: ReactNode;
}

export default function EventEditorTitles({ events, handleSubmit, menu }: EventEditorTitlesProps) {
  const cue = getSharedValue(events, (event) => event.cue);
  const flag = getSharedValue(events, (event) => event.flag);
  const colour = getSharedValue(events, (event) => event.colour);
  const title = getSharedValue(events, (event) => event.title);
  const note = getSharedValue(events, (event) => event.note);

  return (
    <EditorSection title={events.length > 1 ? `${events.length} events` : 'Event'} action={menu}>
      <EntryEditorTextInput
        field='title'
        label='Title'
        initialValue={title ?? ''}
        placeholder={title === undefined ? multipleLabel : undefined}
        submitHandler={handleSubmit}
      />
      <div className={style.row3}>
        <EntryEditorTextInput
          field='cue'
          label='Cue'
          initialValue={events.length > 1 ? '' : (cue ?? '')}
          placeholder={events.length > 1 ? multipleLabel : undefined}
          submitHandler={handleSubmit}
          disabled={events.length > 1}
          maxLength={10}
        />
        <ColourSelect value={colour} handleChange={handleSubmit} />
        <div>
          <Editor.Label htmlFor='flag'>Flag</Editor.Label>
          <Editor.Label className={style.switchLabel}>
            <Switch
              id='flag'
              checked={flag ?? false}
              indeterminate={flag === undefined}
              onCheckedChange={(value) => handleSubmit('flag', value)}
            />
            {getSwitchLabel(flag)}
          </Editor.Label>
        </div>
      </div>
      <EventTextArea
        field='note'
        label='Note'
        initialValue={note ?? ''}
        placeholder={note === undefined ? multipleLabel : undefined}
        submitHandler={handleSubmit}
      />
    </EditorSection>
  );
}
