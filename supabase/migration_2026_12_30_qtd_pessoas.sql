-- Quantidade de pessoas por corte na sugestão do próximo bloco (1, 2 ou 3).
-- Enquanto esta coluna não é aplicada, o app guarda o mapa nome->quantidade
-- numa linha própria de me_regras_escala (marcador __qtd_pessoas__:).
alter table public.me_tipo_carne
  add column if not exists qtd_pessoas integer not null default 1
  check (qtd_pessoas in (1, 2, 3));

-- Rony e Gustavo fixos no Reprocesso (conferir o nome exato do corte).
-- update public.me_pessoa set fixo_em = 'REPROCESSO'
-- where lower(nome) in ('rony', 'gustavo');
