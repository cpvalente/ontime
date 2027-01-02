import {
  ApiActionTag,
  LogLevel,
  MaybeNumber,
  MessageTag,
  RefetchKey,
  RuntimeStore,
  WsPacketToClient,
  WsPacketToServer,
} from 'ontime-types';

import { baseURI, getWebsocketUrl, isProduction } from '../../externals';
import { resolveClientPath } from '../../externals.utils';
import {
  APP_SETTINGS,
  AUTOMATION,
  AUTOMATION_USAGE,
  CLOUD_WARNING,
  CLIENT_LIST,
  CSS_OVERRIDE,
  CURRENT_RUNDOWN_QUERY_KEY,
  CUSTOM_FIELDS,
  PROJECT_DATA,
  PROJECT_LIST,
  REPORT,
  RUNDOWN,
  RUNTIME,
  TELEPROMPTER_SCRIPT,
  TELEPROMPTER_SETTINGS,
  TRANSLATION,
  URL_PRESETS,
  VIEW_SETTINGS,
  getRundownMutationKey,
  getRundownQueryKey,
  PROJECT_RUNDOWNS,
} from '../api/constants';
import { invalidateAllCaches } from '../api/utils';
import { ontimeQueryClient } from '../queryClient';
import {
  getClientId,
  getClientName,
  setClientId,
  setClientName,
  setClientRedirect,
  setClients,
} from '../stores/clientStore';
import { setMeasuredClockOffset, setPublishedClock } from '../stores/clockStore';
import { setConnectionEstablished, setConnectionLost, setConnectionStale } from '../stores/connectionStore';
import { addDialog } from '../stores/dialogStore';
import { addLog, createLog } from '../stores/logger';
import { patchRuntime, patchRuntimeProperty } from '../stores/runtime';
import { type ClockSample, clockSampleCount, measurePong } from './clockSync';

let websocket: WebSocket | null = null;
let reconnectTimeout: NodeJS.Timeout | null = null;
let watchdogInterval: NodeJS.Timeout | null = null;
let pingTimer: NodeJS.Timeout | null = null;
let pendingPingSentAt: number | null = null;
let clockSamples: ClockSample[] = [];
export const socketConfig = {
  reconnectBaseInterval: 1000,
  reconnectMaxInterval: 2000,
  reconnectMinInterval: 500,
  reconnectJitter: 0.25,
  watchdogInterval: 1000,
  // how long without a message until: commands are held back, the user is told and the socket replaced, the data is called stale
  commandTimeout: 3000,
  silenceTimeout: 5000,
  staleTimeout: 15000,
  connectTimeout: 5000,
  pingInterval: 1000,
  pingIdleInterval: 30000,
  pingTimeout: 10000,
  // later than a slow network: the server clock jumped or the client slept
  publishedClockTolerance: 2000,
} as const;

export const getConnectionState = () => hasConnected;
export const getReconnectAttempts = () => reconnectAttempts;
let hasConnected = false;
let reconnectAttempts = 0;
let lastContact = 0;
let lastAttempt = 0;
let lastCheck = 0;
let isWaking = false;
let hasLoggedConnectionIssue = false;

