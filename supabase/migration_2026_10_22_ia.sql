-- =====================================================================
-- ScalaMeat — migração "Gerar escala com IA" (22/10/2026)
-- Aditiva e segura: pode ser rodada mais de uma vez. Não apaga dados.
-- =====================================================================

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
