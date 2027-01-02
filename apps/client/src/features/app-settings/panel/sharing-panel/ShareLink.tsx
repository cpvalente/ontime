import { preventEscape } from '../../../../common/utils/keyEvent';
import { capabilities } from '../../../../externals';
import GenerateLinkFormExport from '../../../sharing/GenerateLinkFormExport';
import * as Panel from '../../panel-utils/PanelUtils';
import InfoNif from './NetworkInterfaces';

export default function ShareLink() {
  return (
    <Panel.Section>
      <Panel.Card>
        <Panel.SubHeader>Share view</Panel.SubHeader>
        {capabilities.canListNetworkInterfaces && (
          <Panel.Section>
            <Panel.Description>Open Ontime from another device at</Panel.Description>
            <InfoNif />
          </Panel.Section>
        )}
        <Panel.Section onKeyDown={(event) => preventEscape(event)}>
          <GenerateLinkFormExport />
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
