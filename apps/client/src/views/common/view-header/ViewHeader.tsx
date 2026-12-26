import { ProjectData } from 'ontime-types';
import { PropsWithChildren } from 'react';

import ViewLogo from '../../../common/components/view-logo/ViewLogo';
import { cx } from '../../../common/utils/styleUtils';

interface ViewHeaderProps {
  projectData: Pick<ProjectData, 'logo' | 'title'>;
}

/**
 * The project logo and title, in the same place and size in every view
 * A view adds what goes at the end, eg: its clock, and styles it with the mixins in _projectHeader.scss
 */
export default function ViewHeader({ projectData, children }: PropsWithChildren<ViewHeaderProps>) {
  const { logo, title } = projectData;

  return (
    <div className='project-header'>
      <div className={cx(['project-header__brand', !logo && 'project-header__brand--without-logo'])}>
        {logo && <ViewLogo name={logo} className='logo' />}
        <div className='title'>{title}</div>
      </div>
      {children}
    </div>
  );
}
