import type { NextFunction, Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { z } from 'zod';

type RequestWithFile = Request & { file?: unknown };

/**
 * zod's own messages do not say which field they are about, those written in a schema are sent as they are
 */
const nameField: z.core.$ZodErrorMap = (issue) => {
  const reason = z.config().localeError?.(issue);
  const message = typeof reason === 'string' ? reason : (reason?.message ?? 'Invalid input');
  return issue.path?.length ? `${issue.path.join('.')}: ${message}` : message;
};

function validate(source: 'body' | 'params' | 'query', schema: z.ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source], { error: nameField });
    if (!result.success) {
      // the client shows this message to the user
      res.status(422).json({ message: result.error.issues.map((issue) => issue.message).join('; ') });
      return;
    }
    // express only has a getter for the query
    Object.defineProperty(req, source, { value: result.data, writable: true, configurable: true, enumerable: true });
    next();
  };
}

/**
 * Validates req.body against a zod schema, replacing it with the parsed value
 * Any errors are sent with status 422
 */
export function validateBody(schema: z.ZodType) {
  return validate('body', schema);
}

/**
 * Validates req.params against a zod schema, replacing it with the parsed value
 * Any errors are sent with status 422
 */
export function validateParams(schema: z.ZodType) {
  return validate('params', schema);
}

/** keeps the other params a route has beside the id, eg: /:rundownId/clone/:id */
const idParamsSchema = z.object({ id: z.string().trim().min(1) }).catchall(z.string());
export type IdParams = z.output<typeof idParamsSchema>;
export const paramsWithId = validateParams(idParamsSchema);

/**
 * Validates req.query against a zod schema, replacing it with the parsed value
 * Any errors are sent with status 422
 */
export function validateQuery(schema: z.ZodType) {
  return validate('query', schema);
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
