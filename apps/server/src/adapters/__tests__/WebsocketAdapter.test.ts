import type { Server } from 'node:http';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const websocketMocks = vi.hoisted(() => {
  let connectionHandler: ((socket: FakeWebSocket, request: unknown) => void) | undefined;
  let latestServer: FakeWebSocketServer | undefined;

  class FakeWebSocket {
    static readonly OPEN = 1;

    readyState = FakeWebSocket.OPEN;
    close = vi.fn();
    ping = vi.fn();
    send = vi.fn();
    terminate = vi.fn();
    handlers = new Map<string, Array<(...args: unknown[]) => void>>();

    on(event: string, handler: (...args: unknown[]) => void) {
      this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
      return this;
    }

    emit(event: string, ...args: unknown[]) {
      const handlers = this.handlers.get(event) ?? [];
      if (event === 'error' && handlers.length === 0) {
        throw args[0];
      }
      for (const handler of handlers) {
        handler(...args);
      }
    }
  }

  class FakeWebSocketServer {
    clients = new Set<FakeWebSocket>();

    constructor() {
      latestServer = this;
    }

    on(event: string, handler: (socket: FakeWebSocket, request: unknown) => void) {
      if (event === 'connection') {
        connectionHandler = handler;
      }
      return this;
    }

    close(callback: () => void) {
      callback();
    }
  }

  return {
    FakeWebSocket,
    FakeWebSocketServer,
    getConnectionHandler: () => connectionHandler,
    getLatestServer: () => latestServer,
  };
});

const authenticationMocks = vi.hoisted(() => ({
  reject: true,
  scope: 'write' as 'read' | 'write',
}));
const dispatchMock = vi.hoisted(() => vi.fn());

vi.mock('ws', () => ({
  WebSocket: websocketMocks.FakeWebSocket,
  WebSocketServer: websocketMocks.FakeWebSocketServer,
}));

vi.mock('../../middleware/authenticate.js', () => ({
  authenticateSocket: () => (authenticationMocks.reject ? undefined : authenticationMocks.scope),
}));

vi.mock('../../api-integration/integration.controller.js', () => ({
  dispatchFromAdapter: dispatchMock,
}));

import { MessageTag } from 'ontime-types';

import { timeOfDayNow } from '../../lib/time-core/timeCore.js';
import { socket } from '../WebsocketAdapter.js';

describe('WebsocketAdapter', () => {
  beforeEach(() => {
    authenticationMocks.reject = true;
    authenticationMocks.scope = 'write';
    dispatchMock.mockReset();
  });

  afterEach(async () => {
    await socket.shutdown();
    vi.useRealTimers();
  });

  it('handles an error emitted while rejecting an unauthenticated socket', () => {
    socket.init({} as Server, null);
    const rejectedSocket = new websocketMocks.FakeWebSocket();
    const connectionHandler = websocketMocks.getConnectionHandler();

    expect(connectionHandler).toBeDefined();
    connectionHandler?.(rejectedSocket, {});

    expect(rejectedSocket.close).toHaveBeenCalledWith(1008, 'Unauthorized');
    expect(() => rejectedSocket.emit('error', new Error('socket closed'))).not.toThrow();
  });

  it('keeps a client connected when it does not answer protocol pings', () => {
    vi.useFakeTimers();
    authenticationMocks.reject = false;
    socket.init({} as Server, null);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getLatestServer()?.clients.add(client);
    websocketMocks.getConnectionHandler()?.(client, {});

    // Not every integration replies to pings, clients own reconnecting
    vi.advanceTimersByTime(5 * 60_000);
    expect(client.terminate).not.toHaveBeenCalled();
    expect(client.close).not.toHaveBeenCalled();
  });

  it('replies to a Ping by echoing its payload with the server time of day', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 1, 12, 30) });
    authenticationMocks.reject = false;
    socket.init({} as Server, null);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getConnectionHandler()?.(client, {});

    client.emit('message', JSON.stringify({ tag: MessageTag.Ping, payload: 1234.5 }));

    expect(client.send).toHaveBeenLastCalledWith(
      JSON.stringify({ tag: MessageTag.Pong, payload: 1234.5, clock: timeOfDayNow() }),
    );
  });

  it('tells a client its access on connect', () => {
    authenticationMocks.reject = false;
    authenticationMocks.scope = 'read';
    socket.init({} as Server, null);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getConnectionHandler()?.(client, {});

    const init = JSON.parse(client.send.mock.calls[0][0]);
    expect(init).toMatchObject({ tag: MessageTag.ClientInit, payload: { access: 'read' } });
  });

  it.each([
    ['read', 0],
    ['write', 1],
  ] as const)('with %s scope, dispatches %i commands', async (scope, calls) => {
    authenticationMocks.reject = false;
    authenticationMocks.scope = scope;
    socket.init({} as Server, null);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getConnectionHandler()?.(client, {});

    client.emit('message', JSON.stringify({ tag: 'start', payload: null }));
    await Promise.resolve();

    expect(dispatchMock).toHaveBeenCalledTimes(calls);
  });

  it.each([
    [
      MessageTag.ClientSet,
      {
        type: 'ontime',
        origin: 'http://ontime',
        path: '/timer?token=secret&n=1',
      },
    ],
    [MessageTag.ClientSetPath, '/timer?token=secret&n=1'],
  ] as const)('does not share access tokens in client paths from %s', (tag, payload) => {
    authenticationMocks.reject = false;
    socket.init({} as Server, null);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getLatestServer()?.clients.add(client);
    websocketMocks.getConnectionHandler()?.(client, {});

    client.emit('message', JSON.stringify({ tag, payload }));

    const clientList = JSON.parse(client.send.mock.lastCall?.[0]);
    expect(clientList.tag).toBe(MessageTag.ClientList);
    expect(Object.values(clientList.payload)).toContainEqual(expect.objectContaining({ path: '/timer?n=1' }));
    expect(client.send.mock.lastCall?.[0]).not.toContain('secret');
  });

  it.each([
    ['tells a write client that v4 left projects behind', 'write', true],
    ['leaves the v4 projects out for a read client', 'read', undefined],
  ] as const)('%s', (_name, scope, expected) => {
    authenticationMocks.reject = false;
    authenticationMocks.scope = scope;
    socket.init({} as Server, { reason: 'first-run', project: 'demo project' }, '', true);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getLatestServer()?.clients.add(client);
    websocketMocks.getConnectionHandler()?.(client, {});

    client.emit('message', JSON.stringify({ tag: MessageTag.ClientSetPath, payload: '/editor' }));

    const dialog = client.send.mock.calls
      .map(([data]) => JSON.parse(data))
      .find(({ tag }) => tag === MessageTag.Dialog);
    expect(dialog.payload).toEqual({
      dialog: 'welcome',
      reason: 'first-run',
      project: 'demo project',
      ...(expected && { hasLegacyProjects: expected }),
    });
  });

  it('does not share access tokens in redirects', () => {
    authenticationMocks.reject = false;
    socket.init({} as Server, null);
    const client = new websocketMocks.FakeWebSocket();
    websocketMocks.getLatestServer()?.clients.add(client);
    websocketMocks.getConnectionHandler()?.(client, {});
    const target = socket.getClientList().at(-1) as string;

    socket.redirectClient(target, '/timer?token=secret');

    expect(client.send).toHaveBeenLastCalledWith(
      JSON.stringify({
        tag: MessageTag.ClientRedirect,
        payload: { target, path: '/timer' },
      }),
    );
  });
});
