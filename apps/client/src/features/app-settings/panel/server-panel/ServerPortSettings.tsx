import Info from '../../../../common/components/info/Info';
import Input from '../../../../common/components/input/input/Input';
import useServerPort from '../../../../common/hooks-query/useServerPort';
import { preventEscape } from '../../../../common/utils/keyEvent';
import * as Panel from '../../panel-utils/PanelUtils';
import { useSettingsForm } from '../../panel-utils/useSettingsForm';

interface ServerPortForm {
  serverPort: number;
}

export default function ServerPortSettings() {
  const { data, status, isError, mutateAsync } = useServerPort();
  const {
    onSubmit,
    revert,
    register,
    formState: { isSubmitting, isDirty, errors, dirtyFields },
  } = useSettingsForm<ServerPortForm>({
    values: { serverPort: data.port },
    save: ({ serverPort }) => mutateAsync(serverPort),
  });

  const rootError = isError ? 'Failed to load server port' : errors.root?.message;

  return (
    <Panel.Section
      as='form'
      onSubmit={onSubmit}
      onKeyDown={(event) => preventEscape(event, revert)}
      id='server-port-settings'
    >
      <Panel.Card>
        <Panel.SubHeader>
          Server port
          <Panel.SaveActions
            isDirty={isDirty}
            isSubmitting={isSubmitting}
            form='server-port-settings'
            onRevert={revert}
          />
        </Panel.SubHeader>
        <Panel.Error>{rootError}</Panel.Error>
        <Panel.Section>
          <Panel.Loader isLoading={status === 'pending'} />
          {data.pendingRestart && (
            <Info type='warning'>A port change is pending and will happen on the next restart.</Info>
          )}
          <Panel.ListGroup>
            <Panel.ListItem>
              <Panel.Field
                title='Server port'
                description='Defaults to 4001. Needs a restart'
                error={errors.serverPort?.message}
              />
              <Input
                id='serverPort'
                className={Panel.pendingClass(dirtyFields.serverPort)}
                type='number'
                maxLength={5}
                style={{ width: '75px' }}
                {...register('serverPort', {
                  valueAsNumber: true,
                  required: { value: true, message: 'Required field' },
                  max: { value: 65535, message: 'Port must be within range 1024 - 65535' },
                  min: { value: 1024, message: 'Port must be within range 1024 - 65535' },
                  validate: (value) => Number.isInteger(value) || 'Value should be numeric',
                })}
              />
            </Panel.ListItem>
          </Panel.ListGroup>
        </Panel.Section>
      </Panel.Card>
    </Panel.Section>
  );
}
