import type { IncomingMessage, ServerResponse } from 'node:http';

import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import express from 'express';
import type { Request, Response, Router } from 'express';
import { Access, LogOrigin } from 'ontime-types';

import * as logger from '../api-data/logs/logs.service.js';
import { createMcpServer } from './mcp.server.js';

export const mcpRouter: Router = express.Router();

mcpRouter.post('/', async (req, res) => {
  // A new Server instance is created per request — required for stateless mode where
  // each POST is independent and concurrent requests must not share transport state.
  const transport = new NodeStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: no session tracking
    enableJsonResponse: true,
  });
  // without a session the client only gives its name on initialize, the user agent comes with every request
  const server = createMcpServer(res.locals.scope ?? Access.read, req.headers['user-agent']);

  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    transport.close();
    await server.close?.();
  };

  res.on('close', () => void cleanup());
  res.on('finish', () => void cleanup());

  try {
    await server.connect(transport);
    await transport.handleRequest(req as IncomingMessage, res as ServerResponse, req.body);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(LogOrigin.Server, 'MCP request failed', { error: message });
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message }, id: req.body?.id ?? null });
    }
  } finally {
    await cleanup();
  }
});

// Stateless mode: GET (SSE) and DELETE (session teardown) are not applicable.
// All MCP interactions happen via POST in a single request/response cycle.
const methodNotAllowed = (_req: Request, res: Response) =>
  void res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });

mcpRouter.get('/', methodNotAllowed);
mcpRouter.delete('/', methodNotAllowed);
