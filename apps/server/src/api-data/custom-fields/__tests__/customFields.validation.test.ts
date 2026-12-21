import type { Request, Response } from 'express';

import { validateCustomField } from '../customFields.validation.js';

describe('validateCustomField', () => {
  it('keeps the options and leaves the label for the service to check', () => {
    const field = { label: ' Lighting ', type: 'option', colour: '#fff', options: [{ value: 'one', colour: '' }] };
    const req = { body: field } as Request;
    const next = vi.fn();

    validateCustomField(req, {} as Response, next);

    expect(next).toHaveBeenCalled();
    expect(req.body).toEqual(field);
  });
});
