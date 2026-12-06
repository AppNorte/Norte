-- NORTE — histórico de versões do app_state (para recuperar dados apagados por engano).
-- Antes de cada atualização, guarda a versão anterior. Mantém as 40 mais recentes por usuário.
create table if not exists public.app_state_history (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null,
  saved_at timestamptz not null default now()
);
create index if not exists app_state_history_user on public.app_state_history (user_id, saved_at desc);
alter table public.app_state_history enable row level security;
drop policy if exists "history_select_own" on public.app_state_history;
create policy "history_select_own" on public.app_state_history for select using (auth.uid() = user_id);

create or replace function public.app_state_keep_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.data is distinct from new.data then
    insert into public.app_state_history (user_id, data, updated_at) values (old.user_id, old.data, old.updated_at);
    delete from public.app_state_history h
      where h.user_id = old.user_id
        and h.id not in (select id from public.app_state_history where user_id = old.user_id order by saved_at desc limit 40);
  end if;
  return new;
end $$;

drop trigger if exists app_state_history_trg on public.app_state;
create trigger app_state_history_trg before update on public.app_state for each row execute function public.app_state_keep_history();

-- Lista as versões do próprio usuário com contagens (sem baixar tudo).
create or replace function public.app_state_versions()
returns table (id bigint, saved_at timestamptz, updated_at timestamptz, lancamentos int, cultos int, contas int, leituras int, exercicios int)
language sql stable security invoker set search_path = public as $$
  select h.id, h.saved_at, h.updated_at,
    coalesce(jsonb_array_length(h.data->'finance'->'transactions'), 0),
    coalesce(jsonb_array_length(h.data->'life'->'services'), 0),
    coalesce(jsonb_array_length(h.data->'finance'->'accounts'), 0),
    coalesce(jsonb_array_length(h.data->'life'->'bibleLogs'), 0),
    coalesce(jsonb_array_length(h.data->'life'->'exercises'), 0)
  from public.app_state_history h
  where h.user_id = auth.uid()
  order by h.saved_at desc;
$$;
-- tempo real: avisa os aparelhos na hora quando o estado muda
do $$ begin if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'app_state') then alter publication supabase_realtime add table public.app_state; end if; end $$;
