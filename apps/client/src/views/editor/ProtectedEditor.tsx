import { useDisclosure, useHotkeys } from '@mantine/hooks';
import { useCallback, useEffect } from 'react';
import { IoApps, IoClose, IoSettingsOutline } from 'react-icons/io5';

import IconButton from '../../common/components/buttons/IconButton';
import CloudWarning from '../../common/components/cloud-warning/CloudWarning';
import NavigationMenu from '../../common/components/navigation-menu/NavigationMenu';
import ProtectRoute from '../../common/components/protect-route/ProtectRoute';
import { RundownScopeProvider } from '../../common/context/RundownScopeContext';
import { useElectronListener } from '../../common/hooks/useElectronEvent';
import { useWindowTitle } from '../../common/hooks/useWindowTitle';
import AppSettings from '../../features/app-settings/AppSettings';
import useAppSettingsNavigation from '../../features/app-settings/useAppSettingsNavigation';
import EditorOverview from '../../features/overview/EditorOverview';
import Editor from './Editor';
import EditorLayoutOptions from './EditorLayoutOptions';
import IncompleteProject from './incomplete-project/IncompleteProject';
import WelcomePlacement from './welcome/WelcomePlacement';

import styles from './ProtectedEditor.module.scss';

export default function ProtectedEditor() {
  const { isOpen: isSettingsOpen, setLocation, close } = useAppSettingsNavigation();
  const [isOpen, handler] = useDisclosure();

  useWindowTitle('Editor');

  // we need to register the listener to change the editor location
  useElectronListener();

  // listen to shutdown request from electron process
  useEffect(() => {
    if (window.process?.type !== 'renderer') return;
    const onShutdown = () => setLocation('server__shutdown');
    window.ipcRenderer.on('user-request-shutdown', onShutdown);
    return () => window.ipcRenderer.removeListener('user-request-shutdown', onShutdown);
  }, [setLocation]);

  const toggleSettings = useCallback(() => {
    if (isSettingsOpen) {
      close();
    } else {
      setLocation('project');
    }
  }, [close, isSettingsOpen, setLocation]);

  useHotkeys([['mod + ,', toggleSettings]]);

  return (
    <ProtectRoute permission='editor'>
      <CloudWarning />
      <div className={styles.mainContainer} data-testid='event-editor'>
        <WelcomePlacement />
        <IncompleteProject />
        <NavigationMenu isOpen={isOpen} onClose={handler.close} />
        {/* the titles and the rundown share a scope, so they follow one cursor,
            it sits above the settings so the selection survives opening them and changing layout */}
        <RundownScopeProvider rundownId={null}>{isSettingsOpen ? <AppSettings /> : <Editor />}</RundownScopeProvider>
        <EditorOverview>
          <IconButton aria-label='Toggle navigation' variant='subtle-white' size='xlarge' onClick={handler.open}>
            <IoApps />
          </IconButton>
          <IconButton aria-label='Toggle settings' variant='subtle-white' size='xlarge' onClick={toggleSettings}>
            {isSettingsOpen ? <IoClose /> : <IoSettingsOutline />}
          </IconButton>
          <EditorLayoutOptions />
        </EditorOverview>
      </div>
    </ProtectRoute>
  );
}
