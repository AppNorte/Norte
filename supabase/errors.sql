-- NORTE — erros do app no aparelho (para diagnóstico). Qualquer um pode registrar; ninguém lê pelo app.
create table if not exists public.client_errors (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  url text check (length(url) <= 300),
  message text check (length(message) <= 1000),
  stack text check (length(stack) <= 4000),
  user_agent text check (length(user_agent) <= 300),
  build text check (length(build) <= 40)
);
alter table public.client_errors enable row level security;
drop policy if exists "client_errors_insert" on public.client_errors;
create policy "client_errors_insert" on public.client_errors for insert to anon, authenticated with check (true);
grant insert on public.client_errors to anon, authenticated;
grant usage on sequence public.client_errors_id_seq to anon, authenticated;
