-- O Postgres nao remove valor de enum. Reverter = apagar/trocar a pessoa agente_muse em pessoas e desligar o login em Authentication.
-- O valor 'agente_muse' fica sem uso e sem nenhuma permissao. Para barrar na hora, basta reverter a edge function prospeccao-sugestao.
select 1;
