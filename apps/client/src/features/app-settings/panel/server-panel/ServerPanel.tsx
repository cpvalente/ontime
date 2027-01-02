import useScrollIntoView from '../../../../common/hooks/useScrollIntoView';
import { usePing } from '../../../../common/hooks/useSocket';
import { capabilities, isOntimeCloud } from '../../../../externals';
import type { PanelBaseProps } from '../../panel-list/PanelList';
import * as Panel from '../../panel-utils/PanelUtils';
import ShutdownPanel from '../shutdown-panel/ShutdownPanel';
import ClientControlPanel from './client-control/ClientControlPanel';
import McpSection from './McpSection';
import LogExport from './NetworkLogExport';
import ServerPortSettings from './ServerPortSettings';

export default function ServerPanel({ location }: PanelBaseProps) {
  const clientsRef = useScrollIntoView<HTMLDivElement>('clients', location);
  const mcpRef = useScrollIntoView<HTMLDivElement>('mcp', location);
  const logRef = useScrollIntoView<HTMLDivElement>('log', location);
  const shutdownRef = useScrollIntoView<HTMLDivElement>('shutdown', location);

  return (
    <>
      {isOntimeCloud && <OntimeCloudStats />}
      <div ref={clientsRef}>
        {capabilities.canChangePort && <ServerPortSettings />}
        <ClientControlPanel />
      </div>
      <div ref={mcpRef}>
        <McpSection />
      </div>
      <div ref={logRef}>
        <LogExport />
      </div>
      <div ref={shutdownRef}>
        <ShutdownPanel />
      </div>
    </>
  );
}

function OntimeCloudStats() {
  const ping = usePing();

  return (
    <Panel.Section>
      <Panel.Card>
        <Panel.SubHeader>Ontime Cloud</Panel.SubHeader>
        <Panel.Description>Current ping: {Math.round(ping)}ms</Panel.Description>
      </Panel.Card>
    </Panel.Section>
  );
}
