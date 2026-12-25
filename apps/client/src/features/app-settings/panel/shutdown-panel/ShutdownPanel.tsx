import { useState } from 'react';

import { postShutdown } from '../../../../common/api/session';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import ConfirmDialog from '../../../../common/components/confirm-dialog/ConfirmDialog';
import ExternalLink from '../../../../common/components/link/external-link/ExternalLink';
import { capabilities, dashboardUrl, isLocalhost } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';

export default function ShutdownPanel() {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendShutdown = async () => {
    setIsConfirmOpen(false);
    setError(null);
    try {
      await postShutdown();
    } catch (error) {
      setError(maybeAxiosError(error));
    }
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
                <Button variant='destructive' onClick={() => setIsConfirmOpen(true)} disabled={!isLocalhost}>
                  Shut down Ontime
                </Button>
                {!isLocalhost && <Panel.Description>Only available from the machine running Ontime.</Panel.Description>}
                {error && <Panel.Error>{error}</Panel.Error>}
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
