import { Server } from '@modelcontextprotocol/server';
import type { CallToolResult, ListToolsResult } from '@modelcontextprotocol/server';
import type { AccessScope } from 'ontime-types';

import { getPromptDefinitions, handleGetPrompt } from './mcp.prompts.js';
import { RESOURCE_DEFINITIONS, handleReadResource } from './mcp.resources.js';
import { getToolDefinitions, handleToolCall } from './mcp.tools.js';

export function createMcpServer(scope: AccessScope, client?: string): Server {
  const server = new Server(
    { name: 'ontime-mcp-server', version: '1.0.0' },
    {
      capabilities: { tools: {}, prompts: {}, resources: {} },
      instructions: [
        'Ontime guidance lives in MCP resources. Read ontime://schema before editing. For questions about running late or landing on time, read ontime://guide/timing.',
        'When the user wants to change how screens or views look (colours, fonts, branding, hiding elements) or build a custom view, read ontime://views/customise first; for a custom view, also ontime://views/custom-view-template and ontime://views/data. For choosing or configuring views, read ontime://views. To translate the views or change their wording, use ontime_get_custom_language and ontime_set_custom_language. For rundown structure and colours, read ontime://style-guide.',
        'While a show is loaded, never do these unasked: change the live or next entry, cues or screens, switch rundown or project, or tidy, renumber or regroup.',
        'A change refused with show_running may be retried with force only after the user agrees to what changes on air.',
      ].join('\n'),
    },
  );

  server.setRequestHandler('tools/list', async (): Promise<ListToolsResult> => ({
    tools: getToolDefinitions(scope) as ListToolsResult['tools'],
  }));

  server.setRequestHandler('tools/call', async (request): Promise<CallToolResult> => {
    const { name, arguments: args = {} } = request.params;
    return handleToolCall(name, args as Record<string, unknown>, scope, client);
  });

  server.setRequestHandler('prompts/list', async () => ({ prompts: getPromptDefinitions(scope) }));

  server.setRequestHandler('prompts/get', async (request) => {
    const { name, arguments: args = {} } = request.params;
    return handleGetPrompt(name, args as Record<string, string>);
  });

  server.setRequestHandler('resources/list', async () => ({ resources: RESOURCE_DEFINITIONS }));

  server.setRequestHandler('resources/read', async (request) => handleReadResource(request.params.uri));

  return server;
}
