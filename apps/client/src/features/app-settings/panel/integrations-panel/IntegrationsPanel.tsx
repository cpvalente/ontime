import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import useScrollIntoView from '../../../../common/hooks/useScrollIntoView';
import type { PanelBaseProps } from '../../panel-list/PanelList';
import * as Panel from '../../panel-utils/PanelUtils';
import AutomationSettingsForm from './AutomationSettingsForm';
import AutomationsList from './AutomationsList';
import SharedLibraryList from './SharedLibraryList';

export default function IntegrationsPanel({ location }: PanelBaseProps) {
  const { data, status } = useAutomationSettings();
  const automationsRef = useScrollIntoView<HTMLDivElement>('automations', location);
  const filtersRef = useScrollIntoView<HTMLDivElement>('filters', location);
  const actionsRef = useScrollIntoView<HTMLDivElement>('actions', location);

  const isLoading = status === 'pending';
  const automationState = isLoading ? undefined : data.enabledAutomations;
  const oscInputState = isLoading ? undefined : data.enabledOscIn;

  return (
    <>
      <Panel.Header>Integrations</Panel.Header>
      <div ref={automationsRef}>
        <AutomationSettingsForm
          enabledAutomations={data.enabledAutomations}
          enabledOscIn={data.enabledOscIn}
          oscPortIn={data.oscPortIn}
          automationState={automationState}
          oscInputState={oscInputState}
          isLoading={isLoading}
        />
      </div>
      <div>
        <AutomationsList settings={data} enabledAutomations={automationState} isLoading={isLoading} />
      </div>
      <SharedLibraryList settings={data} isLoading={isLoading} filtersRef={filtersRef} actionsRef={actionsRef} />
    </>
  );
}
