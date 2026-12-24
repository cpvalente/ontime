import { invalidateAllCaches, maybeAxiosError } from '../api/utils';

/**
 * Sends a file to the server, which makes a project from it and loads it
 * @param onError receives the reason why the file was not accepted
 */
export async function uploadProject(
  file: File,
  validate: (file: File) => void,
  send: (file: File) => Promise<unknown>,
  onError: (reason: string) => void | Promise<void>,
) {
  try {
    validate(file);
  } catch (error) {
    // nothing reached the server
    await onError(maybeAxiosError(error));
    return;
  }

  try {
    await send(file);
  } catch (error) {
    await onError(maybeAxiosError(error));
  } finally {
    // a failed import may still have changed the projects
    await invalidateAllCaches();
  }
}
