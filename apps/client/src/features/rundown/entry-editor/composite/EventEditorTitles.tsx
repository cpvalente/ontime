import { OntimeEvent } from 'ontime-types';

import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import SwatchSelect from '../../../../common/components/input/colour-input/SwatchSelect';
import Input from '../../../../common/components/input/input/Input';
import Switch from '../../../../common/components/switch/Switch';
import { getSharedValue, getSwitchLabel, multipleLabel } from '../entryEditor.utils';
import type { EventEditorSubmit } from '../EventEditor';
import EventTextArea from './EventTextArea';
import EntryEditorTextInput from './EventTextInput';

import style from '../EntryEditor.module.scss';

interface EventEditorTitlesProps {
  events: OntimeEvent[];
  handleSubmit: EventEditorSubmit;
}

export default function EventEditorTitles({ events, handleSubmit }: EventEditorTitlesProps) {
  const eventId = events.length === 1 ? events[0].id : undefined;
  const cue = getSharedValue(events, (event) => event.cue);
  const flag = getSharedValue(events, (event) => event.flag);
  const colour = getSharedValue(events, (event) => event.colour);
  const title = getSharedValue(events, (event) => event.title);
  const note = getSharedValue(events, (event) => event.note);

  return (
    <div className={style.column}>
      <Editor.Title>Event Data</Editor.Title>
      <div className={style.splitThree}>
        <div>
          <Editor.Label htmlFor='eventId'>Event ID (read only)</Editor.Label>
          <Input
            id='eventId'
            data-testid='input-textfield'
            value={eventId ?? multipleLabel}
            readOnly
            disabled={eventId === undefined}
            fluid
          />
        </div>
        <EntryEditorTextInput
          field='cue'
          label='Cue'
          initialValue={cue ?? multipleLabel}
          submitHandler={handleSubmit}
          disabled={events.length > 1}
          maxLength={10}
        />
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
      <div>
        <Editor.Label>
          Colour{colour === undefined && <span className={style.labelNote}>{multipleLabel}</span>}
        </Editor.Label>
        <SwatchSelect name='colour' value={colour} handleChange={handleSubmit} />
      </div>
      <EntryEditorTextInput
        field='title'
        label='Title'
        initialValue={title ?? ''}
        placeholder={title === undefined ? multipleLabel : undefined}
        submitHandler={handleSubmit}
      />
      <EventTextArea
        field='note'
        label='Note'
        initialValue={note ?? ''}
        placeholder={note === undefined ? multipleLabel : undefined}
        submitHandler={handleSubmit}
      />
    </div>
  );
}
