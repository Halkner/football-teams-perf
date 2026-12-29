-- Execute este arquivo separadamente no SQL Editor.
begin;
set local lock_timeout='5s';

revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_event_trigger
    where evtfoid='public.rls_auto_enable()'::regprocedure
      and evtevent='ddl_command_end' and evtenabled in ('O','A')
  ) then
    raise exception 'O gatilho de RLS automática não está ativo. Alteração cancelada.';
  end if;

  if has_function_privilege('anon','public.rls_auto_enable()','EXECUTE')
    or has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE') then
    raise exception 'A função ainda é acessível por uma concessão herdada. Alteração cancelada.';
  end if;
end $$;

-- Testa o gatilho na prática e descarta a tabela antes de confirmar a revogação.
savepoint conferir_gatilho;
create table public.projeta_rls_auto_enable_probe (id integer);
do $$
begin
  if not (select relrowsecurity from pg_catalog.pg_class
    where oid='public.projeta_rls_auto_enable_probe'::regclass) then
    raise exception 'A tabela de teste ficou sem RLS. Alteração cancelada.';
  end if;
end $$;
rollback to savepoint conferir_gatilho;

notify pgrst,'reload schema';
commit;
select 'RLS automática preservada e acesso direto revogado' as resultado;
