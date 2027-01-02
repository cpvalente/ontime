import { Shortcut, ShortcutGroup } from '../../../common/components/kbd/KeyboardShortcuts';
import { modeLabels } from '../teleprompter.options';

export default function TransportShortcuts({ isController }: { isController: boolean }) {
  return (
    <>
      <ShortcutGroup title='Transport'>
        <Shortcut label='Play / pause' keys={['Space']} />
        <Shortcut label='Slower / faster' keys={['←', '→']} />
        <Shortcut label='Slower / faster, larger steps' hold={['Shift']} keys={['←', '→']} />
        <Shortcut label={`${modeLabels.event} / ${modeLabels.script}`} keys={['M']} />
        {isController && <Shortcut label='Black out followers' keys={['B']} />}
      </ShortcutGroup>

      <ShortcutGroup title='Move around'>
        <Shortcut label='Scroll a line' keys={['↑', '↓']} />
        <Shortcut label='Scroll a screen' keys={['PgUp', 'PgDn']} />
        <Shortcut label='Previous / next event' hold={['Shift']} keys={['↑', '↓']} />
        <Shortcut label='Top of the script' keys={['Home']} />
        <Shortcut label='Loaded event' keys={['L']} />
      </ShortcutGroup>
    </>
  );
}
