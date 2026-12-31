# Skillage Academy · Feedback Quality Record

A feedback form for students, with an admin panel that shows the responses as a sheet and analyses them automatically.

- **Students** open the home page, pick their batch, type their name (required, at least 3 letters) and fill in the form for the level that is open for their batch.
- **Admin** (one account) opens and closes levels per batch, sees who has submitted, reads every answer in a sheet, sees the analysis
  under it, and downloads Excel: one tab per batch, with an **Analysis** tab at the end.

All four levels of the paper form are included, question by question: Initial, Progress, Development and Final.
See `src/lib/form/levels.ts`.

## Student names

Each student's name is saved with their answers, so staff can follow up on what they raise. The form says so on the start
page and again above the questions. The admin sees the name in the sheet, in the full response and in Excel.

The form used to promise that nobody could see which answers belong to whom. Feedback given then has no name stored with it
and shows as **Anonymous**. Don't try to work out those names.

## Stack

| Part | Technology |
|---|---|
| App | Next.js 16 (App Router) + React 19 + TypeScript |
| Database | PostgreSQL (Neon or Supabase) through Drizzle ORM. Locally, without `DATABASE_URL`, an embedded Postgres (PGlite) in `data/pg` |
| Admin sign-in | Email + password (scrypt), server-side sessions in an HTTP-only cookie, lockout after 8 failed tries |
| Excel | ExcelJS |
| AI summary & questions | OpenAI Responses API (`gpt-6.2-sol` by default), called with plain `fetch`; voice through the browser's own speech recognition and speech synthesis |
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
   - `OPENAI_API_KEY` = your OpenAI API key (optional: turns on the AI summary and questions)
4. Deploy. The build creates the tables and the admin account. After the first login, change the password under **Settings**
   (the env value is only used when no admin exists yet).

## Using it

1. **Questions:** pick a level. At the top you can rename it: the **title** is the heading students see, the
   **short name** is used in tabs, the level picker, Excel and the analysis. Then click any question to edit it.
   You can:
   - change the question or its help text, its answer choices, or the rows of a rating table
   - tick **Required** (untick it for an optional question)
   - for a written answer, tick **Minimum characters** and set the number (students see a counter)
   - under **Who sees it**, choose a department (for example "AI Integrated Digital Marketing only"). Batches of other
     departments don't get that question. Leave **All departments** ticked for everyone.
   - move questions and sections with ↑ ↓, delete them with ✕, and add new ones at the end of each section
     (written answer, one choice, several choices, rating, rating table, rate faculty, choose faculty names)
   - press **Save**. **Reset to the paper form** undoes all changes to that level.
   - **Choices and rows can come from a list:** under "Answer choices" or "Rows to rate", pick **Typed in here** or
     **From the Faculty list** (or Subjects, Activities…). The list's names are shown right there, with an **Edit** button (the same list as in Settings).
   - **Rating choices:** add, remove, reorder and rename them and set each one's score (0–10, or "not counted").
     Removing or renaming a choice keeps the answers already given, with their score.
   - in each question: change score labels, table columns, the "Other" choice, the most choices allowed,
     the declaration text, and when a follow-up question is shown. A rating table can also ask which faculty member it is
     about (**Ask who the ratings are about** → **Choose from the faculty list**).
   Rating tables (rows rated 1–5) keep their number of score columns, so earlier ratings keep their meaning.
   - **Different forms per department:** the tabs above the questions show **All questions**, **For everyone**
     (common questions) and what each department's students see. Tick questions (or **Select all shown**) and
     choose who sees them: **Everyone** or one department only. A question added while a department's tab is
     open is for that department only. A level with no questions for a department isn't offered to its batches.
   - **Collected answers are always kept.** Deleting a question or limiting it to one department never removes
     answers already given: they still show in the sheet, analysis, Excel and AI summary (deleted questions
     appear under "Removed questions").
1. **Settings:** check the default lists: subjects and activities for the Progress level, activities & programmes for
   the Final level, and faculty (13 names from the paper). Add, rename, remove and reorder entries (↑ ↓), then **Save**.
   The order is the order students see.
   - **One batch different?** Batches → click the batch name (or **Lists**) → **Faculty, subjects & activities** → **Change for
     this batch**. That batch then uses its own list; **Use default list** switches it back. Batches with their own
     lists are marked "own lists".
   - Renaming or removing an entry never deletes answers already given: they still show in the sheet and analysis.
     The "All batches" views list every entry any batch uses.
2. **Batches:** add each batch and click the levels to open (one, several, or **Open all**). **Open all levels for every
   batch** does it for every batch at once. Share the site link with the students. When more than one level is open, a
   student picks the level after entering their name, sees which levels they've already submitted, and can go straight on
   to the next one. Each student submits each level once.
3. **Batches → numbers:** click a count to see who has submitted. "Allow resubmit" removes a name if a student made a mistake.
4. **Responses & analysis:** choose a level and, if you like, a batch. Click a student's name to read their whole response. Use
   **Download Excel** for the workbook.
