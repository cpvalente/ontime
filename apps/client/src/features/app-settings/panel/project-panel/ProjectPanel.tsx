import useScrollIntoView from '../../../../common/hooks/useScrollIntoView';
import type { PanelBaseProps } from '../../panel-list/PanelList';
import QuickStart from '../../quick-start/QuickStart';
import type { SettingsOptionId } from '../../useAppSettingsMenu';
import ManageProjects from './ManageProjects';
import ProjectData from './ProjectData';

interface ProjectPanelProps extends PanelBaseProps {
  setLocation: (location: SettingsOptionId) => void;
}

export default function ProjectPanel({ location, setLocation }: ProjectPanelProps) {
  const dataRef = useScrollIntoView<HTMLDivElement>('data', location);
  const manageProjectsRef = useScrollIntoView<HTMLDivElement>('list', location);

  return (
    <>
      {location === 'create' && <QuickStart onCancel={() => setLocation('project__list')} />}
      <div ref={dataRef}>
        <ProjectData />
      </div>
      <div ref={manageProjectsRef}>
        <ManageProjects />
      </div>
    </>
  );
}
