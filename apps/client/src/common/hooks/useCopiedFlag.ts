import { useCallback, useEffect, useRef, useState } from 'react';

const copiedFlagMs = 2000;

/**
 * A flag which is true for two seconds after a copy, to swap an icon for a checkmark
 * Calling it again restarts the time, and the timeout is cleared on unmount
 */
export function useCopiedFlag() {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const flagCopied = useCallback(() => {
    setCopied(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setCopied(false), copiedFlagMs);
  }, []);

  return { copied, flagCopied };
}
