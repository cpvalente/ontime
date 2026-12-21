import { ConflictError, InvalidInputError, NotFoundError } from '../../middleware/errors.js';

/** The file is not a project Ontime can read, eg: it is not JSON or its settings are missing */
export class InvalidProjectFile extends InvalidInputError {
  constructor(options?: ErrorOptions) {
    super('This file is not an Ontime project, or it is damaged', options);
  }
}

/** The project to start with, in the import folder, cannot be used, so the server does not start */
export class InvalidProjectSeed extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** No project has this id, or its file is gone */
export class ProjectNotFound extends NotFoundError {
  /** the id is for logs, the message is for the user */
  constructor(readonly id: string) {
    super('This project is no longer in the projects folder');
  }
}

/** The project is the one loaded, which cannot be deleted */
export class ProjectInUse extends ConflictError {
  constructor(readonly projectName: string) {
    super('This project is loaded. Load another project to delete it');
  }
}

/** A project with this name already exists */
export class ProjectExists extends ConflictError {
  constructor(readonly projectName: string) {
    super(`A project named "${projectName}" already exists`);
  }
}
