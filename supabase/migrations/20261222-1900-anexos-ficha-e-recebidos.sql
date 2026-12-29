-- 22/12/2026. Anexos no e-mail da ficha e anexos recebidos que abrem em Conversas (pedido do Pedro nas anotações da prévia).
-- Depende da 20261222-1000 e da 20261222-1100. NÃO liga envio nem leitura: as chaves continuam como estão.
-- 1) prospeccao_trab_email_preparar aceita p_anexos. Sem p_anexos funciona como antes, então a função prospeccao-enviar-ficha que está no ar segue valendo.
-- 2) Quem pode ver a mensagem pode abrir o arquivo que chegou nela (pasta entrada/ do bucket prospeccao-anexos; só o robô de leitura grava lá).
begin;

-- A versão de 5 argumentos sai: com as duas no banco, a chamada sem anexos ficaria ambígua.
drop function if exists public.prospeccao_trab_email_preparar(text, text, text, text, text);
create or replace function public.prospeccao_trab_email_preparar(p_cnpj text, p_para text, p_assunto text, p_corpo text, p_message_id text, p_anexos jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id(); v_est jsonb;
  t public.prospeccao_trabalho%rowtype; c public.prospeccao_caixas%rowtype; v_conv uuid; v_email uuid; v_resp text; v_raiz text; v_anexos jsonb;
  v_para text := lower(btrim(coalesce(p_para, ''))); v_assunto text := btrim(regexp_replace(coalesce(p_assunto, ''), '[\r\n]+', ' ', 'g')); v_corpo text := btrim(coalesce(p_corpo, ''));
begin
  if v_papel is null then raise exception 'Sem permissão.'; end if;
  v_est := public.prospeccao_trab_envio_estado();
  if not (v_est->>'ligado')::boolean then raise exception 'O envio pelo sistema ainda está desligado.'; end if;
  if v_para !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'Confira o e-mail do destinatário.'; end if;
  if char_length(v_assunto) not between 3 and 200 then raise exception 'Escreva o assunto.'; end if;
  if char_length(v_corpo) not between 10 and 8000 then raise exception 'Escreva o texto do e-mail.'; end if;
  if coalesce(p_message_id, '') !~ '^<[^<>\s]+@[^<>\s]+>$' then raise exception 'Envio inválido.'; end if;
  v_anexos := public.comercial_anexos_conferir(p_anexos);   -- só arquivo que a própria pessoa subiu, até 10 e 15 MB no total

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
  insert into public.prospeccao_emails (conversa_id, caixa_id, direcao, message_id, in_reply_to, referencias, de, para, assunto, corpo_texto, recebido_em, lido, status_envio, aprovado_por, aprovado_em, anexos)
    values (v_conv, c.id, 'saida', p_message_id, v_resp, case when v_resp is not null then concat_ws(' ', nullif(v_raiz, v_resp), v_resp) end, c.endereco, v_para, v_assunto, v_corpo, now(), true, 'aprovado', v_eu, now(), v_anexos)
    returning id into v_email;
  return jsonb_build_object('email_id', v_email, 'conversa_id', v_conv, 'caixa_id', c.id, 'para', v_para, 'assunto', v_assunto, 'corpo', v_corpo, 'em_resposta', v_resp, 'anexos', v_anexos,
    'referencias', case when v_resp is not null then concat_ws(' ', nullif(v_raiz, v_resp), v_resp) end);
end $$;
revoke all on function public.prospeccao_trab_email_preparar(text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.prospeccao_trab_email_preparar(text, text, text, text, text, jsonb) to authenticated;

create or replace function public.comercial_anexo_recebido_ve(p_caminho text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.prospeccao_trab_papel() is not null and exists (
    select 1 from public.prospeccao_caixa_mensagens m
     where m.direcao = 'entrada' and m.anexos @> jsonb_build_array(jsonb_build_object('caminho', p_caminho))
       and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por));
$$;
revoke all on function public.comercial_anexo_recebido_ve(text) from public, anon, authenticated;
grant execute on function public.comercial_anexo_recebido_ve(text) to authenticated;

drop policy if exists comercial_anexos_recebidos_sel on storage.objects;
create policy comercial_anexos_recebidos_sel on storage.objects for select to authenticated
  using (bucket_id = 'prospeccao-anexos' and (storage.foldername(name))[1] = 'entrada' and public.comercial_anexo_recebido_ve(name));

commit;
