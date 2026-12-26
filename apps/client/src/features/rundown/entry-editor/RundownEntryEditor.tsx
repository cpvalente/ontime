import { OntimeEntry, isOntimeEvent, isOntimeGroup, isOntimeMilestone } from 'ontime-types';
import { useMemo } from 'react';

import useRundown from '../../../common/hooks-query/useRundown';
import { useEventSelection } from '../useEventSelection';
import EntryMenuButton from './composite/EntryMenuButton';
import SeveralEventsActions from './composite/SeveralEventsActions';
import { getEditTarget, getSelectedEvents } from './entryEditor.utils';
import EventEditor from './EventEditor';
import EventEditorEmpty from './EventEditorEmpty';
import GroupEditor from './GroupEditor';
import MilestoneEditor from './MilestoneEditor';

import style from './EntryEditor.module.scss';

export default function RundownEntryEditor() {
  const selectedEvents = useEventSelection((state) => state.selectedEvents);
  const cursor = useEventSelection((state) => state.cursor);
  const { data } = useRundown();

  const entry = useMemo<OntimeEntry | null>(() => {
    if (data.order.length === 0) {
      return null;
    }

    return getEditTarget(selectedEvents, cursor, data.entries);
  }, [data.order.length, data.entries, selectedEvents, cursor]);

  const events = useMemo(() => getSelectedEvents(selectedEvents, data.entries), [selectedEvents, data.entries]);

  if (!entry) {
    return <EventEditorEmpty />;
  }

  const menu = <EntryMenuButton entryId={entry.id} />;

  if (isOntimeEvent(entry)) {
    return (
      <div className={style.editor} data-testid='editor-container'>
        <EventEditor events={events} menu={menu} />
        {events.length > 1 && <SeveralEventsActions events={events} />}
      </div>
    );
  }

  if (isOntimeMilestone(entry)) {
    return (
      <div className={style.editor} data-testid='editor-container'>
        <MilestoneEditor milestone={entry} menu={menu} />
      </div>
    );
  }

  if (isOntimeGroup(entry)) {
    return (
      <div className={style.editor} data-testid='editor-container'>
        <GroupEditor group={entry} menu={menu} />
      </div>
    );
  }

  return null;
}
