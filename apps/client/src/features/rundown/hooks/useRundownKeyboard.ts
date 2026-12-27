import { useHotkeys } from '@mantine/hooks';
import { EntryId, SupportedEntry } from 'ontime-types';

import { useEntryCopy } from '../../../common/stores/entryCopyStore';
import { AppMode } from '../../../ontimeConfig';
import { useEditorFollowMode } from '../useEditorFollowMode';
import { useEventSelection } from '../useEventSelection';

interface UseRundownKeyboardOptions {
  /** with two rundowns on screen, only the one the user works in handles the keyboard */
  enabled: boolean;
  cursor: EntryId | null;
  commands: {
    selectEntry: (cursor: EntryId | null, direction: 'up' | 'down') => EntryId | null;
    selectGroup: (cursor: EntryId | null, direction: 'up' | 'down') => EntryId | null;
    selectEdge: (direction: 'top' | 'bottom') => EntryId | null;
    selectPage: (cursor: EntryId | null, direction: 'up' | 'down') => EntryId | null;
    cloneEntry: (cursor: EntryId | null) => void;
    moveEntry: (cursor: EntryId | null, direction: 'up' | 'down') => Promise<void>;
    deleteAtCursor: (cursor: EntryId | null) => EntryId | null;
    insertCopyAtId: (atId: EntryId | null, above?: boolean) => void;
  };
  /** adds an entry beside the cursor and selects it */
  insertEntry: (type: SupportedEntry, cursor: EntryId | null, above?: boolean) => void;
  /** announces a delay before the cursor, as Run cannot add rows */
  delayFromEntry: (cursor: EntryId | null) => void;
  clearSelectedEvents: () => void;
  setEntryCopyIds: (ids: EntryId[], mode?: 'copy' | 'cut') => void;
  jumpToCurrent: () => void;
  followMove: (cursor: EntryId | null, move: Promise<void>) => void;
  /** types in the row in Edit, opens the entry in Run */
  editEntry: (id: EntryId) => void;
  /** @returns whether the title of the entry has the focus */
  typeInTitle: (id: EntryId) => boolean;
}

/**
 * Returns true when a keyboard event target is a text input element.
 * Use this to avoid intercepting browser-native copy/cut/paste shortcuts
 * while users are typing in form fields.
 */
function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  return tagName === 'input' || tagName === 'textarea';
}

/** controls and popups which use Enter and Tab themselves */
const ownsKeys =
  'button, a, [role="menu"], [role="dialog"], [role="listbox"], [role="switch"], [role="checkbox"], [role="radio"]';

