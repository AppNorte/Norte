-- NORTE — endereço secreto da agenda de contas (função "feed"). Só a função (service role) lê e grava.
create table if not exists public.calendar_feeds (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
-- Quando o Google (ou outro app de agenda) buscou o endereço pela última vez.
alter table public.calendar_feeds add column if not exists last_fetch timestamptz;
alter table public.calendar_feeds add column if not exists fetches integer not null default 0;
alter table public.calendar_feeds add column if not exists last_agent text;
