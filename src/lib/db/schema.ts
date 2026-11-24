import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** Every saved version of the form. The highest version is the live one; older ones keep headings for removed questions. */
export const formVersions = sqliteTable('form_versions', {
  version: integer().primaryKey(),
  config: text().notNull(), // JSON: settings, faculty, levels
  savedAt: integer('saved_at', { mode: 'timestamp_ms' }).notNull(),
  savedBy: text('saved_by'),
});

/** `key` is the normalised name, so "BA-01" and "ba 01" are one batch. `listed` batches appear in the student dropdown. */
export const batches = sqliteTable('batches', {
  key: text().primaryKey(),
  name: text().notNull(),
  listed: integer({ mode: 'boolean' }).notNull().default(false),
  open: integer({ mode: 'boolean' }).notNull().default(true),
  position: integer().notNull().default(0),
});

export const responses = sqliteTable('responses', {
  id: text().primaryKey(), // made by the browser, so a retry cannot create a second response
  batchKey: text('batch_key').notNull().references(() => batches.key),
  levelId: text('level_id').notNull(),
  levelName: text('level_name').notNull(),
  formVersion: integer('form_version').notNull(),
  feedbackDate: text('feedback_date').notNull(), // YYYY-MM-DD
  submittedAt: integer('submitted_at', { mode: 'timestamp_ms' }).notNull(),
}, (t) => [index('responses_batch').on(t.batchKey, t.submittedAt), index('responses_submitted').on(t.submittedAt)]);

export const answers = sqliteTable('answers', {
  responseId: text('response_id').notNull().references(() => responses.id, { onDelete: 'cascade' }),
  columnKey: text('column_key').notNull(),
  value: text().notNull(),
  rating: real(), // the value as a number, when it is a 1–5 rating
}, (t) => [primaryKey({ columns: [t.responseId, t.columnKey] })]);

export const admins = sqliteTable('admins', {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
});

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  adminId: text('admin_id').notNull().references(() => admins.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});

export const loginAttempts = sqliteTable('login_attempts', {
  email: text().primaryKey(),
  count: integer().notNull(),
  until: integer({ mode: 'timestamp_ms' }).notNull(),
});
