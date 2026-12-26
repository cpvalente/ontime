import { useReducer, useState } from 'react';

import { useOnLoadedProjectChange } from '../../common/hooks-query/useProjectList';
import { useWindowTitle } from '../../common/hooks/useWindowTitle';
import { useViewOptionsStore } from '../../common/stores/viewOptions';
import { cx } from '../../common/utils/styleUtils';
import { getViewUrl } from '../../features/app-settings/panel/views-panel/customViews.utils';

import style from './CustomView.module.scss';

interface CustomViewProps {
  slug: string;
  search: string;
  isNavigationLocked: boolean;
}

/**
 * Shows the page of a custom view below the menu
 * A view which is not there is answered by the server, with a page which tries again
 */
export default function CustomView({ slug, search, isNavigationLocked }: CustomViewProps) {
  const isMirrored = useViewOptionsStore((state) => state.mirror);
  const [projectSwitches, countProjectSwitch] = useReducer((count: number) => count + 1, 0);

  const [loadedFrame, setLoadedFrame] = useState('');

  useWindowTitle(slug);
  // the next project may have another page at the same address
  useOnLoadedProjectChange(countProjectSwitch);

  const url = new URL(getViewUrl(slug));
  url.search = search;
  // a new frame for each page: a changed src would add to the history of the screen
  const frame = `${projectSwitches} ${url.toString()}`;

  return (
    <>
      <iframe
        key={frame}
        src={url.toString()}
        title={slug}
        sandbox='allow-scripts'
        className={cx([style.page, loadedFrame === frame && style.loaded, isMirrored && style.mirrored])}
        onLoad={() => setLoadedFrame(frame)}
        data-testid='custom-view'
      />
      {/* without a menu to bring back, the corner belongs to the view */}
      {!isNavigationLocked && <div className={style.menuArea} />}
    </>
  );
}
