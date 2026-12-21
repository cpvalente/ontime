// @vitest-environment happy-dom
import { SupportedEntry } from 'ontime-types';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import * as dropdownMenu from '../../../../../common/components/dropdown-menu/DropdownMenu';
import * as entryActions from '../../../../../common/context/EntryActionsContext';
import * as rundownScope from '../../../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../../../common/hooks/useEntryAction';
import TableMenu from '../TableMenu';
import { useCuesheetTableMenu } from '../useCuesheetTableMenu';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // spies rather than module mocks, client test files share their modules
  vi.spyOn(rundownScope, 'useRundownScope').mockReturnValue({
    rundownId: 'rundown',
    scopeId: 'left',
  } as rundownScope.RundownScopeValue);
  vi.spyOn(entryActions, 'useEntryActionsContext').mockReturnValue({} as EntryActions);
  vi.spyOn(dropdownMenu, 'PositionedDropdownMenu').mockReturnValue(<div id='menu' />);
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  useCuesheetTableMenu.getState().closeMenu();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['opens for a row of its own table', 'left', 1],
  ['stays closed for a row of the other table, whose entry ids may repeat here', 'right', 0],
])('%s', async (_case, openedFrom, menus) => {
  useCuesheetTableMenu.getState().openMenu({ x: 0, y: 0 }, 'entry', SupportedEntry.Event, 0, null, null, openedFrom);
  await act(async () => root.render(<TableMenu />));
  expect(container.querySelectorAll('#menu')).toHaveLength(menus);
});
