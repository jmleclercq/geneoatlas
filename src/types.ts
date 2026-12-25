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
}

export interface Family {
  id: string;
  husband?: string;
  wife?: string;
  children: string[];
  events: LifeEvent[];
}

export interface Tree {
  people: Map<string, Person>;
  families: Map<string, Family>;
}
