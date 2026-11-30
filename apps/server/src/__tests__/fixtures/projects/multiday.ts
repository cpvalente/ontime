import { makeFixtureEvent, makeFixtureProject, makeFixtureRundown } from './fixtureProject.js';

/** an overnight show, running into the second and third day */
export const multiday = makeFixtureProject('Multiday', [
  makeFixtureRundown('main', 'Overnight', [
    makeFixtureEvent('a', 'Evening', '22:00', 60),
    // crosses midnight
    makeFixtureEvent('b', 'Late show', '23:00', 120),
    makeFixtureEvent('c', 'After midnight', '01:00', 60),
    // starts before the previous start, so a day later
    makeFixtureEvent('d', 'Next evening', '20:00', 300),
    makeFixtureEvent('e', 'Third day', '02:00', 60),
  ]),
]);
