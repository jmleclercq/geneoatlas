export type EventType =
  | 'birth' | 'baptism' | 'residence' | 'occupation' | 'marriage'
  | 'childBirth' | 'death' | 'burial' | 'other';

export interface LifeEvent {
  type: EventType;
  year?: number;
  /** Sortable yyyymmdd, 0 when the date is unknown. */
  sort: number;
  place?: string;
  coords?: [number, number]; // [lon, lat]
  address?: string;
  detail?: string;
  notes?: string;
  /** True when the place was guessed from another event of the same life. */
  placeDeduced?: boolean;
  /** Where the event comes from, to store a correction: "record#position". */
  ref?: string;
  /** Added by the user from a note. */
  added?: number;
  /** True when the step comes from a relative's record, not the person's own. */
  deduced?: boolean;
  /** Other person involved (spouse or child). */
  relative?: string;
}

export interface Person {
  id: string;
  name: string;
  surname: string;
  events: LifeEvent[];
  famc?: string;
  fams: string[];
  media: string[];
  notes: string[];
}

export interface Family {
  id: string;
  husband?: string;
  wife?: string;
  children: string[];
  events: LifeEvent[];
  notes: string[];
}

export interface Tree {
  people: Map<string, Person>;
  families: Map<string, Family>;
}
