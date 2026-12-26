import { type TranslationObject, langEn } from 'ontime-types';
import { z } from 'zod';

import { readUserTranslation, writeUserTranslation } from '../../api-data/assets/assets.service.js';
import { READ, WRITE_DESTRUCTIVE, defineTool } from '../mcp.toolkit.js';

const keySchema = z.enum(Object.keys(langEn) as (keyof typeof langEn)[]);
/** labels sit in narrow boxes */
const textSchema = z.string().trim().min(1).max(150);

export const translationTools = [
  defineTool({
    name: 'ontime_get_custom_language',
    description:
      'Get the texts the views show, by key: english has all of them, custom has those the user wrote for the custom language of the loaded project. The views show English for the rest. Follow the translate_views prompt when translating.',
    annotations: READ,
    input: {},
    run: async () => ({ english: langEn, custom: await readUserTranslation() }),
  }),
  defineTool({
    name: 'ontime_set_custom_language',
    description:
      'Add or change texts of the custom language of the loaded project, all with one call. Texts which are not given stay as they are, null removes one so the views show it in English. The views use them once the user chooses the language Custom, those which already do change at once.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      texts: z.partialRecord(keySchema, textSchema.nullable()).describe('Texts by key, e.g. { "common.now": "Nu" }'),
    },
    onAir: 'changes the words on the screens which use the custom language',
    run: async ({ texts }) => {
      const edited = Object.entries({ ...(await readUserTranslation()), ...texts }).filter(([, text]) => text !== null);
      await writeUserTranslation(Object.fromEntries(edited) as TranslationObject);
      return { applied: true };
    },
  }),
];
