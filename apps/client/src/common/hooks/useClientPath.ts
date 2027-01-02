import { MessageTag } from 'ontime-types';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useShallow } from 'zustand/shallow';

import { preloadPath } from '../../views/viewComponents';
import { URL_PRESETS } from '../api/constants';
import { getUrlPresets } from '../api/urlPresets';
import { ontimeQueryClient } from '../queryClient';
import { useClientStore } from '../stores/clientStore';
import { sendPacket } from '../utils/socket';

/** a redirect does not wait longer than this for its view to load */
const redirectTimeout = 5000;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadDestination(path: string) {
  // the route of a preset needs them too
  const presets = await ontimeQueryClient
    .fetchQuery({ queryKey: URL_PRESETS, queryFn: ({ signal }) => getUrlPresets({ signal }) })
    .catch(() => []);
  await preloadPath(path, presets);
}

export const useClientPath = () => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { redirect, setRedirect } = useClientStore(
    useShallow((store) => ({
      redirect: store.redirect,
      setRedirect: store.setRedirect,
    })),
  );

  // notify of client path changes
  useEffect(() => {
    sendPacket(MessageTag.ClientSetPath, pathname + search);
  }, [pathname, search]);

  // navigate to new path when received from server
  useEffect(() => {
    if (redirect === '') {
      return;
    }

    if (redirect === pathname + search) {
      setRedirect('');
      return;
    }

    // nobody is at the screen to point at a link, so the current view stays until the next one is here
    let isCurrent = true;
    void Promise.race([loadDestination(redirect), delay(redirectTimeout)]).then(() => {
      if (!isCurrent) return;
      setRedirect('');
      navigate(redirect, { replace: true });
    });
    return () => {
      isCurrent = false;
    };
  }, [navigate, pathname, redirect, search, setRedirect]);
};
