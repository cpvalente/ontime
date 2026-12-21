import { DatabaseModel, ProjectFileListResponse, isKeyOfType } from 'ontime-types';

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
 * Explains that project files are not listed, which are mostly loose files from an older version
 */
export function getSkippedMessage(skipped: ProjectFileListResponse['skipped']): string | null {
  if (skipped <= 0) return null;
  return skipped === 1
    ? '1 project file could not be listed. Use Import project to add it.'
    : `${skipped} project files could not be listed. Use Import project to add them.`;
}
