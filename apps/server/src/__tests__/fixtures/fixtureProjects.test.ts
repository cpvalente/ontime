import { type DatabaseModel, type Rundown, isOntimeDelay, isOntimeEvent, isOntimeGroup } from 'ontime-types';

import { parseDatabaseModel } from '../../api-data/db/db.parser.js';
import { processRundown } from '../../api-data/rundown/rundown.dao.js';
import { fixtureProjects } from './projects/index.js';
import { makeLargeProject } from './projects/largeProject.js';
import { formatMillis, formatTable } from './snapshotFormat.js';

const parse = (project: DatabaseModel) => parseDatabaseModel(structuredClone(project));

/** the times and order the rundown derives for its entries */
function formatMetadata(rundown: Rundown, project: DatabaseModel): string {
  const metadata = processRundown(rundown, project.customFields);
  const rows = metadata.flatEntryOrder.map((id) => {
    const entry = metadata.entries[id];
    const parent = 'parent' in entry && entry.parent ? entry.parent : '-';
    if (isOntimeEvent(entry)) {
      const times = [entry.timeStart, entry.timeEnd].map(formatMillis);
      return [
        id,
        entry.type,
        ...times,
        String(entry.dayOffset),
        formatMillis(entry.delay),
        formatMillis(entry.gap),
        parent,
      ];
    }
    if (isOntimeGroup(entry)) {
      return [id, entry.type, formatMillis(entry.timeStart), formatMillis(entry.timeEnd), '-', '-', '-', parent];
    }
    const duration = isOntimeDelay(entry) ? formatMillis(entry.duration) : '-';
    return [id, entry.type, '-', '-', '-', duration, '-', parent];
  });
  const summary = [
    `rundown ${rundown.id}`,
    `playable ${metadata.playableEventOrder.join(' ')}`,
    `total ${formatMillis(metadata.totalDuration)}`,
    `delay ${formatMillis(metadata.totalDelay)}`,
    `days ${metadata.totalDays}`,
    `flags ${metadata.flags.join(' ') || '-'}`,
  ].join(' · ');
  return `${summary}\n${formatTable([['id', 'type', 'start', 'end', 'day', 'delay', 'gap', 'parent'], ...rows])}\n`;
}

const { needsRepair: _needsRepair, ...validProjects } = fixtureProjects;

// built from the current factories, a valid project parses to itself: nothing repaired, migrated or dropped
test.each(Object.entries({ ...validProjects, largeProject: makeLargeProject() }))(
  'the %s fixture parses to itself',
  (_name, project) => {
    expect(parse(project)).toEqual({ data: project, errors: [], migrated: false });
  },
);

test.each(Object.entries(fixtureProjects))(
  'the %s fixture derives the same rundown metadata',
  async (name, project) => {
    const { data } = parse(project);
    const metadata = Object.values(data.rundowns).map((rundown) => formatMetadata(rundown, data));
    await expect(metadata.join('\n')).toMatchFileSnapshot(`__snapshots__/metadata/${name}.txt`);
  },
);

test('the needsRepair fixture reports each repair and keeps the entries it can place', async () => {
  const { data, errors } = parse(fixtureProjects.needsRepair);
  await expect(`${JSON.stringify(errors, null, 2)}\n`).toMatchFileSnapshot('__snapshots__/repair/needsRepair.json');
  expect(Object.keys(data.rundowns.main.entries).sort()).toEqual(['kept', 'nested', 'outer']);
});

test('the large project is larger than one websocket message', () => {
  const project = makeLargeProject();
  expect(Object.keys(project.rundowns.main.entries)).toHaveLength(2000 + 100);
  expect(JSON.stringify(project).length).toBeGreaterThan(256 * 1024);
});