export const connectSocket = () => {
  if (websocket && (websocket.readyState === WebSocket.CONNECTING || websocket.readyState === WebSocket.OPEN)) {
    return;
  }

  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  const socket = new WebSocket(getWebsocketUrl());
  websocket = socket;
  lastAttempt = Date.now();
  startWatchdog();

  const preferredClientName = getClientName();

  // Replaced sockets must not schedule reconnects for their replacement.
  const isCurrent = () => websocket === socket;

  socket.onopen = () => {
    if (!isCurrent()) {
      return;
    }
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout);
      reconnectTimeout = null;
    }

    sendPacket(MessageTag.ClientSet, {
      type: 'ontime',
      origin: window.location.origin,
      path: resolveClientPath(window.location, baseURI),
      name: preferredClientName,
    });

    startPinging();
  };

  socket.onclose = () => {
    if (!isCurrent()) {
      return;
    }
    console.warn('WebSocket disconnected');
    scheduleReconnect();
  };

  socket.onerror = (error) => {
    console.error('WebSocket error:', error);
  };

  socket.onmessage = async (event) => {
    if (!isCurrent()) {
      return;
    }

    // Any server message proves the connection is still delivering.
    registerContact();

    try {
      const data = JSON.parse(event.data) as WsPacketToClient;

      const { tag, payload } = data;

      if (!tag) {
        return;
      }

      switch (tag) {
        case MessageTag.Pong: {
          const measurement = measurePong(data, pendingPingSentAt, clockSamples, performance.now());
          if (!measurement) {
            break;
          }
          const { ping, samples, offset } = measurement;
          pendingPingSentAt = null;
          clockSamples = samples;
          setMeasuredClockOffset(offset);
          // the interval depends on the samples, which a clock jump resets
          scheduleNextPing();
          patchRuntimeProperty('ping', ping);
          updateDevTools({ ping });
          break;
        }
        case MessageTag.ClientInit: {
          // the server opens a socket before it refuses it, eg: a new password, so only this says we are in
          if (hasConnected) {
            invalidateAllCaches();
          }
          hasConnected = true;
          reconnectAttempts = 0;
          setClientId(payload.clientId);
          if (!preferredClientName) {
            setClientName(payload.clientName);
          }
          break;
        }

        case MessageTag.ClientRename: {
          const id = getClientId();
          if (payload.target === id) {
            setClientName(payload.name);
          }
          break;
        }

        case MessageTag.ClientRedirect: {
          const id = getClientId();
          if (payload.target === id) {
            setClientRedirect(payload.path);
          }
          break;
        }

        case MessageTag.ClientList: {
          setClients(payload);
          if (!isProduction) {
            ontimeQueryClient.setQueryData(CLIENT_LIST, payload);
          }
          break;
        }

        case MessageTag.Dialog: {
          if (payload.dialog === 'welcome') {
            const { dialog, hasLegacyProjects, ...projectStartup } = payload;
            addDialog(dialog, projectStartup, hasLegacyProjects);
          }
          break;
        }

        case MessageTag.RuntimeData: {
          const age = payload.clock === undefined ? 0 : setPublishedClock(payload.clock);
          if (Math.abs(age) > socketConfig.publishedClockTolerance) {
            sendPing();
          }
          // from ahead, or longer ago than a silence lasts: the measured clock is wrong, eg: it stood still while the client slept
          patchRuntime(payload, age > 0 && age < socketConfig.silenceTimeout ? age : 0);
          updateDevTools(payload);
          break;
        }
        case MessageTag.Refetch: {
          // the refetch message signals that the target data has changed in the server side
          const { target, revision, rundownId } = payload;
          switch (target) {
            case RefetchKey.All:
              invalidateAllCaches();
              break;
            case RefetchKey.Automation:
              ontimeQueryClient.invalidateQueries({ queryKey: AUTOMATION });
              break;
            case RefetchKey.CloudWarning:
              ontimeQueryClient.invalidateQueries({ queryKey: CLOUD_WARNING });
              break;
            case RefetchKey.CustomFields:
              ontimeQueryClient.invalidateQueries({ queryKey: CUSTOM_FIELDS });
              break;
            case RefetchKey.ProjectData:
              ontimeQueryClient.invalidateQueries({ queryKey: PROJECT_DATA });
              break;
            case RefetchKey.ProjectList:
              ontimeQueryClient.invalidateQueries({ queryKey: PROJECT_LIST });
              break;
            case RefetchKey.Report:
              ontimeQueryClient.invalidateQueries({ queryKey: REPORT });
              break;
            case RefetchKey.Rundown: {
              maybeInvalidateRundownCache(revision, rundownId);
              // the teleprompter script is built from the rundown, an unchanged script answers without a body
              ontimeQueryClient.invalidateQueries({ queryKey: TELEPROMPTER_SCRIPT });
              ontimeQueryClient.invalidateQueries({ queryKey: AUTOMATION_USAGE });
              break;
            }
            case RefetchKey.UrlPresets:
              ontimeQueryClient.invalidateQueries({ queryKey: URL_PRESETS });
              break;
            case RefetchKey.ViewSettings:
              ontimeQueryClient.invalidateQueries({ queryKey: VIEW_SETTINGS });
              break;
            case RefetchKey.Teleprompter:
              // the script is built from the settings
              ontimeQueryClient.invalidateQueries({ queryKey: TELEPROMPTER_SETTINGS });
              ontimeQueryClient.invalidateQueries({ queryKey: TELEPROMPTER_SCRIPT });
              break;
            case RefetchKey.CssOverride:
              ontimeQueryClient.invalidateQueries({ queryKey: CSS_OVERRIDE });
              break;
            case RefetchKey.Translation:
              ontimeQueryClient.invalidateQueries({ queryKey: TRANSLATION });
              break;
            case RefetchKey.Settings:
              ontimeQueryClient.invalidateQueries({ queryKey: APP_SETTINGS });
              break;
            case RefetchKey.ProjectRundowns:
              ontimeQueryClient.invalidateQueries({ queryKey: PROJECT_RUNDOWNS });
              ontimeQueryClient.invalidateQueries({ queryKey: AUTOMATION_USAGE });
              break;
            default: {
              target satisfies never;
              break;
            }
          }
          break;
        }
        default: {
          tag satisfies never;
          break;
        }
      }
    } catch (error) {
      console.error('WebSocket: failed to handle message', error);
    }
  };
};

