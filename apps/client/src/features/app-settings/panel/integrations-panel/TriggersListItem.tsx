import { NormalisedAutomation, Trigger } from 'ontime-types';
import { IoPencil, IoTrash, IoWarningOutline } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import Tag from '../../../../common/components/tag/Tag';
import * as Panel from '../../panel-utils/PanelUtils';
import { cycles } from './automationUtils';

import style from './TriggersList.module.scss';

interface TriggersListItemProps {
  automations: NormalisedAutomation;
  trigger: Trigger;
  duplicate?: boolean;
  handleEdit: () => void;
  handleDelete: () => void;
}

export default function TriggersListItem(props: TriggersListItemProps) {
  const { automations, trigger, duplicate, handleEdit, handleDelete } = props;
  const automation = automations[trigger.automationId];

  return (
    <tr data-warn={duplicate}>
      <td>
        <Panel.InlineElements relation='inner'>
          {duplicate && <IoWarningOutline className={style.duplicate} />}
          {trigger.title}
        </Panel.InlineElements>
      </td>
      <td>
        <Tag>{cycles.find((cycle) => cycle.value === trigger.trigger)?.label}</Tag>
      </td>
      <td>{automation ? <Tag>{automation.title}</Tag> : <Tag variant='warning'>Missing automation</Tag>}</td>
      <Panel.RowActions>
        <IconButton variant='ghosted-white' aria-label={`Edit ${trigger.title}`} onClick={handleEdit}>
          <IoPencil />
        </IconButton>
        <IconButton variant='ghosted-destructive' aria-label={`Delete ${trigger.title}`} onClick={handleDelete}>
          <IoTrash />
        </IconButton>
      </Panel.RowActions>
    </tr>
  );
}
