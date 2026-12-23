import { startTestServer } from './testServer.js';

test('editing an automation which does not exist answers 404 with the reason', { timeout: 15_000 }, async () => {
  const server = await startTestServer();
  onTestFinished(() => server.stop());

  const response = await server.send('PUT', '/data/automations/automation/missing', {
    title: 'House lights',
    triggers: [{ cycle: 'onStart' }],
    filter: { rule: 'all', conditions: [] },
    outputs: [],
  });

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ message: 'Automation with id missing not found' });
});