function scheduleReconnect() {
  stopPinging();
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  const exponentialDelay = Math.min(
    socketConfig.reconnectBaseInterval * 2 ** reconnectAttempts,
    socketConfig.reconnectMaxInterval,
  );
  const jitterOffset = exponentialDelay * socketConfig.reconnectJitter * (Math.random() * 2 - 1);
  const delay = Math.max(socketConfig.reconnectMinInterval, Math.round(exponentialDelay + jitterOffset));

  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null;
    console.warn(`WebSocket: reconnecting now (#${reconnectAttempts + 1}, waited ${delay}ms)`);
    reconnectAttempts += 1;
    connectSocket();
  }, delay);
}

/** Drops a socket that is no longer delivering and retries with the normal backoff. */
function reconnectWithBackoff(reason: string) {
  logConnectionIssue(reason);
  detachSocket();
  scheduleReconnect();
}

/** Detaches a socket before closing it so late events cannot affect its replacement. */
function detachSocket() {
  const previous = websocket;
  websocket = null;

  if (!previous) {
    return;
  }

  previous.onopen = null;
  previous.onclose = null;
  previous.onerror = null;
  previous.onmessage = null;
  try {
    previous.close();
  } catch (_) {
    // The socket is unusable either way.
  }
}

function sendPing() {
  if (websocket?.readyState !== WebSocket.OPEN) {
    return;
  }
  const now = performance.now();
  // Allow a slow reply across polling intervals, but retry if the sample expires.
  if (pendingPingSentAt !== null && now - pendingPingSentAt < socketConfig.pingTimeout) {
    return;
  }
  pendingPingSentAt = now;
  sendPacket(MessageTag.Ping, now);
}

function stopPinging() {
  if (pingTimer) {
    clearTimeout(pingTimer);
    pingTimer = null;
  }
  pendingPingSentAt = null;
  clockSamples = [];
}

function startPinging() {
  stopPinging();
  sendPing();
  scheduleNextPing();
}

/** Samples quickly until the estimate has enough samples, eg: after connecting or a clock jump, then rarely. */
function scheduleNextPing() {
  clearTimeout(pingTimer ?? undefined);
  const interval = clockSamples.length < clockSampleCount ? socketConfig.pingInterval : socketConfig.pingIdleInterval;
  pingTimer = setTimeout(() => {
    sendPing();
    scheduleNextPing();
  }, interval);
}

function registerContact() {
  lastContact = Date.now();
  isWaking = false;
  hasLoggedConnectionIssue = false;
  setConnectionEstablished();
}

/**
 * Replaces silent connections. The server publishes a clock update every second, even
 * while paused, so extended silence is evidence of a dropped connection.
 */
function checkConnection() {
  const now = Date.now();
  const hasSlept = now - lastCheck > socketConfig.silenceTimeout;
  lastCheck = now;

  if (hasSlept && !isWaking && now - lastContact > socketConfig.silenceTimeout) {
    // nothing arrives while the device sleeps, which says nothing about the server
    // forgiven once, as the checks of a hidden tab are always this late
    isWaking = true;
    lastContact = now;
    reconnectAttempts = 0;
    detachSocket();
    connectSocket();
    return;
  }

  const silentFor = now - lastContact;
  if (silentFor > socketConfig.staleTimeout) {
    setConnectionStale();
  } else if (silentFor > socketConfig.silenceTimeout) {
    setConnectionLost();
  }

  if (websocket?.readyState === WebSocket.CONNECTING) {
    // A connection attempt can otherwise hang indefinitely.
    if (now - lastAttempt > socketConfig.connectTimeout) {
      reconnectWithBackoff('WebSocket: connection attempt timed out');
    }
    return;
  }

  if (websocket?.readyState === WebSocket.OPEN) {
    if (Math.min(silentFor, now - lastAttempt) > socketConfig.silenceTimeout) {
      reconnectWithBackoff('WebSocket: no data from server, reconnecting');
    }
    return;
  }

  // Covers a close event that the browser never reported.
  if (!reconnectTimeout) {
    scheduleReconnect();
  }
}

