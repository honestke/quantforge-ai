# Accounts and saved work

QuantForge uses [Supabase](https://supabase.com) for sign-in and storage. Supabase is open source (Apache-2.0) and built on Postgres. Use the hosted free tier, or self-host it with Docker. Without it the app still runs; sign-in and saving are switched off.

## Setup

1. Create a Supabase project, or self-host one.
2. Run `supabase/migrations/0001_workspace.sql` in the SQL editor, or with `supabase db push`. It creates the `saved_backtests` table with row-level security: each user can read, add and delete only their own rows, and saved results cannot be edited.
3. Add these to `.env.local` (the anon key is meant to be public; row-level security protects the data):

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>
   ```

4. In Supabase, go to **Authentication → URL configuration**:
   - Set the **Site URL** to your app's address.
   - Add `https://<your-app>/auth/confirm` (and `http://localhost:3000/auth/confirm` for development) to the redirect URLs.

## How it works

| Piece | File |
| --- | --- |
| Session refresh on each request | `src/proxy.ts` |
| Server client and `currentUser()` | `src/lib/supabase/server.ts` |
| Sign in, sign up, sign out | `src/app/actions/auth.ts`, `/login` |
| Email confirmation | `src/app/auth/confirm/route.ts` |
| Save and delete backtests | `src/app/actions/workspace.ts` |
| Workspace list, and "Open in lab" | `/workspace` |

Saved backtests record the full setup (data source, market, timeframe, strategy, parameters and risk) and the metrics at save time. "Open in lab" re-runs the test on current data.
