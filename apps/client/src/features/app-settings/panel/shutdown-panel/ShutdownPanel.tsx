import { useState } from 'react';

import Button from '../../../../common/components/buttons/Button';
import ConfirmDialog from '../../../../common/components/confirm-dialog/ConfirmDialog';
import ExternalLink from '../../../../common/components/link/external-link/ExternalLink';
import { useElectronEvent } from '../../../../common/hooks/useElectronEvent';
import { capabilities, dashboardUrl } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';

export default function ShutdownPanel() {
  const { isElectron, sendToElectron } = useElectronEvent();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const sendShutdown = () => {
    setIsConfirmOpen(false);
    sendToElectron('shutdown', 'now');
  };

  return (
    <>
      <Panel.Section>
        <Panel.Card>
          <Panel.SubHeader>Shutdown</Panel.SubHeader>
          {capabilities.canShutdown ? (
            <>
              <Panel.Field
                title='Stop the Ontime server'
                description='Your project is kept, the runtime state is lost.'
              />
              <Panel.Section>
                <Button variant='destructive' onClick={() => setIsConfirmOpen(true)} disabled={!isElectron}>
                  Shut down Ontime
                </Button>
                {!isElectron && (
                  <Panel.Description>
                    Shut down Ontime from the desktop app or from where you started it.
                  </Panel.Description>
                )}
              </Panel.Section>
              <ConfirmDialog
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                title='Shut down Ontime'
                confirmLabel='Shut down Ontime'
                onConfirm={sendShutdown}
              >
                Shut down Ontime? Every connected screen loses its timer.
              </ConfirmDialog>
            </>
          ) : (
            <>
              <Panel.Field
                title='Ontime Cloud dashboard'
                description='The server is shut down from the Ontime Cloud dashboard.'
              />
              {dashboardUrl && (
                <Panel.Section>
                  <ExternalLink href={dashboardUrl}>Open the Ontime Cloud dashboard</ExternalLink>
                </Panel.Section>
              )}
            </>
          )}
        </Panel.Card>
      </Panel.Section>
    </>
  );
}