function startWatchdog() {
  if (watchdogInterval) {
    return;
  }
  lastContact = Date.now();
  lastCheck = lastContact;
  watchdogInterval = setInterval(checkConnection, socketConfig.watchdogInterval);
}

/** Records connection failures locally because server logs may be unreachable. */
function logConnectionIssue(text: string) {
  if (hasLoggedConnectionIssue) {
    return;
  }

  hasLoggedConnectionIssue = true;
  console.warn(text);
  addLog(createLog(LogLevel.Warn, text));
}

/** Rechecks a socket when a resumed browser may have lost it while timers were suspended. */
function handleEnvironmentChange() {
  if (!websocket || websocket.readyState === WebSocket.CLOSED || websocket.readyState === WebSocket.CLOSING) {
    // A pending reconnect may be delayed by backoff, so retry immediately.
    reconnectAttempts = 0;
    connectSocket();
    return;
  }

  checkConnection();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', handleEnvironmentChange);
  window.addEventListener('pageshow', handleEnvironmentChange);
  window.addEventListener('focus', handleEnvironmentChange);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      handleEnvironmentChange();
    }
  });
}

export function maybeInvalidateRundownCache(revision: MaybeNumber, rundownId?: string) {
  if (!rundownId) {
    // we omit rundownId to signify invalidate all rundowns
    ontimeQueryClient.invalidateQueries({ queryKey: RUNDOWN });
    ontimeQueryClient.invalidateQueries({ queryKey: CURRENT_RUNDOWN_QUERY_KEY, exact: true });
    return;
  }

  const queryKey = getRundownQueryKey(rundownId);
  const queryState = ontimeQueryClient.getQueryState<{ revision: number }>(queryKey);
  const cachedRundown = queryState?.data;

  // we already have this change, or something newer
  // messages can arrive after a refetch has already brought in a later revision
  // a fetch in flight may predate this change, and would replace the data we compared against
  if (
    revision !== null &&
    cachedRundown !== undefined &&
    revision <= cachedRundown.revision &&
    queryState?.fetchStatus !== 'fetching'
  ) {
    return;
  }

  // our own changes refetch once the last of them is saved, until then this would undo what is on screen
  // a refetch under way means they are saved, it starts over since it may predate this change
  const isSaving = ontimeQueryClient.isMutating({ mutationKey: getRundownMutationKey(rundownId) }) > 0;
  if (!isSaving || queryState?.fetchStatus === 'fetching') {
    ontimeQueryClient.invalidateQueries({ queryKey, exact: true });
  }

  // keep current alias in sync with the ID-based cache
  const loadedRundownId = ontimeQueryClient.getQueryData<{ loaded: string }>(PROJECT_RUNDOWNS)?.loaded;
  if (!loadedRundownId || loadedRundownId === rundownId) {
    ontimeQueryClient.invalidateQueries({ queryKey: CURRENT_RUNDOWN_QUERY_KEY, exact: true });
  }
}

/** Tells the server about this client */
export function sendPacket<T extends MessageTag>(
  tag: T,
  payload: Pick<WsPacketToServer & { tag: T }, 'payload'>['payload'],
): void {
  if (websocket?.readyState === WebSocket.OPEN) {
    websocket.send(JSON.stringify({ tag, payload }));
  }
}

/**
 * Sends a command, returns whether it was sent.
 * The network keeps what is sent on a silent connection and delivers it once it is back, when it would change the show by surprise.
 */
export function sendSocket(tag: ApiActionTag, payload: unknown): boolean {
  const isSilent = Date.now() - lastContact > socketConfig.commandTimeout;
  if (websocket?.readyState !== WebSocket.OPEN || isSilent) {
    setConnectionLost();
    return false;
  }
  websocket.send(JSON.stringify({ tag, payload }));
  return true;
}

function updateDevTools(newData: Partial<RuntimeStore>) {
  if (!isProduction) {
    ontimeQueryClient.setQueryData(RUNTIME, (oldData: RuntimeStore) => ({
      ...oldData,
      ...newData,
    }));
  }
}
