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
}

export interface GetUrl {
  url: string;
}

/** a project in the projects folder, which is its own folder `<id>/` */
export type ProjectFile = {
  /** the name the user gave the project, unique whatever the case, never a path */
  name: string;
  updatedAt: string;
  id: string;
  title: string;
  revision: number;
};

export type ProjectFileList = ProjectFile[];

export type ProjectFileListResponse = {
  files: ProjectFileList;
  /** id of the loaded project, empty before one is loaded */
  loadedProjectId: string;
  /** how many entries in the projects folder the last scan did not list: loose .json files, eg: from an older version, and project files which cannot be read */
  skipped: number;
};

/** a project in the projects folder: its id and its name */
export type ProjectRef = {
  id: string;
  name: string;
};

export type MessageResponse = {
  message: string;
};

export type ProjectLogoResponse = {
  logoFilename: string;
};

export type ErrorResponse = MessageResponse;

export type AuthenticationStatus = 'authenticated' | 'not_authenticated' | 'pending';
