import { useDebouncedCallback, useThrottledCallback } from '@tanstack/react-pacer';
import { useEffect, useState } from 'react';

const inactiveTime = 3000; // 3 seconds

/**
 * Provides whether there has been mouse movement in the page in the last <inactiveTime>
 */
export const useFadeOutOnInactivity = (initialState = false) => {
  const [isUserActive, setIsUserActive] = useState(initialState);

  const fadeOut = useDebouncedCallback(() => setIsUserActive(false), { wait: inactiveTime });
  const showMenu = useThrottledCallback(
    () => {
      setIsUserActive(true);
      fadeOut();
    },
    { wait: 1000 },
  );

  // show on mouse move
  useEffect(() => {
    // we call the function on mount, to make sure the menu is hidden
    showMenu();

    document.addEventListener('mousemove', showMenu);
    document.addEventListener('keydown', showMenu);

    return () => {
      document.removeEventListener('mousemove', showMenu);
      document.removeEventListener('keydown', showMenu);
    };
  }, [showMenu]);

  return isUserActive;
};
