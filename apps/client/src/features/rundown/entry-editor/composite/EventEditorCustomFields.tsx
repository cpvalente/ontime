import { CustomFields, OntimeEvent, OntimeGroup, OntimeMilestone } from 'ontime-types';
import { CSSProperties, Fragment } from 'react';

import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import ImageUrlField from '../../../../common/components/image-url/ImageUrlField';
import Select from '../../../../common/components/select/Select';
import { getOptionTint, makeOptionSelectItems } from '../../../../common/utils/customFieldOptions';
import { getAccessibleColour } from '../../../../common/utils/styleUtils';
import { getEntriesKey, getSharedValue, multipleLabel } from '../entryEditor.utils';
import { EventEditorUpdateFields } from '../EventEditor';
import EventTextArea from './EventTextArea';
import EntryEditorTextInput from './EventTextInput';

import style from '../EntryEditor.module.scss';

interface EntryEditorCustomFieldsProps {
  customFields: CustomFields;
  entries: (OntimeEvent | OntimeGroup | OntimeMilestone)[];
  handleSubmit: (field: EventEditorUpdateFields, value: string) => void;
}

export default function EntryEditorCustomFields({ customFields, handleSubmit, entries }: EntryEditorCustomFieldsProps) {
  const entriesKey = getEntriesKey(entries);

  return (
    <Fragment>
      {customFields.map((field) => {
        const key = `${entriesKey}-${field.key}`;
        const fieldName = `custom-${field.key}`;
        const sharedValue = getSharedValue(entries, (entry) => entry.custom[field.key] ?? '');
        const initialValue = sharedValue ?? '';
        const placeholder = sharedValue === undefined ? multipleLabel : undefined;
        const { backgroundColor, color } = getAccessibleColour(field.colour);
        const labelText = field.label;

        switch (field.type) {
          case 'text':
            return (
              <EventTextArea
                key={key}
                field={fieldName}
                label={labelText}
                initialValue={initialValue}
                placeholder={placeholder}
                submitHandler={handleSubmit}
                className={style.decorated}
                style={{ '--decorator-bg': backgroundColor, '--decorator-color': color } as CSSProperties}
              />
            );
          case 'image':
            return (
              <ImageUrlField key={key} src={initialValue} title={labelText}>
                <EntryEditorTextInput
                  key={key}
                  field={fieldName}
                  label={labelText}
                  initialValue={initialValue}
                  placeholder={placeholder ?? 'Paste image URL'}
                  submitHandler={handleSubmit}
                  className={style.decorated}
                  maxLength={255}
                  style={{ '--decorator-bg': backgroundColor, '--decorator-color': color } as CSSProperties}
                />
              </ImageUrlField>
            );
          case 'option':
            return (
              <div key={key}>
                <Editor.Label
                  htmlFor={fieldName}
                  className={style.decorated}
                  style={{ '--decorator-bg': backgroundColor, '--decorator-color': color } as CSSProperties}
                >
                  {labelText}
                </Editor.Label>
                <Select
                  id={fieldName}
                  options={makeOptionSelectItems(field, initialValue)}
                  value={initialValue || null}
                  placeholder={placeholder ?? 'Select an option'}
                  triggerStyle={getOptionTint(field, initialValue)}
                  onValueChange={(value) => {
                    if (value !== null && value !== sharedValue) handleSubmit(fieldName, value);
                  }}
                  fluid
                />
              </div>
            );
        }
      })}
    </Fragment>
  );
}
