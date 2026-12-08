// runtime utils
export { validatePlayback } from './src/validate-action/validatePlayback.js';
export { isKnownTimerType, validateTimeStrategy } from './src/validate-events/validateEvent.js';
export { calculateDuration, calculateEnd, getLinkedTimes, validateTimes } from './src/validate-times/validateTimes.js';

// rundown utils
export { getCueCandidate } from './src/cue-utils/cueUtils.js';
export { generateId } from './src/generate-id/generateId.js';
export {
  addToRundown,
  getEventWithId,
  getFirstEvent,
  getFirstNormal,
  getFirstGroupNormal,
  getInsertAfterId,
  getLastEvent,
  getLastEventNormal,
  getLastNormal,
  getLastGroupNormal,
  getNextGroupNormal,
  getNextEvent,
  getNextEventNormal,
  getNextNormal,
  getPreviousEventNormal,
  getPreviousNormal,
  getPreviousGroupNormal,
  resolveInsertParent,
  swapEventData,
} from './src/rundown-utils/rundownUtils.js';
export { getFirstRundown, validateRundownTitle } from './src/rundown/rundown.utils.js';
export {
  event as eventDef,
  group as groupDef,
  milestone as milestoneDef,
} from './src/rundown-utils/entryDefinitions.js';
export { createDelay, createEvent, createGroup, createMilestone, makeString } from './src/rundown-utils/entryUtils.js';

// time format utils
export {
  dayInMs,
  maxDuration,
  MILLIS_PER_HOUR,
  MILLIS_PER_MINUTE,
  MILLIS_PER_SECOND,
  millisToSeconds,
  secondsInMillis,
} from './src/date-utils/conversionUtils.js';
export { isISO8601, isTimeString } from './src/date-utils/isTimeString.js';
export {
  formatFromMillis,
  millisToString,
  pad,
  removeLeadingZero,
  removeSeconds,
  removeTrailingZero,
} from './src/date-utils/timeFormatting.js';
export { getEventVariance, getReportTimePosition } from './src/report-utils/reportUtils.js';
export { parseTimeInput } from './src/date-utils/parseTimeInput.js';
export { parseUserTime } from './src/date-utils/parseUserTime.js';
export { checkRegex, regex } from './src/regex-utils/checkRegex.js';
export { isColourHex } from './src/regex-utils/isColourHex.js';
export { splitWhitespace } from './src/regex-utils/splitWhitespace.js';

export {
  customFieldLabelToKey,
  customFieldTypes,
  findCustomField,
  findCustomFieldOption,
  getCustomFieldsByKey,
  maxCustomFieldOptionLength,
  sanitiseCustomFieldOptions,
  sortCustomFields,
  validateCustomFieldLabel,
  validateCustomFieldOptions,
} from './src/customField-utils/customFieldUtils.js';

// helpers from externals
export { deepmerge } from './src/externals/deepmerge.js';

// array utils
export { deleteAtIndex, insertAtIndex, mergeAtIndex, reorderArray } from './src/common/arrayUtils.js';
// object utils
export { getPropertyFromPath, isObjectEmpty, withoutUndefinedValues, isValueOfEnum } from './src/common/objectUtils.js';

// generic utilities
export { getErrorMessage } from './src/generic/generic.js';
export { obfuscate, unobfuscate } from './src/generic/generic.js';
export { isNumeric } from './src/types/types.js';

// model validation
export { validateEndAction, validateTimerType } from './src/validate-events/validateEvent.js';

// feature business logic

export {
  getDelayedEnd,
  getDelayedStart,
  getExpectedStart,
  getExpectedEnd,
  getExpectedScheduleTimes,
  getScheduleShift,
} from './src/date-utils/getExpected.js';
export { absorbDelay } from './src/date-utils/absorbDelay.js';
export { getLinksToLoaded, type LinkToLoaded } from './src/date-utils/getLinksToLoaded.js';

// feature business logic - rundown
export { checkIsNow } from './src/date-utils/checkIsNow.js';
export { checkIsNextDay } from './src/date-utils/checkIsNextDay.js';
export { getTimeFrom } from './src/date-utils/getTimeFrom.js';
export { isNewLatest } from './src/date-utils/isNewLatest.js';
export { placeEvent, startPosition, type RundownPosition } from './src/rundown-utils/placeEvent.js';
export { getGroupSpan } from './src/rundown-utils/getGroupSpan.js';
export { placeWithChange } from './src/rundown-utils/placeWithChange.js';
export { getGroupFitDuration } from './src/rundown-utils/getGroupFitDuration.js';

// feature business logic - custom views
export { getCustomViewSlug, isCustomViewTarget, isValidCustomViewSlug } from './src/custom-views/customViews.js';

// feature business logic - spreadsheet import
export {
  type ImportCustom,
  type ImportMap,
  type ImportOptions,
  defaultImportMap,
  isImportMap,
} from './src/feature/spreadsheet-import/spreadsheetImport.js';

export { isPlaybackActive } from './src/playback-utils/playbackstate.js';

// aux timers
export { auxTimerNameMaxLength, sanitiseAuxTimerNames } from './src/aux-timer-utils/auxTimerUtils.js';

// timer phases
export {
  defaultPhaseThresholds,
  formatPhaseThreshold,
  parsePhaseOverride,
  parsePhaseThresholdInput,
  parsePhaseTimeInput,
  parsePhaseThresholds,
  resolvePhaseThresholds,
} from './src/phase-thresholds/phaseThresholds.js';
// what a timer shows
export { countAuxTimer, countTimer } from './src/timer/countTimer.js';
export { getTimerPhase } from './src/timer/getTimerPhase.js';

export { defaultRundownDefaults } from './src/rundown-defaults/rundownDefaults.js';

// teleprompter
export {
  anchorAtRow,
  eventAtRow,
  makeTeleprompterLayout,
  rowOfAnchor,
  type TeleprompterLayout,
} from './src/teleprompter/teleprompterPosition.js';
export {
  customFieldOfScriptSource,
  defaultTeleprompterSettings,
  renameScriptSource,
  scriptSourceOfCustomField,
  teleprompterCharsPerLine,
} from './src/teleprompter/teleprompterSettings.js';
export {
  applyTransportCommand,
  describeSync,
  describeTransport,
  reanchorTransport,
  settle,
  syncPositionAt,
  type TeleprompterCommand,
  type TeleprompterTransportCommand,
} from './src/teleprompter/teleprompterTransport.js';

//Colour
export {
  colourToHex,
  cssOrHexToColour,
  hexToColour,
  isLightColour,
  mixColours,
  CssColours,
} from './src/colour/colour.utils.js';

// automation utils
export {
  evaluateCondition,
  isBooleanEquals,
  isContained,
  isEquivalent,
  isGreaterThan,
  isLessThan,
  testConditions,
} from './src/automation-utils/filterConditions.js';
