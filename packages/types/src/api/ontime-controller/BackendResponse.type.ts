import type { Playback } from '../../definitions/runtime/Playback.type.js';
import type { MaybeString } from '../../utils/utils.type.js';

export type NetworkInterface = {
  name: string;
  address: string;
};

export type PortInfo = {
  port: number;
  pendingRestart: boolean;
};

export interface SessionStats {
  startedAt: string;
  connectedClients: number;
  lastConnection: MaybeString;
  lastRequest: MaybeString;
  projectName: string;
  playback: Playback;
  timezone: string;
  version: string;
  nodeId: string;
  projectId: string;
}

export interface GetInfo {
  networkInterfaces: NetworkInterface[];
  version: string;
  serverPort: number;
  publicDir: string;
  /** the server runs in the desktop app, which can open a folder in the file manager */
  canShowFolders: boolean;
}

export interface GetUrl {
  url: string;
}

/** a project in the projects folder, which is its own folder `<id>/` */
export type ProjectSummary = {
  /** the name the user gave the project, unique whatever the case, never a path */
  name: string;
  updatedAt: string;
  id: string;
  title: string;
  revision: number;
};

export type ProjectListResponse = {
  files: ProjectSummary[];
  /** id of the loaded project, empty before one is loaded */
  loadedProjectId: string;
  /** how many projects the last scan did not list, since the disk refused to read them */
  skipped: number;
};

/** a project in the projects folder: its id and its name */
export type ProjectRef = {
  id: string;
  name: string;
};

/** a project started from a JSON file, and what the file told of which the project does not have */
export type ProjectFromJson = ProjectRef & {
  leftOut: ('logo' | 'css' | 'translations' | 'unreadable')[];
};

export type MessageResponse = {
  message: string;
};

export type ProjectLogoResponse = {
  logoFilename: string;
};

export type ErrorResponse = MessageResponse;

export type AuthenticationStatus = 'authenticated' | 'not_authenticated' | 'pending';
