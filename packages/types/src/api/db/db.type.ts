import type { Rundown } from '../../definitions/core/Rundown.type.js';
import { type DatabaseModel } from '../../definitions/DataModel.type.js';

export interface QuickStartData {
  project: Pick<DatabaseModel['project'], 'title'>;
  settings: Pick<DatabaseModel['settings'], 'timeFormat' | 'language'>;
  /** the first rundown of the project */
  rundown: Pick<Rundown, 'title'>;
}
