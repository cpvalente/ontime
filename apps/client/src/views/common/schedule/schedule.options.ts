import { SelectOption } from '../../../common/components/select/Select';
import { showExpected } from '../../../common/components/view-params-editor/common.options';
import { OptionTitle } from '../../../common/components/view-params-editor/constants';
import type { ViewOption } from '../../../common/components/view-params-editor/viewParams.types';
import { useOptionsFromParams } from '../../../common/hooks/useOptionsFromParams';
import { isStringBoolean } from '../viewUtils';

export const getScheduleOptions = (customFieldOptions: SelectOption[]): ViewOption => ({
  title: OptionTitle.Schedule,
  collapsible: true,
  options: [
    {
      id: 'filter',
      title: 'Show only events with',
      description: 'Hides the events where this custom field is empty',
      type: 'option',
      values: customFieldOptions,
      defaultValue: 'none',
    },
    {
      id: 'stopCycle',
      title: 'Stay on the first page',
      description: 'The schedule does not go through its pages',
      type: 'boolean',
      defaultValue: false,
    },
    {
      id: 'cycleInterval',
      title: 'Time per page',
      description: 'In seconds',
      type: 'number',
      defaultValue: 10,
    },
    showExpected,
  ],
});

type ScheduleOptions = {
  filter: string | null;
  cycleInterval: number;
  stopCycle: boolean;
  showExpected: boolean;
};

export function getScheduleOptionsFromParams(
  searchParams: URLSearchParams,
  defaultValues?: URLSearchParams,
): ScheduleOptions {
  // Helper to get value from either source, prioritizing defaultValues
  const getValue = (key: string) => defaultValues?.get(key) ?? searchParams.get(key);
  const filter = getValue('filter');

  return {
    filter: filter === 'none' ? null : filter,
    cycleInterval: Number(getValue('cycleInterval')) || 10,
    stopCycle: isStringBoolean(getValue('stopCycle')),
    showExpected: isStringBoolean(getValue('showExpected')),
  };
}

/**
 * Hook exposes the schedule component options
 */
export function useScheduleOptions() {
  return useOptionsFromParams(getScheduleOptionsFromParams);
}
