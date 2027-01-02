import { isOntimeDelay } from 'ontime-types';
import { useDeferredValue } from 'react';

import useRundown from '../../../common/hooks-query/useRundown';
import { useEventSelection } from '../useEventSelection';
import EntryMenuButton from './composite/EntryMenuButton';
import EntryEditor from './EntryEditor';
import { getEditTarget, getSelectedEvents } from './entryEditor.utils';
import EventEditorEmpty from './EventEditorEmpty';

export default function RundownEntryEditor() {
  // compiled, so that the fields wait for the deferred values instead of rendering twice
  'use memo';

  // the fields are costly to render, moving through the rundown does not wait for them
  const selectedEvents = useDeferredValue(useEventSelection((state) => state.selectedEvents));
  const cursor = useDeferredValue(useEventSelection((state) => state.cursor));
  const { data } = useRundown();

  const entry = getEditTarget(selectedEvents, cursor, data.entries);
  const events = getSelectedEvents(selectedEvents, data.entries);

  // a delay is edited in its row
  if (!entry || isOntimeDelay(entry)) {
    return <EventEditorEmpty />;
  }

  return <EntryEditor entry={entry} events={events} menu={<EntryMenuButton entryId={entry.id} />} />;
}
