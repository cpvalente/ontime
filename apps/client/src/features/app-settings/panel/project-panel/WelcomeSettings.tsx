import { useState } from 'react';

import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import Switch from '../../../../common/components/switch/Switch';
import useShowWelcomeDialog from '../../../../common/hooks-query/useShowWelcomeDialog';
import { addDialog } from '../../../../common/stores/dialogStore';
import * as Panel from '../../panel-utils/PanelUtils';

export default function WelcomeSettings() {
  const { showWelcomeDialog, setShowWelcomeDialog } = useShowWelcomeDialog();
  const [error, setError] = useState<string>();

  const handleShowOnStartup = async (show: boolean) => {
    setError(undefined);
    try {
      await setShowWelcomeDialog(show);
    } catch (saveError) {
      setError(`Could not save startup preference: ${maybeAxiosError(saveError)}`);
    }
  };

  return (
    <Panel.ListGroup>
      <Panel.ListItem>
        <Panel.Field title='Welcome screen' description='Lists your projects when Ontime starts' error={error} />
        <Panel.InlineElements>
          <Button variant='subtle-white' onClick={() => addDialog('welcome')}>
            Open
          </Button>
          <Switch
            size='large'
            aria-label='Show the welcome screen when Ontime starts'
            checked={showWelcomeDialog ?? true}
            disabled={showWelcomeDialog === undefined}
            onCheckedChange={handleShowOnStartup}
          />
        </Panel.InlineElements>
      </Panel.ListItem>
    </Panel.ListGroup>
  );
}
