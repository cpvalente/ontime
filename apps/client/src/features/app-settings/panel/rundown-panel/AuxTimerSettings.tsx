import { Settings } from 'ontime-types';
import { auxTimerNameMaxLength } from 'ontime-utils';

import Input from '../../../../common/components/input/input/Input';
import useSettings, { useUpdateSettings } from '../../../../common/hooks-query/useSettings';
import { preventEscape } from '../../../../common/utils/keyEvent';
import * as Panel from '../../panel-utils/PanelUtils';
import { useSettingsForm } from '../../panel-utils/useSettingsForm';

type AuxTimerFields = Pick<Settings, 'auxTimerNames'>;

function toAuxTimerFields(settings: Settings): AuxTimerFields {
  return { auxTimerNames: settings.auxTimerNames };
}

export default function AuxTimerSettings() {
  const { data, status } = useSettings();
  const { updateSettings } = useUpdateSettings();
  const {
    onSubmit,
    revert,
    register,
    formState: { isSubmitting, isDirty, errors, dirtyFields },
  } = useSettingsForm<AuxTimerFields>({
    values: toAuxTimerFields(data),
    save: updateSettings,
  });

  const isLoading = status === 'pending';

  return (
    <Panel.Section
      as='form'
      onSubmit={onSubmit}
      onKeyDown={(event) => preventEscape(event, revert)}
      id='aux-timer-settings'
    >
      <Panel.Card>
        <Panel.SubHeader>
          Aux timers
          <Panel.SaveActions isDirty={isDirty} isSubmitting={isSubmitting} onRevert={revert} />
        </Panel.SubHeader>
        <Panel.Section>
          <Panel.Loader isLoading={isLoading} />
          <Panel.Error>{errors.root?.message}</Panel.Error>
          <Panel.ListGroup>
            <Panel.ListItem>
              <Panel.Field title='Aux timer 1' />
              <Input
                className={Panel.pendingClass(dirtyFields.auxTimerNames?.[0])}
                maxLength={auxTimerNameMaxLength}
                placeholder='Aux 1'
                {...register('auxTimerNames.0')}
              />
            </Panel.ListItem>
            <Panel.ListItem>
              <Panel.Field title='Aux timer 2' />
              <Input
                className={Panel.pendingClass(dirtyFields.auxTimerNames?.[1])}
                maxLength={auxTimerNameMaxLength}
                placeholder='Aux 2'
                {...register('auxTimerNames.1')}
              />
            </Panel.ListItem>
            <Panel.ListItem>
              <Panel.Field title='Aux timer 3' />
              <Input
                className={Panel.pendingClass(dirtyFields.auxTimerNames?.[2])}
                maxLength={auxTimerNameMaxLength}
                placeholder='Aux 3'
                {...register('auxTimerNames.2')}
              />
            </Panel.ListItem>
          </Panel.ListGroup>
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
