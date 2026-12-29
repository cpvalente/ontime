import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';

import ConnectionIndicator from '../../../common/components/connection-indicator/ConnectionIndicator';
import ErrorBoundary from '../../../common/components/error-boundary/ErrorBoundary';
import { isPipSupported } from './pip.utils';
import { PipTimer } from './PipTimer';

interface PipWindowStore {
  /** the element in the picture in picture window which the timer renders into */
  container: HTMLElement | null;
  setContainer: (container: HTMLElement | null) => void;
}

export const usePipWindow = create<PipWindowStore>((set) => ({
  container: null,
  setContainer: (container) => set({ container }),
}));

/** The timer in its picture in picture window. Apart from its button, so it stays open when the screens are hidden */
export default function PipWindow() {
  const container = usePipWindow((state) => state.container);

  // do not leave an orphan window if the editor goes away
  useEffect(() => {
    if (!isPipSupported) return;
    return () => window.documentPictureInPicture.window?.close();
  }, []);

  if (!container) return null;

  return createPortal(
    <ErrorBoundary>
      <PipTimer />
      <ConnectionIndicator container={container} />
    </ErrorBoundary>,
    container,
  );
}
