# GTeams Staff Portal — setup

Next.js 16 + Supabase. Same branding and security setup as the Project Tracker.

## 1. Database (Supabase)

Use a **new Supabase project** for this portal (recommended — keeps salary, bank and ID data
separate from the tracker). It also works in the tracker's project: all table names are different,
so nothing in the tracker is touched.

1. Supabase → **SQL Editor** → New query → paste **`supabase/setup_all.sql`** → **Run**.
   That one file = `schema.sql` + `seed_staff.sql` (all 31 people from the sheet) + `create_logins.sql` (admin + shivangi).
2. Supabase → **Authentication → Sign In / Providers** → turn **off** "Allow new users to sign up".

### Already running the portal? Add attendance, weekly reports and billing

Run, in order, in the SQL Editor (New query → Run):
1. `supabase/migrations/002_attendance_reports_billing.sql`
2. `supabase/migrations/003_manual_attendance.sql`
3. `supabase/migrations/004_attendance_breaks.sql` (pause / resume for breaks, e.g. the daily lunch hour)

None of them drop anything — only new tables, functions and a private file bucket (`portal-files`, 15 MB per file).

⚠ `setup_all.sql`, `seed_staff.sql` and `create_logins.sql` contain bank/ID numbers and passwords.
They are in `.gitignore` — never commit them. Running `schema.sql` again **erases** portal data.

## 2. Environment variables (Vercel → Settings → Environment Variables)

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-id>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (Project Settings → API keys) |
| `NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN` | `staff.gteams.ai` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` — **server only**. Lets the admin create logins / reset passwords from the Logins page. Never put it in a `NEXT_PUBLIC_` variable. |

Local: copy these into `.env.local`, then `npm install` and `npm run dev`.

## 3. First sign-in

- `admin` — full access. Create everyone else's login from **Logins → New login**.
- `shivangi` — employee view (own profile, apply for leave).
- Passwords are in `create_logins.sql`. Change them after first sign-in (sidebar menu → My profile & password).

## What's where

| Page | Admin | Employee |
|---|---|---|
| Dashboard | Headcount, payroll, leave to review, who's away, interns by client, bank split, missing details | Leave balance, upcoming leave, holidays, notices |
| Staff / AI Interns | Full CRUD, search, filters, CSV export | — |
| Person page | Contact, identity & bank (masked), employment (AD + BS), client placement, history, leave, login | "My profile" (read-only + update own contact) |
| Leave | Review queue, approve / reject with note, calendar, add leave for anyone, export | Apply, cancel, balances, history |
| Payroll | Monthly bank sheet, totals by bank, unpaid-leave estimate, export (keeps leading zeros) | — |
| Attendance | Team view for today, calendar, monthly report (summary + detailed CSV) | Check in / check out, own calendar, month CSV |
| Weekly reports | Week-by-week list, who has **not** submitted, copy missing names, week CSV | Write, upload any file type, or both; last 12 weeks |
| Billing | Review claims (awaiting / all), open receipts, mark reviewed, CSV | Submit subscriptions / invoices with the receipt (any format) |
| Holidays · Notices | Manage | View |
| Logins · Activity · Settings | Manage logins, full audit trail, leave types | — |

## Security

- Row Level Security on every table: employees can only read their own record and leave. Salaries,
  other people's details and the audit log are admin-only — enforced in the database, not just the UI.
- No sign-ups; logins are created by an admin. Disabled logins are blocked at Supabase Auth too.
- Admin-only pages are also guarded on the server; login management re-checks admin on every action.
- Leave days are recalculated in the database (Mon–Fri minus holidays); employees can't approve their own leave.
- Strict CSP with nonces, HSTS, no-index, no caching of pages, 30-minute idle sign-out.
- Audit log records who changed which fields — never the bank/ID values themselves.
- Attendance check-ins are recorded by the server (Asia/Kathmandu date); staff can't set their own times.
- Uploaded receipts and reports sit in a private bucket. Each file lives under the owner's employee ID, and
  files are only opened through short-lived download links.
