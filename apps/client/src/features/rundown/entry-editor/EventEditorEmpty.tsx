import { memo } from 'react';

import Kbd from '../../../common/components/kbd/Kbd';
import { Shortcut, ShortcutGroup, ShortcutGroups } from '../../../common/components/kbd/KeyboardShortcuts';
import { deviceAlt, deviceMod } from '../../../common/utils/deviceUtils';

import style from './EventEditorEmpty.module.scss';

export default memo(EventEditorEmpty);

function EventEditorEmpty() {
  // its own window has no settings
  const isExtracted = window.location.pathname.includes('/rundown');

  return (
    <div className={style.entryEditor} data-testid='editor-container'>
      <p className={style.prompt}>Select an entry to edit it</p>
      <ShortcutGroups>
        <ShortcutGroup title='Move around'>
          <Shortcut label='Previous / next entry' hold={[deviceAlt]} keys={['↑', '↓']} />
          <Shortcut label='Previous / next group' hold={[deviceAlt, 'Shift']} keys={['↑', '↓']} />
          <Shortcut label='Page up / down' keys={['PgUp', 'PgDn']} />
          <Shortcut label='Top / bottom' keys={['Home', 'End']} />
          <Shortcut label='Current event' hold={[deviceAlt]} keys={['L']} />
          <Shortcut label='Find in rundown' hold={[deviceMod]} keys={['F']} />
          <Shortcut label='Clear selection' keys={['Esc']} />
        </ShortcutGroup>

        <ShortcutGroup title='Type in an entry'>
          <Shortcut label='Start typing' keys={['Enter']} />
          <Shortcut label='Next field' keys={['Tab']} />
          <Shortcut label='Previous field' hold={['Shift']} keys={['Tab']} />
          <Shortcut label='Same field above / below' keys={['↑', '↓']} />
        </ShortcutGroup>

        <ShortcutGroup title='Selected entry'>
          <Shortcut label='Move up / down' hold={[deviceAlt, deviceMod]} keys={['↑', '↓']} />
          <Shortcut label='Copy' hold={[deviceMod]} keys={['C']} />
          <Shortcut label='Cut' hold={[deviceMod]} keys={['X']} />
          <Shortcut label='Paste below' hold={[deviceMod]} keys={['V']} />
          <Shortcut label='Paste above' hold={[deviceMod, 'Shift']} keys={['V']} />
          <Shortcut label='Clone' hold={[deviceMod]} keys={['D']} />
          <Shortcut label='Clone while dragging' keys={[deviceAlt]} />
          <Shortcut label='Delete' hold={[deviceAlt]} keys={['Backspace']} />
        </ShortcutGroup>

        <ShortcutGroup
          title='Add below'
          hint={
            <>
              Hold <Kbd>Shift</Kbd> to add above
            </>
          }
        >
          <Shortcut label='Event' hold={[deviceAlt]} keys={['E']} />
          <Shortcut label='Group' hold={[deviceAlt]} keys={['G']} />
          <Shortcut label='Milestone' hold={[deviceAlt]} keys={['M']} />
          <Shortcut label='Delay' hold={[deviceAlt]} keys={['D']} />
        </ShortcutGroup>

        {!isExtracted && (
          <ShortcutGroup title='General'>
            <Shortcut label='Settings' hold={[deviceMod]} keys={[',']} />
          </ShortcutGroup>
        )}
      </ShortcutGroups>
    </div>
  );
}
