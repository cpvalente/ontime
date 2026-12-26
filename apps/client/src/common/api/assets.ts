import axios from 'axios';
import type { TranslationObject } from 'ontime-types';

import { ontimeQueryClient } from '../../common/queryClient';
import { TRANSLATION, apiEntryUrl } from './constants';
import type { RequestOptions } from './requestOptions';

const assetsPath = `${apiEntryUrl}/assets`;

/**
 * HTTP request to get css contents
 */
export async function getCSSContents(options?: RequestOptions): Promise<string> {
  const res = await axios.get(`${assetsPath}/css`, { signal: options?.signal });
  return res.data;
}

/**
 * HTTP request to post css contents and potentially turn on the css override
 */
export async function postCSSContents(css: string, enabled: boolean): Promise<void> {
  await axios.post(`${assetsPath}/css`, {
    css,
    enabled,
  });
}

/**
 * HTTP request to get the example css
 */
export async function getCSSExample(): Promise<string> {
  const res = await axios.get(`${assetsPath}/css/example`);
  return res.data;
}

/**
 * HTTP request to get the custom language of the loaded project
 */
export async function getUserTranslation(options?: RequestOptions): Promise<TranslationObject> {
  const res = await axios.get(`${assetsPath}/translations`, { signal: options?.signal });
  return res.data;
}

/**
 * HTTP request to replace the custom language of the loaded project
 */
export async function postUserTranslation(translation: TranslationObject): Promise<void> {
  await axios.post(`${assetsPath}/translations`, { translation });
  await ontimeQueryClient.invalidateQueries({ queryKey: TRANSLATION });
}
