import { join } from 'node:path';

import { type Instant, runtimeStorePlaceholder } from 'ontime-types';

import { parseDatabaseModel } from '../../api-data/projects/projects.parser.js';
import { rundownCache } from '../../api-data/rundown/rundown.dao.js';
import { getFileToRead, initPersistence } from '../../classes/data-provider/DataProvider.js';
import * as timeCore from '../../lib/time-core/timeCore.js';
import { parseRestorePoint } from '../../services/restore-service/restore.parser.js';
import { restoreService } from '../../services/restore-service/restore.service.js';
import { runtimeService } from '../../services/runtime-service/runtime.service.js';
import { eventStore } from '../../stores/EventStore.js';
import * as runtimeState from '../../stores/runtimeState.js';
import { fixtureProjectId } from './projects/fixtureProject.js';
import { fixtureProjects } from './projects/index.js';
import { type FixtureRestorePoint, restorePoints } from './restorePoints.js';
import { formatMillis, formatTable } from './snapshotFormat.js';

/** the private method the timer interval calls on every update, typed from the service so a signature change fails here */
type TimerUpdate = { checkTimerUpdate: (typeof runtimeService)['checkTimerUpdate'] };

const timeOf = (instant: Instant) => formatMillis(instant - new Date(instant).setHours(0, 0, 0, 0));

function sample(label: string): string[] {
  const { timer, offset, eventNow, eventNext, rundown, _timer } = runtimeState.getState();
  return [
    label,
    timer.playback,
    formatMillis(timer.current),
    formatMillis(timer.secondaryTimer),
    formatMillis(offset.absolute),
    formatMillis(offset.relative),
    eventNow?.id ?? '-',
    eventNext?.id ?? '-',
    timer.phase,
    _timer.hasFinished ? 'yes' : 'no',
    String(rundown.currentDay),
    formatMillis(rundown.actualGroupStart),
  ];
}

/**
 * Resumes from the restore point as the app does at startup, then runs the timer at every given step
 * Each step is one timer update at that instant, with the clock `late` ms after it
 */
async function resume(point: FixtureRestorePoint, every: number, late = 0): Promise<Map<number, string[]>> {
  const { data } = parseDatabaseModel(structuredClone(fixtureProjects[point.project]));
  await initPersistence(join(process.env.ONTIME_DATA!, 'restorePoints.json'), data);
  vi.setSystemTime(point.from);
  rundownCache.init(data.rundowns.main, data.customFields);
  runtimeService.init(point.restore);
  // the samples are the only updates
  runtimeService.timer.stop();
  const timers = vi.getTimerCount();

  const samples = new Map([[-1, sample('resume')]]);
  for (let step = 0; step < point.count; step += every) {
    const at = (point.from + step * point.step) as Instant;
    vi.setSystemTime(at + late);
    // as the timer interval does on every update
    (runtimeService as unknown as TimerUpdate).checkTimerUpdate(runtimeState.update(at), at);
    samples.set(step, sample(timeOf(at)));
    // nothing was left to run outside the samples
    expect(vi.getTimerCount()).toBe(timers);
  }
  return samples;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(restoreService, 'save').mockResolvedValue();
  eventStore.init(structuredClone(runtimeStorePlaceholder));
});

afterEach(async () => {
  runtimeService.shutdown();
  runtimeService.stop();
  runtimeState.clearState(timeCore.now());
  await getFileToRead();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const header = [
  'at',
  'playback',
  'current',
  'secondary',
  'offset',
  'relative',
  'now',
  'next',
  'phase',
  'finished',
  'day',
  'group start',
];

describe.each(Object.entries(restorePoints))('resuming from %s', (name, point) => {
  test('gives the same timer at each instant', async () => {
    const samples = await resume(point, 1);
    await expect(`${formatTable([header, ...samples.values()])}\n`).toMatchFileSnapshot(
      `__snapshots__/resume/${name}.txt`,
    );
  });

  // the timer reads the instant it is given, not the clock, and finds an end it stepped over
  test('gives the same timer when updated less often and late', async () => {
    const every = await resume(point, 1);
    runtimeService.shutdown();
    runtimeState.clearState(timeCore.now());
    const fewer = await resume(point, 3, 7);
    for (const [step, values] of fewer) expect(values, `step ${step}`).toEqual(every.get(step));
  });

  test('saves the state it resumed, which reads back the same', async () => {
    await resume(point, 1);
    const saved = vi.mocked(restoreService.save).mock.lastCall![0];
    const restorePoint = { runtime: { ...saved, projectId: fixtureProjectId }, savedAt: point.from };
    expect(parseRestorePoint(JSON.parse(JSON.stringify(restorePoint)))?.runtime).toEqual({
      ...point.restore,
      projectId: fixtureProjectId,
    });
  });
});
