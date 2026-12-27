import { TimerLifeCycle } from 'ontime-types';

export const lifecycleLabels: Record<TimerLifeCycle, string> = {
  [TimerLifeCycle.onLoad]: 'On load',
  [TimerLifeCycle.onStart]: 'On start',
  [TimerLifeCycle.onPlay]: 'On play',
  [TimerLifeCycle.onPause]: 'On pause',
  [TimerLifeCycle.onStop]: 'On stop',
  [TimerLifeCycle.onClock]: 'Every second',
  [TimerLifeCycle.onUpdate]: 'On timer update',
  [TimerLifeCycle.onFinish]: 'On finish',
  [TimerLifeCycle.onWarning]: 'On warning',
  [TimerLifeCycle.onDanger]: 'On danger',
};

export function getLifecycleLabel(cycle: TimerLifeCycle | string): string {
  return lifecycleLabels[cycle as TimerLifeCycle] ?? cycle;
}
