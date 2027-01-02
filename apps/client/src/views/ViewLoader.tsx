import { PropsWithChildren, Suspense } from 'react';

import ConnectionIndicator from '../common/components/connection-indicator/ConnectionIndicator';
import useCssOverride from '../common/hooks-query/useCssOverride';
import useViewSettings from '../common/hooks-query/useViewSettings';
import Loader from './common/loader/Loader';
import { makeColourString } from './common/viewUtils';

const scriptTagId = 'ontime-stylesheet-override';

function OverrideStyles() {
  'use memo';
  const { data: settings } = useViewSettings();
  const { overrideStyles } = settings;
  const { data: css } = useCssOverride(overrideStyles);
  const cssBlob = URL.createObjectURL(new Blob([css], { type: 'text/css' }));

  //@ts-expect-error disabled exists on link when rel='stylesheet' https://react.dev/reference/react-dom/components/link#props
  return <link id={scriptTagId} rel='stylesheet' href={cssBlob} precedence='high' disabled={!overrideStyles} />;
}

export default function ViewLoader({ children }: PropsWithChildren) {
  'use memo';
  // we need to be able to override the background colour with the key param
  const searchParams = new URLSearchParams(window.location.search);
  // the editor stores colours without the leading #
  const colourFromParams = makeColourString(searchParams.get('keyColour')) ?? '#101010';

  return (
    <>
      <style>{`body { background: var(--background-color-override, ${colourFromParams}); }`}</style>
      <ConnectionIndicator />
      <Suspense
        fallback={
          <>
            <Loader />
          </>
        }
      >
        <OverrideStyles />
        {children}
      </Suspense>
    </>
  );
}
