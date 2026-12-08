import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import useScrollIntoView from '../../../../common/hooks/useScrollIntoView';
import type { PanelBaseProps } from '../../panel-list/PanelList';
import AutomationSettingsForm from './AutomationSettingsForm';
import AutomationsList from './AutomationsList';

export default function IntegrationsPanel({ location }: PanelBaseProps) {
  const { data, status } = useAutomationSettings();
  const automationsRef = useScrollIntoView<HTMLDivElement>('automations', location);

  const isLoading = status === 'pending';

  return (
    <>
      <div ref={automationsRef}>
        <AutomationSettingsForm
          enabledAutomations={data.enabledAutomations}
          enabledOscIn={data.enabledOscIn}
          oscPortIn={data.oscPortIn}
          isLoading={isLoading}
        />
      </div>
      <div>
        <AutomationsList settings={data} enabledAutomations={data.enabledAutomations} isLoading={isLoading} />
      </div>
    </>
  );
}
