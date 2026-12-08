-- =====================================================================
-- ScalaMeat — schema Supabase (Postgres)
-- Rode este arquivo inteiro no Supabase: Dashboard > SQL Editor > New query > Run.
-- Ele pode ser rodado mais de uma vez (usa IF NOT EXISTS / OR REPLACE / DROP ... IF EXISTS).
--
-- Espelha as entidades do Base44 (base44/entities/*.jsonc) mantendo os nomes de
-- campo que o código usa: id, created_date, updated_date, nome, carnes_atribuidas ...
--
-- Regras de acesso (RLS), espelhando o Base44:
--   * Base44 tinha "read: {}" (leitura aberta). Aqui a leitura foi restrita a
--     usuários AUTENTICADOS (role "authenticated"), porque o app inteiro já exige
--     login e a anon key fica exposta no navegador. Se quiser leitura pública,
--     troque "to authenticated" por "to anon, authenticated" nas policies *_select.
--   * create / update / delete: somente quando profiles.role = 'admin'.
--
-- COMO TORNAR O PRIMEIRO USUÁRIO ADMIN (depois de criar a conta pelo app):
--   update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'seu-email@exemplo.com');
-- =====================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid() (já vem ativo no Supabase)

-- ---------------------------------------------------------------------
-- Função utilitária: atualiza updated_date em todo UPDATE
-- ---------------------------------------------------------------------
create or replace function public.set_updated_date()
returns trigger
language plpgsql
as $$
begin
  new.updated_date := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles (equivale à entidade User do Base44: role 'admin' | 'user')
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  full_name    text,
  role         text not null default 'user' check (role in ('admin', 'user')),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_date on public.profiles;
create trigger profiles_set_updated_date
  before update on public.profiles
  for each row execute function public.set_updated_date();

-- Cria o profile automaticamente quando alguém se cadastra (auth.users)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when lower(new.email) in ('joaosantosvs98@gmail.com','joaosantos.vs98@gmail.com') then 'admin' else 'user' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfis para usuários que já existiam antes deste script (se houver)
insert into public.profiles (id, email, full_name)
select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
from auth.users u
on conflict (id) do nothing;

-- is_admin(): SECURITY DEFINER para não cair em recursão de RLS em profiles
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

-- Impede que um usuário comum promova a si mesmo a admin pelo client.
-- (Mudanças feitas no SQL Editor / service_role, onde auth.uid() é null, passam.)
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Somente administradores podem alterar o papel (role).';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

alter table public.profiles enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Exclusão da própria conta (botão "Excluir minha conta" em Configurações).
-- O client com anon key não pode apagar auth.users, então expomos uma RPC
-- SECURITY DEFINER que apaga APENAS o usuário logado (o profile cai em cascata).
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Não autenticado';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- ---------------------------------------------------------------------
-- Pessoa
-- ---------------------------------------------------------------------
create table if not exists public.pessoa (
  id                      uuid primary key default gen_random_uuid(),
  nome                    text not null,
  carnes_atribuidas       text[] not null default '{}',  -- Segunda a Quarta
  carnes_atribuidas_quisa text[] not null default '{}',  -- Quinta a Sábado
  observacao              text,
  created_by              text,                           -- e-mail de quem criou (como no Base44)
  created_date            timestamptz not null default now(),
  updated_date            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- TipoCarne
-- ---------------------------------------------------------------------
create table if not exists public.tipo_carne (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  descricao    text,
  cor          text,
  created_by   text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- EscalaHistorico
-- data_inicio / data_fim são datas da semana (YYYY-MM-DD). O tipo "date" é
-- devolvido pelo Supabase como string 'YYYY-MM-DD', igual ao Base44.
-- ---------------------------------------------------------------------
create table if not exists public.escala_historico (
  id           uuid primary key default gen_random_uuid(),
  pessoa_nome  text not null,
  carne_nome   text not null,
  turno        text not null check (turno in ('seg_qua', 'qui_sab')),
  data_inicio  date not null,
  data_fim     date,
  created_by   text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

create index if not exists escala_historico_data_inicio_idx on public.escala_historico (data_inicio desc);
create index if not exists escala_historico_pessoa_nome_idx on public.escala_historico (pessoa_nome);

-- ---------------------------------------------------------------------
-- Triggers updated_date + RLS iguais para as 3 tabelas de dados
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['pessoa', 'tipo_carne', 'escala_historico'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_date', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_date()',
      t || '_set_updated_date', t);

    execute format('alter table public.%I enable row level security', t);

    -- leitura: qualquer usuário autenticado (Base44: read {})
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_select', t);

    -- escrita: apenas admin (Base44: user_condition role = admin)
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())',
                   t || '_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())',
      t || '_update', t);

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())',
                   t || '_delete', t);
  end loop;
end;
$$;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.pessoa, public.tipo_carne, public.escala_historico to authenticated;
grant select, update on public.profiles to authenticated;

-- =====================================================================
-- Adicionado em 22/10/2026: recurso "Gerar escala com IA"
-- (o mesmo conteúdo está em supabase/migration_2026_10_22_ia.sql)

-- Pessoa: sexo (M/F) e posto fixo (ex.: Reprocesso)
alter table public.pessoa add column if not exists sexo text;
alter table public.pessoa add column if not exists fixo_em text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pessoa_sexo_check') then
    alter table public.pessoa add constraint pessoa_sexo_check check (sexo is null or sexo in ('M', 'F'));
  end if;
end $$;

-- TipoCarne: quem embala a peça
alter table public.tipo_carne add column if not exists quem_embala text not null default 'ambos';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tipo_carne_quem_embala_check') then
    alter table public.tipo_carne add constraint tipo_carne_quem_embala_check
      check (quem_embala in ('homens', 'mulheres', 'ambos'));
  end if;
end $$;

-- Incompatibilidades ("intriga"): nunca na mesma carne + turno
create table if not exists public.incompatibilidade (
  id           uuid primary key default gen_random_uuid(),
  pessoa_a     text not null,
  pessoa_b     text not null,
  motivo       text,
  created_by   text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

-- Regras extras em texto livre para a IA (uma linha só)
create table if not exists public.regras_escala (
  id           uuid primary key default gen_random_uuid(),
  texto        text not null default '',
  created_by   text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['incompatibilidade', 'regras_escala'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_date', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_date()',
      t || '_set_updated_date', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_delete', t);
  end loop;
end;
$$;

grant select, insert, update, delete on public.incompatibilidade, public.regras_escala to authenticated;
