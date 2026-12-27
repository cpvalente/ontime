import { ProjectSummary } from 'ontime-types';

import { ProjectModified, ProjectName, dateCell } from '../../../../common/components/project-list/ProjectListCells';
import * as Panel from '../../../../features/app-settings/panel-utils/PanelUtils';

import style from '../Welcome.module.scss';

interface WelcomeProjectListProps {
  projects: ProjectSummary[];
  loadedProjectId: string;
  query: string;
  hasError: boolean;
  onChoose: (project: ProjectSummary) => void;
}

export default function WelcomeProjectList({
  projects,
  loadedProjectId,
  query,
  hasError,
  onChoose,
}: WelcomeProjectListProps) {
  return (
    <tbody>
      {hasError && <Panel.TableEmpty title='Could not list your projects' description='Ontime keeps trying' />}
      {!hasError && projects.length === 0 && query && (
        <Panel.TableEmpty title={`No project matches "${query.trim()}"`} />
      )}
      {projects.map((project) => {
        const isLoaded = project.id === loadedProjectId;

        return (
          <tr key={project.id} data-current={isLoaded} className={style.row} onClick={() => onChoose(project)}>
            <td>
              <button
                type='button'
                className={style.nameButton}
                onClick={(event) => {
                  event.stopPropagation();
                  onChoose(project);
                }}
              >
                <ProjectName name={project.name} title={project.title} />
              </button>
            </td>
            <td className={dateCell}>
              <ProjectModified updatedAt={project.updatedAt} isLoaded={isLoaded} />
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}
