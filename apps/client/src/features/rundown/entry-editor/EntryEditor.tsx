import { OntimeEntry, OntimeEvent, isOntimeEvent, isOntimeGroup, isOntimeMilestone } from 'ontime-types';
import { ReactNode } from 'react';

import { cx } from '../../../common/utils/styleUtils';
import EventEditor from './EventEditor';
import GroupEditor from './GroupEditor';
import MilestoneEditor from './MilestoneEditor';

import style from './EntryEditor.module.scss';

interface EntryEditorProps {
  entry: OntimeEntry;
  /** events edited together with the entry */
  events?: OntimeEvent[];
  menu?: ReactNode;
  inModal?: boolean;
}

/** The fields of an entry, a delay is edited in the rundown */
export default function EntryEditor({ entry, events, menu, inModal }: EntryEditorProps) {
  const fields = (() => {
    if (isOntimeEvent(entry)) return <EventEditor events={events ?? [entry]} menu={menu} />;
    if (isOntimeMilestone(entry)) return <MilestoneEditor milestone={entry} menu={menu} />;
    if (isOntimeGroup(entry)) return <GroupEditor group={entry} menu={menu} />;
    return null;
  })();
  if (!fields) return null;

  return (
    // another entry starts at the top
    <div key={entry.id} className={cx([style.editor, inModal && style.inModal])} data-testid='editor-container'>
      {fields}
    </div>
  );
}
