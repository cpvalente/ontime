import axios, { AxiosError } from 'axios';
import { LogLevel } from 'ontime-types';

import { ontimeQueryClient } from '../queryClient';
import { addLog, createLog } from '../stores/logger';

/**
 * Utility unwrap a potential axios error
 * @param error
 * @returns
 */
export function maybeAxiosError(error: unknown) {
  if (axios.isAxiosError(error)) {
    if (axios.isCancel(error)) {
      return 'Request cancelled';
    }
    // the server may have received the request, and may still complete it
    // axios also reports a request the browser aborted as ECONNABORTED, only a timeout names it
    const isTimeout =
      error.code === AxiosError.ETIMEDOUT ||
      (error.code === AxiosError.ECONNABORTED && error.message.includes('timeout'));
    if (isTimeout) {
      return 'The Ontime server took too long to respond';
    }
    if (error.code === AxiosError.ERR_NETWORK || error.code === AxiosError.ECONNABORTED) {
      return 'Could not reach the Ontime server';
    }
    if (!error.response) {
      return error.message;
    }
    const { statusText, data } = error.response;
    // the messages of the server are written to be read as they are
    if (typeof data?.message === 'string') {
      return data.message;
    }
    if (typeof data?.errors?.[0]?.msg === 'string') {
      return data.errors[0].msg;
    }
    return `${statusText}: ${typeof data === 'object' ? JSON.stringify(data) : (data ?? '')}`;
  } else if (error instanceof Error) {
    return error.message;
  } else {
    if (typeof error !== 'string') {
      return JSON.stringify(error);
    }
    return error;
  }
}

/**
 * Utility unwrap a an instance of Error
 */
export function unwrapError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  } else {
    if (typeof error !== 'string') {
      return JSON.stringify(error);
    }
    return error;
  }
}

/**
 * Utility unwraps a potential axios error and sends to logger
 * @param prepend
 * @param error
 */
export function logAxiosError(prepend: string, error: unknown) {
  const message = `${prepend}: ${maybeAxiosError(error)}`;

  addLog(createLog(LogLevel.Error, message));
}

/**
 * Utility function invalidates react-query caches
 */
export async function invalidateAllCaches() {
  await ontimeQueryClient.invalidateQueries();
}

/**
 * Creates blob from content
 * @param fileContent
 * @param type
 * @returns
 */
export function createBlob(fileContent: string, type: string): Blob {
  return new Blob([fileContent], { type });
}

/**
 * downloads a blob
 * @param downloadUrl
 * @param fileName
 */
export function downloadBlob(blob: Blob, fileName: string) {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', downloadUrl);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();

  // Clean up the URL.createObjectURL to release resources
  URL.revokeObjectURL(downloadUrl);
}
