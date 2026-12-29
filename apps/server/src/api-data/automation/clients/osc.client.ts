import * as dgram from 'node:dgram';

import { OSCOutput } from 'ontime-types';
import { getErrorMessage } from 'ontime-utils';
import { type OscPacketInput, toBuffer as oscPacketToBuffer } from 'osc-min';
import { DeepReadonly } from 'ts-essentials';

import { parseTemplateNested } from '../utils/automation.templates.js';
import { type AutomationState, stringToOSCArgs } from '../utils/automation.utils.js';
import { reportSendFailure, reportSendSuccess } from './sendFailures.js';

/** opened on the first send, so a server which never sends OSC, eg: Ontime Cloud, never opens it */
let udpClient: dgram.Socket | null = null;

/**
 * Expose possibility to send a message using OSC protocol
 */
export function emitOSC(output: OSCOutput, store: DeepReadonly<AutomationState>) {
  const message = preparePayload(output, store);
  const targetIP = parseTemplateNested(output.targetIP, store);
  emit(targetIP, output.targetPort, message);
}

/** Parses the state and prepares payload to be emitted */
function preparePayload(output: OSCOutput, store: DeepReadonly<AutomationState>): OscPacketInput {
  // check for templates in the address
  const parsedAddress = parseTemplateNested(output.address, store);

  // check for templates in the arguments
  const parsedArguments = output.args ? parseTemplateNested(output.args, store) : undefined;
  // check we have the correct type
  const oscArguments = stringToOSCArgs(parsedArguments);
  return { address: parsedAddress, args: oscArguments };
}

/** Emits message over transport */
function emit(targetIP: string, targetPort: number, packet: OscPacketInput) {
  const buffer = oscPacketToBuffer(packet);
  const target = `${targetIP}:${targetPort}`;
  udpClient ??= dgram.createSocket('udp4');
  udpClient.send(buffer, 0, buffer.byteLength, targetPort, targetIP, (error) => {
    if (error) {
      reportSendFailure(target, 'OSC send failed', { error: getErrorMessage(error) });
    } else {
      reportSendSuccess(target);
    }
  });
  return;
}
