import { ProjectStartup } from 'ontime-types';
import { useState } from 'react';
import { IoClose } from 'react-icons/io5';
import { useNavigate } from 'react-router';

import { loadDemo, loadProject } from '../../../common/api/db';
import { invalidateAllCaches, maybeAxiosError } from '../../../common/api/utils';
import Button from '../../../common/components/buttons/Button';
import IconButton from '../../../common/components/buttons/IconButton';
import Checkbox from '../../../common/components/checkbox/Checkbox';
import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import Info from '../../../common/components/info/Info';
import ExternalLink from '../../../common/components/link/external-link/ExternalLink';
import Modal from '../../../common/components/modal/Modal';
import useShowWelcomeDialog from '../../../common/hooks-query/useShowWelcomeDialog';
import { useProjectImport } from '../../../common/hooks/useProjectImport';
import { appVersion, discordUrl, documentationUrl, isOntimeCloud, websiteUrl } from '../../../externals';
import * as Panel from '../../../features/app-settings/panel-utils/PanelUtils';
import LegacyProjectsHint from './composite/LegacyProjectsHint';
import WelcomeProjectList from './composite/WelcomeProjectList';
import { getStartupMessage, getWelcomeTitle } from './welcome.utils';

import style from './Welcome.module.scss';

interface WelcomeProps {
  projectStartup: ProjectStartup | null;
  /** v4 left projects behind, which the docs say how to import */
  hasLegacyProjects?: boolean;
  onClose: () => void;
}

export default function Welcome({ projectStartup, hasLegacyProjects, onClose }: WelcomeProps) {
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  // a first run with the v4 hint has one thing to say: where the projects are
  const startupMessage =
    projectStartup?.reason === 'first-run' && hasLegacyProjects ? null : getStartupMessage(projectStartup, Boolean(isOntimeCloud));
  const { showWelcomeDialog, setShowWelcomeDialog } = useShowWelcomeDialog();
  const { inputProps, selectFile, isImporting } = useProjectImport({
    onImported: onClose,
    onError: setErrorMessage,
  });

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
    selectFile();
  };

  /** handle redirect to create modal */
  const handleCallCreate = () => {
    navigate('/editor?settings=project__create');
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={() => onClose()}
      showBackdrop
      bodyElements={
        <div className={style.sections}>
          <div className={style.about}>
            <img src='ontime-logo.png' alt='ontime' className={style.logo} />
            <div>Ontime v{appVersion}</div>
            <ExternalLink href={websiteUrl}>Website</ExternalLink>
            <ExternalLink href={documentationUrl}>Read the docs</ExternalLink>
            <ExternalLink href={discordUrl}>Discord server</ExternalLink>
          </div>
          <div className={style.column}>
            <div className={style.header}>
              {getWelcomeTitle(projectStartup)}
              <IconButton aria-label='close welcome modal' variant='subtle-white' onClick={() => onClose()}>
                <IoClose />
              </IconButton>
            </div>
            {startupMessage && <Info type={startupMessage.type}>{startupMessage.text}</Info>}
            {hasLegacyProjects && <LegacyProjectsHint />}
            <Editor.Title>Select project</Editor.Title>
            <div className={style.projects}>
              <Panel.Table className={style.table}>
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Last modified</th>
                  </tr>
                </thead>
                <WelcomeProjectList
                  loadProject={(id) => openProject(() => loadProject(id))}
                  onClose={() => onClose()}
                />
              </Panel.Table>
            </div>
          </div>
        </div>
      }
      footerElements={
        <div className={style.column}>
          {errorMessage && <Info type='error'>{errorMessage}</Info>}
          <div className={style.buttonRow}>
            <Button onClick={() => openProject(loadDemo)} disabled={isOpening || isImporting}>
              New demo project
            </Button>
            <input {...inputProps} />
            <Button onClick={handleImport} disabled={isOpening || isImporting} loading={isImporting}>
              Import project
            </Button>
            <Button variant='primary' onClick={handleCallCreate}>
              Create new...
            </Button>
          </div>
          <Editor.Label className={style.inline}>
            <Checkbox
              checked={showWelcomeDialog ?? true}
              disabled={showWelcomeDialog === undefined}
              onCheckedChange={handleShowOnStartup}
            />
            Show this modal on next startup
          </Editor.Label>
        </div>
      }
    />
  );
}
