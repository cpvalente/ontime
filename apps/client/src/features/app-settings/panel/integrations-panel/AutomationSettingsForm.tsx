import { useForm } from 'react-hook-form';

import { editAutomationSettings } from '../../../../common/api/automation';
import { maybeAxiosError } from '../../../../common/api/utils';
import Help from '../../../../common/components/help/Help';
import Input from '../../../../common/components/input/input/Input';
import Switch from '../../../../common/components/switch/Switch';
import { preventEscape } from '../../../../common/utils/keyEvent';
import { isOnlyNumbers } from '../../../../common/utils/regex';
import { capabilities } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';

import style from './AutomationSettingsForm.module.scss';

const oscApiDocsUrl = 'https://docs.getontime.no/api/protocols/osc/';

interface AutomationSettings {
  enabledAutomations: boolean;
  enabledOscIn: boolean;
  oscPortIn: number;
}

interface AutomationSettingsFormProps extends AutomationSettings {
  isLoading?: boolean;
}

export default function AutomationSettingsForm({
  enabledAutomations,
  enabledOscIn,
  oscPortIn,
  isLoading,
}: AutomationSettingsFormProps) {
  const {
    handleSubmit,
    reset,
    register,
    setError,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty, isValid, dirtyFields },
  } = useForm<AutomationSettings>({
    mode: 'onChange',
    defaultValues: { enabledAutomations, enabledOscIn, oscPortIn },
    resetOptions: {
      keepDirtyValues: false,
    },
  });

  const onSubmit = async (formData: AutomationSettings) => {
    try {
      await editAutomationSettings(formData);
      reset(formData);
    } catch (error) {
      const message = maybeAxiosError(error);
      setError('root', { message });
    }
  };

  const onReset = () => {
    reset({ enabledAutomations, enabledOscIn, oscPortIn });
  };

  const automationsEnabled = watch('enabledAutomations');
  const oscInputEnabled = watch('enabledOscIn');

  return (
    <Panel.Section>
      <Panel.Card>
        <Panel.Loader isLoading={Boolean(isLoading)} />
        <Panel.SubHeader>
          Automation and OSC input
          <Panel.SaveActions
            isDirty={isDirty}
            isSubmitting={isSubmitting}
            isValid={isValid}
            hasSaveError={errors.root !== undefined}
            form='automation-settings-form'
            onRevert={onReset}
          />
        </Panel.SubHeader>
        <Panel.Error>{errors.root?.message}</Panel.Error>
        <Help docsUrl={oscApiDocsUrl}>
          An automation sends its action when one of its triggers fires and the event passes its filter.
        </Help>

        <Panel.Section
          as='form'
          id='automation-settings-form'
          onSubmit={handleSubmit(onSubmit)}
          onKeyDown={(event) => preventEscape(event, onReset)}
        >
          <Panel.ListGroup className={style.automationGroup}>
            <Panel.ListItem>
              <Panel.Field
                title='Enable automations'
                description='Send messages when triggers fire'
                error={errors.enabledAutomations?.message}
              />
              <Switch
                size='large'
                className={Panel.pendingClass(dirtyFields.enabledAutomations)}
                checked={automationsEnabled}
                onCheckedChange={(value: boolean) =>
                  setValue('enabledAutomations', value, { shouldDirty: true, shouldValidate: true })
                }
              />
            </Panel.ListItem>
          </Panel.ListGroup>

          <Panel.ListGroup className={style.oscGroup}>
            {!capabilities.canUseOsc && (
              <Help>For security reasons OSC integrations are not available in the cloud service.</Help>
            )}
            <Panel.ListItem>
              <Panel.Field
                title='OSC input'
                description='Let other devices control Ontime over OSC'
                error={errors.enabledOscIn?.message}
              />
              <Switch
                size='large'
                className={Panel.pendingClass(dirtyFields.enabledOscIn)}
                checked={oscInputEnabled}
                onCheckedChange={(value: boolean) =>
                  setValue('enabledOscIn', value, { shouldDirty: true, shouldValidate: true })
                }
              />
            </Panel.ListItem>
            <Panel.ListItem>
              <Panel.Field
                title='Listen on port'
                description='Port for incoming OSC. Default: 8888'
                error={errors.oscPortIn?.message}
              />
              <Input
                id='oscPortIn'
                className={Panel.pendingClass(dirtyFields.oscPortIn)}
                placeholder='8888'
                maxLength={5}
                style={{ textAlign: 'right', width: '5rem' }}
                type='number'
                fluid
                {...register('oscPortIn', {
                  required: { value: true, message: 'Required field' },
                  max: { value: 65535, message: 'Port must be within range 1024 - 65535' },
                  min: { value: 1024, message: 'Port must be within range 1024 - 65535' },
                  pattern: {
                    value: isOnlyNumbers,
                    message: 'Value should be numeric',
                  },
                })}
              />
            </Panel.ListItem>
          </Panel.ListGroup>
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
