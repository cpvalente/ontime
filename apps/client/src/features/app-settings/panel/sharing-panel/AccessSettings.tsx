import { Settings } from 'ontime-types';

import useSettings, { useUpdateSettings } from '../../../../common/hooks-query/useSettings';
import { preventEscape } from '../../../../common/utils/keyEvent';
import * as Panel from '../../panel-utils/PanelUtils';
import { useSettingsForm } from '../../panel-utils/useSettingsForm';
import GeneralPinInput from './composite/GeneralPinInput';

type AccessFields = Pick<Settings, 'editorKey' | 'operatorKey'>;

function toAccessFields(settings: Settings): AccessFields {
  return { editorKey: settings.editorKey, operatorKey: settings.operatorKey };
}

export default function AccessSettings() {
  const { data, status } = useSettings();
  const { updateSettings } = useUpdateSettings();
  const {
    onSubmit,
    revert,
    register,
    formState: { isSubmitting, isDirty, errors, dirtyFields },
  } = useSettingsForm<AccessFields>({
    values: toAccessFields(data),
    save: updateSettings,
  });

  const isLoading = status === 'pending';

  return (
    <Panel.Section
      as='form'
      onSubmit={onSubmit}
      onKeyDown={(event) => preventEscape(event, revert)}
      id='access-settings'
    >
      <Panel.Card>
        <Panel.SubHeader>
          Access
          <Panel.SaveActions isDirty={isDirty} isSubmitting={isSubmitting} form='access-settings' onRevert={revert} />
        </Panel.SubHeader>
        <Panel.Error>{errors.root?.message}</Panel.Error>
        <Panel.Section>
          <Panel.Loader isLoading={isLoading} />
          <Panel.ListGroup>
            <Panel.ListItem>
              <Panel.Field
                title='Editor pin code'
                description='Protect the editor view with a pin code'
                error={errors.editorKey?.message}
              />
              <GeneralPinInput
                register={register}
                formName='editorKey'
                disabled={isLoading}
                className={Panel.pendingClass(dirtyFields.editorKey)}
              />
            </Panel.ListItem>
            <Panel.ListItem>
              <Panel.Field
                title='Operator pin code'
                description='Protect the operator and cuesheet views with a pin code'
                error={errors.operatorKey?.message}
              />
              <GeneralPinInput
                register={register}
                formName='operatorKey'
                disabled={isLoading}
                className={Panel.pendingClass(dirtyFields.operatorKey)}
              />
            </Panel.ListItem>
          </Panel.ListGroup>
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
