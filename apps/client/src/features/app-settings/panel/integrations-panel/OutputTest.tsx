import { type AutomationOutput, isHTTPOutput, isOSCOutput, isOntimeAction } from 'ontime-types';
import { useState } from 'react';
import { IoCheckmark, IoClose } from 'react-icons/io5';

import { testOutput } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import { capabilities } from '../../../../externals';

import style from './AutomationForm.module.scss';

type TestState = { status: 'sending' | 'ok' | 'error'; message?: string };

interface OutputTestProps {
  /** each output with its field array key, so a result follows its output when others are removed */
  outputs: { key: string; output: AutomationOutput }[];
  /** only the send all button and its overall result, without a row per output */
  overallOnly?: boolean;
}

/** Sends the action's outputs now, one at a time or all together */
export default function OutputTest({ outputs, overallOnly }: OutputTestProps) {
  const [results, setResults] = useState<Record<string, { state: TestState; input: string }>>({});

  const runTest = async (key: string, output: AutomationOutput) => {
    const input = JSON.stringify(output);
    const report = (state: TestState) => setResults((prev) => ({ ...prev, [key]: { state, input } }));

    if (isOSCOutput(output) && (!output.targetIP || !output.targetPort || !output.address)) {
      report({ status: 'error', message: 'Fill in the target and address before testing' });
      return;
    }
    if (isHTTPOutput(output) && !output.url) {
      report({ status: 'error', message: 'Add a target URL before testing' });
      return;
    }

    report({ status: 'sending' });
    try {
      await testOutput(output);
      report({ status: 'ok', message: 'Request sent' });
    } catch (error) {
      report({ status: 'error', message: maybeAxiosError(error) });
    }
  };

  const testable = outputs.filter(({ output }) => isAvailable(output));
  const sent = testable.map(({ key }) => results[key]?.state).filter((state) => state !== undefined);
  const firstError = sent.find((state) => state.status === 'error');

  return (
    <aside className={style.side} aria-label='Test action'>
      <div className={style.sideTitle}>Test action</div>
      <Button
        variant='ghosted-white'
        disabled={testable.length === 0}
        loading={overallOnly && sent.some((state) => state.status === 'sending')}
        onClick={() => testable.forEach(({ key, output }) => runTest(key, output))}
      >
        Send all now
      </Button>
      {overallOnly && firstError && (
        <span className={style.testResult}>
          <IoClose className={style.fail} /> {firstError.message}
        </span>
      )}
      {overallOnly &&
        !firstError &&
        sent.length === testable.length &&
        sent.every((state) => state.status === 'ok') &&
        sent.length > 0 && (
          <span className={style.testResult}>
            <IoCheckmark className={style.pass} /> All sent
          </span>
        )}
      {!overallOnly &&
        outputs.map(({ key, output }, index) => {
          const result = results[key];
          // a result only stands while the output is unchanged since it was sent
          const state =
            result && (result.state.status === 'sending' || result.input === JSON.stringify(output))
              ? result.state
              : undefined;
          return (
            <div key={key} className={style.testRow}>
              <span className={style.checkField}>
                {index + 1}. {describeOutput(output)}
              </span>
              {isAvailable(output) ? (
                <Button
                  variant='ghosted-white'
                  size='small'
                  onClick={() => runTest(key, output)}
                  loading={state?.status === 'sending'}
                >
                  Test
                </Button>
              ) : (
                <span className={style.checkField}>Unavailable in Ontime Cloud</span>
              )}
              {state?.status === 'ok' && (
                <span className={style.testResult}>
                  <IoCheckmark className={style.pass} /> {state.message}
                </span>
              )}
              {state?.status === 'error' && (
                <span className={style.testResult}>
                  <IoClose className={style.fail} /> {state.message}
                </span>
              )}
            </div>
          );
        })}
    </aside>
  );
}

function isAvailable(output: AutomationOutput) {
  return capabilities.canUseOsc || !isOSCOutput(output);
}

function describeOutput(output: AutomationOutput) {
  if (isOSCOutput(output)) return `OSC ${output.address}`;
  if (isHTTPOutput(output)) return 'HTTP';
  if (isOntimeAction(output)) return 'Ontime action';
  return 'Output';
}
