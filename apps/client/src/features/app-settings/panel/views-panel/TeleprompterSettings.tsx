import type { TeleprompterHeading, TeleprompterSettings as TeleprompterSettingsType } from 'ontime-types';
import { teleprompterCharsPerLine } from 'ontime-utils';

import Help from '../../../../common/components/help/Help';
import Input from '../../../../common/components/input/input/Input';
import ExternalLink from '../../../../common/components/link/external-link/ExternalLink';
import Select from '../../../../common/components/select/Select';
import useCustomFields from '../../../../common/hooks-query/useCustomFields';
import useTeleprompterSettings from '../../../../common/hooks-query/useTeleprompterSettings';
import { preventEscape } from '../../../../common/utils/keyEvent';
import { getAppUrl } from '../../../../common/utils/linkUtils';
import { makeScriptSourceOptions } from '../../../../common/utils/teleprompterScriptSource';
import * as Panel from '../../panel-utils/PanelUtils';
import { useSettingsForm } from '../../panel-utils/useSettingsForm';

import style from './TeleprompterSettings.module.scss';

const headingOptions: { value: TeleprompterHeading; label: string }[] = [
  { value: 'title', label: 'Title' },
  { value: 'cue', label: 'Cue' },
  { value: 'both', label: 'Cue and title' },
  { value: 'none', label: 'None' },
];

export default function TeleprompterSettings() {
  const { data, status, mutateAsync } = useTeleprompterSettings();
  const { data: customFields } = useCustomFields();

  const {
    onSubmit,
    revert,
    register,
    setValue,
    watch,
    formState: { isSubmitting, isDirty, errors, dirtyFields },
  } = useSettingsForm<TeleprompterSettingsType>({
    values: data,
    save: mutateAsync,
  });

  const scriptOptions = makeScriptSourceOptions(customFields);

  return (
    <Panel.Section
      as='form'
      onSubmit={onSubmit}
      onKeyDown={(event) => preventEscape(event, revert)}
      id='teleprompter-settings'
    >
      <Panel.Card>
        <Panel.SubHeader>
          Teleprompter
          <Panel.SaveActions
            isDirty={isDirty}
            isSubmitting={isSubmitting}
            form='teleprompter-settings'
            onRevert={revert}
          />
        </Panel.SubHeader>
        <Panel.Error>{errors.root?.message}</Panel.Error>
        <Help>
          These project settings define the shared script so screens stay in sync. Adjust layout and playback separately
          in each teleprompter view.{' '}
          <ExternalLink href={getAppUrl('teleprompter')} inline>
            Open teleprompter
          </ExternalLink>
        </Help>
        <Panel.Section>
          <Panel.Loader isLoading={status === 'pending'} />
          <Panel.ListGroup className={style.fields}>
            <Panel.ListItem>
              <Panel.Field title='Script field' description='Source text for the shared script' />
              <Select
                fluid
                aria-label='Script field'
                triggerClassName={Panel.pendingClass(dirtyFields.script)}
                value={watch('script')}
                onValueChange={(value: string | null) => {
                  if (value !== null) setValue('script', value, { shouldDirty: true });
                }}
                options={scriptOptions}
              />
            </Panel.ListItem>
            <Panel.ListItem>
              <Panel.Field
                title='Line length'
                description={`Characters per line, ${teleprompterCharsPerLine.min}–${teleprompterCharsPerLine.max}.`}
                error={errors.charsPerLine?.message}
              />
              <Input
                type='number'
                fluid
                aria-label='Line length'
                className={Panel.pendingClass(dirtyFields.charsPerLine)}
                {...register('charsPerLine', {
                  valueAsNumber: true,
                  required: { value: true, message: 'Required field' },
                  validate: (value) => Number.isInteger(value) || 'Use a whole number',
                  min: { value: teleprompterCharsPerLine.min, message: `Minimum is ${teleprompterCharsPerLine.min}` },
                  max: { value: teleprompterCharsPerLine.max, message: `Maximum is ${teleprompterCharsPerLine.max}` },
                })}
              />
            </Panel.ListItem>
            <Panel.ListItem>
              <Panel.Field title='Event heading' description='Shown above the script of each event' />
              <Select
                fluid
                aria-label='Event heading'
                triggerClassName={Panel.pendingClass(dirtyFields.heading)}
                value={watch('heading')}
                onValueChange={(value: TeleprompterHeading | null) => {
                  if (value !== null) setValue('heading', value, { shouldDirty: true });
                }}
                options={headingOptions}
              />
            </Panel.ListItem>
          </Panel.ListGroup>
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
