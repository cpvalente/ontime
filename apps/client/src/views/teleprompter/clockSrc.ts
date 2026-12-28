import { dayInMs } from 'ontime-utils';

import { getPublishedClock } from '../../common/stores/runtime';

/** A server clock this far from the one counted locally has drifted, closer is the delay of the network */
const driftToleranceMs = 50;

/** The last server clock adopted, and when it was true */
let baseline = getPublishedClock();

/**
 * Now, as the server's time of day, which the teleprompter transport is timed against
 * Every Ontime client shares the server clock, so every screen calculates the same line
 */
export function serverNow(): number {
  const published = getPublishedClock();
  // the server publishes its time of day every second, which arrives with a different delay each time
  const drift = Math.abs(published.clock - published.trueAt - (baseline.clock - baseline.trueAt)) % dayInMs;
  // a day apart is the same time of day, just after midnight on either side
  if (Math.min(drift, dayInMs - drift) > driftToleranceMs) {
    baseline = published;
  }
  return (baseline.clock + performance.now() - baseline.trueAt) % dayInMs;
}

/** Now, as the browser's time of day in UTC, which a view playing on its own times its transport against */
export function localNow(): number {
  return (performance.timeOrigin + performance.now()) % dayInMs;
}
