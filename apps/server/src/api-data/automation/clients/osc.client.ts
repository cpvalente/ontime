import * as dgram from 'node:dgram';

import { OSCOutput } from 'ontime-types';
import { getErrorMessage, splitWhitespace } from 'ontime-utils';
import { type OscArgInput, type OscArgOrArrayInput, type OscPacketInput, toBuffer as oscPacketToBuffer } from 'osc-min';
import { DeepReadonly } from 'ts-essentials';

import type { AutomationState } from '../automation.state.js';
import { parseTemplateNested } from '../automation.templates.js';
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

function toOscValue(argString: string): OscArgInput {
  const argAsNum = Number(argString);
  // NOTE: number like: 1 2.0 33333
  if (!Number.isNaN(argAsNum)) {
    return { type: argString.includes('.') ? 'float' : 'integer', value: argAsNum };
  }

  if (argString.startsWith('"') && argString.endsWith('"')) {
    // NOTE: "quoted string"
    return { type: 'string', value: argString.substring(1, argString.length - 1) };
  }

  if (argString === 'TRUE') {
    // NOTE: Boolean true
    return { type: 'true' };
  }

  if (argString === 'FALSE') {
    // NOTE: Boolean false
    return { type: 'false' };
  }

  // NOTE: string
  return { type: 'string', value: argString };
}

export function stringToOSCArgs(argsString: string | undefined): OscArgInput | OscArgOrArrayInput[] | undefined {
  if (typeof argsString === 'undefined' || argsString === '') return;

  const matches = splitWhitespace(argsString);

  if (!matches) return;

  if (matches.length === 1) {
    return toOscValue(matches[0]);
  }

  const parsedArguments: OscArgOrArrayInput[] = matches.map(toOscValue);

  return parsedArguments;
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
