# Skillage Academy – Feedback Quality Record

A full-stack feedback app. It starts with the 4 levels and 68 questions of the paper *Feedback Quality Record*; admins then
manage everything in the admin panel.

| Layer | Technology |
|---|---|
| Frontend | React 19, Next.js 16 (App Router), TypeScript, CSS |
| Backend | Next.js API routes, Zod validation |
| Database | SQLite through libSQL, with Drizzle ORM and migrations |
| Sign-in | Email and password (scrypt), server-side sessions in an HTTP-only cookie |
| Excel | ExcelJS, one sheet per batch |

## Run it

First time, or after changing code:

```powershell
npm run setup
```

Then:

```powershell
npm start
```

- Student form: http://localhost:3000. To fix the batch, use http://localhost:3000/?batch=BA-01
- Admin panel: http://localhost:3000/admin. The first visit, on this computer, creates the first admin account.

To let phones and computers on the same Wi-Fi open the form (Windows may ask to allow it), create the admin account first, then:

```powershell
npm run start:wifi
```

## Where data lives

- `data/skillage.db` (and its `-wal` / `-shm` files): the database. `data/backups` has a copy of each of the last 30 days.
- `data/Feedback Responses.xlsx`: updated automatically (at most once a minute), one sheet per batch, one row per response. It is rebuilt each time, so edit a copy.
  If it is open in Excel, it updates after you close it.
- **Admin → Responses → Download Excel** gives the same workbook.

"BA-01", "ba 01" and "BA_01" count as the same batch.

## Admin panel

- **Responses:** read, filter, delete and download.
- **Questions, Faculty, Batches, Form settings:** edit, then **Save changes**. Students get changes without a restart.
  Editing the form never deletes collected answers.
- **Team:** add or remove admins and change your password.

## Real use, hosting and backups

See [LAUNCH.md](LAUNCH.md).

## For developers

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Automated tests, on a throwaway database |
| `npm run typecheck` | TypeScript check |
| `npm run load-test` | Simulates 300 students. Throwaway database only |
| `npm run db:generate` | New migration after editing `src/lib/db/schema.ts` |

```
src/app            pages and API routes
src/components     React: student/ and admin/
src/lib/form       form types, rules and starting questions (browser and server)
src/lib/server     submissions, sign-in, Excel
src/lib/db         database tables
drizzle            migrations
```
