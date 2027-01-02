import { useState } from 'react';
import { IoAdd } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import { useStopTimerConfirm } from '../../../../common/components/confirm-dialog/useStopTimerConfirm';
import { useProjectImport } from '../../../../common/hooks/useProjectImport';
import * as Panel from '../../panel-utils/PanelUtils';
import useAppSettingsNavigation from '../../useAppSettingsNavigation';
import ProjectList from './ProjectList';
import WelcomeSettings from './WelcomeSettings';

export default function ManageProjects() {
  const { setLocation } = useAppSettingsNavigation();
  const [error, setError] = useState('');
  const { confirmStop, stopTimerDialog } = useStopTimerConfirm();
  const { inputProps, selectFile, isImporting } = useProjectImport({
    onError: setError,
  });

  const handleImport = () => {
    setError('');
    confirmStop({
      title: 'Import project',
      confirmLabel: 'Import project',
      body: 'The project is loaded once it is imported.',
      action: selectFile,
    });
  };

  return (
    <Panel.Section>
      <input {...inputProps} />
      <Panel.Card>
        <Panel.SubHeader>
          Projects
          <Panel.InlineElements>
            <Button variant='subtle-white' onClick={handleImport} disabled={isImporting} loading={isImporting}>
              Import project
            </Button>
            <Button variant='subtle-white' onClick={() => setLocation('project__create')} disabled={isImporting}>
              New <IoAdd />
            </Button>
          </Panel.InlineElements>
        </Panel.SubHeader>
        {error && <Panel.Error>{error}</Panel.Error>}
        <ProjectList />
        <Panel.Divider />
        <WelcomeSettings />
      </Panel.Card>
      {stopTimerDialog}
    </Panel.Section>
  );
}
