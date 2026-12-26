import { ProjectModified, ProjectName, dateCell } from '../../../../common/components/project-list/ProjectListCells';
import { useOrderedProjectList } from '../../../../common/hooks-query/useProjectList';
import { cx } from '../../../../common/utils/styleUtils';

import style from '../Welcome.module.scss';

interface WelcomeProjectListProps {
  loadProject: (id: string) => Promise<void>;
  onClose: () => void;
}

export default function WelcomeProjectList(props: WelcomeProjectListProps) {
  const { loadProject, onClose } = props;
  const { data } = useOrderedProjectList();

  return (
    <tbody>
      {data.reorderedProjectFiles.map((project) => {
        const isLoaded = project.id === data.loadedProjectId;
        // the loaded project is already there, choosing it closes the dialog
        const choose = () => (isLoaded ? onClose() : loadProject(project.id));

        return (
          <tr key={project.id} className={cx([style.row, isLoaded && style.current])} onClick={choose}>
            <td>
              <button
                type='button'
                className={style.nameButton}
                onClick={(event) => {
                  event.stopPropagation();
                  choose();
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
