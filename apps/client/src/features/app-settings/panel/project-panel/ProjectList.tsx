import { useState } from 'react';
import { IoArrowDown, IoArrowUp } from 'react-icons/io5';

import Info from '../../../../common/components/info/Info';
import { ProjectSortMode, useOrderedProjectList } from '../../../../common/hooks-query/useProjectList';
import * as Panel from '../../panel-utils/PanelUtils';
import { getSkippedMessage } from './project.utils';
import ProjectListItem, { EditMode } from './ProjectListItem';

import style from './ProjectPanel.module.scss';

type SortParameter = 'alphabetical' | 'modified';

export default function ProjectList() {
  const [editingMode, setEditingMode] = useState<EditMode | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<ProjectSortMode>('modified-desc');

  const { data, refetch, status } = useOrderedProjectList(sortMode);

  const handleToggleEditMode = (editMode: EditMode, id: string | null) => {
    setEditingMode((prev) => (prev === editMode && id === editingId ? null : editMode));
    setEditingId(id);
  };

  const handleClear = () => {
    setEditingMode(null);
    setEditingId(null);
  };

  const handleRefetch = async () => {
    await refetch();
  };

  const handleSort = (sortParameter: SortParameter) => {
    setSortMode((current) => {
      const isAscending = current === `${sortParameter}-asc`;
      return `${sortParameter}-${isAscending ? 'desc' : 'asc'}` as ProjectSortMode;
    });
  };

  if (status === 'pending') {
    return (
      <div className={style.loaderBox}>
        <Panel.Loader isLoading />
      </div>
    );
  }

  const skippedMessage = getSkippedMessage(data.skipped);

  return (
    <>
      {skippedMessage && (
        <Panel.Section className={style.notes}>
          <Info type='warning'>{skippedMessage}</Info>
        </Panel.Section>
      )}
      <Panel.Table>
        <thead>
          <tr>
            <th className={style.containCell} aria-sort={getAriaSort(sortMode, 'alphabetical')}>
              <button type='button' className={style.sortableHeader} onClick={() => handleSort('alphabetical')}>
                Project
                <SortIcon sortMode={sortMode} type='alphabetical' />
              </button>
            </th>
            <th aria-sort={getAriaSort(sortMode, 'modified')}>
              <button type='button' className={style.sortableHeader} onClick={() => handleSort('modified')}>
                Last modified
                <SortIcon sortMode={sortMode} type='modified' />
              </button>
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.reorderedProjectFiles.map((project) => (
            <ProjectListItem
              key={project.id}
              id={project.id}
              name={project.name}
              title={project.title}
              updatedAt={project.updatedAt}
              onToggleEditMode={handleToggleEditMode}
              onSubmit={handleClear}
              onRefetch={handleRefetch}
              editingId={editingId}
              editingMode={editingMode}
              current={project.id === data.loadedProjectId}
            />
          ))}
        </tbody>
      </Panel.Table>
    </>
  );
}

function SortIcon({ sortMode, type }: { sortMode: ProjectSortMode; type: SortParameter }) {
  const prefix = `${type}-`;
  if (sortMode === `${prefix}asc`) return <IoArrowDown />;
  if (sortMode === `${prefix}desc`) return <IoArrowUp />;
  return null;
}

function getAriaSort(sortMode: ProjectSortMode, type: SortParameter): 'ascending' | 'descending' | 'none' {
  if (sortMode === `${type}-asc`) return 'ascending';
  if (sortMode === `${type}-desc`) return 'descending';
  return 'none';
}
