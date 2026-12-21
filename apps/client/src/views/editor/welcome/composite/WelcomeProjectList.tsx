import Tag from '../../../../common/components/tag/Tag';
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
                {project.name}
                {project.title && project.title !== project.name && (
                  <span className={style.projectTitle}>{project.title}</span>
                )}
              </button>
            </td>
            <td>{isLoaded ? <Tag variant='active'>Loaded</Tag> : new Date(project.updatedAt).toLocaleString()}</td>
          </tr>
        );
      })}
    </tbody>
  );
}
