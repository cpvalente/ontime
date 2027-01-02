import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import useScrollIntoView from '../../../../common/hooks/useScrollIntoView';
import type { PanelBaseProps } from '../../panel-list/PanelList';
import AutomationSettingsForm from './AutomationSettingsForm';
import AutomationsList from './AutomationsList';
import McpSection from './McpSection';

export default function IntegrationsPanel({ location }: PanelBaseProps) {
  const { data, status } = useAutomationSettings();
  const mcpRef = useScrollIntoView<HTMLDivElement>('mcp', location);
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
        <AutomationsList
          automations={data.automations}
          enabledAutomations={data.enabledAutomations}
          isLoading={isLoading}
        />
      </div>
      <div ref={mcpRef}>
        <McpSection />
      </div>
    </>
  );
}
