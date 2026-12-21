import axios, { AxiosResponse } from 'axios';
import {
  DatabaseModel,
  MessageResponse,
  ProjectData,
  ProjectFileListResponse,
  ProjectRef,
  QuickStartData,
} from 'ontime-types';

import { apiEntryUrl } from './constants';
import type { RequestOptions } from './requestOptions';
import { axiosConfig } from './requestTimeouts';
import { createBlob, downloadBlob } from './utils';

const dbPath = `${apiEntryUrl}/db`;

/**
 * HTTP request to get the file of a project
 */
export function getDb(id: string): Promise<AxiosResponse<DatabaseModel>> {
  return axios.get(`${dbPath}/${id}/download`, { timeout: axiosConfig.longTimeout });
}

/**
 * HTTP request to read a project in the current format, without loading it
 * Files saved by older versions are migrated, the file itself is left as it is
 */
export function readProject(id: string): Promise<AxiosResponse<DatabaseModel>> {
  return axios.get(`${dbPath}/${id}`, { timeout: axiosConfig.longTimeout });
}

/**
 * Request download of a project file
 * @param id id of the project
 * @param name name of the project, without the extension
 */
export async function downloadProject(id: string, name: string) {
  const { data } = await getDb(id);
  const blob = createBlob(JSON.stringify(data, null, 2), 'application/json;charset=utf-8;');
  downloadBlob(blob, `${name}.json`);
}

/**
 * HTTP request to upload project file
 */
export async function uploadProjectFile(file: File): Promise<ProjectRef> {
  const formData = new FormData();
  formData.append('project', file);
  const response = await axios.post(`${dbPath}/upload`, formData, {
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
export async function getProjects(options?: RequestOptions): Promise<ProjectFileListResponse> {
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
