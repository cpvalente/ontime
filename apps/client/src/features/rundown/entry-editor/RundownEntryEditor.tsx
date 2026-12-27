import { isOntimeDelay } from 'ontime-types';
import { useMemo } from 'react';

import useRundown from '../../../common/hooks-query/useRundown';
import { useEventSelection } from '../useEventSelection';
import EntryMenuButton from './composite/EntryMenuButton';
import EntryEditor from './EntryEditor';
import { getEditTarget, getSelectedEvents } from './entryEditor.utils';
import EventEditorEmpty from './EventEditorEmpty';

/** Edits the selection, beside the rundown */
export default function RundownEntryEditor() {
  const selectedEvents = useEventSelection((state) => state.selectedEvents);
  const cursor = useEventSelection((state) => state.cursor);
  const { data } = useRundown();

  const entry = useMemo(
    () => getEditTarget(selectedEvents, cursor, data.entries),
    [data.entries, selectedEvents, cursor],
  );
  const events = useMemo(() => getSelectedEvents(selectedEvents, data.entries), [selectedEvents, data.entries]);

  // a delay is edited in its row
  if (!entry || isOntimeDelay(entry)) {
    return <EventEditorEmpty />;
  }

  return <EntryEditor entry={entry} events={events} menu={<EntryMenuButton entryId={entry.id} />} />;
}
