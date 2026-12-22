import { DatabaseModel, ProjectListResponse, isKeyOfType } from 'ontime-types';

export async function makeProjectPatch(data: DatabaseModel, mergeKeys: Record<string, boolean>) {
  const patchObject: Partial<DatabaseModel> = {};

  for (const key in mergeKeys) {
    if (isKeyOfType(key, data) && mergeKeys[key]) {
      // if the rundown is merged we also need the custom fields
      if (key === 'rundowns') {
        patchObject.customFields = data['customFields'];
      }
      Object.assign(patchObject, { [key]: data[key] });
    }
  }

  return patchObject;
}

/**
 * Explains that projects are missing from the list, since their folder could not be read
 */
export function getSkippedMessage(skipped: ProjectListResponse['skipped']): string | null {
  if (skipped <= 0) return null;
  return skipped === 1
    ? '1 project could not be read, so it is not in this list.'
    : `${skipped} projects could not be read, so they are not in this list.`;
}
