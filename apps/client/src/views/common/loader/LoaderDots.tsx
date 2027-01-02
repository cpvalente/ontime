import { useEffect, useState } from 'react';

import style from './Loader.module.scss';

/** a load which is over sooner does not show the dots */
const showAfter = 300;

let mounted = 0;
let waitingSince = 0;

/** One wait can go through several loaders, eg: for the code of a view and then its data, so they share its start */
export default function LoaderDots() {
  const [waited] = useState(() => (mounted > 0 ? performance.now() - waitingSince : 0));

  // keeps the start of the wait for the loader which replaces this one
  useEffect(() => {
    waitingSince = performance.now() - waited;
    mounted++;
    return () => {
      mounted--;
    };
  }, [waited]);

  return (
    <div className={style.dots} style={{ animationDelay: `${showAfter - waited}ms` }} aria-hidden='true'>
      <span />
      <span />
      <span />
    </div>
  );
}
