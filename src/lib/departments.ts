/** Known batch prefixes → department. Add new departments here. */
export const DEPARTMENT_PREFIXES: Record<string, string> = {
  BAHM: "Business Administration and Hospital Management",
  DM: "AI Integrated Digital Marketing",
};

export const OTHER_DEPARTMENT = "Other";

/** Departments that were renamed: old name → new name. Applied to stored data by the migration. */
export const RENAMED_DEPARTMENTS: Record<string, string> = {
  "Digital Marketing": "AI Integrated Digital Marketing",
};

/** "BAHM-14" → "Business Administration and Hospital Management". Unknown prefixes → "Other". */
export function inferDepartment(batchName: string): string {
  const prefix = batchName.trim().match(/^[A-Za-z]+/)?.[0]?.toUpperCase() ?? "";
  return DEPARTMENT_PREFIXES[prefix] ?? OTHER_DEPARTMENT;
}

export function cleanDepartment(raw: unknown): string | null {
  const d = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return d || null;
}
