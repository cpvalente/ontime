import { ProjectStartup, ProjectSummary } from 'ontime-types';
import { useRef, useState } from 'react';
import { IoClose } from 'react-icons/io5';

import { loadDemo, loadProject } from '../../../common/api/projects';
import { invalidateAllCaches, maybeAxiosError } from '../../../common/api/utils';
import Button from '../../../common/components/buttons/Button';
import IconButton from '../../../common/components/buttons/IconButton';
import Checkbox from '../../../common/components/checkbox/Checkbox';
import { useStopTimerConfirm } from '../../../common/components/confirm-dialog/useStopTimerConfirm';
import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import Info from '../../../common/components/info/Info';
import Input from '../../../common/components/input/input/Input';
import ExternalLink from '../../../common/components/link/external-link/ExternalLink';
import Modal from '../../../common/components/modal/Modal';
import { useOrderedProjectList } from '../../../common/hooks-query/useProjectList';
import useShowWelcomeDialog from '../../../common/hooks-query/useShowWelcomeDialog';
import { useListHighlight } from '../../../common/hooks/useListHighlight';
import { useProjectImport } from '../../../common/hooks/useProjectImport';
import { appVersion, discordUrl, documentationUrl, isOntimeCloud, websiteUrl } from '../../../externals';
import * as Panel from '../../../features/app-settings/panel-utils/PanelUtils';
import QuickStart from '../../../features/app-settings/quick-start/QuickStart';
import LegacyProjectsHint from './composite/LegacyProjectsHint';
import WelcomeProjectList from './composite/WelcomeProjectList';
import { filterProjects, getStartupMessage, getWelcomeTitle } from './welcome.utils';

import style from './Welcome.module.scss';

interface WelcomeProps {
  projectStartup: ProjectStartup | null;
  /** v4 left projects behind, which the docs say how to import */
  hasLegacyProjects?: boolean;
  onClose: () => void;
}

export default function Welcome({ projectStartup, hasLegacyProjects, onClose }: WelcomeProps) {
  const { data, status } = useOrderedProjectList();
  const { confirmStop, stopTimerDialog } = useStopTimerConfirm();
  const [isCreating, setIsCreating] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  const startupMessage = getStartupMessage(projectStartup, Boolean(isOntimeCloud));
  const { showWelcomeDialog, setShowWelcomeDialog } = useShowWelcomeDialog();
  const { inputProps, selectFile, isImporting } = useProjectImport({
    onImported: onClose,
    onError: setErrorMessage,
  });

  const projects = filterProjects(data.reorderedProjectFiles, query);

  /** loads a project, once however often it is clicked */
  const openProject = async (load: () => Promise<unknown>) => {
    if (isOpening) return;
    setIsOpening(true);
    setErrorMessage(null);
    try {
      await load();
      await invalidateAllCaches();
      onClose();
    } catch (error) {
      setErrorMessage(maybeAxiosError(error));
    } finally {
      setIsOpening(false);
    }
  };

  const handleShowOnStartup = async (show: boolean) => {
    setErrorMessage(null);
    try {
      await setShowWelcomeDialog(show);
    } catch (error) {
      setErrorMessage(`Could not save startup preference: ${maybeAxiosError(error)}`);
    }
  };

  const handleImport = () => {
    setErrorMessage(null);
    confirmStop({
      title: 'Import project',
      confirmLabel: 'Import project',
      body: 'The project is loaded once it is imported.',
      action: selectFile,
    });
  };

  const handleLoadDemo = () => {
    confirmStop({
      title: 'New demo project',
      confirmLabel: 'New demo project',
      body: 'A new demo project is made and loaded.',
      action: () => openProject(loadDemo),
    });
  };

  const chooseProject = (project: ProjectSummary) => {
    if (project.id === data.loadedProjectId) {
      onClose();
      return;
    }
    confirmStop({
      title: 'Load project',
      confirmLabel: 'Load project',
      body: (
        <>
          Load <strong>{project.name}</strong>?
        </>
      ),
      action: () => openProject(() => loadProject(project.id)),
    });
  };

  const { highlightedId, highlightedRef, highlight, handleKeyDown } = useListHighlight<
    ProjectSummary,
    HTMLTableRowElement
  >(projects, chooseProject);

  // opens with the loaded project in the list, rather than empty for a moment
  if (status === 'pending') {
    return null;
  }

  if (isCreating) {
    return <QuickStart onCancel={() => setIsCreating(false)} onCreated={onClose} />;
  }

  return (
    <Modal
      isOpen
      onClose={() => onClose()}
      showBackdrop
      initialFocus={searchRef}
      bodyElements={
        <div className={style.sections}>
          <div className={style.about}>
            <img src='ontime-logo.png' alt='ontime' className={style.logo} />
            <div>Ontime v{appVersion}</div>
            <ExternalLink href={websiteUrl}>Website</ExternalLink>
            <ExternalLink href={documentationUrl}>Read the docs</ExternalLink>
            <ExternalLink href={discordUrl}>Discord</ExternalLink>
          </div>
          <div className={style.column}>
            <div className={style.header}>
              {getWelcomeTitle(projectStartup)}
              <IconButton aria-label='Close welcome screen' variant='subtle-white' onClick={() => onClose()}>
                <IoClose />
              </IconButton>
            </div>
            {startupMessage && <Info type={startupMessage.type}>{startupMessage.text}</Info>}
            {hasLegacyProjects && <LegacyProjectsHint />}
            <Input
              ref={searchRef}
              fluid
              placeholder='Search projects'
              aria-label='Search projects'
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className={style.projects}>
              <Panel.Table>
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Last modified</th>
                  </tr>
                </thead>
                <WelcomeProjectList
                  projects={projects}
                  loadedProjectId={data.loadedProjectId}
                  query={query}
                  hasError={status === 'error'}
                  highlightedId={highlightedId}
                  highlightedRef={highlightedRef}
                  onHighlight={highlight}
                  onChoose={chooseProject}
                />
              </Panel.Table>
            </div>
          </div>
          {stopTimerDialog}
        </div>
      }
      footerElements={
        <div className={style.column}>
          {errorMessage && <Info type='error'>{errorMessage}</Info>}
          <div className={style.buttonRow}>
            <Button variant='subtle-white' onClick={handleLoadDemo} disabled={isOpening || isImporting}>
              New demo project
            </Button>
            <input {...inputProps} />
            <Button
              variant='subtle-white'
              onClick={handleImport}
              disabled={isOpening || isImporting}
              loading={isImporting}
            >
              Import project
            </Button>
            <Button variant='primary' onClick={() => setIsCreating(true)} disabled={isOpening || isImporting}>
              Create project
            </Button>
          </div>
          <Editor.Label className={style.inline}>
            <Checkbox
              checked={showWelcomeDialog ?? true}
              disabled={showWelcomeDialog === undefined}
              onCheckedChange={handleShowOnStartup}
            />
            Show when Ontime starts
          </Editor.Label>
        </div>
      }
    />
  );
}
