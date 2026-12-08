-- MercuEscala: tabelas próprias (prefixo me_) no mesmo projeto Supabase. Usa public.is_admin() e public.set_updated_date() já existentes.
create table if not exists public.me_pessoa (
  id uuid primary key default gen_random_uuid(), nome text not null,
  carnes_atribuidas text[] not null default '{}', carnes_atribuidas_quisa text[] not null default '{}',
  observacao text, sexo text check (sexo is null or sexo in ('M','F')), fixo_em text,
  created_by text, created_date timestamptz not null default now(), updated_date timestamptz not null default now());
create table if not exists public.me_tipo_carne (
  id uuid primary key default gen_random_uuid(), nome text not null,
  descricao text not null default 'Outros' check (descricao in ('Traseiro','Dianteiro','Outros')),
  cor text, quem_embala text not null default 'ambos' check (quem_embala in ('homens','mulheres','ambos')),
  created_by text, created_date timestamptz not null default now(), updated_date timestamptz not null default now());
create table if not exists public.me_escala_historico (
  id uuid primary key default gen_random_uuid(), pessoa_nome text not null, carne_nome text not null,
  turno text not null check (turno in ('seg_qua','qui_sab')), data_inicio date not null, data_fim date,
  created_by text, created_date timestamptz not null default now(), updated_date timestamptz not null default now());
create index if not exists me_escala_historico_data_idx on public.me_escala_historico (data_inicio desc);
create table if not exists public.me_incompatibilidade (
  id uuid primary key default gen_random_uuid(), pessoa_a text not null, pessoa_b text not null, motivo text,
  created_by text, created_date timestamptz not null default now(), updated_date timestamptz not null default now());
create table if not exists public.me_regras_escala (
  id uuid primary key default gen_random_uuid(), texto text not null default '',
  created_by text, created_date timestamptz not null default now(), updated_date timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['me_pessoa','me_tipo_carne','me_escala_historico','me_incompatibilidade','me_regras_escala'] loop
    execute format('drop trigger if exists %I on public.%I', t||'_upd', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_date()', t||'_upd', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_sel', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_sel', t);
    execute format('drop policy if exists %I on public.%I', t||'_ins', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t||'_ins', t);
    execute format('drop policy if exists %I on public.%I', t||'_upd', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_upd', t);
    execute format('drop policy if exists %I on public.%I', t||'_del', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t||'_del', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop; end $$;
