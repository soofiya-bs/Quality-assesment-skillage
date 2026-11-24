export type PartType = 'single' | 'multi' | 'matrix' | 'grid' | 'text' | 'short' | 'list' | 'subjects' | 'date' | 'check';

/** A table row or column. `key` is permanent, so renaming the label keeps earlier answers together. */
export interface Item { key: string; label: string }
/** True when the choice question `key` is answered with `is`. */
export interface Condition { key: string; is: string }

/** One answer field. A question has one or more. Which properties apply depends on `type`. */
export interface Part {
  k: string;
  type: PartType;
  label?: string;
  hint?: string;
  suggest?: boolean; // suggest faculty names
  script?: boolean; // handwriting style, for signatures
  options?: string[];
  other?: string; // label of an extra option with a text box
  exclusive?: string; // option that cannot be combined with others
  maxChoices?: number;
  scaleStyle?: boolean;
  rows?: Item[];
  rowsFrom?: 'faculty';
  cols?: Item[];
  scale?: string[];
  rowNa?: string; // label of the "not applicable" choice for a row
  count?: number;
  lines?: number;
  maxLength?: number;
  optionalWhen?: Condition;
}

export interface Question {
  id: string;
  n?: string;
  text: string;
  hint?: string;
  off?: boolean; // hidden from students
  optional?: boolean;
  naOk?: boolean; // offers "Not applicable to me"
  naWhen?: Condition; // skipped automatically
  parts: Part[];
}

export interface Section { title: string; questions: Question[] }
export interface Level { id: string; name: string; blurb: string; color: string; closed?: boolean; sections: Section[] }
export interface Faculty { key: string; name: string; off?: boolean }
export interface Batch { name: string; open: boolean }
export interface Settings { title: string; intro: string; open: boolean; closedMessage: string }

/** Everything an admin edits. */
export interface FormConfig { version: number; settings: Settings; faculty: Faculty[]; batches: Batch[]; levels: Level[] }

/** What a student may see. */
export interface PublicForm {
  version: number;
  settings: Settings;
  levels: Level[];
  faculty: string[];
  restricted: boolean; // true: pick a batch from the list; false: type it
  batches: string[];
}

export type Answer = string | string[];
export type Answers = Record<string, Answer | undefined>;

export interface Column { key: string; label: string; rating?: boolean; date?: boolean }
export interface BatchCount { key: string; name: string; total: number; byLevel: Record<string, number> }
