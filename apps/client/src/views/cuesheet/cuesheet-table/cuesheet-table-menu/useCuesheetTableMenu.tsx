import { EntryId, SupportedEntry } from 'ontime-types';
import { create } from 'zustand';

type Anchor = { x: number; y: number };

type OpenMenu = {
  isOpen: true;
  entryId: EntryId;
  entryType: SupportedEntry;
  entryIndex: number;
  parentId: EntryId | null;
  flag: boolean | null;
};

type ClosedMenu = {
  isOpen: false;
  entryId: null;
  entryType: null;
  entryIndex: null;
  parentId: null;
  flag: null;
};

type CuesheetTableMenuStore = (OpenMenu | ClosedMenu) & {
  position: Anchor;
  /** the scope which opened the menu, each table on screen mounts its own */
  scopeId: string | null;
  openMenu: (
    position: Anchor,
    entryId: EntryId,
    entryType: SupportedEntry,
    entryIndex: number,
    parentId: EntryId | null,
    flag: boolean | null,
    scopeId: string,
  ) => void;
  closeMenu: () => void;
};

export const useCuesheetTableMenu = create<CuesheetTableMenuStore>((set) => ({
  isOpen: false,
  entryId: null,
  entryType: null,
  entryIndex: null,
  parentId: null,
  position: { x: 0, y: 0 },
  flag: null,
  scopeId: null,
  openMenu: (
    position: Anchor,
    entryId: EntryId,
    entryType: SupportedEntry,
    entryIndex: number,
    parentId: EntryId | null,
    flag: null | boolean,
    scopeId: string,
  ) => set({ isOpen: true, position, entryId, entryType, entryIndex, parentId, flag, scopeId }),
  closeMenu: () => set({ isOpen: false }),
}));
