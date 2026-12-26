import { MaybeNumber, OntimeEvent } from 'ontime-types';
import { ReactNode } from 'react';

import AppLink from '../../../common/components/link/app-link/AppLink';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import CustomFieldsSection from './composite/CustomFieldsSection';
import EditorSection from './composite/EditorSection';
import EventEditorFooter from './composite/EventEditorFooter';
import EventEditorTimes from './composite/EventEditorTimes';
import EventEditorTitles from './composite/EventEditorTitles';
import EventEditorTriggers from './composite/EventEditorTriggers';
import { getEntriesKey } from './entryEditor.utils';

// any of the titles + colour + custom field labels
export type EventEditorUpdateFields = 'cue' | 'title' | 'note' | 'colour' | string;

export type EventEditorSubmit = (field: EventEditorUpdateFields, value: string | boolean | MaybeNumber) => void;

interface EventEditorProps {
  /** edited together: fields show what the events share, a change reaches all of them */
  events: OntimeEvent[];
  menu?: ReactNode;
}

export default function EventEditor({ events, menu }: EventEditorProps) {
  const { updateEntry, batchUpdateEvents } = useEntryActionsContext();

  const isEditor = window.location.pathname.includes('editor');
  const entriesKey = getEntriesKey(events);
  // automations and load commands belong to one event
  const event = events.length === 1 ? events[0] : null;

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
    <>
      <EventEditorTitles key={`${entriesKey}-titles`} events={events} handleSubmit={handleSubmit} menu={menu} />
      <EventEditorTimes key={`${entriesKey}-times`} events={events} handleSubmit={handleSubmit} />
      <CustomFieldsSection entries={events} handleSubmit={handleSubmit} />
      {event && (
        <>
          <EditorSection
            title='Automations'
            action={isEditor && <AppLink search='settings=integrations'>Manage</AppLink>}
          >
            <EventEditorTriggers triggers={event.triggers} eventId={event.id} />
          </EditorSection>
          <EventEditorFooter event={event} />
        </>
      )}
    </>
  );
}
