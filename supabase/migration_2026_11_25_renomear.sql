alter table me_regras_escala add column if not exists dias_trava integer not null default 20;

create or replace function me_renomear_pessoa(p_id uuid, p_novo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_antigo text; v_novo text := btrim(p_novo);
begin
  if not is_admin() then raise exception 'Somente admin pode renomear'; end if;
  if v_novo = '' then raise exception 'Nome vazio'; end if;
  select nome into v_antigo from me_pessoa where id = p_id;
  if v_antigo is null then raise exception 'Pessoa não encontrada'; end if;
  if v_antigo = v_novo then return; end if;
  if exists (select 1 from me_pessoa where lower(nome) = lower(v_novo) and id <> p_id) then
    raise exception 'Já existe uma pessoa com esse nome'; end if;
  update me_pessoa set nome = v_novo, updated_date = now() where id = p_id;
  update me_escala_historico set pessoa_nome = v_novo where pessoa_nome = v_antigo;
  update me_incompatibilidade set pessoa_a = v_novo where pessoa_a = v_antigo;
  update me_incompatibilidade set pessoa_b = v_novo where pessoa_b = v_antigo;
end $$;

create or replace function me_renomear_carne(p_id uuid, p_novo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_antigo text; v_novo text := btrim(p_novo);
begin
  if not is_admin() then raise exception 'Somente admin pode renomear'; end if;
  if v_novo = '' then raise exception 'Nome vazio'; end if;
  select nome into v_antigo from me_tipo_carne where id = p_id;
  if v_antigo is null then raise exception 'Peça não encontrada'; end if;
  if v_antigo = v_novo then return; end if;
  if exists (select 1 from me_tipo_carne where lower(nome) = lower(v_novo) and id <> p_id) then
    raise exception 'Já existe uma peça com esse nome'; end if;
  update me_tipo_carne set nome = v_novo, updated_date = now() where id = p_id;
  update me_pessoa set carnes_atribuidas = array_replace(carnes_atribuidas, v_antigo, v_novo)
    where v_antigo = any(carnes_atribuidas);
  update me_pessoa set carnes_atribuidas_quisa = array_replace(carnes_atribuidas_quisa, v_antigo, v_novo)
    where v_antigo = any(carnes_atribuidas_quisa);
  update me_pessoa set fixo_em = v_novo where fixo_em = v_antigo;
  update me_escala_historico set carne_nome = v_novo where carne_nome = v_antigo;
end $$;

revoke all on function me_renomear_pessoa(uuid, text) from public, anon;
revoke all on function me_renomear_carne(uuid, text) from public, anon;
grant execute on function me_renomear_pessoa(uuid, text) to authenticated;
grant execute on function me_renomear_carne(uuid, text) to authenticated;
