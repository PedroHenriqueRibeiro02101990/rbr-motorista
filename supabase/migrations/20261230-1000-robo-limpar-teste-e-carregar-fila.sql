-- Robô de e-mail: depois da rodada em modo teste, LIMPA o que o teste deixou e CARREGA a fila da base (as empresas com prova de site). 30/12/2026.
-- STATUS: NAO APLICADA. Pré-requisito: Envio DESLIGADO. Ordem dentro do arquivo: limpar primeiro, carregar depois.
-- NÃO liga envio, leitura nem resposta automática, NÃO cria agendamento e NÃO cria mensagem: as empresas entram como "qualificado" e o robô só
-- prepara rascunho (que precisa da aprovação do Pedro) quando a chave de envio estiver ligada. Rascunho aprovado em modo teste nunca sai de verdade (trava no código).
-- Rollback: supabase/rollback/rollback-20261230-1000-robo-limpar-teste-e-carregar-fila.sql (as mensagens apagadas não voltam; elas são refeitas pelo robô).
set local lock_timeout = '8s';

-- Travas: (a) o ENVIO tem que estar DESLIGADO (senão o robô, rodando a cada 5 min, recriaria rascunhos logo depois da limpeza);
-- (b) nada pode ter saído de verdade: se existir mensagem enviada (status enviado, message_id ou enviado_em), a limpeza aborta sem apagar nada.
do $$
begin
  if exists (select 1 from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_LIBERADO' and valor::text = '"sim"') then
    raise exception 'Desligue o Envio (PROSPECCAO_ENVIO_LIBERADO) antes desta limpeza: com ele ligado o robô recria rascunhos a cada 5 minutos.';
  end if;
  if exists (select 1 from public.prospeccao_mensagens where status = 'enviado' or message_id is not null or enviado_em is not null) then
    raise exception 'Existe mensagem enviada de verdade. Esta limpeza é só do teste e não roda assim.';
  end if;
end $$;

-- 1) LIMPAR o que o teste de 29/12 deixou. O robô refaz os rascunhos depois, com a saudação do dia, e pede nova aprovação.
-- inicio:limpar_teste
-- 1a) rascunhos e aprovados que nunca saíram (inclui os testados: eles só foram para pedro@/comercial@)
delete from public.prospeccao_mensagens where status in ('rascunho', 'aprovado') and message_id is null and enviado_em is null;
-- 1b) empresas que ficaram "em aprovação" sem mensagem voltam para "qualificado"
update public.prospeccao_empresas e set status = 'qualificado'
 where e.status = 'em_aprovacao' and not exists (select 1 from public.prospeccao_mensagens m where m.empresa_id = e.id);
-- 1c) a marca robo_email some da fila do vendedor para as empresas que voltaram
delete from public.prospeccao_nao_contatar n
 where n.tipo = 'cnpj' and n.motivo = 'robo_email'
   and not exists (select 1 from public.prospeccao_empresas e where e.cnpj = n.valor and e.status in ('em_aprovacao', 'em_contato'));
-- 1d) o teste do "Sair" (e-mail de uma pessoa sem empresa, recebido em 29/12): bloqueio do endereço, e-mail, conversa e cópia na caixa
delete from public.prospeccao_bloqueio b
 where b.tipo = 'email' and b.motivo = 'sair' and b.criado_em < timestamptz '2026-12-30 00:00:00+00'
   and b.valor in (select lower(m.contato) from public.prospeccao_caixa_mensagens m
                    where m.classe = 'sair' and m.empresa_id is null and m.recebido_em < timestamptz '2026-12-30 00:00:00+00');
delete from public.prospeccao_emails em
 where em.conversa_id in (select c.id from public.prospeccao_conversas c
                           where c.empresa_id is null and c.cnpj is null and c.classificacao_ia = 'sair' and c.criado_em < timestamptz '2026-12-30 00:00:00+00');
delete from public.prospeccao_conversas c
 where c.empresa_id is null and c.cnpj is null and c.classificacao_ia = 'sair' and c.criado_em < timestamptz '2026-12-30 00:00:00+00';
delete from public.prospeccao_caixa_mensagens m
 where m.classe = 'sair' and m.empresa_id is null and m.recebido_em < timestamptz '2026-12-30 00:00:00+00';
-- 1e) contadores do dia do teste (nada foi enviado de verdade; só sobrou o descadastro do teste)
delete from public.prospeccao_envio_diario where data = date '2026-12-29' and enviados = 0 and respostas = 0 and devolvidos = 0;
-- 1f) o intervalo entre envios que o teste deixou marcado
update public.prospeccao_caixas set proximo_envio_apos = null where proximo_envio_apos is not null;
update public.prospeccao_estado set proximo_envio_apos = null where proximo_envio_apos is not null;
-- Fica como está: imap_estado (o robô não relê o que já passou) e o log (o limite do modo teste só olha o log do mesmo dia).
-- fim:limpar_teste

-- 2) CARREGAR: as empresas da base com prova de que o site é delas (205 em 29/12), maior nota primeiro, sem duplicar. Repetir é seguro.
-- a função carrega no máximo 200 por chamada: 200 + 5 = 205, sempre pegando os próximos de maior nota que ainda não entraram
select public.prospeccao_robo_fila_base(200, false);
select public.prospeccao_robo_fila_base(5, false);
