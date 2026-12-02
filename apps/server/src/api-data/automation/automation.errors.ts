import { ConflictError, InvalidInputError, NotFoundError } from '../../middleware/errors.js';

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

export class FilterNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Filter with id ${id} not found`);
  }
}

export class ActionNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Action with id ${id} not found`);
  }
}

export class SharedItemInUseError extends ConflictError {
  constructor(kind: 'filter' | 'action', automationTitle: string, otherAutomations: number) {
    const others = otherAutomations > 0 ? ` and ${otherAutomations} more` : '';
    super(`Unable to delete ${kind} used in automation ${automationTitle}${others}`);
  }
}

export class MissingSharedItemError extends InvalidInputError {
  constructor(kind: 'filter' | 'action', id: string, automationTitle: string) {
    super(`Automation ${automationTitle} uses ${kind} ${id}, which does not exist`);
  }
}
