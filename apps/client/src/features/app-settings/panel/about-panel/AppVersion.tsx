import ExternalLink from '../../../../common/components/link/external-link/ExternalLink';
import useAppVersion from '../../../../common/hooks-query/useAppVersion';
import { appVersion, capabilities } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';

import style from './AppVersion.module.scss';

export default function AppVersion() {
  const { data, isError } = useAppVersion({ checkNow: true });

  if (isError) {
    return (
      <Panel.ListItem>
        <Panel.Field title={`Ontime ${appVersion}`} description='' error='Could not fetch version information' />
      </Panel.ListItem>
    );
  }

  if (data.hasUpdates) {
    return (
      <Panel.ListItem>
        <Panel.Field
          title={
            <>
              <span className={style.updateIndicator} aria-hidden='true' />
              {`Ontime ${appVersion}`}
            </>
          }
          description={
            capabilities.canDownloadUpdates
              ? `Version ${data.version} is available.`
              : `Version ${data.version} is available. Restart your stage to update.`
          }
        />
        {capabilities.canDownloadUpdates && (
          <ExternalLink href={data.url}>Download the latest version from Ontime's page</ExternalLink>
        )}
      </Panel.ListItem>
    );
  }

  return (
    <Panel.ListItem>
      <Panel.Field title={`Ontime ${appVersion}`} description='You are using the latest version.' />
    </Panel.ListItem>
  );
}
