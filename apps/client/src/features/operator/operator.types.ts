import { CustomField, OntimeEvent } from 'ontime-types';

export type Subscribed = { id: string; label: string; colour: string; value: string; field: CustomField }[];
export type EditEvent = Pick<OntimeEvent, 'id' | 'cue' | 'title'> & { subscriptions: Subscribed };