export function useRundownKeyboard({
  enabled,
  cursor,
  commands,
  insertEntry,
  delayFromEntry,
  clearSelectedEvents,
  setEntryCopyIds,
  jumpToCurrent,
  followMove,
  editEntry,
  typeInTitle,
}: UseRundownKeyboardOptions) {
  const scrollToEntry = useEventSelection((state) => state.scrollToEntry);
  const getCopyIds = useEventSelection((state) => state.getCopyIds);
  const { editorMode } = useEditorFollowMode();

  const moveAndFollow = (direction: 'up' | 'down') => {
    followMove(cursor, commands.moveEntry(cursor, direction));
  };

  const followingKeys: Parameters<typeof useHotkeys>[0] = [
    [
      'alt + ArrowDown',
      () => {
        const nextId = commands.selectEntry(cursor, 'down');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],
    [
      'alt + ArrowUp',
      () => {
        const nextId = commands.selectEntry(cursor, 'up');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],

    [
      'alt + shift + ArrowDown',
      () => {
        const nextId = commands.selectGroup(cursor, 'down');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],
    [
      'alt + shift + ArrowUp',
      () => {
        const nextId = commands.selectGroup(cursor, 'up');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],

    [
      'Home',
      () => {
        const nextId = commands.selectEdge('top');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],
    [
      'End',
      () => {
        const nextId = commands.selectEdge('bottom');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],
    [
      'PageUp',
      () => {
        const nextId = commands.selectPage(cursor, 'up');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],
    [
      'PageDown',
      () => {
        const nextId = commands.selectPage(cursor, 'down');
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],

    ['alt + L', () => jumpToCurrent(), { preventDefault: true, usePhysicalKeys: true }],

    [
      'Escape',
      (event) => {
        if (event.target instanceof Element && event.target.closest('[role="menu"]')) {
          return;
        }
        event.preventDefault();
        clearSelectedEvents();
        setEntryCopyIds([]);
      },
      { usePhysicalKeys: true },
    ],

    [
      'Enter',
      (event) => {
        // a focused control or an open popup keeps its Enter
        if (event.target instanceof Element && event.target.closest(ownsKeys)) return;
        if (cursor === null || event.defaultPrevented) return;
        event.preventDefault();
        editEntry(cursor);
      },
      { usePhysicalKeys: true },
    ],

    [
      'mod + C',
      (event) => {
        const copyIds = getCopyIds();
        if (copyIds.length === 0 || isEditableElement(event.target)) {
          return;
        }
        event.preventDefault();
        setEntryCopyIds(copyIds);
      },
      { usePhysicalKeys: true },
    ],
  ];

  /** arranging the rundown happens in Edit only */
  const arrangingKeys: Parameters<typeof useHotkeys>[0] = [
    ['alt + mod + ArrowDown', () => moveAndFollow('down'), { preventDefault: true, usePhysicalKeys: true }],
    ['alt + mod + ArrowUp', () => moveAndFollow('up'), { preventDefault: true, usePhysicalKeys: true }],

    [
      'alt + Backspace',
      () => {
        const nextId = commands.deleteAtCursor(cursor);
        if (nextId) {
          scrollToEntry(nextId);
        }
      },
      { preventDefault: true, usePhysicalKeys: true },
    ],

    ['alt + E', () => insertEntry(SupportedEntry.Event, cursor), { preventDefault: true, usePhysicalKeys: true }],
    [
      'alt + shift + E',
      () => insertEntry(SupportedEntry.Event, cursor, true),
      { preventDefault: true, usePhysicalKeys: true },
    ],

    ['alt + G', () => insertEntry(SupportedEntry.Group, cursor), { preventDefault: true, usePhysicalKeys: true }],
    [
      'alt + shift + G',
      () => insertEntry(SupportedEntry.Group, cursor, true),
      { preventDefault: true, usePhysicalKeys: true },
    ],

    ['alt + D', () => insertEntry(SupportedEntry.Delay, cursor), { preventDefault: true, usePhysicalKeys: true }],
    [
      'alt + shift + D',
      () => insertEntry(SupportedEntry.Delay, cursor, true),
      { preventDefault: true, usePhysicalKeys: true },
    ],

    ['alt + M', () => insertEntry(SupportedEntry.Milestone, cursor), { preventDefault: true, usePhysicalKeys: true }],
    [
      'alt + shift + M',
      () => insertEntry(SupportedEntry.Milestone, cursor, true),
      { preventDefault: true, usePhysicalKeys: true },
    ],

    [
      'Tab',
      (event) => {
        // from a control, Tab follows the page. A click on a row leaves the focus on the list
        if (event.target instanceof Element && event.target.closest(ownsKeys)) return;
        if (cursor === null || event.defaultPrevented) return;
        if (typeInTitle(cursor)) event.preventDefault();
      },
      { usePhysicalKeys: true },
    ],

    [
      'mod + X',
      (event) => {
        if (cursor === null || isEditableElement(event.target)) {
          return;
        }
        event.preventDefault();
        setEntryCopyIds([cursor], 'cut');
      },
      { usePhysicalKeys: true },
    ],
    [
      'mod + V',
      (event) => {
        if (isEditableElement(event.target) || useEntryCopy.getState().entryCopyIds.length === 0) {
          return;
        }
        event.preventDefault();
        commands.insertCopyAtId(cursor);
      },
      { usePhysicalKeys: true },
    ],
    ['mod + D', () => commands.cloneEntry(cursor), { preventDefault: true, usePhysicalKeys: true }],
    [
      'mod + shift + V',
      (event) => {
        if (isEditableElement(event.target) || useEntryCopy.getState().entryCopyIds.length === 0) {
          return;
        }
        event.preventDefault();
        commands.insertCopyAtId(cursor, true);
      },
      { usePhysicalKeys: true },
    ],
  ];

  /** the same keys add a delay above the cursor in Edit */
  const runningKeys: Parameters<typeof useHotkeys>[0] = [
    ['alt + shift + D', () => delayFromEntry(cursor), { preventDefault: true, usePhysicalKeys: true }],
  ];

  const hotkeys = [...followingKeys, ...(editorMode === AppMode.Edit ? arrangingKeys : runningKeys)];

  useHotkeys(
    enabled
      ? hotkeys.map(([keys, handler, options]) => [
          keys,
          (event) => {
            // behind a dialog, a shortcut would change the rundown out of sight
            if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="alertdialog"]'))
              return;
            handler(event);
          },
          options,
        ])
      : [],
  );
}
