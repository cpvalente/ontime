import { OntimeEvent } from 'ontime-types';

import Button from '../../../../common/components/buttons/Button';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { useRenumberCuesDialogStore } from '../../renumber-cues-dialog/RenumberCuesDialog';
import { useEventSelection } from '../../useEventSelection';
import EditorSection from './EditorSection';

import style from '../EntryEditor.module.scss';

/** The actions of the context menu which apply to a multiple selection */
export default function SeveralEventsActions({ events }: { events: OntimeEvent[] }) {
  const { batchUpdateEvents, deleteEntry, groupEntries } = useEntryActionsContext();
  const clearSelectedEvents = useEventSelection((state) => state.clearSelectedEvents);
  const openRenumberDialog = useRenumberCuesDialogStore((state) => state.onOpen);
  const { scopeId } = useRundownScope();

  const ids = events.map((event) => event.id);

  return (
    <EditorSection>
      <div className={style.actions}>
        <Button size='small' onClick={() => batchUpdateEvents({ linkStart: true }, ids)}>
          Link to previous
        </Button>
        <Button size='small' onClick={() => batchUpdateEvents({ linkStart: false }, ids)}>
          Unlink from previous
        </Button>
        <Button
          size='small'
          // groups cannot be nested
          disabled={events.some((event) => event.parent !== null)}
          onClick={() => {
            groupEntries(ids);
            clearSelectedEvents();
          }}
        >
          Group
        </Button>
        <Button size='small' onClick={() => openRenumberDialog(scopeId)}>
          Renumber cues
        </Button>
        <Button
          size='small'
          variant='subtle-destructive'
          onClick={() => {
            clearSelectedEvents();
            deleteEntry(ids);
          }}
        >
          Delete
        </Button>
      </div>
    </EditorSection>
  );
}
