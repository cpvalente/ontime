import { OntimeEvent, OntimeGroup, Rundown, isOntimeEvent, isOntimeGroup } from 'ontime-types';

import { ExtendedEntry, getFlatRundownMetadata } from '../../../common/utils/rundownMetadata';

export type TitleEntry = ExtendedEntry<OntimeEvent | OntimeGroup> & {
  /** leaves space above, where a group begins or ends */
  isApart: boolean;
};

/** The groups and events of a rundown, as the list of titles shows them */
export function getTitles(rundown: Pick<Rundown, 'entries' | 'flatOrder'>, liveId: string | null): TitleEntry[] {
  const titles: TitleEntry[] = [];
  for (const entry of getFlatRundownMetadata(rundown, liveId)) {
    if (!isOntimeEvent(entry) && !isOntimeGroup(entry)) continue;
    const previous = titles.at(-1);
    const isApart = previous !== undefined && previous.groupId !== entry.groupId;
    titles.push({ ...entry, isApart } as TitleEntry);
  }
  return titles;
}
