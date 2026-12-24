import axios from 'axios';
import type { Playback, RuntimeStore } from 'ontime-types';

import { serverURL } from '../../externals';

/**
 * HTTP request to read the playback state from the server
 */
export async function getPlayback(): Promise<Playback> {
  const { data } = await axios.get<{ payload: RuntimeStore }>(`${serverURL}/api/poll`);
  return data.payload.timer.playback;
}
