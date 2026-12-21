import { teleprompterCharsPerLine } from 'ontime-utils';
import { z } from 'zod';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { validateBody } from '../../middleware/validation.js';
import {
  isReadableScriptSource,
  teleprompterHeadings,
} from '../../services/teleprompter-service/teleprompter.utils.js';

/** Fields which are not sent keep their stored value */
export const validateTeleprompterSettings = validateBody(
  z
    .object({
      script: z
        .string()
        .refine(
          (value) => isReadableScriptSource(value, getDataProvider().getCustomFields()),
          'script must be note, title or a text custom field',
        ),
      charsPerLine: z.number().int().min(teleprompterCharsPerLine.min).max(teleprompterCharsPerLine.max),
      heading: z.enum(teleprompterHeadings),
    })
    .partial(),
);
