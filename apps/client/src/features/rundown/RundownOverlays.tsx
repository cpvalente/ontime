import EntryEditModal from '../../views/cuesheet/cuesheet-edit-modal/EntryEditModal';
import RenumberCuesDialog from './renumber-cues-dialog/RenumberCuesDialog';
import { RundownContextMenu } from './rundown-context-menu/RundownContextMenu';
import DelayDialog from './rundown-delay/DelayDialog';

/**
 * What opens over a rundown, once for each scope
 * Apart from the rundown itself: the titles also open these, beside the settings there is no rundown on screen
 */
export default function RundownOverlays() {
  return (
    <>
      <RundownContextMenu />
      <EntryEditModal />
      <RenumberCuesDialog />
      <DelayDialog />
    </>
  );
}
