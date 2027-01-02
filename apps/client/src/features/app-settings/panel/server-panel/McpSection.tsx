import { Access } from 'ontime-types';
import { useEffect, useState } from 'react';

import { generateUrl } from '../../../../common/api/session';
import CopyTag from '../../../../common/components/copy-tag/CopyTag';
import { serverURL } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';

export default function McpSection() {
  const [mcpEndpointUrl, setMcpEndpointUrl] = useState('');
  const [readOnlyUrl, setReadOnlyUrl] = useState('');

  // generate url
  useEffect(() => {
    // the page origin is reachable wherever the user is browsing from,
    // and follows the deployment (cloud, reverse proxy, port mappings)
    // we are reusing the endpoint, so locking config and nav have no effect
    const options = { baseUrl: serverURL, path: 'mcp', authenticate: true, lockConfig: false, lockNav: false };
    generateUrl(options)
      .then(setMcpEndpointUrl)
      .catch(() => {
        setMcpEndpointUrl('');
      });
    // refused when the server has no read password
    generateUrl({ ...options, access: Access.read })
      .then(setReadOnlyUrl)
      .catch(() => {
        setReadOnlyUrl('');
      });
  }, []);

  const mcpClientConfig = mcpEndpointUrl
    ? JSON.stringify({ mcpServers: { ontime: { url: mcpEndpointUrl } } }, null, 2)
    : '';

  return (
    <Panel.Section>
      <Panel.Card>
        <Panel.SubHeader>MCP server</Panel.SubHeader>
        <Panel.ListGroup>
          <Panel.ListItem>
            <Panel.Field title='Endpoint URL' description='For your MCP client settings' />
            {mcpEndpointUrl && (
              <CopyTag copyValue={mcpEndpointUrl} label='endpoint URL'>
                {mcpEndpointUrl}
              </CopyTag>
            )}
          </Panel.ListItem>
          {readOnlyUrl && (
            <Panel.ListItem>
              <Panel.Field title='Read-only endpoint URL' description='Cannot make changes' />
              <CopyTag copyValue={readOnlyUrl} label='read-only URL'>
                {readOnlyUrl}
              </CopyTag>
            </Panel.ListItem>
          )}
          <Panel.ListItem>
            <Panel.Field
              title='Client configuration snippet'
              description='Paste this into your AI agent settings under "mcpServers"'
            />
            {mcpEndpointUrl && (
              <CopyTag copyValue={mcpClientConfig} label='client configuration'>
                {mcpClientConfig}
              </CopyTag>
            )}
          </Panel.ListItem>
        </Panel.ListGroup>
      </Panel.Card>
    </Panel.Section>
  );
}
