import type { MaybeNumber } from '../../utils/utils.type.js';

/**
 * Offset represents our current position in relation to the planned time
 * a positive value means that we have added extra time to the expected end
 * aka behind schedule
 */
export type Offset = {
  /** Current absolute offset: accounts for planned times, roll and hard outs follow it */
  absolute: number;
  /** Offset since the last reset, the absolute offset when there is none */
  relative: number;
  /** Expected end of the current group: a time of day, plus a day for each later rundown day */
  expectedGroupEnd: MaybeNumber;
  /** Expected end of the loaded rundown: a time of day, plus a day for each later rundown day */
  expectedRundownEnd: MaybeNumber;
  /** Expected start of the next flag: a time of day, plus a day for each later rundown day */
  expectedFlagStart: MaybeNumber;
};
