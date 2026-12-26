import { CustomFields, OntimeEvent, OntimeGroup, OntimeMilestone } from 'ontime-types';
import { CSSProperties, Fragment } from 'react';

import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import ImageUrlField from '../../../../common/components/image-url/ImageUrlField';
import Select from '../../../../common/components/select/Select';
import { getOptionTint, makeOptionSelectItems } from '../../../../common/utils/customFieldOptions';
import { cx } from '../../../../common/utils/styleUtils';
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
        // the field's colour is a line at the left
        const wrapperStyle = { '--field-colour': field.colour } as CSSProperties;

        switch (field.type) {
          case 'text':
            return (
              <div key={key} className={style.customField} style={wrapperStyle}>
                <EventTextArea
                  field={fieldName}
                  label={field.label}
                  initialValue={initialValue}
                  placeholder={placeholder}
                  submitHandler={handleSubmit}
                />
              </div>
            );
          case 'image':
            return (
              <div key={key} className={cx([style.customField, style.imageField])} style={wrapperStyle}>
                <Editor.Label htmlFor={fieldName}>{field.label}</Editor.Label>
                <ImageUrlField src={initialValue} title={field.label}>
                  <EntryEditorTextInput
                    field={fieldName}
                    initialValue={initialValue}
                    placeholder={placeholder ?? 'Paste image URL'}
                    submitHandler={handleSubmit}
                    maxLength={255}
                  />
                </ImageUrlField>
              </div>
            );
          case 'option':
            return (
              <div key={key} className={style.customField} style={wrapperStyle}>
                <Editor.Label htmlFor={fieldName}>{field.label}</Editor.Label>
                <Select
                  id={fieldName}
                  options={makeOptionSelectItems(field, initialValue)}
                  value={initialValue || null}
                  placeholder={placeholder ?? 'Select an option'}
                  triggerStyle={getOptionTint(field, initialValue)}
                  triggerClassName={style.optionSelect}
                  onValueChange={(value) => {
                    if (value !== null && value !== sharedValue) handleSubmit(fieldName, value);
                  }}
                />
              </div>
            );
        }
      })}
    </Fragment>
  );
}
