import { boolean, date, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  adminId: integer("admin_id")
    .notNull()
    .references(() => admins.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    ok: boolean("ok").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_email_at").on(t.email, t.at)],
);

/** Key/value settings: subjects, faculty. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const batches = pgTable("batches", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  nameKey: text("name_key").notNull().unique(),
  /** e.g. "Digital Marketing". Filled in from the batch name, editable by the admin. */
  department: text("department"),
  /** Old single-level setting, kept only so existing data migrates. Not used any more. */
  openLevel: text("open_level"),
  /** Levels students of this batch can fill in now; empty = closed. */
  openLevels: jsonb("open_levels").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Who has submitted (for the completion list). Deliberately has no link to
 * `responses`, and only a date, so answers cannot be traced back to a name.
 */
export const submissions = pgTable(
  "submissions",
  {
    id: serial("id").primaryKey(),
    batchId: integer("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "restrict" }),
    level: text("level").notNull(),
    studentName: text("student_name").notNull(),
    nameKey: text("name_key").notNull(),
    submittedOn: date("submitted_on").notNull(),
  },
  (t) => [uniqueIndex("submissions_once").on(t.batchId, t.level, t.nameKey)],
);

/** The anonymous answers. */
export const responses = pgTable(
  "responses",
  {
    id: uuid("id").primaryKey(),
    batchId: integer("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "restrict" }),
    level: text("level").notNull(),
    answers: jsonb("answers").notNull(),
    submittedOn: date("submitted_on").notNull(),
  },
  (t) => [index("responses_level_batch").on(t.level, t.batchId)],
);
