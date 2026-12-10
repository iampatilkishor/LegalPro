# LegalPro

Internal app for drafting, accounting and SRO registration tracking.
Next.js 16 (App Router, JavaScript) · Supabase (Postgres, Auth, RLS) · Tailwind CSS.

Full system and database reference: `docs/reference.md`.

## Run locally

1. Set up Supabase once (see `docs/reference.md` → Setup guide): run the migration in
   `supabase/migrations/`, enable the Custom Access Token hook, create the first admin.
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL and keys.
3. Install and start:

   ```bash
   npm install
   npm run dev
   ```

4. Open http://localhost:3000 and sign in.

## Structure

```
app/
  (auth)/login/        sign-in page
  (app)/               signed-in pages, shared sidebar layout
    admin/...          dashboard, users, projects, offices, fee-masters, activity-log
    drafting/ accounting/ appointments/ registration/ meetings/
  no-access/           shown when a user has no role or is deactivated
components/            sidebar, page header, shared UI
lib/
  auth/roles.js        which role can open which page (single source of truth)
  auth/session.js      getCurrentUser(), requirePerm()
  supabase/            server and browser Supabase clients
  actions/             server actions (sign in, sign out, …)
proxy.js               refreshes the session, redirects by login and role
supabase/migrations/   database schema
docs/                  reference and decisions
```

## Rules for new code

- **Every screen is responsive** (phone from 360 px, tablet, desktop). Check each new page at phone width before calling it done: no horizontal scroll, tables turn into cards, forms go single-column.
- Plain JavaScript only, no TypeScript.

- Every page and server action starts with `await requirePerm("<permission>")`.
- Talk to the database with `createClient()` from `lib/supabase/server.js`, so it runs as the
  logged-in user: RLS applies and the activity log records who made each change.
- Never use the secret key in the browser. Never prefix it with `NEXT_PUBLIC_`.
- Schema changes go in a new file in `supabase/migrations/`; never edit one that has run.
