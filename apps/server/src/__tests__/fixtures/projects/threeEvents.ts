import { makeFixtureEvent, makeFixtureProject, makeFixtureRundown } from './fixtureProject.js';

/** the smallest show, three events back to back */
export const threeEvents = makeFixtureProject('Three events', [
  makeFixtureRundown('main', 'Main', [
    makeFixtureEvent('a', 'Doors', '09:00', 10),
    makeFixtureEvent('b', 'Keynote', '09:10', 20),
    makeFixtureEvent('c', 'Panel', '09:30', 30),
  ]),
]);
