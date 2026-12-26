import { useReducer } from 'react';

import { useOnLoadedProjectChange } from '../../common/hooks-query/useProjectList';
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

  // the next project may have another page at the same address
  useOnLoadedProjectChange(countProjectSwitch);

  const url = new URL(getViewUrl(slug));
  url.search = search;

  return (
    <>
      <iframe
        key={projectSwitches}
        src={url.toString()}
        title={slug}
        sandbox='allow-scripts'
        className={cx([style.page, isMirrored && 'mirror'])}
        data-testid='custom-view'
      />
      {/* without a menu to bring back, the corner belongs to the view */}
      {!isNavigationLocked && <div className={style.menuArea} />}
    </>
  );
}
