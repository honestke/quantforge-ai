-- QuantForge workspace: saved backtests per user.
-- Row-level security: every user can only read, create and delete their own rows.

create table if not exists public.saved_backtests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  strategy_id text not null check (char_length(strategy_id) <= 40),
  data_label  text not null check (char_length(data_label) <= 80),
  setup       jsonb not null,   -- data source, symbol, interval, bars, params, risk settings
  metrics     jsonb not null,   -- metrics at save time (evidence level: backtest)
  created_at  timestamptz not null default now()
);

create index if not exists saved_backtests_user_created_idx
  on public.saved_backtests (user_id, created_at desc);

alter table public.saved_backtests enable row level security;

drop policy if exists "own rows: select" on public.saved_backtests;
create policy "own rows: select" on public.saved_backtests
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "own rows: insert" on public.saved_backtests;
create policy "own rows: insert" on public.saved_backtests
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "own rows: delete" on public.saved_backtests;
create policy "own rows: delete" on public.saved_backtests
  for delete to authenticated using (user_id = (select auth.uid()));

-- No update policy: saved results are a record and are not edited after the fact.
