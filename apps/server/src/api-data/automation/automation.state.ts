import { Offset, RuntimeStore } from 'ontime-types';

/** The runtime store with the one offset users see, the offset from the plan stays in the runtime */
export type AutomationState = Omit<RuntimeStore, 'offset'> & {
  offset: Omit<Offset, 'absolute' | 'relative'> & { current: number };
};

export function toAutomationState({ offset, ...store }: RuntimeStore): AutomationState {
  const { relative, expectedGroupEnd, expectedRundownEnd, expectedFlagStart } = offset;
  return { ...store, offset: { current: relative, expectedGroupEnd, expectedRundownEnd, expectedFlagStart } };
}
