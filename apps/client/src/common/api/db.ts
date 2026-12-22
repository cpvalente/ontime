import axios, { AxiosResponse } from 'axios';
import {
  DatabaseModel,
  MessageResponse,
  ProjectData,
  ProjectListResponse,
  ProjectRef,
  QuickStartData,
} from 'ontime-types';

import { apiEntryUrl } from './constants';
import type { RequestOptions } from './requestOptions';
import { axiosConfig } from './requestTimeouts';
import { downloadBlob } from './utils';

const dbPath = `${apiEntryUrl}/db`;

/**
 * HTTP request to read a project in the current format, without loading it
 */
export function readProject(id: string): Promise<AxiosResponse<DatabaseModel>> {
  return axios.get(`${dbPath}/${id}`, { timeout: axiosConfig.longTimeout });
}

/**
 * Downloads a project as one file with everything it owns, which importProject() brings back
 * @param name name of the project, without the extension
 */
export async function exportProject(id: string, name: string) {
  try {
    const { data } = await axios.get<Blob>(`${dbPath}/${id}/export`, {
      responseType: 'blob',
      timeout: axiosConfig.longTimeout,
    });
    downloadBlob(data, `${name}.ontime`);
  } catch (error) {
    // the message of the server arrives as a blob too
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      throw new Error(getServerMessage(await error.response.data.text()) ?? error.message, { cause: error });
    }
    throw error;
  }
}

function getServerMessage(body: string): string | null {
  try {
    return JSON.parse(body).message ?? null;
  } catch {
    return null;
  }
}

/**
 * HTTP request to bring back an exported project
 */
export function importProject(file: File): Promise<ProjectRef> {
  return sendProject('import', file);
}

/**
 * HTTP request to start a new project from the data in a project file
 */
export function createProjectFromFile(file: File): Promise<ProjectRef> {
  return sendProject('upload', file);
}

async function sendProject(path: string, file: File): Promise<ProjectRef> {
  const formData = new FormData();
  formData.append('project', file);
  const response = await axios.post(`${dbPath}/${path}`, formData, {
    timeout: axiosConfig.longTimeout,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
}

/**
 * Make patch changes to the objects in the db
 */
export async function patchData(patchDb: Partial<DatabaseModel>): Promise<AxiosResponse<DatabaseModel>> {
  return await axios.patch(dbPath, patchDb);
}

/**
 * HTTP request to create a project file
 */
export async function createProject(
  project: Partial<
    ProjectData & {
      name: string;
    }
  >,
): Promise<ProjectRef> {
  const res = await axios.post(`${dbPath}/new`, project);
  return res.data;
}

/**
 * HTTP request to create a project file
 */
export async function quickProject(data: QuickStartData): Promise<ProjectRef> {
  const res = await axios.post(`${dbPath}/quick`, data);
  return res.data;
}

/**
 * HTTP request to get the list of available project files
 */
export async function getProjects(options?: RequestOptions): Promise<ProjectListResponse> {
  const res = await axios.get(`${dbPath}/all`, {
    signal: options?.signal,
    timeout: options?.timeout,
  });
  return res.data;
}

/**
 * HTTP request to load a project by id
 */
export async function loadProject(id: string): Promise<ProjectRef> {
  const res = await axios.post(`${dbPath}/load`, { id });
  return res.data;
}

/**
 * HTTP request to load the demo project file
 */
export async function loadDemo(): Promise<ProjectRef> {
  const res = await axios.post(`${dbPath}/demo`);
  return res.data;
}

/**
 * HTTP request to duplicate a project
 */
export async function duplicateProject(id: string, name: string): Promise<ProjectRef> {
  const res = await axios.post(`${dbPath}/${id}/duplicate`, { name });
  return res.data;
}

/**
 * HTTP request to rename a project file
 */
export async function renameProject(id: string, name: string): Promise<MessageResponse> {
  const res = await axios.put(`${dbPath}/${id}/rename`, { name });
  return res.data;
}

/**
 * HTTP request to delete a project, its file and its folder
 */
export async function deleteProject(id: string): Promise<MessageResponse> {
  const res = await axios.delete(`${dbPath}/${id}`);
  return res.data;
}
