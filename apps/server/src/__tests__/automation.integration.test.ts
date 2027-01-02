import type { AutomationSettings, AutomationUsage, ProjectRundownsList, Rundown } from 'ontime-types';

import { startTestServer } from './testServer.js';

test('editing an automation which does not exist answers 404 with the reason', { timeout: 15_000 }, async () => {
  const server = await startTestServer();
  onTestFinished(() => server.stop());

  const response = await server.send('PUT', '/data/automations/automation/missing', {
    title: 'House lights',
    triggers: ['onStart'],
    filter: { rule: 'all', conditions: [] },
    outputs: [],
  });

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ message: 'Automation with id missing not found' });
});

test('an automation is removed from the events of one rundown, or of every rundown', { timeout: 15_000 }, async () => {
  const server = await startTestServer();
  onTestFinished(() => server.stop());
  const automation = { title: 'QLab GO', triggers: [], filter: { rule: 'all', conditions: [] }, outputs: [] };
  const { id } = await (await server.send('POST', '/data/automations/automation', automation)).json();
  for (const title of ['Morning', 'Evening']) await server.send('POST', '/data/rundowns', { title });
  const { rundowns }: ProjectRundownsList = await (await server.get('/data/rundowns')).json();
  const [morning, evening] = ['Morning', 'Evening'].map((title) => rundowns.find((r) => r.title === title)!.id);
  for (const rundownId of [morning, evening]) {
    const event = await (await server.send('POST', `/data/rundowns/${rundownId}/entry`, { type: 'event' })).json();
    const triggers = [{ id: 'trigger', cycle: 'onStart', automationId: id }];
    await server.send('PUT', `/data/rundowns/${rundownId}/entry`, { id: event.id, triggers });
  }
  const usedIn = async () => {
    const usage: AutomationUsage = await (await server.get(`/data/automations/automation/${id}/usage`)).json();
    return usage.map(({ rundownId }) => rundownId);
  };
  expect(await usedIn()).toEqual([morning, evening]);
  expect(await (await server.get('/data/automations/usage')).json()).toMatchObject({
    [id]: [
      { rundownId: morning, title: 'Morning', eventCount: 1 },
      { rundownId: evening, title: 'Evening', eventCount: 1 },
    ],
  });

  const readRevision = async (rundownId: string) =>
    (await (await server.get(`/data/rundowns/${rundownId}`)).json()).revision;
  const eveningRevision = await readRevision(evening);

  await server.send('DELETE', `/data/automations/automation/${id}/triggers?rundownId=${morning}`);
  expect(await usedIn()).toEqual([evening]);

  expect(await readRevision(evening)).toBe(eveningRevision);
  const morningRevision = await readRevision(morning);

  await server.send('DELETE', `/data/automations/automation/${id}/triggers`);
  expect(await usedIn()).toEqual([]);
  // a rundown which does not use the automation is left alone
  expect(await readRevision(morning)).toBe(morningRevision);
});

test(
  'deleting an automation an event uses is refused, unless it is also removed from the event',
  { timeout: 15_000 },
  async () => {
    const server = await startTestServer();
    onTestFinished(() => server.stop());
    const automation = { title: 'QLab GO', triggers: [], filter: { rule: 'all', conditions: [] }, outputs: [] };
    const { id } = await (await server.send('POST', '/data/automations/automation', automation)).json();
    const { rundowns }: ProjectRundownsList = await (
      await server.send('POST', '/data/rundowns', { title: 'Matinee' })
    ).json();
    const rundownId = rundowns.find(({ title }) => title === 'Matinee')!.id;
    const event = await (await server.send('POST', `/data/rundowns/${rundownId}/entry`, { type: 'event' })).json();
    const triggers = [{ id: 'trigger', cycle: 'onStart', automationId: id }];
    await server.send('PUT', `/data/rundowns/${rundownId}/entry`, { id: event.id, triggers });

    const refused = await server.send('DELETE', `/data/automations/automation/${id}`);
    expect(refused.status).toBe(409);
    expect((await refused.json()).message).toContain('Matinee');

    const deleted = await server.send('DELETE', `/data/automations/automation/${id}?removeFromEvents=true`);
    expect(deleted.status).toBe(204);
    const { automations }: AutomationSettings = await (await server.get('/data/automations')).json();
    expect(automations).not.toHaveProperty(id);
    const rundown: Rundown = await (await server.get(`/data/rundowns/${rundownId}`)).json();
    expect(rundown.entries[event.id]).toMatchObject({ triggers: [] });
  },
);

test('testing an output sends it, and refuses one which is not valid', { timeout: 15_000 }, async () => {
  const server = await startTestServer();
  onTestFinished(() => server.stop());
  const output = { type: 'ontime', action: 'message-set', text: 'Two minutes', visible: true };

  expect((await server.send('POST', '/data/automations/test', { ...output, text: 2 })).status).toBe(422);
  expect((await server.send('POST', '/data/automations/test', output)).status).toBe(200);

  await vi.waitFor(async () => {
    const { payload } = await (await server.get('/api/poll')).json();
    expect(payload.message.timer).toMatchObject({ text: 'Two minutes', visible: true });
  });
});
