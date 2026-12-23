import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { ConflictError, InvalidInputError, NotFoundError } from '../middleware/errors.js';
import { ShowRunningError, isShowRunning } from './mcp.guard.js';

/** longest answer a client is sure to keep whole */
export const CHARACTER_LIMIT = 25_000;

// ---- MCP tool annotation presets ----
// https://modelcontextprotocol.io/docs/concepts/tools#tool-annotations
export const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
export const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const;
export const WRITE_IDEM = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
export const WRITE_DESTRUCTIVE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

type Shape = z.core.$ZodLooseShape;
type Args<Input extends Shape> = z.output<z.ZodObject<Input, z.core.$strict>>;

type ToolDefinition<Input extends Shape> = {
  name: string;
  description: string;
  /** Checks the arguments, and is published to the agent */
  input: Input;
  run: (args: Args<Input>) => unknown;
} & (
  | { annotations: typeof READ; onAir?: never }
  | {
      annotations: typeof WRITE | typeof WRITE_IDEM | typeof WRITE_DESTRUCTIVE;
      /**
       * What the change does to a running show, completes "this ...", eg: "interrupts playback"
       * The call is then refused until the user agrees. null when it does not show on air
       */
      onAir: string | ((args: Args<Input>) => string | null) | null;
    }
);

export type Tool = {
  /** As it is sent to the agent */
  definition: { name: string; description: string; inputSchema: object; annotations: { readOnlyHint: boolean } };
  call: (args: Record<string, unknown>) => Promise<CallToolResult>;
};

const forceField = {
  force: z
    .boolean()
    .optional()
    .describe('Only after a show_running refusal, once the user agreed to what changes on air'),
};

/** Declares a tool once: its arguments are typed, checked and published from the same schema */
export function defineTool<Input extends Shape>(tool: ToolDefinition<Input>): Tool {
  const { name, description, annotations, input, onAir, run } = tool;
  // strict, as a tool must never pass on a field it does not know
  const schema = z.strictObject(onAir ? { ...input, ...forceField } : input);

  return {
    definition: { name, description, inputSchema: z.toJSONSchema(schema, { io: 'input' }), annotations },
    call: async (unsafeArgs) => {
      const { force, ...parsed } = parseArguments(schema, unsafeArgs);
      const args = parsed as Args<Input>;

      if (onAir && force !== true && isShowRunning()) {
        const effect = typeof onAir === 'string' ? onAir : onAir(args);
        if (effect !== null) throw new ShowRunningError(effect);
      }
      return toResult(await run(args));
    },
  };
}

/** @throws {InvalidInputError} naming every argument which does not fit */
function parseArguments(schema: z.ZodObject, args: Record<string, unknown>): Record<string, unknown> {
  const result = schema.safeParse(args);
  if (result.success) return result.data;

  const issues = result.error.issues.map(({ path, message }) =>
    path.length ? `${path.join('.')}: ${message}` : message,
  );
  throw new InvalidInputError(issues.join('; '));
}

// ---- Responses ----

/** The first items which fit in a number of characters */
export function takeWithin<T>(items: T[], maxCharacters: number): T[] {
  let length = 0;
  const end = items.findIndex((item) => (length += JSON.stringify(item).length + 1) > maxCharacters);
  return end === -1 ? items : items.slice(0, end);
}

const toResult = (data: unknown): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });

/** Lets an agent choose what to do next without reading the message */
function getErrorCode(error: unknown): string {
  if (error instanceof ShowRunningError) return 'show_running';
  if (error instanceof InvalidInputError) return 'invalid_input';
  if (error instanceof NotFoundError) return 'not_found';
  if (error instanceof ConflictError) return 'conflict';
  return 'failed';
}

export const err = (error: unknown, code = getErrorCode(error)): CallToolResult => ({
  ...toResult({ error: error instanceof Error ? error.message : String(error), code }),
  isError: true,
});
