-- Robô de e-mail de prospecção (pedro@): textos aprovados, trava contra abordagem em dobro e caixa única. 29/12/2026.
-- STATUS: NAO APLICADA. Só aplicar depois do OK do Pedro nos textos (docs: prospeccao/robo-email-prontidao-2026-12-29.md). Não liga nada:
--   PROSPECCAO_ENVIO_LIBERADO, PROSPECCAO_LEITURA_LIBERADA e PROSPECCAO_RESPOSTA_AUTOMATICA_LIBERADA continuam como estão (nao) e nenhum agendamento é criado.
-- Rollback: supabase/rollback/rollback-20261229-1000-robo-email-textos-e-travas.sql (os textos antigos e os 3 rascunhos antigos não voltam; ver o arquivo).
set local lock_timeout = '8s';

-- 0) O gatilho do banco que valida os textos dos modelos tem a SUA lista de campos permitidos (a mesma de VARIAVEIS_MODELO no código). Sem {saudacao} e {assinatura} nela,
--    o ensaio de 29/12 recusou o texto novo ("Variavel desconhecida: {saudacao}"). Só acrescenta os dois campos; o resto da função é igual ao que está no ar.
create or replace function public.trg_fn_prospeccao_modelo_valida() returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $f$
declare v text; m text[];
begin
  foreach v in array array[new.assunto, new.corpo] loop
    if v ~* '</?[a-z][^>]*>' then raise exception 'O texto nao pode conter HTML.'; end if;
    for m in select regexp_matches(v, '\{([^{}]*)\}', 'g') loop
      if m[1] not in ('segmento_legivel','segmento_frase','cidade','nome','empresa','veiculo','whatsapp','assinante','apresentacao','saudacao','assinatura') then
        raise exception 'Variavel desconhecida: {%}.', m[1];
      end if;
    end loop;
  end loop;
  new.atualizado_em := now();
  new.atualizado_por := coalesce(public.current_pessoa_id(), new.atualizado_por);
  return new;
end $f$;

-- 1) Só a caixa pedro@ envia prospecção fria (decisão de 15/11). As outras continuam lendo/respondendo. A função prospeccao-enviar lê esta chave.
insert into public.parametros_sistema (chave, valor, descricao) values
  ('PROSPECCAO_ROBO_CAIXA', '"pedro@rbrcargo.com.br"'::jsonb, 'Prospecção: endereço da única caixa que o robô usa para envio frio (as outras só leem e respondem).')
on conflict (chave) do nothing;

-- 2) Textos. {saudacao} (bom dia até 11h59, boa tarde depois, hora de São Paulo no momento do envio), {apresentacao}, {assinatura} (Pedro / RBR Cargo / WhatsApp) e {whatsapp} são preenchidos no envio, conforme a assinatura da caixa (pedro@ = nome Pedro; o WhatsApp do robô é sempre o oficial da RBR, (11) 95397-7966). O rodapé "responda sair" é acrescentado sozinho.
update public.prospeccao_modelos set ativo = true, assunto = 'frete saindo de São Paulo', corpo =
'Olá, {saudacao}! Tudo bem?

{apresentacao}. Fazemos frete saindo de São Paulo para qualquer região, com motoristas parceiros credenciados e homologados e pesquisa de risco e seguro em todas as viagens.

Hoje vocês trabalham com transportadoras parceiras nas entregas? Se não for com você, pode me indicar quem cuida dessa parte?

{assinatura}' where tipo = 'toque1';
update public.prospeccao_modelos set ativo = true, corpo =
'Olá, {saudacao}!

Vocês cotam frete com mais de uma transportadora? Se sim, posso entrar na lista de cotação de vocês. É só me passar o contato de quem cota.

{assinatura}' where tipo = 'toque2';
update public.prospeccao_modelos set ativo = true, corpo =
'Olá, {saudacao}!

Se aparecer carga urgente, é só avisar: depois de aprovada a proposta a coleta é ágil e o motorista já vem homologado. Responde aqui ou chama no {whatsapp}.

{assinatura}' where tipo = 'toque3';
update public.prospeccao_modelos set ativo = true, corpo =
'Olá, {saudacao}!

Vou parar por aqui. Fica nosso contato: {whatsapp}. Quando aparecer carga e quiserem comparar valor, é só chamar.

{assinatura}' where tipo = 'toque4';
-- resp_cotacao e resp_recusa_carga: ficam como estão, DESLIGADAS e sem texto novo (o Pedro aprovou so os 4 toques em 29/12).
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
