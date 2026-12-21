import type { NextFunction, Request, Response } from 'express';
import { param, validationResult } from 'express-validator';
import { z } from 'zod';

export const paramsWithId = [param('id').isString().trim().notEmpty(), requestValidationFunction];
type RequestWithFile = Request & { file?: unknown };

/**
 * Validates req.body against a zod schema, replacing it with the parsed value
 * Any errors are sent with status 422
 */
export function validateBody(schema: z.ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(422).json({ message: z.prettifyError(result.error) });
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Validates req.query against a zod schema, replacing it with the parsed value
 * Any errors are sent with status 422
 */
export function validateQuery(schema: z.ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(422).json({ message: z.prettifyError(result.error) });
      return;
    }
    // express only has a getter for the query
    Object.defineProperty(req, 'query', { value: result.data, writable: true, configurable: true, enumerable: true });
    next();
  };
}

// #region operations on project rundowns =========================

/**
 * Runs validation and any error are sent with status 422
 */
export function requestValidationFunction(req: Request, res: Response, next: NextFunction) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({ errors: errors.array() });
    return;
  }
  next();
}

/**
 * Runs validation and any error are sent with status 422
 * Also checks for the presses of a `file` in the body
 */
export function requestValidationFunctionWithFile(req: Request, res: Response, next: NextFunction) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({ errors: errors.array() });
    return;
  }
  const request = req as RequestWithFile;
  // check that the file exists
  if (!request.file) {
    res.status(422).json({ errors: 'File not found' });
    return;
  }
  next();
}

// #endregion operations on project rundowns ======================
// #region operations on rundown entries ==========================

// #endregion operations on rundown entries =======================
