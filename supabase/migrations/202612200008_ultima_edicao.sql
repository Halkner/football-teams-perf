-- 08. Última edição de projeções pessoais. Não estima edições anteriores.
begin;
alter table public.projections add column if not exists updated_at timestamptz;

create or replace function projeta_private.fc_touch_projection()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'projections' then
    new.updated_at := statement_timestamp();
    return new;
  end if;
  if tg_op = 'UPDATE' and new is not distinct from old then return null; end if;
  if tg_op <> 'INSERT' then
    update public.projections set updated_at=statement_timestamp()
    where id=old.projection_id and updated_at is distinct from statement_timestamp();
  end if;
  if tg_op <> 'DELETE' then
    update public.projections set updated_at=statement_timestamp()
    where id=new.projection_id and updated_at is distinct from statement_timestamp();
  end if;
  return null;
end $$;

revoke all on function projeta_private.fc_touch_projection() from public,anon,authenticated;
create or replace trigger projeta_name_changed before update of name on public.projections
  for each row when (old.name is distinct from new.name)
  execute function projeta_private.fc_touch_projection();
create or replace trigger projeta_picks_changed after insert or update or delete on public.predictions
  for each row execute function projeta_private.fc_touch_projection();
notify pgrst,'reload schema';
commit;
select 'Registro da última edição instalado' as resultado;
