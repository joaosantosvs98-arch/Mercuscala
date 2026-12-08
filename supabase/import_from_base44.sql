-- =====================================================================
-- Importação dos CSVs exportados do Base44 -> tabelas do ScalaMeat
--
-- Pré-requisito (ver README, seção "Importar dados do Base44"):
--   No Supabase Table Editor, crie 3 tabelas TEMPORÁRIAS a partir dos CSVs
--   ("New table" > "Import data from CSV"), com estes nomes:
--     base44_pessoa            <- CSV da entidade Pessoa
--     base44_tipo_carne        <- CSV da entidade TipoCarne
--     base44_escala_historico  <- CSV da entidade EscalaHistorico
--   Deixe todas as colunas como "text" se o Supabase perguntar o tipo
--   (jsonb também funciona). Os nomes das colunas devem ser os do cabeçalho
--   do CSV (nome, carnes_atribuidas, ..., created_date).
--
-- Depois rode este arquivo inteiro no SQL Editor. Ele é seguro de rodar uma vez;
-- se rodar de novo, duplica os registros (apague antes com o bloco no final).
--
-- Observações:
--   * Os ids do Base44 (24 caracteres hex) NÃO são uuid, então cada linha ganha
--     um id novo. O app liga histórico <-> pessoa/carne pelo NOME, não pelo id,
--     então nada se perde.
--   * Colunas de array (carnes_atribuidas, carnes_atribuidas_quisa) são aceitas
--     nos formatos ["A","B"] (JSON, padrão do Base44), {A,B} (Postgres) ou A, B.
--   * created_date do Base44 é preservado quando existir.
-- =====================================================================

create or replace function public._b44_to_text_array(v text)
returns text[]
language plpgsql
immutable
as $$
declare
  s text := btrim(coalesce(v, ''));
begin
  if s = '' or s = '[]' or s = '{}' or lower(s) = 'null' then
    return '{}';
  elsif left(s, 1) = '[' then
    return array(select jsonb_array_elements_text(s::jsonb));
  elsif left(s, 1) = '{' then
    return s::text[];
  else
    return array(select btrim(x) from unnest(string_to_array(s, ',')) as x where btrim(x) <> '');
  end if;
end;
$$;

create or replace function public._b44_ts(v text)
returns timestamptz
language plpgsql
immutable
as $$
begin
  if v is null or btrim(v) = '' then return now(); end if;
  return v::timestamptz;
exception when others then
  return now();
end;
$$;

create or replace function public._b44_date(v text)
returns date
language plpgsql
immutable
as $$
begin
  if v is null or btrim(v) = '' then return null; end if;
  return left(btrim(v), 10)::date;  -- aceita '2026-10-13' ou '2026-10-13T00:00:00...'
exception when others then
  return null;
end;
$$;

-- Pessoa
insert into public.pessoa (nome, carnes_atribuidas, carnes_atribuidas_quisa, observacao, created_by, created_date)
select
  btrim(b.nome::text),
  public._b44_to_text_array(b.carnes_atribuidas::text),
  public._b44_to_text_array(b.carnes_atribuidas_quisa::text),
  nullif(b.observacao::text, ''),
  nullif(b.created_by::text, ''),
  public._b44_ts(b.created_date::text)
from public.base44_pessoa b
where coalesce(btrim(b.nome::text), '') <> '';

-- TipoCarne
insert into public.tipo_carne (nome, descricao, cor, created_by, created_date)
select
  btrim(b.nome::text),
  nullif(b.descricao::text, ''),
  nullif(b.cor::text, ''),
  nullif(b.created_by::text, ''),
  public._b44_ts(b.created_date::text)
from public.base44_tipo_carne b
where coalesce(btrim(b.nome::text), '') <> '';

-- EscalaHistorico
insert into public.escala_historico (pessoa_nome, carne_nome, turno, data_inicio, data_fim, created_by, created_date)
select
  btrim(b.pessoa_nome::text),
  btrim(b.carne_nome::text),
  btrim(b.turno::text),
  public._b44_date(b.data_inicio::text),
  public._b44_date(b.data_fim::text),
  nullif(b.created_by::text, ''),
  public._b44_ts(b.created_date::text)
from public.base44_escala_historico b
where btrim(b.turno::text) in ('seg_qua', 'qui_sab')
  and public._b44_date(b.data_inicio::text) is not null
  and coalesce(btrim(b.pessoa_nome::text), '') <> ''
  and coalesce(btrim(b.carne_nome::text), '') <> '';

-- Conferência rápida (compare com o número de linhas dos CSVs)
select 'pessoa' as tabela, count(*) from public.pessoa
union all select 'tipo_carne', count(*) from public.tipo_carne
union all select 'escala_historico', count(*) from public.escala_historico;

-- Linhas do histórico que NÃO entraram (turno inválido, data_inicio vazia etc.)
select * from public.base44_escala_historico b
where not (btrim(b.turno::text) in ('seg_qua', 'qui_sab')
  and public._b44_date(b.data_inicio::text) is not null);

-- ---------------------------------------------------------------------
-- Depois de conferir, limpe as tabelas temporárias e as funções auxiliares:
--   drop table public.base44_pessoa, public.base44_tipo_carne, public.base44_escala_historico;
--   drop function public._b44_to_text_array(text), public._b44_ts(text), public._b44_date(text);
--
-- Para desfazer a importação e tentar de novo:
--   truncate public.pessoa, public.tipo_carne, public.escala_historico;
-- ---------------------------------------------------------------------
