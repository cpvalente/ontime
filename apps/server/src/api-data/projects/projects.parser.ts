import { DatabaseModel, LogOrigin } from 'ontime-types';

import { isProjectId, makeProjectId } from '../../models/dataModel.js';
import { parseAutomationSettings } from '../automation/utils/automation.parser.js';
import { parseCustomFields } from '../custom-fields/customFields.parser.js';
import * as logger from '../logs/logs.service.js';
import { parseProjectData } from '../project-data/projectData.parser.js';
import { parseRevision, parseRundowns } from '../rundown/rundown.parser.js';
import { parseSettings } from '../settings/settings.parser.js';
import { parseTeleprompter } from '../teleprompter/teleprompter.parser.js';
import { parseUrlPresets } from '../url-presets/urlPresets.parser.js';
import { parseViewSettings } from '../view-settings/viewSettings.parser.js';

type ParsingError = {
  context: string;
  message: string;
};

/**
 * Parses a project file in the current format
 * A file from before v5 is converted first, see migrateLegacyProject()
 * @throws the settings are not ours, so the file is not a project
 */
export function parseDatabaseModel(jsonData: Partial<DatabaseModel>): {
  data: DatabaseModel;
  errors: ParsingError[];
} {
  const errors: ParsingError[] = [];

  // we need to parse settings first to make sure the data is ours
  // this may throw
  const settings = parseSettings(jsonData);

  const makeEmitError = (context: string) => (message: string) => {
    logger.error(LogOrigin.Server, 'Project parse failed', { section: context, error: message });
    errors.push({ context, message });
  };

  // we need to parse the custom fields first so they can be used in validating events
  const customFields = parseCustomFields(jsonData, makeEmitError('Custom Fields'));
  const rundowns = parseRundowns(jsonData, customFields, makeEmitError('Rundowns'));

  const data: DatabaseModel = {
    projectId: isProjectId(jsonData.projectId) ? jsonData.projectId : makeProjectId(),
    revision: parseRevision(jsonData.revision),
    rundowns,
    project: parseProjectData(jsonData, makeEmitError('Project')),
    settings,
    viewSettings: parseViewSettings(jsonData, makeEmitError('View Settings')),
    urlPresets: parseUrlPresets(jsonData, makeEmitError('URL Presets')),
    customFields,
    automation: parseAutomationSettings(jsonData),
    teleprompter: parseTeleprompter(jsonData),
  };

  return { data, errors };
}
