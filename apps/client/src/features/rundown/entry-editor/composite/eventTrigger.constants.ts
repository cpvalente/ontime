import { TimerLifeCycle } from 'ontime-types';

export const eventTriggerOptions: TimerLifeCycle[] = [
  TimerLifeCycle.onLoad,
  TimerLifeCycle.onStart,
  TimerLifeCycle.onPause,
  TimerLifeCycle.onResume,
  TimerLifeCycle.onFinish,
  TimerLifeCycle.onWarning,
  TimerLifeCycle.onDanger,
];
