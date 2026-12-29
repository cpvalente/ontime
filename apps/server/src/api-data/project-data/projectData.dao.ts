import { join } from 'node:path';

import { ProjectData, RefetchKey } from 'ontime-types';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { InvalidInputError } from '../../middleware/errors.js';
import { notifyChange } from '../../services/change-service/change.service.js';
import { getLoadedProjectPaths } from '../../services/project-service/project.service.js';
import { deleteFile } from '../../utils/fileManagement.js';
import { isLogoName } from './projectData.parser.js';

/**
 * Gets the stored project data
 */
export function getProjectData(): Readonly<ProjectData> {
  return getDataProvider().getProjectData();
}

/**
 * Patches the current project data
 */
export async function editCurrentProjectData(newData: Partial<ProjectData>) {
  // the HTTP route validates this, but the MCP tools reach us directly
  if (newData.logo && !isLogoName(newData.logo)) throw new InvalidInputError('Logo must be a file name');

  const currentProjectData = getDataProvider().getProjectData();
  const updatedProjectData = await getDataProvider().setProjectData(newData);

  if (currentProjectData.logo && currentProjectData.logo !== updatedProjectData.logo) {
    await deleteUnusedLogo(currentProjectData.logo);
  }

  notifyChange({ target: RefetchKey.ProjectData });

  return updatedProjectData;
}

/**
 * Deletes a logo file from the assets folder of the loaded project
 * A file which is already gone is fine
 */
async function deleteUnusedLogo(logo: string) {
  if (!isLogoName(logo)) return;
  await deleteFile(join(getLoadedProjectPaths().assets, logo));
}
