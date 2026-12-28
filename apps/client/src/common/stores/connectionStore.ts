import { create } from 'zustand';

/** What the client should tell the user about its connection */
export enum ConnectionStatus {
  /** connected, or interrupted too briefly to be worth reporting */
  Connected = 'connected',
  Reconnecting = 'reconnecting',
  /** the data on screen may be out of date */
  Disconnected = 'disconnected',
}

interface ConnectionStore {
  status: ConnectionStatus;
  recoveredAt: number | null;
}

export const useConnectionStore = create<ConnectionStore>(() => ({
  status: ConnectionStatus.Connected,
  recoveredAt: null,
}));

export const useIsConnected = () => useConnectionStore((state) => state.status === ConnectionStatus.Connected);

export function setConnectionEstablished(): void {
  // we only confirm a recovery from an interruption the user was told about
  if (useConnectionStore.getState().status === ConnectionStatus.Connected) return;
  useConnectionStore.setState({ status: ConnectionStatus.Connected, recoveredAt: Date.now() });
}

export function setConnectionLost(): void {
  useConnectionStore.setState((state) => ({
    // a connection we have given up on does not become promising again by retrying
    status: state.status === ConnectionStatus.Disconnected ? state.status : ConnectionStatus.Reconnecting,
    recoveredAt: null,
  }));
}

export function setConnectionStale(): void {
  useConnectionStore.setState({ status: ConnectionStatus.Disconnected });
}
