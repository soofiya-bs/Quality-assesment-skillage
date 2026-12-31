import type { BatchLists } from "../form/types";
import type { ReportDetails } from "../report";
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
  /** e.g. "AI Integrated Digital Marketing". Filled in from the batch name, editable by the admin. */
  department: text("department"),
  /** Old single-level setting, kept only so existing data migrates. Not used any more. */
  openLevel: text("open_level"),
  /** Levels students of this batch can fill in now; empty = closed. */
  openLevels: jsonb("open_levels").$type<string[]>().notNull().default([]),
  /** This batch's own subjects / activities. A missing list means it uses the default from Settings. */
  lists: jsonb("lists").$type<BatchLists>(),
  /** For the batch report: student count, who prepared it and who it goes to. */
  report: jsonb("report").$type<ReportDetails & { savedAt?: string }>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Who has submitted: the completion list, and what stops a second submission.
 * Feedback given before names were shown with answers can't be matched to this list.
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

/** The answers. */
export const responses = pgTable(
  "responses",
  {
    id: uuid("id").primaryKey(),
    batchId: integer("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "restrict" }),
    level: text("level").notNull(),
    /**
     * Shown to the admin with the answers. Null for feedback given while the form promised
     * anonymity: those students were told nobody could see which answers were theirs.
     */
    studentName: text("student_name"),
    answers: jsonb("answers").notNull(),
    submittedOn: date("submitted_on").notNull(),
  },
  (t) => [index("responses_level_batch").on(t.level, t.batchId)],
);

/** AI summaries, one per view (level + batch). Kept until the data behind it changes. */
export const aiSummaries = pgTable("ai_summaries", {
  scope: text("scope").primaryKey(),
  dataHash: text("data_hash").notNull(),
  model: text("model").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One row per OpenAI call: for the daily limit and to see what the AI costs. */
export const aiCalls = pgTable(
  "ai_calls",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(),
    day: date("day").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    cachedTokens: integer("cached_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_calls_day").on(t.day)],
);
