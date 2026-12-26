/**
 * Describes all views in Ontime
 */
export enum OntimeView {
  Editor = 'editor',
  Cuesheet = 'cuesheet',
  Operator = 'op',
  Timer = 'timer',
  Backstage = 'backstage',
  Timeline = 'timeline',
  StudioClock = 'studio',
  Countdown = 'countdown',
  ProjectInfo = 'info',
  Teleprompter = 'teleprompter',
}

export type OntimeViewPresettable = Exclude<OntimeView, OntimeView.Editor>;

/** A custom view of the loaded project, by its name */
export type CustomViewTarget = `external/${string}`;

type BaseURLPreset = {
  target: OntimeViewPresettable | CustomViewTarget;
  enabled: boolean;
  alias: string;
  search: string;
  displayInNav: boolean;
  options?: Record<string, string>;
};

type CuesheetUrlPreset = {
  target: OntimeView.Cuesheet;
  enabled: boolean;
  alias: string;
  search: string;
  displayInNav: boolean;
  options?: {
    read?: string;
    write?: string;
  };
};

export type URLPreset = BaseURLPreset | CuesheetUrlPreset;
