import { OntimeEvent, TimerState } from 'ontime-types';
import { MILLIS_PER_HOUR } from 'ontime-utils';

import { getFormattedEventData } from '../studioTimers.utils';

const event = { title: 'Keynote', custom: { speaker: 'Alex' } } as unknown as OntimeEvent;
const timer = { current: 1000, startedAt: 0, expectedFinish: MILLIS_PER_HOUR } as TimerState;

describe('getFormattedEventData()', () => {
  it('shows a custom field as the main text', () => {
    expect(getFormattedEventData(event, timer, 'custom-speaker' as keyof OntimeEvent).title).toBe('Alex');
  });

  it('has no expected end in overtime, when it would be in the past', () => {
    expect(getFormattedEventData(event, timer, null).expectedEnd).toBe('01:00');
    expect(getFormattedEventData(event, { ...timer, current: -1000 }, null).expectedEnd).toBeNull();
  });

  it('shows the timer without leading zeros', () => {
    expect(getFormattedEventData(event, { ...timer, current: MILLIS_PER_HOUR / 2 }, null).timer).toBe('30:00');
    expect(getFormattedEventData(event, { ...timer, current: MILLIS_PER_HOUR }, null).timer).toBe('01:00:00');
    expect(getFormattedEventData(null, { ...timer, current: null }, null).timer).toBe('––:––');
  });
});
