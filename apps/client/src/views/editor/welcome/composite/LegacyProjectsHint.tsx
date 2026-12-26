import Info from '../../../../common/components/info/Info';
import ExternalLink from '../../../../common/components/link/external-link/ExternalLink';
import { documentationUrl } from '../../../../externals';

/** where the docs say how to find the v4 projects and import them */
export const legacyProjectsDocsUrl = `${documentationUrl}/ontime/coming-from-v4/`;

/**
 * Points a new user at their v4 projects, the docs carry the how-to
 */
export default function LegacyProjectsHint() {
  return (
    <Info>
      Coming from Ontime v4? Your projects are untouched.{' '}
      <ExternalLink href={legacyProjectsDocsUrl} inline>
        Bring them into v5
      </ExternalLink>
    </Info>
  );
}
