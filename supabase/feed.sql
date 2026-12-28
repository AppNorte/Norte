-- NORTE — endereço secreto da agenda de contas (função "feed"). Só a função (service role) lê e grava.
create table if not exists public.calendar_feeds (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
