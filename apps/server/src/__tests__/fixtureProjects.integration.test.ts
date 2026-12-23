import type { DatabaseModel } from 'ontime-types';

import { parseDatabaseModel } from '../api-data/projects/projects.parser.js';
import { fixtureProjects } from './fixtures/projects/index.js';
import { makeLargeProject } from './fixtures/projects/largeProject.js';
import { type TestServer, startTestServer, uploadProject } from './testServer.js';

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(() => server.stop());

const projects: [string, DatabaseModel][] = [...Object.entries(fixtureProjects), ['largeProject', makeLargeProject()]];

// loading derives times into the stored rundown, so both sides are compared as parsed
// saving the derived times can count a revision
// the fixtures share an id, and an upload whose id is in use gets a new one
test.each(projects)('the %s fixture loads and is served back as the same project', async (name, project) => {
  await uploadProject(server, project, name);
  const served: DatabaseModel = await (await server.get('/data/projects/current')).json();
  expect(parseDatabaseModel(served).data).toEqual({
    ...parseDatabaseModel(structuredClone(project)).data,
    projectId: expect.any(String),
    revision: expect.any(Number),
  });
});
