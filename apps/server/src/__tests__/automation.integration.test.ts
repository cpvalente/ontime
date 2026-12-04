import { startTestServer } from './testServer.js';

test('deleting a shared filter an automation uses answers 409 with the reason', { timeout: 15_000 }, async () => {
  const server = await startTestServer();
  onTestFinished(() => server.stop());
  const createdFilter = await server.send('POST', '/data/automations/filter', {
    title: 'Cue is set',
    rule: 'all',
    conditions: [{ field: 'eventNow.cue', operator: 'not_equals', value: '' }],
  });
  expect(createdFilter.status).toBe(201);
  const { id: filterId } = await createdFilter.json();
  const createdAutomation = await server.send('POST', '/data/automations/automation', {
    title: 'House lights',
    triggers: [{ cycle: 'onStart' }],
    filter: { type: 'shared', filterId },
    action: { type: 'local', outputs: [] },
  });
  expect(createdAutomation.status).toBe(201);

  const response = await server.send('DELETE', `/data/automations/filter/${filterId}`);

  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ message: 'Unable to delete filter used in automation House lights' });
});
