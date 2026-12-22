export const LEVEL_IDS = ["initial", "progress", "development", "final"] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export function isLevelId(v: unknown): v is LevelId {
  return typeof v === "string" && (LEVEL_IDS as readonly string[]).includes(v);
}

/** Rows that come from admin settings instead of being fixed in the form. */
export type RowSource = "subjects" | "faculty" | "activities" | "finalActivities";

export function isRowSource(v: unknown): v is RowSource {
  return v === "subjects" || v === "faculty" || v === "activities" || v === "finalActivities";
}

/** Lists the admin edits. Each batch can have its own version of any of them. */
export const LIST_KEYS = ["faculty", "subjects", "activities", "finalActivities"] as const;
export const BATCH_LIST_KEYS = ["faculty", "subjects", "activities", "finalActivities"] as const;
export type BatchListKey = (typeof BATCH_LIST_KEYS)[number];
/** A batch's own lists; a missing key means "use the default list". */
export type BatchLists = Partial<Record<BatchListKey, string[]>>;

type Base = {
  id: string;
  /** Question number as printed in the paper form ("1", "2"...). Omitted when the paper has none. */
  no?: string;
  label: string;
  hint?: string;
  required?: boolean;
  /** Only for batches of these departments. Missing or empty = every department. */
  departments?: string[];
  /** Only shown (and only accepted) when another single-choice answer matches. */
  showIf?: { q: string; equals?: string; notEquals?: string };
};

export type SingleQ = Base & {
  type: "single";
  options: string[];
  /** Take the options from an admin-edited list instead (the paper's list is then the default). */
  optionsFrom?: RowSource;
  /** Adds an "Other" option with a text box. */
  other?: string;
  /**
   * The admin's wording for each option of a scored question. Answers are stored as the
   * original `options`, so scores and earlier answers don't change when the wording does.
   */
  optionLabels?: string[];
  /** Numeric value per option, for averages. null = not counted (e.g. "Not Attended"). */
  scores?: (number | null)[];
  /** Scored choices the admin removed: students no longer see them, earlier answers keep their score. */
  retiredChoices?: { value: string; label?: string; score: number | null }[];
  /** "scale" draws the options as a horizontal Very Poor → Excellent line. */
  display?: "list" | "scale";
};

export type MultiQ = Base & {
  type: "multi";
  options: string[];
  /** Take the options from an admin-edited list instead. */
  optionsFrom?: RowSource;
  other?: string;
  max?: number;
  /** Options that cannot be combined with any other ("No technical issues experienced."). */
  exclusive?: string[];
};

/** Rows rated on one scale (default 1–5). Answer: { [row]: score } */
export type GridQ = Base & {
  type: "grid";
  rowHeader: string;
  rows: string[] | RowSource;
  /** Column labels; score = index + 1. Default 1..5. */
  columns?: string[];
  /** Adds an extra "not applicable" column with this label. */
  naLabel?: string;
  /** A name the ratings are about (e.g. "Academic Counsellor Name"). */
  nameField?: { label: string; source?: "faculty"; required?: boolean };
};

/** Rows × columns, each cell scored 1–5. Answer: { [row]: { [col]: score } } */
export type MatrixQ = Base & {
  type: "matrix";
  rowHeader: string;
  rows: string[] | RowSource;
  columns: string[];
  /** Students may skip whole rows (faculty who did not teach them, activities not attended). */
  skipLabel?: string;
};

export type TextQ = Base & {
  type: "text";
  lines?: number;
  maxLength?: number;
  /** Fewest characters a written answer must have (set by the admin). */
  minLength?: number;
};

/** A short numbered list of names. Answer: string[] */
export type NamesQ = Base & { type: "names"; count: number; source?: "faculty"; itemLabel?: string };

export type PledgeQ = Base & { type: "pledge"; text: string };

export type Question = SingleQ | MultiQ | GridQ | MatrixQ | TextQ | NamesQ | PledgeQ;

export type Section = { title: string; questions: Question[] };

export type Level = {
  id: LevelId;
  title: string;
  short: string;
  sections: Section[];
  /** Questions the admin removed. Students never see them; their earlier answers stay in the analysis. */
  retired?: Question[];
};

export type FormSettings = {
  subjects: string[];
  faculty: string[];
  activities: string[];
  finalActivities: string[];
  /** Levels the admin has edited. A missing level uses the paper form. */
  forms?: Partial<Record<LevelId, Level>>;
};

/** A question whose dynamic rows have been filled in from settings. */
export type ResolvedQuestion =
  | Exclude<Question, GridQ | MatrixQ>
  | (Omit<GridQ, "rows"> & { rows: string[]; rowsFrom?: RowSource })
  | (Omit<MatrixQ, "rows"> & { rows: string[]; rowsFrom?: RowSource });

export type ResolvedSection = { title: string; questions: ResolvedQuestion[] };
export type ResolvedLevel = Omit<Level, "sections" | "retired"> & { sections: ResolvedSection[] };

export type Answers = Record<string, unknown>;
