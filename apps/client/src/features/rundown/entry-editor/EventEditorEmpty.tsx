import { memo } from 'react';

import {
  Combo,
  Separator,
  Shortcut,
  ShortcutGroup,
  ShortcutGroups,
} from '../../../common/components/kbd/KeyboardShortcuts';
import { deviceAlt, deviceMod } from '../../../common/utils/deviceUtils';

import style from './EventEditorEmpty.module.scss';

export default memo(EventEditorEmpty);

function EventEditorEmpty() {
  // its own window has no settings and no playback keys
  const isExtracted = window.location.pathname.includes('/rundown');

  return (
    <div className={style.entryEditor} data-testid='editor-container'>
      <p className={style.prompt}>Select an entry to edit it</p>
      <ShortcutGroups>
        <ShortcutGroup title='Search'>
          <Shortcut label='Find in rundown'>
            <Combo keys={[deviceMod, 'F']} />
          </Shortcut>
          {!isExtracted && (
            <Shortcut label='Open settings'>
              <Combo keys={[deviceMod, ',']} />
            </Shortcut>
          )}
        </ShortcutGroup>

        <ShortcutGroup title='Navigation'>
          <Shortcut label='Select entry'>
            <Combo keys={[deviceAlt, '↑']} />
            <Separator />
            <Combo keys={[deviceAlt, '↓']} />
          </Shortcut>
          <Shortcut label='Select group'>
            <Combo keys={[deviceAlt, 'Shift', '↑']} />
            <Separator />
            <Combo keys={[deviceAlt, 'Shift', '↓']} />
          </Shortcut>
          <Shortcut label='Jump to top / bottom'>
            <Combo keys={['Home']} />
            <Separator />
            <Combo keys={['End']} />
          </Shortcut>
          <Shortcut label='Page up / down'>
            <Combo keys={['PgUp']} />
            <Separator />
            <Combo keys={['PgDn']} />
          </Shortcut>
          <Shortcut label='Jump to current entry'>
            <Combo keys={[deviceAlt, 'L']} />
          </Shortcut>
          <Shortcut label='Deselect entry'>
            <Combo keys={['Esc']} />
          </Shortcut>
        </ShortcutGroup>

        <ShortcutGroup title='Editing'>
          <Shortcut label='Type in selected entry'>
            <Combo keys={['Enter']} />
          </Shortcut>
          <Shortcut label='Next / previous field'>
            <Combo keys={['Tab']} />
            <Separator />
            <Combo keys={['Shift', 'Tab']} />
          </Shortcut>
          <Shortcut label='Same field above / below'>
            <Combo keys={['↑']} />
            <Separator />
            <Combo keys={['↓']} />
          </Shortcut>
          <Shortcut label='Reorder selected entry'>
            <Combo keys={[deviceAlt, deviceMod, '↑']} />
            <Separator />
            <Combo keys={[deviceAlt, deviceMod, '↓']} />
          </Shortcut>
          <Shortcut label='Copy selected entry'>
            <Combo keys={[deviceMod, 'C']} />
          </Shortcut>
          <Shortcut label='Cut selected entry'>
            <Combo keys={[deviceMod, 'X']} />
          </Shortcut>
          <Shortcut label='Paste below'>
            <Combo keys={[deviceMod, 'V']} />
          </Shortcut>
          <Shortcut label='Paste above'>
            <Combo keys={[deviceMod, 'Shift', 'V']} />
          </Shortcut>
          <Shortcut label='Clone selected entry'>
            <Combo keys={[deviceMod, 'D']} />
          </Shortcut>
          <Shortcut label='Delete selected entry'>
            <Combo keys={[deviceAlt, 'Backspace']} />
          </Shortcut>
        </ShortcutGroup>

        <ShortcutGroup title='Insert'>
          <Shortcut label='Add event below / above'>
            <Combo keys={[deviceAlt, 'E']} />
            <Separator />
            <Combo keys={[deviceAlt, 'Shift', 'E']} />
          </Shortcut>
          <Shortcut label='Add group below / above'>
            <Combo keys={[deviceAlt, 'G']} />
            <Separator />
            <Combo keys={[deviceAlt, 'Shift', 'G']} />
          </Shortcut>
          <Shortcut label='Add milestone below / above'>
            <Combo keys={[deviceAlt, 'M']} />
            <Separator />
            <Combo keys={[deviceAlt, 'Shift', 'M']} />
          </Shortcut>
          <Shortcut label='Add delay below / above'>
            <Combo keys={[deviceAlt, 'D']} />
            <Separator />
            <Combo keys={[deviceAlt, 'Shift', 'D']} />
          </Shortcut>
        </ShortcutGroup>

        {!isExtracted && (
          <ShortcutGroup title='In Run'>
            <Shortcut label='Go'>
              <Combo keys={['Space']} />
            </Shortcut>
            <Shortcut label='Next'>
              <Combo keys={['N']} />
            </Shortcut>
            <Shortcut label='Delay from selected event'>
              <Combo keys={[deviceAlt, 'Shift', 'D']} />
            </Shortcut>
          </ShortcutGroup>
        )}
      </ShortcutGroups>
    </div>
  );
}
