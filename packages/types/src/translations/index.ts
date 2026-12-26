/**
 * The texts of the views, in English
 * A state has one word in every view, and items of the show are not called events, which translates poorly
 */
export const langEn = {
  'common.minutes': 'min',
  'common.now': 'Now',
  'common.next': 'Next',
  'common.scheduled_start': 'Planned start',
  'common.scheduled_end': 'Planned end',
  'common.expected_end': 'Expected end',
  'common.timer_message': 'Timer message',
  'common.secondary_message': 'Secondary message',
  'common.stage_timer': 'Timer',
  'common.started_at': 'Started',
  'common.time_now': 'Time now',
  'common.no_data': 'No data',
  'common.data_error': 'Could not load this view',
  'common.data_error_hint': 'Try refreshing the page',
  'countdown.skipped': 'Skipped',
  'countdown.choose_events': 'Choose what to show',
  'countdown.choose_hint': 'A group is one row, counting to its first event. Tick its events to list them too.',
  'countdown.search': 'Search title or cue',
  'countdown.no_match': 'Nothing matches',
  'countdown.tick_events': 'Tick events',
  'countdown.untick_events': 'Untick events',
  'countdown.cancel_selection': 'Cancel',
  'countdown.clear': 'Clear',
  'countdown.selected': 'selected',
  'countdown.no_title': 'Untitled',
  'countdown.save': 'Save',
  'countdown.edit': 'Edit',
  'countdown.loaded': 'Ready',
  'countdown.to_start': 'To start',
  'countdown.waiting': 'Waiting to start',
  'countdown.overtime': 'Overtime',
  'countdown.all_have_finished': 'All finished',
  'timeline.live': 'Live',
  'timeline.done': 'Ended',
  'timeline.due': 'Due',
  'timeline.followedby': 'Then',
  'project.info': 'Info',
  'project.url': 'Link',
  'studio.on_air': 'On air',
  'studio.over_under': 'Over / under',
};

/** The texts of a language, what it does not have is shown in English */
export type TranslationObject = Partial<Record<keyof typeof langEn, string>>;
