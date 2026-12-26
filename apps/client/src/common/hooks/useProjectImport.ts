import { ChangeEvent, useRef, useState } from 'react';

import { createProjectFromJson, importProject } from '../api/projects';
import { invalidateAllCaches, maybeAxiosError } from '../api/utils';
import { useDialogStore } from '../stores/dialogStore';
import { isJsonFile, validateExportedProject, validateProjectJson } from '../utils/uploadUtils';

interface ProjectImportOptions {
  /** called once the project is loaded */
  onImported?: () => void;
  onError: (message: string) => void;
}

function getFileError(file: File, error: unknown): string {
  return `Could not open "${file.name}": ${maybeAxiosError(error)}`;
}

async function startFromJson(file: File) {
  const project = await createProjectFromJson(file);
  if (project.leftOut.length > 0) useDialogStore.getState().setIncompleteProject(project);
}

/**
 * Sends a picked file to the server, which makes a project from it and loads it
 */
function useProjectUpload({ onImported, onError }: ProjectImportOptions) {
  const [isImporting, setIsImporting] = useState(false);

  const upload = async (file: File, validate: (file: File) => void, send: (file: File) => Promise<unknown>) => {
    try {
      validate(file);
    } catch (error) {
      // nothing reached the server
      onError(getFileError(file, error));
      return;
    }

    setIsImporting(true);
    try {
      await send(file);
      // before the refresh, so a dialog closes without waiting on slow queries
      onImported?.();
    } catch (error) {
      onError(getFileError(file, error));
    } finally {
      // a failed import may still have changed the projects
      await invalidateAllCaches();
      setIsImporting(false);
    }
  };

  return { upload, isImporting };
}

/**
 * Picks a file through a hidden file input, which the caller renders with the props
 */
function useFileInput(accept: string, onSelect: (file: File) => void) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    // the input only reports changes, clearing it allows picking the same file after a failure
    event.target.value = '';
    if (selectedFile) onSelect(selectedFile);
  };

  const inputProps = {
    ref: fileInputRef,
    type: 'file',
    accept,
    style: { display: 'none' },
    onChange: handleFileChange,
    'data-testid': 'file-input',
  } as const;

  return { inputProps, selectFile };
}

/**
 * Imports an exported project
 * Older versions only exported JSON, so it can be picked too, and starts a new project
 */
export function useProjectImport(options: ProjectImportOptions) {
  const { upload, isImporting } = useProjectUpload(options);

  const { inputProps, selectFile } = useFileInput('.ontime,.json', (file) =>
    isJsonFile(file)
      ? upload(file, validateProjectJson, startFromJson)
      : upload(file, validateExportedProject, importProject),
  );

  return { inputProps, selectFile, isImporting };
}
