import { constants as zlibConstants } from 'node:zlib';

import compression from 'compression';
import { RequestHandler } from 'express';

export const compressData: RequestHandler = compression({
  level: 1,
  threshold: 1024,
  brotli: { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 1 } },
});
