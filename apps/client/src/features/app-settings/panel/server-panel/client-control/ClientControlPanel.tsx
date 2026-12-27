import * as Panel from '../../../panel-utils/PanelUtils';
import ClientList from './ClientList';

export default function ClientControlPanel() {
  return (
    <Panel.Section>
      <Panel.Card>
        <Panel.SubHeader>Clients</Panel.SubHeader>
        <ClientList />
      </Panel.Card>
    </Panel.Section>
  );
}
