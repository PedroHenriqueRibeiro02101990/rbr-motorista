-- Comercial: enviar e-mail pela ficha da Prospeccao + arrastar o cartao para "Negociacao" - 22/12/2026.
-- NAO APLICADA: mostrar ao Pedro antes. Depende da 20261222-0900 (prospeccao_trab_conversa). So acrescenta; nao apaga nem altera dado existente.
-- O envio nasce DESLIGADO (PROSPECCAO_ENVIO_FICHA_LIBERADO = "nao") e respeita PROSPECCAO_MODO_TESTE. Nao liga nem usa o robo de envio frio:
-- cada e-mail sai um por um, por clique de uma pessoa, pela edge function prospeccao-enviar-ficha.
insert into public.parametros_sistema (chave, valor, descricao)
  values ('PROSPECCAO_ENVIO_FICHA_LIBERADO', '"nao"'::jsonb, 'Botao "Enviar e-mail" na ficha da Prospeccao (um por um, por clique). Nao liga o robo de envio.')
  on conflict (chave) do nothing;

-- liga a conversa da caixa a empresa da lista (que pode nao existir em prospeccao_empresas), para a resposta aparecer na ficha
alter table public.prospeccao_conversas add column if not exists cnpj text;
create index if not exists prospeccao_conversas_cnpj_idx on public.prospeccao_conversas (cnpj) where cnpj is not null;

-- cartao arrastado para "Negociacao" no Quadro antes dos 2 dias
alter table public.cotacoes add column if not exists em_negociacao_em timestamptz;

-- Caixa de quem envia: a do proprio e-mail, se for uma caixa ativa; senao a caixa principal (agente_1).
create or replace function public.prospeccao_trab_caixa_envio() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.prospeccao_caixas c
   where c.ativa and c.parada_motivo is null and c.papel <> 'reserva'
   order by (lower(c.endereco) = (select lower(p.email) from public.pessoas p where p.id = public.current_pessoa_id())) desc nulls last, c.papel
   limit 1;
$$;

-- O que a ficha mostra no botao: ligado, em teste, de qual caixa sai. Nunca devolve a senha, so se existe.
create or replace function public.prospeccao_trab_envio_estado() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.prospeccao_caixas%rowtype;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  select * into c from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio();
  return jsonb_build_object(
    'ligado', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_FICHA_LIBERADO'), 'nao') = 'sim',
    'teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE'), 'sim') = 'sim',
    'de', c.endereco,
    'tem_senha', c.id is not null and public.prospeccao_segredo(c.segredo_senha) is not null);
end $$;

