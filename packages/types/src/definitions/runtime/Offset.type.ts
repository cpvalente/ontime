import type { MaybeNumber } from '../../utils/utils.type.js';

/**
 * How far playback is from the delayed plan, in ms
 * a positive value is behind schedule (over), a negative value is ahead (under)
 */
export type Offset = {
  /** Current absolute offset: accounts for planned times, roll and hard outs follow it */
  absolute: number;
  /** Offset since the last reset, the absolute offset when there is none */
  relative: number;
  /*
   * The expected times are in ms from midnight of the current day of the rundown,
   * they go past 24h for a later day
   */
  /** Expected end of the current group */
  expectedGroupEnd: MaybeNumber;
  /** Expected end of the loaded rundown */
  expectedRundownEnd: MaybeNumber;
  /** Expected start of the next flag */
  expectedFlagStart: MaybeNumber;
};
