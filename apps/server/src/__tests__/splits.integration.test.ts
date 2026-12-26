import { isDeepStrictEqual } from 'node:util';

import { type DatabaseModel, type EntryId, type OntimeEntry, type Rundown, isOntimeGroup } from 'ontime-types';

import { parseDatabaseModel } from '../api-data/projects/projects.parser.js';
import { fixtureProjects } from './fixtures/projects/index.js';
import { splits } from './fixtures/splits/index.js';
import { type Conflict, type Edit, type SectionName, type Side, type Unit, nodeIds } from './fixtures/splits/split.js';
import { type TestServer, loadFixtureProject, startTestServer } from './testServer.js';

/** what one side changed since the split, by heal unit, a deleted entry is null */
type SideChanges = {
  entries: Record<EntryId, Partial<OntimeEntry> | null>;
  layouts: Record<Rundown['id'], Layout>;
  sections: Partial<Record<SectionName, unknown>>;
};

/** each changed unit with the time of its last edit, the times heal compares */
type TimedChanges = { [Kind in keyof SideChanges]: Timed<SideChanges[Kind]> };
type Timed<Units> = { [Id in keyof Units]: { at: number; data: Units[Id] } };

/** where each entry sits in a rundown: its order, and the entries of each group, which also fix the flat order */
type Layout = Pick<Rundown, 'order'> & { groups: Record<EntryId, EntryId[]> };

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(() => server.stop());

// loading writes derived fields, so both the base and each side are compared as parsed
const parse = (project: DatabaseModel) => parseDatabaseModel(JSON.parse(JSON.stringify(project))).data;

/** the entry without its revision and its place in the layout, entry.parent and group.entries belong to the layout */
function entryData(entry: OntimeEntry): Partial<OntimeEntry> {
  // not every entry type has each of these
  const anyEntry = entry as OntimeEntry & { revision?: number; parent?: unknown; entries?: unknown };
  const { revision: _revision, parent: _parent, entries: _entries, ...data } = anyEntry;
  return data;
}

/** the section, with the app version masked so snapshots hold across releases */
function sectionData(project: DatabaseModel, name: SectionName): unknown {
  if (name === 'settings') return { ...project.settings, version: '<version>' };
  return project[name];
}

function changesSince(base: DatabaseModel, side: DatabaseModel): SideChanges {
  const changes: SideChanges = { entries: {}, layouts: {}, sections: {} };
  if (!isDeepStrictEqual(Object.keys(base.rundowns).sort(), Object.keys(side.rundowns).sort())) {
    throw new Error('Adding or deleting a rundown during a split is not recorded yet');
  }
  for (const [rundownId, rundown] of Object.entries(side.rundowns)) {
    const baseRundown = base.rundowns[rundownId];
    for (const id of Object.keys(baseRundown.entries)) {
      if (!(id in rundown.entries)) changes.entries[id] = null;
    }
    for (const [id, entry] of Object.entries(rundown.entries)) {
      const baseEntry = baseRundown.entries[id];
      if (!baseEntry || !isDeepStrictEqual(entryData(baseEntry), entryData(entry))) {
        changes.entries[id] = entryData(entry);
      }
    }
    // a delete changes only the entry, the ids it removed from the layout are not a layout change
    const kept = (ids: EntryId[]) => ids.filter((id) => id in rundown.entries);
    const layout = (from: Rundown): Layout => ({
      order: kept(from.order),
      groups: Object.fromEntries(
        Object.values(from.entries)
          .filter(isOntimeGroup)
          .filter((group) => group.id in rundown.entries)
          .map((group) => [group.id, kept(group.entries)]),
      ),
    });
    const sideLayout = layout(rundown);
    if (!isDeepStrictEqual(layout(baseRundown), sideLayout)) changes.layouts[rundownId] = sideLayout;
  }
  const sectionNames = Object.keys(base).filter(
    (key) => key !== 'rundowns' && key !== 'projectId' && key !== 'revision',
  ) as SectionName[];
  for (const name of sectionNames) {
    const data = sectionData(side, name);
    if (!isDeepStrictEqual(sectionData(base, name), data)) changes.sections[name] = data;
  }
  return changes;
}

const servedProject = async (): Promise<DatabaseModel> =>
  parse(await (await server.get('/data/projects/current')).json());

/** each unit in the changes, with the value held for it */
function unitsOf<Value>(changes: { [Kind in keyof SideChanges]: Record<string, Value> }): [Unit, Value][] {
  return [
    ...Object.entries(changes.entries).map(([entry, value]): [Unit, Value] => [{ entry }, value]),
    ...Object.entries(changes.layouts).map(([layout, value]): [Unit, Value] => [{ layout }, value]),
    ...Object.entries(changes.sections).map(([section, value]): [Unit, Value] => [
      { section: section as SectionName },
      value,
    ]),
  ];
}

const unitName = (unit: Unit) =>
  'entry' in unit ? `entry ${unit.entry}` : 'layout' in unit ? `layout ${unit.layout}` : `section ${unit.section}`;

