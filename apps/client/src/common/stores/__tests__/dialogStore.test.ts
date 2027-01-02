import { beforeEach, expect, it } from 'vitest';

import { addDialog, useDialogStore } from '../dialogStore';

beforeEach(() => useDialogStore.getState().clearDialog());

it('keeps that v4 left projects behind, until the dialog closes', () => {
  addDialog('welcome', { reason: 'first-run', project: 'demo project' }, true);
  expect(useDialogStore.getState().hasLegacyProjects).toBe(true);

  useDialogStore.getState().clearDialog();
  expect(useDialogStore.getState().hasLegacyProjects).toBe(false);
});
