import { ConflictError, NotFoundError } from '../../middleware/errors.js';

export class AutomationNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Automation with id ${id} not found`);
  }
}

export class AutomationUsedByEventError extends ConflictError {
  constructor(rundownId: string, title: string, count: number) {
    const events = count === 1 ? '1 event' : `${count} events`;
    super(`Unable to delete automation, it is used by ${events} in rundown ${title} [${rundownId}]`);
  }
}
