-- Postgres não remove valor de enum. Desfazer = desligar o login e deixar o valor sem uso (inofensivo):
-- update public.pessoas set acesso_bloqueado = true where papel::text = 'testador';  -- e/ou apagar o usuário do Muse em auth.users
select 1;
