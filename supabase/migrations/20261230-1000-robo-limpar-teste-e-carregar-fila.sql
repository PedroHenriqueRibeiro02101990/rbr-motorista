-- Robô de e-mail: depois da rodada em modo teste, LIMPA o que o teste deixou e CARREGA a fila da base (as empresas com prova de site). 30/12/2026.
-- STATUS: NAO APLICADA. Só depois do teste e do ok do Pedro. Ordem dentro do arquivo: limpar primeiro, carregar depois.
-- NÃO liga envio, leitura nem resposta automática, NÃO cria agendamento e NÃO cria mensagem: as empresas entram como "qualificado" e o robô só
-- prepara rascunho (que precisa da aprovação do Pedro) quando a chave de envio estiver ligada. Rascunho aprovado em modo teste nunca sai de verdade (trava no código).
-- Rollback: supabase/rollback/rollback-20261230-1000-robo-limpar-teste-e-carregar-fila.sql (as mensagens apagadas não voltam; elas são refeitas pelo robô).
set local lock_timeout = '8s';

-- Trava: se o robô já está mandando de verdade (envio ligado e modo teste desligado), esta limpeza NÃO roda (apagaria rascunho aprovado de verdade).
do $$
begin
  if exists (select 1 from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_LIBERADO' and valor::text = '"sim"')
     and not exists (select 1 from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE' and valor::text = '"sim"') then
    raise exception 'O robô está enviando de verdade (envio ligado e modo teste desligado). Esta limpeza só roda em modo teste ou com o envio desligado.';
  end if;
end $$;

-- 1) LIMPAR: rascunhos e aprovados que nunca saíram de verdade (inclui os que foram só testados). O robô refaz com o texto e a saudação do dia e pede nova aprovação.
-- inicio:limpar_teste
delete from public.prospeccao_mensagens where status in ('rascunho', 'aprovado') and message_id is null and enviado_em is null;
-- empresas que ficaram "em aprovação" sem mensagem voltam para "qualificado" (o gatilho tira a marca robo_email da fila do vendedor)
update public.prospeccao_empresas e set status = 'qualificado'
 where e.status = 'em_aprovacao' and not exists (select 1 from public.prospeccao_mensagens m where m.empresa_id = e.id);
-- fim:limpar_teste

-- 2) CARREGAR: as empresas da base com prova de que o site é delas (205 em 29/12), maior nota primeiro, sem duplicar. Repetir é seguro.
-- a função carrega no máximo 200 por chamada: 200 + 5 = 205, sempre pegando os próximos de maior nota que ainda não entraram
select public.prospeccao_robo_fila_base(200, false);
select public.prospeccao_robo_fila_base(5, false);
