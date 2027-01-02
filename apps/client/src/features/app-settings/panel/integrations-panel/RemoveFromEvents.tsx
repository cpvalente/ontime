import type { AutomationUsage } from 'ontime-types';
import { useState } from 'react';

import { getAutomationUsage, removeAutomationFromEvents } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Dialog from '../../../../common/components/dialog/Dialog';
import * as Panel from '../../panel-utils/PanelUtils';
import AutomationUsageList from './AutomationUsageList';

interface RemoveFromEventsProps {
  automationId: string;
  loadedRundownId: string;
}

/** Looks up which events use the automation, then asks whether to remove it from the loaded rundown or from all */
export default function RemoveFromEvents({ automationId, loadedRundownId }: RemoveFromEventsProps) {
  const [usage, setUsage] = useState<AutomationUsage | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (request: () => Promise<AutomationUsage | null>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      setUsage(await request());
    } catch (error) {
      setError(maybeAxiosError(error));
    } finally {
      setIsBusy(false);
    }
  };

  const removeFrom = (rundownId?: string) =>
    run(async () => {
      await removeAutomationFromEvents(automationId, rundownId);
      return null;
    });

  const handleClose = () => {
    setUsage(null);
    setError(undefined);
  };

  const isUsed = usage !== null && usage.length > 0;
  const isUsedInLoaded = isUsed && usage.some(({ rundownId }) => rundownId === loadedRundownId);
  const isUsedInOthers = isUsed && usage.some(({ rundownId }) => rundownId !== loadedRundownId);

  return (
    <>
      {error && usage === null && <Panel.Error>{error}</Panel.Error>}
      <Button
        variant='ghosted-white'
        onClick={() => run(() => getAutomationUsage(automationId))}
        loading={isBusy && usage === null}
      >
        Remove from events
      </Button>
      <Dialog
        isOpen={usage !== null}
        onClose={handleClose}
        title='Remove from events'
        showBackdrop
        showCloseButton
        bodyElements={
          isUsed ? (
            <>
              <AutomationUsageList usage={usage} />
              <p>The events are changed right away, this cannot be undone.</p>
              {error && <Panel.Error>{error}</Panel.Error>}
            </>
          ) : (
            <p>No event uses this automation, in any rundown.</p>
          )
        }
        footerElements={
          <>
            <Button variant='subtle-white' size='large' onClick={handleClose}>
              {isUsed ? 'Cancel' : 'Close'}
            </Button>
            {isUsedInLoaded && (
              <Button variant='destructive' size='large' disabled={isBusy} onClick={() => removeFrom(loadedRundownId)}>
                Remove from loaded rundown
              </Button>
            )}
            {isUsedInOthers && (
              <Button variant='destructive' size='large' disabled={isBusy} onClick={() => removeFrom()}>
                Remove from all rundowns
              </Button>
            )}
          </>
        }
      />
    </>
  );
}