-- Confere tudo e reserva o envio (grava o e-mail com o message_id antes do SMTP: clique repetido ou queda no meio nunca manda duas vezes).
create or replace function public.prospeccao_trab_email_preparar(p_cnpj text, p_para text, p_assunto text, p_corpo text, p_message_id text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_est jsonb;
  t public.prospeccao_trabalho%rowtype; c public.prospeccao_caixas%rowtype; v_conv uuid; v_email uuid; v_resp text; v_raiz text;
  v_para text := lower(btrim(coalesce(p_para, ''))); v_assunto text := btrim(regexp_replace(coalesce(p_assunto, ''), '[\r\n]+', ' ', 'g')); v_corpo text := btrim(coalesce(p_corpo, ''));
begin
  if v_papel is null then raise exception 'Sem permissão.'; end if;
  v_est := public.prospeccao_trab_envio_estado();
  if not (v_est->>'ligado')::boolean then raise exception 'O envio pelo sistema ainda está desligado.'; end if;
  if v_para !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'Confira o e-mail do destinatário.'; end if;
  if char_length(v_assunto) not between 3 and 200 then raise exception 'Escreva o assunto.'; end if;
  if char_length(v_corpo) not between 10 and 8000 then raise exception 'Escreva o texto do e-mail.'; end if;
  if coalesce(p_message_id, '') !~ '^<[^<>\s]+@[^<>\s]+>$' then raise exception 'Envio inválido.'; end if;

  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj for update;   -- trava a empresa: dois cliques entram em fila
  if not found or t.status not in ('reservada','atendeu','ligar_depois') then raise exception 'Pegue a empresa antes de enviar.'; end if;
  if t.responsavel_id is distinct from v_eu and v_papel <> 'gestor' then raise exception 'Esta empresa está com outra pessoa.'; end if;

  if exists (select 1 from public.prospeccao_nao_contatar n where (n.tipo = 'email' and n.valor = v_para) or (n.tipo = 'cnpj' and n.valor = p_cnpj))
     or exists (select 1 from public.prospeccao_bloqueio b where lower(b.valor) in (v_para, split_part(v_para, '@', 2))) then
    raise exception 'Este contato pediu para não receber e-mail.';
  end if;

  select * into c from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio() for update;
  if not found then raise exception 'Nenhuma caixa de e-mail pronta para enviar.'; end if;
  if (select count(*) from public.prospeccao_emails e where e.caixa_id = c.id and e.direcao = 'saida' and e.status_envio in ('enviado','aprovado')
        and e.criado_em >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') >= c.limite_diario then
    raise exception 'A caixa % já mandou o limite de hoje (%).', c.endereco, c.limite_diario;
  end if;
  if exists (select 1 from public.prospeccao_emails e join public.prospeccao_conversas k on k.id = e.conversa_id
              where k.cnpj = p_cnpj and e.direcao = 'saida' and e.status_envio in ('enviado','aprovado','incerto') and e.para = v_para and e.corpo_texto = v_corpo and e.criado_em > now() - interval '10 minutes') then
    raise exception 'Este mesmo e-mail acabou de ser enviado.';
  end if;

  -- mesma conversa se ja houver uma aberta com a empresa nesta caixa
  select k.id, k.thread_raiz into v_conv, v_raiz from public.prospeccao_conversas k where k.cnpj = p_cnpj and k.caixa_id = c.id and k.encerrada_em is null order by k.ultima_mensagem_em desc limit 1;
  if v_conv is null then
    insert into public.prospeccao_conversas (empresa_id, caixa_id, assunto, thread_raiz, status, ultima_mensagem_em, nao_lidas, cnpj)
      values ((select id from public.prospeccao_empresas where cnpj = p_cnpj limit 1), c.id, v_assunto, p_message_id, 'aguardando_cliente', now(), 0, p_cnpj) returning id into v_conv;
  else
    select e.message_id into v_resp from public.prospeccao_emails e where e.conversa_id = v_conv and e.message_id is not null and (e.direcao = 'entrada' or e.status_envio = 'enviado') order by e.recebido_em desc limit 1;
  end if;
  insert into public.prospeccao_emails (conversa_id, caixa_id, direcao, message_id, in_reply_to, referencias, de, para, assunto, corpo_texto, recebido_em, lido, status_envio, aprovado_por, aprovado_em)
    values (v_conv, c.id, 'saida', p_message_id, v_resp, case when v_resp is not null then concat_ws(' ', nullif(v_raiz, v_resp), v_resp) end, c.endereco, v_para, v_assunto, v_corpo, now(), true, 'aprovado', v_eu, now())
    returning id into v_email;
  return jsonb_build_object('email_id', v_email, 'conversa_id', v_conv, 'caixa_id', c.id, 'para', v_para, 'assunto', v_assunto, 'corpo', v_corpo, 'em_resposta', v_resp,
    'referencias', case when v_resp is not null then concat_ws(' ', nullif(v_raiz, v_resp), v_resp) end);
end $$;

-- Conversa da ficha: a mesma da 20261222-0900 + as respostas que chegaram para os e-mails mandados por aqui.
create or replace function public.prospeccao_trab_conversa(p_cnpj text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; v_emp uuid; v_msgs jsonb; v_sug jsonb;
begin
  if v_papel is null then raise exception 'Sem permissão.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj;
  if not found or (t.responsavel_id is distinct from v_eu and v_papel <> 'gestor') then return jsonb_build_object('mensagens', '[]'::jsonb, 'sugestao', null); end if;
  select id into v_emp from public.prospeccao_empresas where cnpj = p_cnpj limit 1;
  select coalesce(jsonb_agg(x order by (x->>'quando') desc), '[]'::jsonb) into v_msgs from (
    select jsonb_build_object('quando', q.quando, 'direcao', q.direcao, 'canal', q.canal, 'de', q.de, 'texto', q.texto) as x from (
      select tq.criado_em as quando, 'nos' as direcao, tq.canal, null::text as de, left(coalesce(tq.anotacao, tq.resultado), 1000) as texto
        from public.prospeccao_toques tq where tq.cnpj = p_cnpj
      union all
      select m.recebido_em, case when m.direcao = 'saida' then 'nos' else 'eles' end, 'email', left(m.de, 120), left(coalesce(m.corpo_texto, ''), 1500)
        from public.prospeccao_caixa_mensagens m where v_emp is not null and m.empresa_id = v_emp and m.pasta in ('entrada','enviados','arquivados')
      union all
      -- sem empresa na caixa antiga, a resposta vem pela conversa aberta aqui (o que nos mandamos ja aparece como toque)
      select e.recebido_em, 'eles', 'email', left(e.de, 120), left(coalesce(e.corpo_texto, ''), 1500)
        from public.prospeccao_emails e join public.prospeccao_conversas k on k.id = e.conversa_id where v_emp is null and k.cnpj = p_cnpj and e.direcao = 'entrada'
      order by 1 desc limit 30) q) s;
  -- so a ultima conta: se ela foi dispensada, nao volta uma sugestao antiga no lugar
  select case when p.status = 'dispensada' then null
              else jsonb_build_object('id', p.id, 'status', p.status, 'texto', p.texto, 'motivo', p.motivo, 'criado_em', p.criado_em) end into v_sug
    from public.prospeccao_ia_pedidos p where p.cnpj = p_cnpj order by p.criado_em desc limit 1;
  return jsonb_build_object('mensagens', v_msgs, 'sugestao', v_sug);
end $$;

revoke all on function public.prospeccao_trab_caixa_envio(), public.prospeccao_trab_envio_estado(), public.prospeccao_trab_email_preparar(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.prospeccao_trab_envio_estado(), public.prospeccao_trab_email_preparar(text, text, text, text, text) to authenticated;
