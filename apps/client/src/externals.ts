/**
 * This file contains a list of constants that may need to be resolved at runtime
 */

import { version } from '../../../package.json';
import { resolveBaseURI, resolveUrl } from './externals.utils';

export const githubUrl = 'https://www.github.com/cpvalente/ontime';
export const apiRepoLatest = 'https://api.github.com/repos/cpvalente/ontime/releases/latest';
export const websiteUrl = 'https://www.getontime.no';
export const downloadPageUrl = 'https://getontime.no/download';
export const discordUrl = 'https://discord.com/invite/eje3CSUEXm';
export const subredditUrl = 'https://www.reddit.com/r/ontimeapp/';
export const youtubeUrl = 'https://www.youtube.com/@ontimeapp';

export const documentationUrl = 'https://docs.getontime.no';
export const customFieldsDocsUrl = 'https://docs.getontime.no/features/custom-fields/';

export const githubSponsorUrl = 'https://github.com/sponsors/cpvalente';
export const buyMeACoffeeUrl = 'https://buymeacoffee.com/cpvalente';

// resolve environment
export const appVersion = version;
export const isDocker = import.meta.env.IS_DOCKER; // this env is made available by the vite.config.js define function
export const isProduction = import.meta.env.PROD;
export const isDev = import.meta.env.DEV;
export const currentHostName = window.location.hostname;
export const isLocalhost = currentHostName === 'localhost' || currentHostName === '127.0.0.1';
export const isOntimeCloud = document.querySelector('base')?.hasAttribute('data-is-cloud');
// written by the server next to data-is-cloud, absent when not provided
export const dashboardUrl = document.querySelector('base')?.getAttribute('data-dashboard-url') || undefined;

/** Docker and Ontime Cloud set the port, Ontime Cloud also runs the server and keeps it off the local network */
export const capabilities = {
  canChangePort: !isDocker && !isOntimeCloud,
  canShutdown: !isOntimeCloud,
  canListNetworkInterfaces: !isOntimeCloud,
  canUseOsc: !isOntimeCloud,
  canDownloadUpdates: !isOntimeCloud,
} as const;

export const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
export const supportsFullscreen = document.fullscreenEnabled;

// resolve entrypoint URLs
export const baseURI = resolveBaseURI(document.querySelector('base')?.getAttribute('href'));
export const serverURL = resolveUrl(window.location, baseURI, 'http', '');
const socketUrl = resolveUrl(window.location, baseURI, 'ws', 'ws');

/**
 * The server does not take the cookie for a socket, as the browser adds it for any page
 * It is read on every call, so a tab which reconnects uses a login made in another one
 */
export function getWebsocketUrl(): string {
  const { token } = resolveSession();
  return token ? `${socketUrl}?token=${encodeURIComponent(token)}` : socketUrl;
}

export const sessionScope = resolveSession().scope;
export const getIsNavigationLocked = () => new URLSearchParams(window.location.search).get('n') === '1';

/**
 * The session is read from the cookie and will only exist if the app is password protected
 */
function resolveSession(): { token?: string; scope: string } {
  const tokenCookie = document.cookie.split('; ').find((cookie) => cookie.startsWith('token='));

  if (tokenCookie) {
    try {
      return JSON.parse(decodeURIComponent(tokenCookie.split('=')[1]));
    } catch {
      return { scope: 'rw' };
    }
  }
  return { scope: 'rw' };
}