/** applies the edits in order and returns what they changed since the base, with the time of each unit's last edit */
async function applyEdits(base: DatabaseModel, edits: Edit[]): Promise<TimedChanges> {
  const lastEdit = new Map<string, number>();
  let previous = await servedProject();
  expect(unitsOf<unknown>(changesSince(base, previous)), 'the loaded project is the base').toEqual([]);
  for (const { at, method, path, body } of edits) {
    const response = await server.send(method, path, body);
    expect(response.ok, `${method} ${path} ${response.status} ${await response.text()}`).toBe(true);
    const current = await servedProject();
    for (const [unit] of unitsOf<unknown>(changesSince(previous, current))) lastEdit.set(unitName(unit), at);
    previous = current;
  }
  const changes = changesSince(base, previous);
  // a unit that differs from the base was changed by one of the edits
  const timed = <Units extends object>(units: Units, unit: (id: string) => Unit) =>
    Object.fromEntries(
      Object.entries(units).map(([id, data]) => [id, { at: lastEdit.get(unitName(unit(id)))!, data }]),
    ) as Timed<Units>;
  return {
    entries: timed(changes.entries, (entry) => ({ entry })),
    layouts: timed(changes.layouts, (layout) => ({ layout })),
    sections: timed(changes.sections, (section) => ({ section: section as SectionName })),
  };
}

/** the units changed on both sides, each keeping the side with the higher (at, node id) of its last edits */
function conflicts(a: TimedChanges, b: TimedChanges): Conflict[] {
  const onB = new Map(unitsOf<{ at: number }>(b).map(([unit, { at }]) => [unitName(unit), at]));
  return unitsOf<{ at: number }>(a).flatMap(([unit, { at: atA }]): Conflict[] => {
    const atB = onB.get(unitName(unit));
    if (atB === undefined) return [];
    if (atA !== atB) return [{ ...unit, kept: atA > atB ? 'a' : 'b', by: 'newer' }];
    return [{ ...unit, kept: nodeIds.a > nodeIds.b ? 'a' : 'b', by: 'nodeId' }];
  });
}

/** the fields of `side` that differ from `base` */
function changedFields(base: object, side: object): Record<string, unknown> {
  const before = base as Record<string, unknown>;
  return Object.fromEntries(Object.entries(side).filter(([key, value]) => !isDeepStrictEqual(before[key], value)));
}

/**
 * What a reviewer reads: for each changed unit, only what differs from the base
 * A new entry shows its type and title, its place is in the layout
 */
function forSnapshot(base: DatabaseModel, { entries, layouts, sections }: TimedChanges): string {
  const baseEntries: Record<EntryId, OntimeEntry> = Object.assign(
    {},
    ...Object.values(base.rundowns).map((rundown) => rundown.entries),
  );
  const shown = {
    entries: Object.fromEntries(
      Object.entries(entries).map(([id, { at, data }]) => {
        if (data === null) return [id, { at, deleted: true }];
        const baseEntry = baseEntries[id];
        if (!baseEntry)
          return [id, { at, added: { type: data.type, title: 'title' in data ? data.title : undefined } }];
        return [id, { at, changed: changedFields(entryData(baseEntry), data) }];
      }),
    ),
    layouts,
    sections: Object.fromEntries(
      Object.entries(sections).map(([name, { at, data }]) => {
        const before = sectionData(base, name as SectionName);
        if (Array.isArray(data) || typeof data !== 'object' || data === null) return [name, { at, data }];
        return [name, { at, changed: changedFields(before as object, data) }];
      }),
    ),
  };
  // lists of ids on one line, so a reorder reads as a one line diff
  return `${JSON.stringify(shown, null, 2).replace(/\[\s+("[^"\n]*"(?:,\s+"[^"\n]*")*)\s+\]/g, (_match, ids: string) => `[${ids.split(/,\s+/).join(', ')}]`)}\n`;
}

const cases = Object.entries(splits).map(([name, split]) => ({ name, ...split }));

test.each(cases)('$name: $title', async ({ name, base, a, b, expectedHeal }) => {
  const baseProject = parse(fixtureProjects[base]);
  const changes = {} as Record<Side, TimedChanges>;
  for (const [side, edits] of [
    ['a', a],
    ['b', b],
  ] as const) {
    expect(
      edits.map(({ at }) => at),
      'edits are listed in the order they were made',
    ).toEqual(edits.map(({ at }) => at).sort((x, y) => x - y));
    await loadFixtureProject(server, base, `${name}-${side}`);
    changes[side] = await applyEdits(baseProject, edits);
    await expect(forSnapshot(baseProject, changes[side])).toMatchFileSnapshot(
      `fixtures/__snapshots__/splits/${name}.${side}.json`,
    );
  }

  // the conflicts are exactly the units changed on both sides, each kept by its later edit
  const byUnit = (x: Conflict, y: Conflict) => unitName(x).localeCompare(unitName(y));
  expect(conflicts(changes.a, changes.b).sort(byUnit)).toEqual([...expectedHeal.conflicts].sort(byUnit));
});
