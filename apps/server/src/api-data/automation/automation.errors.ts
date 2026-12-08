import { ConflictError, NotFoundError } from '../../middleware/errors.js';

export class AutomationNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Automation with id ${id} not found`);
  }
}

export class AutomationUsedByEventError extends ConflictError {
  constructor(rundownId: string, eventId: string) {
    super(`Unable to delete automation used in rundown: ${rundownId}, in event with ID: ${eventId}`);
  }
}
