import { expect, test } from '../fixtures/override';

// playback runs for a moment before it is paused, and that moment is taken from the countdown
const in30s = /(30s|2\ds)/;
const in10m = /(10m|9m(in)? 5\ds)/;
const in20m = /(20m|19m)/;
const in30m = /(30m|29m)/;
const in6h = /(6h 00m|5h 59m)/;
const in6h10m = /(6h 10m|6h 09m)/;
const in6h20m = /(6h 20m|6h 19m)/;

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

  const entry1Id = await editor.getByTestId('entry-1').getAttribute('data-entry-id');
  const entry2Id = await editor.getByTestId('entry-2').getAttribute('data-entry-id');
  const entry3Id = await editor.getByTestId('entry-3').getAttribute('data-entry-id');
  const entry4Id = await editor.getByTestId('entry-4').getAttribute('data-entry-id');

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
  await expect(entry2.rundownEvent).toContainText(in10m);
  await expect(entry2.opTimeUntil).toContainText(in10m);
  await expect(entry2.timelineItem).toContainText(in10m);
  await expect(entry2.timelineNext).toContainText(in10m);
  await expect(entry2.countdownItem).toContainText(in10m);

  await expect(entry3.rundownEvent).toContainText(in20m);
  await expect(entry3.opTimeUntil).toContainText(in20m);
  await expect(entry3.timelineItem).toContainText(in20m);
  await expect(entry3.timelineFollowedBy).toContainText(in20m);
  await expect(entry3.countdownItem).toContainText(in20m);

  await expect(entry4.rundownEvent).toContainText(in30m);
  await expect(entry4.opTimeUntil).toContainText(in30m);
  await expect(entry4.timelineItem).toContainText(in30m);
  await expect(entry4.countdownItem).toContainText(in30m);

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('6h');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  // 2. check after duration change
  await expect(entry2.rundownEvent).toContainText(in6h);
  await expect(entry2.opTimeUntil).toContainText(in6h);
  await expect(entry2.timelineItem).toContainText(in6h);
  await expect(entry2.timelineNext).toContainText(in6h);
  await expect(entry2.countdownItem).toContainText(in6h);

  await expect(entry3.rundownEvent).toContainText(in6h10m);
  await expect(entry3.opTimeUntil).toContainText(in6h10m);
  await expect(entry3.timelineItem).toContainText(in6h10m);
  await expect(entry3.timelineFollowedBy).toContainText(in6h10m);
  await expect(entry3.countdownItem).toContainText(in6h10m);

  await expect(entry4.rundownEvent).toContainText(in6h20m);
  await expect(entry4.opTimeUntil).toContainText(in6h20m);
  await expect(entry4.timelineItem).toContainText(in6h20m);
  await expect(entry4.countdownItem).toContainText(in6h20m);

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('30s');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  await expect(rundown.getByTestId('entry-2').getByTestId('rundown-event')).toContainText(in30s);
  await expect(rundown.getByTestId('entry-3').getByTestId('rundown-event')).toContainText(in10m);
  await expect(rundown.getByTestId('entry-4').getByTestId('rundown-event')).toContainText(in20m);

  // 3. check after final duration change
  await expect(entry2.rundownEvent).toContainText(in30s);
  await expect(entry2.opTimeUntil).toContainText(in30s);
  await expect(entry2.timelineItem).toContainText(in30s);
  await expect(entry2.timelineNext).toContainText(in30s);
  await expect(entry2.countdownItem).toContainText(in30s);

  await expect(entry3.rundownEvent).toContainText(in10m);
  await expect(entry3.opTimeUntil).toContainText(in10m);
  await expect(entry3.timelineItem).toContainText(in10m);
  await expect(entry3.timelineFollowedBy).toContainText(in10m);
  await expect(entry3.countdownItem).toContainText(in10m);

  await expect(entry4.rundownEvent).toContainText(in20m);
  await expect(entry4.opTimeUntil).toContainText(in20m);
  await expect(entry4.timelineItem).toContainText(in20m);
  await expect(entry4.countdownItem).toContainText(in20m);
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

  await expect(editor.getByTestId('entry-2').getByTestId('rundown-event')).toContainText(in10m);
  await expect(editor.getByTestId('entry-3').getByTestId('rundown-event')).toContainText(in20m);
  await expect(editor.getByTestId('entry-4').getByTestId('rundown-event')).toContainText(in30m);

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('6h');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  await expect(editor.getByTestId('entry-2').getByTestId('rundown-event')).toContainText(in6h);
  await expect(editor.getByTestId('entry-3').getByTestId('rundown-event')).toContainText(in6h10m);
  await expect(editor.getByTestId('entry-4').getByTestId('rundown-event')).toContainText(in6h20m);

  await editor.getByTestId('entry-1').getByTestId('time-input-duration').click();
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').fill('30s');
  await editor.getByTestId('entry-1').getByTestId('time-input-duration').press('Enter');

  await expect(editor.getByTestId('entry-2').getByTestId('rundown-event')).toContainText(in30s);
  await expect(editor.getByTestId('entry-3').getByTestId('rundown-event')).toContainText(in10m);
  await expect(editor.getByTestId('entry-4').getByTestId('rundown-event')).toContainText(in20m);
});
