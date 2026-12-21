import { useQuery } from '@tanstack/react-query';
import { ProjectFile, ProjectFileList, ProjectFileListResponse } from 'ontime-types';
import { useEffect, useMemo, useRef } from 'react';

import { queryRefetchIntervalSlow } from '../../ontimeConfig';
import { PROJECT_LIST } from '../api/constants';
import { getProjects } from '../api/db';

const placeholderProjectList: ProjectFileListResponse = {
  files: [],
  loadedProjectId: '',
  skipped: 0,
};

const projectListQuery = {
  queryKey: PROJECT_LIST,
  queryFn: ({ signal }: { signal: AbortSignal }) => getProjects({ signal }),
  placeholderData: (previousData: ProjectFileListResponse | undefined) => previousData,
  refetchInterval: queryRefetchIntervalSlow,
};

function useProjectList() {
  const { data, status, refetch } = useQuery(projectListQuery);
  return { data: data ?? placeholderProjectList, status, refetch };
}

export type ProjectSortMode = 'alphabetical-asc' | 'alphabetical-desc' | 'modified-asc' | 'modified-desc';
type SortComparator = (a: ProjectFile, b: ProjectFile) => number;
const sortComparators: Record<ProjectSortMode, SortComparator> = {
  'alphabetical-asc': (a, b) => a.name.localeCompare(b.name),
  'alphabetical-desc': (a, b) => b.name.localeCompare(a.name),
  'modified-asc': (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
  'modified-desc': (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
};

/**
 * Sorts the projects, keeping the loaded project, found by its id, on top
 */
export function orderProjects(files: ProjectFileList, loadedProjectId: string, sort: ProjectSortMode): ProjectFileList {
  const sorted = [...files].sort(sortComparators[sort]);

  const currentlyLoadedIndex = sorted.findIndex((project) => project.id === loadedProjectId);
  if (currentlyLoadedIndex > 0) {
    const [loaded] = sorted.splice(currentlyLoadedIndex, 1);
    sorted.unshift(loaded);
  }

  return sorted;
}

export function useOrderedProjectList(sort: ProjectSortMode = 'modified-desc') {
  const response = useProjectList();
  const { files, loadedProjectId, skipped } = response.data;

  const reorderedProjectFiles = useMemo(
    () => orderProjects(files, loadedProjectId, sort),
    [files, loadedProjectId, sort],
  );

  return {
    ...response,
    data: { reorderedProjectFiles, loadedProjectId, skipped },
  };
}

/**
 * The id of the loaded project, empty before one is loaded
 * Reads the project list query without sorting it
 */
export function useLoadedProjectId(): string {
  const { data } = useQuery({
    ...projectListQuery,
    select: (response) => response.loadedProjectId,
  });
  return data ?? '';
}

/**
 * The name of the loaded project, empty before one is loaded
 */
export function useLoadedProjectName(): string {
  const { data } = useQuery({
    ...projectListQuery,
    select: ({ files, loadedProjectId }) => files.find((project) => project.id === loadedProjectId)?.name,
  });
  return data ?? '';
}

/**
 * Calls back when another project is loaded, so editors of the previous project do not save into the new one
 * Reading the list for the first time is not a switch
 */
export function useOnLoadedProjectChange(onChange: () => void) {
  const loadedProjectId = useLoadedProjectId();
  const previousId = useRef(loadedProjectId);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (!loadedProjectId) return;
    if (previousId.current && previousId.current !== loadedProjectId) {
      onChangeRef.current();
    }
    previousId.current = loadedProjectId;
  }, [loadedProjectId]);
}
