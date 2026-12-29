-- Robô de e-mail de prospecção (pedro@): textos aprovados, trava contra abordagem em dobro e caixa única. 29/12/2026.
-- STATUS: NAO APLICADA. Só aplicar depois do OK do Pedro nos textos (docs: prospeccao/robo-email-prontidao-2026-12-29.md). Não liga nada:
--   PROSPECCAO_ENVIO_LIBERADO, PROSPECCAO_LEITURA_LIBERADA e PROSPECCAO_RESPOSTA_AUTOMATICA_LIBERADA continuam como estão (nao) e nenhum agendamento é criado.
-- Rollback: supabase/rollback/rollback-20261229-1000-robo-email-textos-e-travas.sql (os textos antigos e os 3 rascunhos antigos não voltam; ver o arquivo).
set local lock_timeout = '8s';

-- 1) Só a caixa pedro@ envia prospecção fria (decisão de 15/11). As outras continuam lendo/respondendo. A função prospeccao-enviar lê esta chave.
insert into public.parametros_sistema (chave, valor, descricao) values
  ('PROSPECCAO_ROBO_CAIXA', '"pedro@rbrcargo.com.br"'::jsonb, 'Prospecção: endereço da única caixa que o robô usa para envio frio (as outras só leem e respondem).')
on conflict (chave) do nothing;

-- 2) Textos. {nome} é preenchido na criação; {apresentacao}, {assinante} e {whatsapp} no envio, conforme a assinatura da caixa (pedro@ = nome Pedro; o WhatsApp do robô é sempre o oficial da RBR, (11) 95397-7966). O rodapé "responda sair" é acrescentado sozinho.
update public.prospeccao_modelos set ativo = true, assunto = 'frete saindo de São Paulo', corpo =
'{nome}, {apresentacao}. Fazemos frete saindo de São Paulo para qualquer região, com motoristas parceiros credenciados e homologados e pesquisa de risco e seguro em todas as viagens.

Vocês despacham carga rodoviária? Se não for com você, me indica quem cuida da logística?

{assinante} | WhatsApp {whatsapp}' where tipo = 'toque1';
update public.prospeccao_modelos set ativo = true, corpo =
'{nome}, vocês cotam frete com mais de uma transportadora? Se sim, posso entrar na lista de cotação de vocês. É só me passar o contato de quem cota.

{assinante}' where tipo = 'toque2';
update public.prospeccao_modelos set ativo = true, corpo =
'{nome}, se aparecer carga urgente, é só avisar: depois de aprovada a proposta a coleta é ágil e o motorista já vem homologado. Responde aqui ou chama no {whatsapp}.

{assinante}' where tipo = 'toque3';
update public.prospeccao_modelos set ativo = true, corpo =
'{nome}, vou parar por aqui. Fica nosso contato: {whatsapp}. Quando aparecer carga e quiserem comparar valor, é só chamar.

{assinante}' where tipo = 'toque4';
update public.prospeccao_modelos set ativo = true, assunto = 'Re: cotação', corpo =
'{nome}, obrigado pelo retorno. Para montar a cotação me passa origem, destino, tipo de carga, peso e o veículo que costumam usar. Assim que eu tiver, te respondo por aqui.

Pedro' where tipo = 'resp_cotacao';
update public.prospeccao_modelos set ativo = true, assunto = 'Re: sua solicitação', corpo =
'{nome}, obrigado por avisar. Esse tipo de carga a RBR não transporta hoje e prefiro não prometer o que não fazemos. Se aparecer carga de alimentos, bebidas, plásticos, metalúrgicos ou máquinas, é só chamar.

Pedro' where tipo = 'resp_recusa_carga';
-- demais respostas prontas (sair, agora não, indicação, recebimento, região, seguro, veículos): ativadas como estão. resp_preco FICA desligada (preço o robô nunca responde).
update public.prospeccao_modelos set ativo = true where tipo in ('resp_sair','resp_agora_nao','resp_indicacao','resp_recebimento','resp_regiao','resp_seguro','resp_veiculos');

-- 3) Os 3 rascunhos antigos (texto velho, outro WhatsApp), nunca enviados: saem, e as empresas voltam para "qualificado" para o robô refazer com o texto novo.
delete from public.prospeccao_mensagens where status = 'rascunho' and toque = 1 and message_id is null and enviado_em is null;
update public.prospeccao_empresas e set status = 'qualificado'
 where e.status = 'em_aprovacao' and not exists (select 1 from public.prospeccao_mensagens m where m.empresa_id = e.id);

-- 4) Abordagem em dobro. Marca PRÓPRIA do robô dentro da lista "não contatar" (motivo 'robo_email'), só enquanto o robô está no meio da sequência
--    (em_aprovacao / em_contato): a fila do vendedor não pega a empresa. Em qualquer outro estado a marca SOME e a empresa volta à fila:
--      respondeu / quente (quem respondeu com interesse aparece para o vendedor e vira cotação), repouso (sequência acabou sem resposta), descartado, cliente.
--    Só descadastrado (sair ou reclamação) vira bloqueio de vez (motivo 'sair').
--    (O robô ignora a marca 'robo_email' ao conferir; ele mesmo confere fila do vendedor e toques manuais antes de cada envio.)
-- inicio:robo_marca
create or replace function public.prospeccao_robo_marcar_empresa() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cnpj !~ '^[0-9]{14}$' then return new; end if;
  if new.status in ('em_aprovacao','em_contato') then
    insert into public.prospeccao_nao_contatar (tipo, valor, motivo) values ('cnpj', new.cnpj, 'robo_email') on conflict (tipo, valor) do nothing;
  elsif new.status = 'descadastrado' then
    insert into public.prospeccao_nao_contatar (tipo, valor, motivo) values ('cnpj', new.cnpj, 'sair')
      on conflict (tipo, valor) do update set motivo = 'sair' where public.prospeccao_nao_contatar.motivo = 'robo_email';
  else
    delete from public.prospeccao_nao_contatar where tipo = 'cnpj' and valor = new.cnpj and motivo = 'robo_email';
  end if;
  return new;
end $$;
-- fim:robo_marca
revoke all on function public.prospeccao_robo_marcar_empresa() from public, anon, authenticated;
drop trigger if exists prospeccao_robo_marcar_empresa on public.prospeccao_empresas;
create trigger prospeccao_robo_marcar_empresa after insert or update of status on public.prospeccao_empresas
  for each row execute function public.prospeccao_robo_marcar_empresa();
insert into public.prospeccao_nao_contatar (tipo, valor, motivo)
  select 'cnpj', cnpj, 'robo_email' from public.prospeccao_empresas where status = 'em_contato' and cnpj ~ '^[0-9]{14}$'
on conflict (tipo, valor) do nothing;
insert into public.prospeccao_nao_contatar (tipo, valor, motivo)
  select 'cnpj', cnpj, 'sair' from public.prospeccao_empresas where status = 'descadastrado' and cnpj ~ '^[0-9]{14}$'
on conflict (tipo, valor) do nothing;