5. **Responses & analysis → All levels (overall):** one score per batch, per department and for the whole academy, across
   all four levels. Every rating question belongs to one of 7 themes (Admission & counselling, Academics & syllabus,
   Faculty & teaching, Classroom & facilities, Activities & programmes, Personal growth & career readiness, Overall
   satisfaction & value). Each response counts once and each theme counts equally within it, so the big faculty tables don't
   outweigh everything else. Its Excel download has the tabs Overall, By department and By batch.

## AI summary and voice questions

On **Responses & analysis**, every view (a level, a level for one batch, or All levels) has an **AI summary & questions**
panel:

- **Write summary:** a short report (overall picture, what works, what needs attention, what students are saying,
  suggested actions). It's saved, so it only costs anything when you write it. When new responses arrive, the panel says so
  and **Write again** brings them in.
- **Ask about this data:** type a question, or press **Speak** and ask it out loud. Questions asked by voice are answered by
  voice. Follow-up questions ("and in DM-14?") keep the last few turns in mind.
- Voice uses the browser's built-in speech features (free; works in Chrome and Edge on computers and Android, partly in
  Safari). The microphone button only shows where the browser supports it.

**Batch reports** (admin menu → **Reports**): the "Quality Check Feedback Report" for one batch and level, in the academy's
own format, with **Teachers' Feedback** and **Subject Feedback** from that batch's answers only.

- Fill in the number of students, **Prepared by** and **Submitted to**. They are saved with the batch, and the names are
  offered for the next batch of the same department.
- If the chosen level doesn't ask about teachers or subjects, the report uses the same batch's other feedback and says so.
- The overall rating is the plain average of the areas in the report's table, as in the original report. The Responses page
  weighs questions by theme, so its score can differ a little.
- The report never adds a student's name, but comments are quoted as written: read it before sharing.
- **Write the text with AI** (only with an OpenAI key) writes the text sections; the figures always come from the app.
- **Copy & open Google Docs** copies the report and opens a new Google Doc: press Ctrl + V there. **Download file** gives a
  .docx that Google Docs also opens.
- **One click instead of paste (optional):** in [Google Cloud Console](https://console.cloud.google.com/) create a project,
  enable the **Google Drive API**, set up the OAuth consent screen, then create an **OAuth client ID** of type *Web
  application* with the site's address as an authorised JavaScript origin. Put the ID in Vercel as `GOOGLE_CLIENT_ID` and
  redeploy. The button becomes **Create Google Doc** and saves into the Drive of whoever clicks it. The app only gets access
  to the files it creates.

**AI demo** (admin menu → **AI demo**): the same panel on made-up sample feedback (three sample batches, about 36
responses per level), built fresh on each visit and never saved, so real responses are never touched. Without an OpenAI
key, its summary and answers are worked out from the statistics and marked as demo answers. With a key, the real AI
answers there too, so you can try it right after buying credits.

**What is sent to OpenAI:** the statistics the app has already worked out (scores, percentages, themes, faculty ratings) and
the students' written comments. The student names saved with the answers are never sent. A
comment that mentions someone by name is sent as written.

**Settings (Vercel → Settings → Environment Variables):**

| Variable | Default | Does |
|---|---|---|
| `OPENAI_API_KEY` | (none) | Turns the AI on. Without it, the panel explains how to set it up |
| `OPENAI_MODEL` | `gpt-6.2-sol` | Which OpenAI model to use |
| `AI_DAILY_LIMIT` | `60` | Most AI requests (summaries + questions) per day. Saved summaries that are reused don't count |

Every request is logged in the `ai_calls` table with its token counts, so you can see what the AI costs. Also set a monthly
spending limit in your OpenAI account.

### Departments

A batch's department is filled in from its name: `BAHM-…` → Business Administration and Hospital Management, `DM-…` →
AI Integrated Digital Marketing, anything else → Other. Click the department on the Batches page to change it. To add a new prefix,
edit `src/lib/departments.ts`.

## Choices made from the paper form

- Every question is required, written answers included (at least a couple of real characters, so "." doesn't count),
  and so is the counsellor or faculty name next to a rating table. A question that only applies after a certain answer
  is required only when it is shown. Students can still mark "Did not attend" or "Not attended"
  where the paper allows it.
- Life Lab ratings and questions appear only for students who answered "Yes" to attending. The internship question appears only
  if an internship was attended.
- In the faculty tables, students choose the faculty who taught them (at least one) and rate only those. In the activities table, they can mark an
  activity "Did not attend". In the Final level's activity ratings, they can choose "Not attended".
- The date is recorded automatically. The signature line is left out because the student's name is already recorded.

## For developers

| Command | Does |
|---|---|
| `npm run dev` | Migrate the database, then start the dev server |
| `npm run build` | Migrate, then build for production |
| `npm test` | Automated tests (form content, validation, submissions, analysis, Excel) on an in-memory database |
| `npm run load-test -- http://localhost:3000 300` | 300 students submitting at once through the real API (creates a test batch) |
| `npm run db:generate` | New migration after changing `src/lib/db/schema.ts` |
