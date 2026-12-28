import { useEffect, useRef, useState } from 'react';

/**
 * Follows the Alt key while enabled
 * The ref is for handlers which run before the next render, eg: a drop
 */
export function useIsAltPressed(enabled: boolean) {
  const [isAltPressed, setIsAltPressed] = useState(false);
  const isAltPressedRef = useRef(false);

  // listen to the keyboard, and to the pointer which tells when the key changed outside the window
  useEffect(() => {
    if (!enabled) return;

    const update = (event: KeyboardEvent | PointerEvent) => {
      // in Windows, Alt on its own moves the focus to the menu of the browser
      if (event instanceof KeyboardEvent && event.key === 'Alt') event.preventDefault();
      isAltPressedRef.current = event.altKey;
      setIsAltPressed(event.altKey);
    };

    const events = ['keydown', 'keyup', 'pointermove', 'pointerup'] as const;
    events.forEach((name) => window.addEventListener(name, update, { capture: true }));
    return () => {
      events.forEach((name) => window.removeEventListener(name, update, { capture: true }));
      isAltPressedRef.current = false;
      setIsAltPressed(false);
    };
  }, [enabled]);

  return { isAltPressed, isAltPressedRef };
}
