import { selectSwapEventId, useEventIdSwapping } from '../useEventIdSwapping';

describe('selectSwapEventId', () => {
  beforeEach(() => {
    useEventIdSwapping.getState().clearSelectedEventId();
  });

  it('offers the marked event as a swap target in its own rundown', () => {
    useEventIdSwapping.getState().setSelectedEventId('event-1', 'rundown-a');
    expect(selectSwapEventId(useEventIdSwapping.getState(), 'rundown-a')).toBe('event-1');
  });

  it('does not offer an event marked in another rundown', () => {
    useEventIdSwapping.getState().setSelectedEventId('event-1', 'rundown-a');
    expect(selectSwapEventId(useEventIdSwapping.getState(), 'rundown-b')).toBeNull();
  });
});
