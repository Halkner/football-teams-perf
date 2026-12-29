-- Use o UID da SUA conta Google em Authentication > Users. Não use o ID do projeto.
-- Substitua somente o texto entre aspas abaixo e execute no SQL Editor como postgres.
do $$
declare admin_id uuid := 'COLE_SEU_UID_AQUI';
begin
  if not exists(select 1 from auth.users where id=admin_id and email_confirmed_at is not null)
    then raise exception 'Confira o UID e confirme o login no projeto.'; end if;
  insert into projeta_private.staff(user_id,kind,byline) values(admin_id,'admin','Projeta FC')
  on conflict(user_id) do update set kind='admin';
end $$;
select u.email, s.kind from projeta_private.staff s join auth.users u on u.id=s.user_id where s.kind='admin';
