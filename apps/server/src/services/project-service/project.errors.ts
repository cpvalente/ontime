import { ConflictError, InvalidInputError, NotFoundError, PayloadTooLargeError } from '../../middleware/errors.js';

/** The file is not a project Ontime can read, eg: it is not JSON or its settings are missing */
export class InvalidProjectFile extends InvalidInputError {
  constructor(options?: ErrorOptions) {
    super('This file is not an Ontime project, or it is damaged', options);
  }
}

/** The file is not an exported project, eg: it is not a zip, or it is damaged */
export class InvalidProjectArchive extends InvalidInputError {
  constructor(options?: ErrorOptions) {
    super('This file is not an exported Ontime project (.ontime), or it is damaged', options);
  }
}

/** The project is in a format from before v5, which is only read to start a new project from it */
export class LegacyProject extends InvalidInputError {
  constructor() {
    super('This project is from an older version of Ontime. Create a new project from its JSON file');
  }
}

/** The project is from a version of Ontime which may store what this one does not know, and would drop */
export class NewerProject extends InvalidInputError {
  constructor() {
    super('This project is from a newer version of Ontime. Update Ontime to open it');
  }
}

/** The files of a project are too large to move it as one file */
export class ProjectTooLarge extends PayloadTooLargeError {
  constructor(readonly limit: number) {
    super(`A project can be up to ${limit / 1_000_000}MB, with its logo, CSS and custom views`);
  }
}

/** The project has too many files to move it as one file */
export class TooManyProjectFiles extends PayloadTooLargeError {
  constructor(readonly limit: number) {
    super(`A project can have up to ${limit} files, with its custom views`);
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
