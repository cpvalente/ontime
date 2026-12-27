import { expect, test } from '../fixtures/override';

test('time until follows the plan', async ({ context }) => {
  const editor = await context.newPage();
  // time until start shows on the rows of the rundown view
  const rundown = await context.newPage();
  const op = await context.newPage();
  const timeline = await context.newPage();
  const countdown = await context.newPage();
  await editor.goto('editor');
  await rundown.goto('rundown');
  await op.goto('op');
  await timeline.goto('timeline');

  await editor.getByRole('button', { name: 'Edit' }).click();
  await editor.getByRole('button', { name: 'Rundown menu' }).click();
  await editor.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await editor.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(0);

  await editor.getByRole('button', { name: 'Create event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(1);
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(2);
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(3);
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(4);

  await editor.getByTestId('entry-1').getByTestId('rundown-event').click();
  const entry1Id = await editor.getByTestId('editor-container').getByRole('textbox', { name: 'Event ID' }).inputValue();
  await editor.getByTestId('entry-2').getByTestId('rundown-event').click();
  const entry2Id = await editor.getByTestId('editor-container').getByRole('textbox', { name: 'Event ID' }).inputValue();
  await editor.getByTestId('entry-3').getByTestId('rundown-event').click();
  const entry3Id = await editor.getByTestId('editor-container').getByRole('textbox', { name: 'Event ID' }).inputValue();
  await editor.getByTestId('entry-4').getByTestId('rundown-event').click();
  const entry4Id = await editor.getByTestId('editor-container').getByRole('textbox', { name: 'Event ID' }).inputValue();

  await countdown.goto(`countdown?${entry1Id}&sub=${entry2Id}&sub=${entry3Id}&sub=${entry4Id}`);

  // Create reusable locator references for different elements
  const entry2 = {
    rundownEvent: rundown.getByTestId('entry-2').getByTestId('rundown-event'),
    opTimeUntil: op.getByTestId('2').getByTestId('time-until'),
    timelineItem: timeline.getByTestId('2'),
    timelineNext: timeline.getByTestId('next'),
    countdownItem: countdown.getByTestId('2'),
  };

  const entry3 = {
    rundownEvent: rundown.getByTestId('entry-3').getByTestId('rundown-event'),
    opTimeUntil: op.getByTestId('3').getByTestId('time-until'),
    timelineItem: timeline.getByTestId('3'),
    timelineFollowedBy: timeline.getByTestId('followedBy'),
    countdownItem: countdown.getByTestId('3'),
  };

  const entry4 = {
    rundownEvent: rundown.getByTestId('entry-4').getByTestId('rundown-event'),
    opTimeUntil: op.getByTestId('4').getByTestId('time-until'),
    timelineItem: timeline.getByTestId('4'),
    countdownItem: countdown.getByTestId('4'),
  };

  await editor.getByTestId('entry-1').getByLabel('Start event').click();
  await expect(editor.getByTestId('entry-1').getByLabel('Pause event')).toBeVisible();
  // the new events are scheduled from 00:00, so starting now is off schedule unless the test runs at midnight
  await expect(editor.getByTestId('offset')).not.toHaveText(/^[+-]?0:0[01]$/);
  await editor.getByTestId('entry-1').getByLabel('Pause event').click();
  await expect(editor.getByTestId('entry-1').getByLabel('Start event')).toBeVisible();

  // 1. initial check
  await expect(entry2.rundownEvent).toContainText('9m');
  await expect(entry2.opTimeUntil).toContainText('9m');
  await expect(entry2.timelineItem).toContainText('9m59s');
  await expect(entry2.timelineNext).toContainText('9m59s');
  await expect(entry2.countdownItem).toContainText('10:00');

  await expect(entry3.rundownEvent).toContainText('19m');
  await expect(entry3.opTimeUntil).toContainText('19m');
  await expect(entry3.timelineItem).toContainText('19m');
  await expect(entry3.timelineFollowedBy).toContainText('19m');
  await expect(entry3.countdownItem).toContainText('19m');

  await expect(entry4.rundownEvent).toContainText('29m');
  await expect(entry4.opTimeUntil).toContainText('29m');
  await expect(entry4.timelineItem).toContainText('29m');
  await expect(entry4.countdownItem).toContainText('29m');

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('6h');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  // 2. check after duration change
  await expect(entry2.rundownEvent).toContainText('5h59m');
  await expect(entry2.opTimeUntil).toContainText('5h59m');
  await expect(entry2.timelineItem).toContainText('5h59m');
  await expect(entry2.timelineNext).toContainText('5h59m');
  await expect(entry2.countdownItem).toContainText('5h59m');

  await expect(entry3.rundownEvent).toContainText('6h9m');
  await expect(entry3.opTimeUntil).toContainText('6h9m');
  await expect(entry3.timelineItem).toContainText('6h9m');
  await expect(entry3.timelineFollowedBy).toContainText('6h9m');
  await expect(entry3.countdownItem).toContainText('6h9m');

  await expect(entry4.rundownEvent).toContainText('6h19m');
  await expect(entry4.opTimeUntil).toContainText('6h19m');
  await expect(entry4.timelineItem).toContainText('6h19m');
  await expect(entry4.countdownItem).toContainText('6h19m');

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('30s');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  await expect(rundown.getByTestId('entry-2').getByTestId('rundown-event')).toContainText('30s');
  await expect(rundown.getByTestId('entry-3').getByTestId('rundown-event')).toContainText('10m');
  await expect(rundown.getByTestId('entry-4').getByTestId('rundown-event')).toContainText('20m');

  // 3. check after final duration change
  await expect(entry2.rundownEvent).toContainText('30s');
  await expect(entry2.opTimeUntil).toContainText('30s');
  await expect(entry2.timelineItem).toContainText('30s');
  await expect(entry2.timelineNext).toContainText('30s');
  await expect(entry2.countdownItem).toContainText('0:30');

  await expect(entry3.rundownEvent).toContainText('10m');
  await expect(entry3.opTimeUntil).toContainText('10m');
  await expect(entry3.timelineItem).toContainText('10m');
  await expect(entry3.timelineFollowedBy).toContainText('10m');
  await expect(entry3.countdownItem).toContainText('10m');

  await expect(entry4.rundownEvent).toContainText('20m');
  await expect(entry4.opTimeUntil).toContainText('20m');
  await expect(entry4.timelineItem).toContainText('20m');
  await expect(entry4.countdownItem).toContainText('20m');
});

test('time until after an offset reset', async ({ context }) => {
  // time until start shows in the rundown view, over / under belongs to playback
  const editor = await context.newPage();
  await editor.goto('rundown');
  const playback = await context.newPage();
  await playback.goto('timercontrol');

  await editor.getByRole('button', { name: 'Edit' }).click();
  await editor.getByRole('button', { name: 'Rundown menu' }).click();
  await editor.getByRole('menuitem', { name: 'Clear rundown' }).click();
  await editor.getByRole('button', { name: 'Clear rundown' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(0);

  await editor.getByRole('button', { name: 'Create event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(1);
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(2);
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(3);
  await editor.getByTestId('quick-add-buttons').first().getByRole('button', { name: 'Event' }).click();
  await expect(editor.getByTestId('rundown-event')).toHaveCount(4);

  await editor.getByTestId('entry-1').getByLabel('Start event').click();
  await expect(editor.getByTestId('entry-1').getByLabel('Pause event')).toBeVisible();
  // a reset measures from now, so the schedule moves to where playback is, allowing for a second to pass
  await playback.getByRole('button', { name: 'Reset offset' }).click();
  await expect(playback.getByTestId('offset')).toHaveText(/^[+-]?0:0[01]$/);
  await editor.getByTestId('entry-1').getByLabel('Pause event').click();
  await expect(editor.getByTestId('entry-1').getByLabel('Start event')).toBeVisible();

  await expect(editor.getByTestId('entry-2').getByTestId('rundown-event')).toContainText('9m');
  await expect(editor.getByTestId('entry-3').getByTestId('rundown-event')).toContainText('19m');
  await expect(editor.getByTestId('entry-4').getByTestId('rundown-event')).toContainText('29m');

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('6h');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  await expect(editor.getByTestId('entry-2').getByTestId('rundown-event')).toContainText('5h59m');
  await expect(editor.getByTestId('entry-3').getByTestId('rundown-event')).toContainText('6h9m');
  await expect(editor.getByTestId('entry-4').getByTestId('rundown-event')).toContainText('6h19m');

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('30s');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  await expect(editor.getByTestId('entry-2').getByTestId('rundown-event')).toContainText('30s');
  await expect(editor.getByTestId('entry-3').getByTestId('rundown-event')).toContainText('10m');
  await expect(editor.getByTestId('entry-4').getByTestId('rundown-event')).toContainText('20m');
});
