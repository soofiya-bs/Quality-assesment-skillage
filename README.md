# Skillage Academy · Feedback Quality Record

An anonymous feedback form for students, with an admin panel that shows the responses as a sheet and analyses them automatically.

- **Students** open the home page, pick their batch, type their name and fill in the form for the level that is open for their batch.
- **Admin** (one account) opens and closes levels per batch, sees who has submitted, reads every answer in a sheet, sees the analysis
  under it, and downloads Excel: one tab per batch, with an **Analysis** tab at the end.

All four levels of the paper form are included, question by question: Initial, Progress, Development and Final.
See `src/lib/form/levels.ts`.

## Anonymity

The student's name goes into a separate "who has submitted" list (`submissions`). Answers (`responses`) carry no name, no
link to that list, and only the date (no time), so answers can't be matched to a name by timing either. The sheet, the
analysis and the Excel file never show names.

## Stack

| Part | Technology |
|---|---|
| App | Next.js 16 (App Router) + React 19 + TypeScript |
| Database | PostgreSQL (Neon or Supabase) through Drizzle ORM. Locally, without `DATABASE_URL`, an embedded Postgres (PGlite) in `data/pg` |
| Admin sign-in | Email + password (scrypt), server-side sessions in an HTTP-only cookie, lockout after 8 failed tries |
| Excel | ExcelJS |
| Hosting | Vercel |

## Run it on this computer

```powershell
npm install
npm run dev
```

- Student form: http://localhost:3000
- Admin: http://localhost:3000/admin. The local admin login is in `.env.local` (not committed).

## Put it online (Vercel + Neon)

1. Create a free Postgres database at neon.tech. Copy the **pooled** connection string.
2. Push this folder to a GitHub repository and import it in Vercel.
3. In Vercel → Project → Settings → Environment Variables, add:
   - `DATABASE_URL` = the Neon connection string
   - `ADMIN_EMAIL` = the admin email
   - `ADMIN_PASSWORD` = a long password (10+ characters)
4. Deploy. The build creates the tables and the admin account. After the first login, change the password under **Settings**
   (the env value is only used when no admin exists yet).

## Using it

1. **Settings:** check the faculty list (13 names from the paper) and set the 5 subject names for the Progress level.
2. **Batches:** add each batch and click the levels to open (one, several, or **Open all**). **Open all levels for every
   batch** does it for every batch at once. Share the site link with the students. When more than one level is open, a
   student picks the level after entering their name, sees which levels they've already submitted, and can go straight on
   to the next one. Each student submits each level once.
3. **Batches → numbers:** click a count to see who has submitted. "Allow resubmit" removes a name if a student made a mistake.
4. **Responses & analysis:** choose a level and, if you like, a batch. Click a row number to read a whole response. Use
   **Download Excel** for the workbook.
5. **Responses & analysis → All levels (overall):** one score per batch, per department and for the whole academy, across
   all four levels. Every rating question belongs to one of 7 themes (Admission & counselling, Academics & syllabus,
   Faculty & teaching, Classroom & facilities, Activities & programmes, Personal growth & career readiness, Overall
   satisfaction & value). Each response counts once and each theme counts equally within it, so the big faculty tables don't
   outweigh everything else. Its Excel download has the tabs Overall, By department and By batch.

### Departments

A batch's department is filled in from its name: `BAHM-…` → Business Administration and Hospital Management, `DM-…` →
Digital Marketing, anything else → Other. Click the department on the Batches page to change it. To add a new prefix,
edit `src/lib/departments.ts`.

## Choices made from the paper form

- Choice and rating questions are required. Written answers are optional, so nobody gets stuck.
- Life Lab ratings and questions appear only for students who answered "Yes" to attending. The internship question appears only
  if an internship was attended.
- In the faculty tables, students can mark a faculty member "Has not taught me". In the activities table, they can mark an
  activity "Did not attend". In the Final level's activity ratings, they can choose "Not attended".
- The date is recorded automatically. The signature line is left out because it would identify the student.

## For developers

| Command | Does |
|---|---|
| `npm run dev` | Migrate the database, then start the dev server |
| `npm run build` | Migrate, then build for production |
| `npm test` | Automated tests (form content, validation, submissions, analysis, Excel) on an in-memory database |
| `npm run load-test -- http://localhost:3000 300` | 300 students submitting at once through the real API (creates a test batch) |
| `npm run db:generate` | New migration after changing `src/lib/db/schema.ts` |
