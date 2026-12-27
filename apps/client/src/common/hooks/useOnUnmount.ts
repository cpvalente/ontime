import { useEffect, useLayoutEffect, useRef } from 'react';

/** Calls the latest version of the callback once the component goes away */
export function useOnUnmount(callback: () => void) {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  useEffect(() => () => latest.current(), []);
}
