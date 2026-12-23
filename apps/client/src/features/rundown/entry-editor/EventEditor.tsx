import { MaybeNumber, OntimeEvent } from 'ontime-types';

import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import AppLink from '../../../common/components/link/app-link/AppLink';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import useCustomFields from '../../../common/hooks-query/useCustomFields';
import EntryEditorCustomFields from './composite/EventEditorCustomFields';
import EventEditorTimes from './composite/EventEditorTimes';
import EventEditorTitles from './composite/EventEditorTitles';
import EventEditorTriggers from './composite/EventEditorTriggers';
import { getEntriesKey } from './entryEditor.utils';

import style from './EntryEditor.module.scss';

// any of the titles + colour + custom field labels
export type EventEditorUpdateFields = 'cue' | 'title' | 'note' | 'colour' | string;

export type EventEditorSubmit = (field: EventEditorUpdateFields, value: string | boolean | MaybeNumber) => void;

interface EventEditorProps {
  /** edited together: fields show what the events share, a change reaches all of them */
  events: OntimeEvent[];
}

export default function EventEditor({ events }: EventEditorProps) {
  const { data: customFields } = useCustomFields();
  const { updateEntry, batchUpdateEvents } = useEntryActionsContext();

  const isEditor = window.location.pathname.includes('editor');

  const entriesKey = getEntriesKey(events);

  const handleSubmit: EventEditorSubmit = (field, value) => {
    const patch: Partial<OntimeEvent> = field.startsWith('custom-')
      ? { custom: { [field.split('custom-')[1]]: value as string } }
      : { [field]: value };

    if (events.length === 1) {
      updateEntry({ id: events[0].id, ...patch });
    } else {
      batchUpdateEvents(
        patch,
        events.map((event) => event.id),
      );
    }
  };

  return (
    <div className={style.content}>
      <EventEditorTimes key={`${entriesKey}-times`} events={events} handleSubmit={handleSubmit} />
      <EventEditorTitles key={`${entriesKey}-titles`} events={events} handleSubmit={handleSubmit} />
      <div className={style.column}>
        <Editor.Title>
          Custom Fields
          {isEditor && <AppLink search='settings=rundown__custom'>Manage Custom Fields</AppLink>}
        </Editor.Title>
        <EntryEditorCustomFields customFields={customFields} handleSubmit={handleSubmit} entries={events} />
      </div>
      <div className={style.column}>
        <Editor.Title>
          Automations
          {isEditor && <AppLink search='settings=integrations'>Manage Automations</AppLink>}
        </Editor.Title>
        {/* automations are a list, which several events cannot be given one change of, so none are listed */}
        <fieldset className={style.singleOnly} disabled={events.length > 1}>
          <EventEditorTriggers triggers={events.length === 1 ? events[0].triggers : []} eventId={events[0].id} />
        </fieldset>
      </div>
    </div>
  );
}
