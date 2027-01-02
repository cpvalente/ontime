import { OntimeEvent, OntimeGroup, Rundown, isOntimeEvent, isOntimeGroup } from 'ontime-types';

import { ExtendedEntry, getFlatRundownMetadata } from '../../../common/utils/rundownMetadata';

export type TitleEntry = ExtendedEntry<OntimeEvent | OntimeGroup> & {
  /** leaves space above, where a group begins or ends */
  isApart: boolean;
};

/** where a title is, compared to the part of the list on screen */
export type TitlePosition = 'above' | 'inView' | 'below';

/** A title counts as in view with a sliver of it cut off */
export function getTitlePosition(
  title: Pick<DOMRect, 'top' | 'bottom' | 'height'>,
  list: Pick<DOMRect, 'top' | 'bottom'>,
): TitlePosition {
  const tolerance = title.height * 0.1;
  if (title.top < list.top - tolerance) return 'above';
  if (title.bottom > list.bottom + tolerance) return 'below';
  return 'inView';
}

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
