import {
  type OntimeEntry,
  type ProjectFileListResponse,
  type Rundown,
  type RuntimeStore,
  Playback,
} from 'ontime-types';

import { splits } from './fixtures/splits/index.js';
import type { Edit, Split } from './fixtures/splits/split.js';
import { type TestServer, createDataDir, currentRundown, loadFixtureProject, startTestServer } from './testServer.js';

/**
 * Merge gates for the sync PRs, written before the build. Remove `.skip` in the PR that makes a gate pass
 * The gates state what an operator sees, not how the link works: the placeholders below are the only missing pieces,
 * and the implementation may change how they are done, including who dials whom and how a restarted server rejoins
 */

/** links the two, the reference's project is the source, resolves once the follower holds it */
async function link(_peers: { reference: TestServer; follower: TestServer }): Promise<void> {
  throw new Error('Linking needs sync PR A, which is not built');
}

/** resolves once the two are linked, linking again if the link did not come back by itself after a restart */
async function ensureLinked(_peers: { reference: TestServer; follower: TestServer }): Promise<void> {
  throw new Error('Linking needs sync PR A, which is not built');
}

/** what the two must agree on: revisions count a server's own saves, so a mirror may differ in them */
async function sharedRundown(server: TestServer) {
  const { id, order, flatOrder, entries } = await currentRundown(server);
  return JSON.parse(
    JSON.stringify({ id, order, flatOrder, entries }, (key, value) => (key === 'revision' ? undefined : value)),
  );
}

async function isPlaying(server: TestServer): Promise<boolean> {
  const { payload }: { payload: RuntimeStore } = await (await server.get('/api/poll')).json();
  return payload.timer.playback === Playback.Play;
}

const entryTitle = async (server: TestServer, id: string) =>
  ((await currentRundown(server)).entries[id] as OntimeEntry & { title: string }).title;

async function editTitle(server: TestServer, id: string, title: string) {
  const response = await server.send('PUT', '/data/rundowns/main/entry', { id, title });
  expect(response.status).toBeLessThan(300);
}

async function sendEdits(server: TestServer, edits: Edit[]) {
  for (const { method, path, body } of edits) {
    expect((await server.send(method, path, body)).status, `${method} ${path}`).toBeLessThan(300);
  }
}

/**
 * Every field a side's PUT set is in the final entry, unless the entry was edited on both sides:
 * then it is whole the version of the side heal keeps, and the other side's fields are gone
 * Which side that is follows the order the test made the edits in, not the splits' `at`
 */
function expectEditsKept(final: Rundown, split: Split) {
  const conflicted = new Map(split.expectedHeal.conflicts.flatMap((c) => ('entry' in c ? [[c.entry, c.kept]] : [])));
  for (const side of ['a', 'b'] as const) {
    for (const { method, body } of split[side]) {
      const { id, ...fields } = (body ?? {}) as { id: string };
      if (method !== 'PUT') continue;
      const kept = conflicted.get(id) ?? side;
      for (const [field, value] of Object.entries(fields)) {
        const actual = (final.entries[id] as unknown as Record<string, unknown>)[field];
        if (kept === side) expect(actual).toEqual(value);
        else expect(actual).not.toEqual(value);
      }
    }
  }
}

/** two servers with separate data folders */
async function startPair() {
  const reference = await startTestServer();
  onTestFinished(() => reference.stop());
  const followerDataDir = await createDataDir();
  const follower = await startTestServer({ dataDir: followerDataDir });
  onTestFinished(() => follower.stop());
  return { reference, follower, followerDataDir };
}

// a restart loads the full server module graph again, and a link takes a while to settle
const waitFor = { timeout: 10_000 };

// each start loads the full server module graph, which takes a few seconds on slower machines
describe('sync gates', { timeout: 60_000 }, () => {
  // a mirror is only a mirror if the follower holds what the reference has, apart from its own projects
  test.skip('linking shows the reference project on the follower as a "(linked)" project, equal to it', async () => {
    const { reference, follower } = await startPair();
    await loadFixtureProject(reference, 'allEntryTypes');
    await loadFixtureProject(follower, 'threeEvents');

    await link({ reference, follower });

    const projects: ProjectFileListResponse = await (await follower.get('/data/db/all')).json();
    expect(projects.files.find((file) => file.id === projects.loadedProjectId)?.name).toMatch(/\(linked\)/);
    expect(JSON.stringify(projects.files)).toContain('threeEvents');
    expect(await sharedRundown(follower)).toEqual(await sharedRundown(reference));
  });

  // the follower is the side where forwarding can go wrong, so it edits first
  test.skip('an edit on either side shows on both', async () => {
    const { reference, follower } = await startPair();
    await loadFixtureProject(reference, 'threeEvents');
    await link({ reference, follower });
    const [first, second] = (await currentRundown(reference)).flatOrder;

    for (const [editor, id, title] of [
      [follower, first, 'Edited on the follower'],
      [reference, second, 'Edited on the reference'],
    ] as const) {
      await editTitle(editor, id, title);
      await vi.waitFor(async () => {
        expect(await entryTitle(reference, id)).toBe(title);
        expect(await entryTitle(follower, id)).toBe(title);
      }, waitFor);
    }
  });

  // a follower which plays a second late is not showing the same time
  test.skip('starting on the reference runs the follower within 50 ms', async () => {
    const { reference, follower } = await startPair();
    await loadFixtureProject(reference, 'threeEvents');
    await link({ reference, follower });
    expect(await isPlaying(follower)).toBe(false);

    const started = Date.now();
    expect((await reference.get('/api/start/index/1')).status).toBe(202);
    // polling over HTTP costs a few ms of its own, which the bound allows for
    const poll = 5;
    await vi.waitFor(async () => expect(await isPlaying(follower)).toBe(true), { timeout: 50 + poll, interval: poll });
    expect(Date.now() - started).toBeLessThanOrEqual(50 + poll);
  });

  // a laptop which was off while the other kept editing is the commonest split, restarting must heal it
  describe.skip.each(['oneSideEdits', 'sameEntryDifferentFields'] as const)(
    'both sides edited while apart, the follower restarted on its folder: %s',
    (name) => {
      const split: Split = splits[name];

      test('both converge to the expected result', async () => {
        const { reference, follower, followerDataDir } = await startPair();
        await loadFixtureProject(reference, split.base);
        await link({ reference, follower });

        // the reference edits first, so it is the older change when both edited the same unit
        await follower.stop();
        await sendEdits(reference, split.a);
        await reference.stop();
        const followerAgain = await startTestServer({ dataDir: followerDataDir });
        onTestFinished(() => followerAgain.stop());
        await sendEdits(followerAgain, split.b);
        const referenceAgain = await startTestServer();
        onTestFinished(() => referenceAgain.stop());

        await ensureLinked({ reference: referenceAgain, follower: followerAgain });
        await vi.waitFor(
          async () => expect(await sharedRundown(followerAgain)).toEqual(await sharedRundown(referenceAgain)),
          waitFor,
        );
        expectEditsKept(await currentRundown(referenceAgain), split);
      });
    },
  );
});
