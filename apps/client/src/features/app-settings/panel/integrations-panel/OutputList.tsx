import { isHTTPOutput, isOSCOutput, isOntimeAction } from 'ontime-types';
import type { UseFieldArrayReturn, UseFormReturn } from 'react-hook-form';
import { IoAdd, IoSend } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import ExternalLink from '../../../../common/components/link/external-link/ExternalLink';
import { capabilities } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';
import type { AutomationFormValues, OutputErrors } from './automationUtils';
import HttpOutputForm from './HttpOutputForm';
import OntimeActionForm from './OntimeActionForm';
import OscOutputForm from './OscOutputForm';
import OutputCard from './OutputCard';
import OutputTest from './OutputTest';
import WithSidePanel from './WithSidePanel';

import style from './AutomationForm.module.scss';

const integrationsDocsUrl = 'https://docs.getontime.no/api/automation/#using-variables-in-automation';

interface OutputListProps {
  form: UseFormReturn<AutomationFormValues>;
  outputs: UseFieldArrayReturn<AutomationFormValues, 'outputs'>;
}

/** The output cards of an action with the add menu below them and a test panel beside them */
export default function OutputList({ form, outputs }: OutputListProps) {
  const {
    register,
    setValue,
    watch,
    formState: { errors },
  } = form;
  const { fields, append, remove } = outputs;
  const addOutputMenu = (
    <DropdownMenu
      render={<Button variant='ghosted' />}
      items={[
        ...(!capabilities.canUseOsc
          ? []
          : [
              {
                type: 'item' as const,
                label: 'OSC',
                description: 'Send an OSC message to a device on the network',
                // @ts-expect-error -- we dont want to pass a port to the new object
                onClick: () => append({ type: 'osc', targetIP: '', targetPort: undefined, address: '', args: '' }),
              },
            ]),
        {
          type: 'item' as const,
          label: 'HTTP',
          description: 'Call a URL, for webhooks and REST APIs',
          onClick: () => append({ type: 'http', url: '' }),
        },
        {
          type: 'item' as const,
          label: 'Ontime action',
          description: 'Change something inside Ontime, like a message or an aux timer',
          onClick: () => append({ type: 'ontime', action: 'aux1-start' }),
        },
      ]}
    >
      <IoAdd /> Add output
    </DropdownMenu>
  );

  return (
    <WithSidePanel
      side={<OutputTest outputs={fields.map(({ id }, index) => ({ key: id, output: watch(`outputs.${index}`) }))} />}
      toggleLabel={
        <>
          <IoSend /> Test action
        </>
      }
    >
      {(toggle) => (
        <>
          {fields.length === 0 && <div className={style.emptyFilter}>Nothing is sent yet. Add an output to send.</div>}
          {fields.map((output, index) => {
            const cardProps = { position: index + 1, onDelete: () => remove(index) };
            const rowErrors = errors.outputs?.[index] as OutputErrors | undefined;

            if (isOSCOutput(output)) {
              return (
                <OutputCard
                  key={output.id}
                  label='OSC'
                  kindClass={style.tagOsc}
                  summary={watch(`outputs.${index}.address`)}
                  unavailableReason={capabilities.canUseOsc ? undefined : 'Unavailable in Ontime Cloud'}
                  {...cardProps}
                >
                  <OscOutputForm index={index} output={output} register={register} rowErrors={rowErrors} />
                </OutputCard>
              );
            }
            if (isHTTPOutput(output)) {
              return (
                <OutputCard key={output.id} label='HTTP' kindClass={style.tagHttp} {...cardProps}>
                  <HttpOutputForm index={index} output={output} register={register} rowErrors={rowErrors} />
                </OutputCard>
              );
            }
            if (isOntimeAction(output)) {
              return (
                <OutputCard key={output.id} label='Ontime action' kindClass={style.tagOntime} {...cardProps}>
                  <OntimeActionForm
                    value={output.action}
                    index={index}
                    register={register}
                    rowErrors={rowErrors}
                    setValue={setValue}
                    watch={watch}
                  />
                </OutputCard>
              );
            }
            return null;
          })}
          <div className={style.sectionFooter}>
            {addOutputMenu}
            {toggle}
            <span className={style.templateNote}>
              Type <Panel.Highlight>{'{{'}</Panel.Highlight> to insert runtime data.{' '}
              <ExternalLink href={integrationsDocsUrl}>See the docs</ExternalLink>
            </span>
          </div>
        </>
      )}
    </WithSidePanel>
  );
}
