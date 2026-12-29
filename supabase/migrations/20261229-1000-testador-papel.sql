-- Login de teste que GRAVA só TESTE (papel 'testador', Muse). Passo 1 de 2: só cria o valor do papel.
-- (Valor novo de enum não pode ser usado na mesma transação; por isso o passo 2 só o compara como texto.)
alter type public.papel_pessoa add value if not exists 'testador';
