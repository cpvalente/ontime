import { MaybeString, ProjectSummary } from 'ontime-types';
import { RefObject } from 'react';

import { ProjectModified, ProjectName, dateCell } from '../../../../common/components/project-list/ProjectListCells';
import * as Panel from '../../../../features/app-settings/panel-utils/PanelUtils';

import style from '../Welcome.module.scss';

interface WelcomeProjectListProps {
  projects: ProjectSummary[];
  loadedProjectId: string;
  query: string;
  hasError: boolean;
  highlightedId: MaybeString;
  highlightedRef: RefObject<HTMLTableRowElement | null>;
  onHighlight: (id: string) => void;
  onChoose: (project: ProjectSummary) => void;
}

export default function WelcomeProjectList({
  projects,
  loadedProjectId,
  query,
  hasError,
  highlightedId,
  highlightedRef,
  onHighlight,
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
        const isSelected = project.id === highlightedId;

        return (
          <tr
            key={project.id}
            ref={isSelected ? highlightedRef : undefined}
            data-selected={isSelected}
            className={style.row}
            onClick={() => onChoose(project)}
            onPointerEnter={() => onHighlight(project.id)}
          >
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
              <span className={style.go}>Go ⏎</span>
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}
