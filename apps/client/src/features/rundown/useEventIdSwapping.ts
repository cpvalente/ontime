import { create } from 'zustand';

interface EventIdSwappingStore {
  selectedEventId: string | null;
  /** the rundown the event belongs to, an event can only swap with one of the same rundown */
  rundownId: string | null;
  setSelectedEventId: (newEventId: string, rundownId: string) => void;
  clearSelectedEventId: () => void;
}

export const useEventIdSwapping = create<EventIdSwappingStore>((set) => ({
  selectedEventId: null,
  rundownId: null,
  setSelectedEventId: (newEventId, rundownId) => set(() => ({ selectedEventId: newEventId, rundownId })),
  clearSelectedEventId: () => set(() => ({ selectedEventId: null, rundownId: null })),
}));

/** The event marked for swap, if it belongs to the given rundown: events of other rundowns are no swap target */
export function selectSwapEventId(state: EventIdSwappingStore, rundownId: string): string | null {
  return state.rundownId === rundownId ? state.selectedEventId : null;
}
