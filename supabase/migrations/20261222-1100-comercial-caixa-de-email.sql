-- Comercial · E-mails: caixa completa (Entrada, Promoções, Saída, Enviados, Rascunhos, Arquivados, Spam, Excluídos) com IA que resume, classifica,
-- sugere a resposta e aprende com o que o vendedor manda - 22/12/2026.
-- NAO APLICADA: mostrar ao Pedro antes. Depende da 20261222-0900 e da 20261222-1000. Só acrescenta; não apaga dado existente.
-- Reaproveita prospeccao_caixa_mensagens (a mesma caixa do Radar) e a fila prospeccao_ia_pedidos (FreeLLM no PC). Não liga envio nem leitura.
-- Quem vê: gestor vê todas as caixas; vendedor vê a caixa do próprio e-mail e as mensagens das empresas que estão com ele.

-- 1) Colunas novas ------------------------------------------------------------------------------------------
alter table public.prospeccao_caixa_mensagens
  add column if not exists cnpj text,                 -- empresa da lista, quando dá para saber
  add column if not exists contato text,              -- e-mail da outra ponta (junta a conversa)
  add column if not exists responder_a uuid references public.prospeccao_caixa_mensagens(id) on delete set null, -- rascunho: qual mensagem responde
  add column if not exists criado_por uuid references public.pessoas(id) on delete set null,
  add column if not exists pasta_antes text,          -- para "Restaurar" voltar ao lugar certo
  add column if not exists respondida_em timestamptz,
  add column if not exists envio_erro text,
  add column if not exists classe text,
  add column if not exists resumo text,
  add column if not exists dados jsonb not null default '{}'::jsonb, -- origem, destino, carga, peso... que o cliente já informou
  add column if not exists sugestao text,
  add column if not exists sugestao_motivo text;
alter table public.prospeccao_caixa_mensagens drop constraint if exists prospeccao_caixa_mensagens_pasta_check;
alter table public.prospeccao_caixa_mensagens add constraint prospeccao_caixa_mensagens_pasta_check
  check (pasta in ('entrada','quentes','saida','rascunhos','enviados','arquivados','promocoes','spam','lixeira'));
alter table public.prospeccao_caixa_mensagens add constraint prospeccao_caixa_mensagens_classe_check
  check (classe is null or classe in ('cotacao','preco','duvida','indicacao','agora_nao','sair','reclamacao','devolucao','promocao','outro'));
create index if not exists prospeccao_caixa_msg_contato_idx on public.prospeccao_caixa_mensagens (caixa, contato, recebido_em desc);
create index if not exists prospeccao_caixa_msg_cnpj_idx on public.prospeccao_caixa_mensagens (cnpj) where cnpj is not null;

alter table public.prospeccao_ia_pedidos alter column cnpj drop not null;
alter table public.prospeccao_ia_pedidos add column if not exists mensagem_id uuid references public.prospeccao_caixa_mensagens(id) on delete cascade;
alter table public.prospeccao_ia_pedidos drop constraint if exists prospeccao_ia_pedidos_tipo_check;
alter table public.prospeccao_ia_pedidos add constraint prospeccao_ia_pedidos_tipo_check check (tipo in ('resposta','primeiro_contato','caixa'));
alter table public.prospeccao_ia_pedidos add constraint prospeccao_ia_pedidos_alvo_check check ((tipo = 'caixa') = (mensagem_id is not null) and (tipo = 'caixa' or cnpj is not null));
create index if not exists prospeccao_ia_pedidos_msg_idx on public.prospeccao_ia_pedidos (mensagem_id, criado_em desc) where mensagem_id is not null;

-- O que a IA aprende: o texto que ela sugeriu x o que o vendedor mandou, e as classificações corrigidas. Vira exemplo nos próximos pedidos.
create table if not exists public.comercial_ia_aprendizado (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null check (tipo in ('resposta','classe')),
  mensagem_id uuid references public.prospeccao_caixa_mensagens(id) on delete cascade,
  classe      text not null,                           -- a classe certa
  classe_ia   text,                                    -- a que a IA tinha dito (tipo = 'classe')
  pergunta    text not null,                           -- o que o cliente escreveu
  sugerido    text,
  enviado     text,
  mudou       boolean not null default false,
  ativo       boolean not null default true,           -- "Esquecer" desliga; o registro fica
  pessoa_id   uuid references public.pessoas(id) on delete set null,
  criado_em   timestamptz not null default now()
);
create unique index if not exists comercial_ia_aprendizado_uq on public.comercial_ia_aprendizado (tipo, mensagem_id);
create index if not exists comercial_ia_aprendizado_idx on public.comercial_ia_aprendizado (tipo, criado_em desc) where ativo;
alter table public.comercial_ia_aprendizado enable row level security;
revoke all on public.comercial_ia_aprendizado from anon, authenticated;

-- 2) Entrada e saída automáticas ----------------------------------------------------------------------------
create or replace function public.comercial_email_de(p text) returns text language sql immutable set search_path = pg_catalog as $$
  select lower(substring(coalesce(p, '') from '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+'))
$$;

-- Propaganda por regra (sem gastar IA): remetente de disparo, assunto de oferta ou rodapé de descadastro. Só decide sozinha quando ninguém nosso escreveu antes para essa pessoa.
create or replace function public.comercial_parece_promocao(p_de text, p_assunto text, p_corpo text) returns boolean language sql immutable set search_path = pg_catalog as $$
  select coalesce(p_de, '') ~* '(promo|newsletter|news|marketing|mkt|oferta|cupom)[a-z0-9._-]*@'
      or coalesce(p_assunto, '') ~* '(\d+ ?% (de )?(desconto|off)|black friday|cupom|frete gr[aá]tis|imperd[ií]vel|newsletter|[uú]ltimas horas)'
      or coalesce(p_corpo, '') ~* '(descadastr|unsubscribe|cancelar (a )?(sua )?inscri[cç][aã]o|n[aã]o (deseja|quer) (mais )?receber (estes|esses|nossos) e-?mails)'
$$;

-- Ao gravar: acha a outra ponta, a empresa e uma primeira classificação (a que o leitor já faz por regra).
create or replace function public.comercial_caixa_preencher() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.contato := public.comercial_email_de(case when new.direcao = 'saida' then new.para else new.de end);
  if new.cnpj is null and new.in_reply_to is not null then
    select k.cnpj into new.cnpj from public.prospeccao_emails e join public.prospeccao_conversas k on k.id = e.conversa_id where e.message_id = btrim(new.in_reply_to) and k.cnpj is not null limit 1;
  end if;
  if new.cnpj is null and new.empresa_id is not null then select e.cnpj into new.cnpj from public.prospeccao_empresas e where e.id = new.empresa_id; end if;
  if new.cnpj is null and new.contato is not null then
    -- só quando o e-mail aponta para UMA empresa (contador usa o mesmo e-mail em várias)
    select min(m.cnpj) into new.cnpj from public.prospeccao_caixa_mensagens m where m.contato = new.contato and m.cnpj is not null having count(distinct m.cnpj) = 1;
  end if;
  if new.direcao = 'entrada' and new.classe is null then
    new.classe := case when 'cotacao' = any(new.etiquetas) then 'cotacao' when 'preco_prazo' = any(new.etiquetas) then 'preco' when 'nao_sou_eu' = any(new.etiquetas) then 'indicacao'
      when 'agora_nao' = any(new.etiquetas) then 'agora_nao' when 'sair' = any(new.etiquetas) then 'sair' when 'reclamacao' = any(new.etiquetas) then 'reclamacao' when 'devolucao' = any(new.etiquetas) then 'devolucao'
      when new.etiquetas && array['regiao','veiculos','seguro'] then 'duvida' end;
  end if;
  -- propaganda nem entra na Entrada; cliente, empresa da lista ou resposta a e-mail nosso nunca é tratado como propaganda
  if new.direcao = 'entrada' and new.pasta = 'entrada' and new.cnpj is null and new.in_reply_to is null and coalesce(new.classe, 'outro') = 'outro'
     and public.comercial_parece_promocao(new.de, new.assunto, new.corpo_texto)
     and not exists (select 1 from public.clientes c where c.deleted_at is null and lower(btrim(c.email)) = new.contato)
     and not exists (select 1 from public.prospeccao_caixa_mensagens m where m.caixa = new.caixa and m.contato = new.contato and m.direcao = 'saida') then
    new.pasta := 'promocoes'; new.pasta_antes := 'entrada'; new.classe := 'promocao';
  end if;
  return new;
end $$;
drop trigger if exists comercial_caixa_preencher on public.prospeccao_caixa_mensagens;
create trigger comercial_caixa_preencher before insert on public.prospeccao_caixa_mensagens for each row execute function public.comercial_caixa_preencher();

-- Mensagem nova na Entrada vai sozinha para a fila da IA. Aviso de devolução e pedido para sair não precisam de texto.
create or replace function public.comercial_caixa_enfileirar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.direcao = 'entrada' and new.pasta = 'entrada' and coalesce(new.classe, '') not in ('devolucao','sair') and char_length(btrim(coalesce(new.corpo_texto, ''))) >= 3
     and coalesce(new.contato, '') !~ '^(mailer-daemon|postmaster|no-?reply|nao-?responda)' then
    insert into public.prospeccao_ia_pedidos (cnpj, tipo, mensagem_id) values (new.cnpj, 'caixa', new.id);
  end if;
  return null;
end $$;
-- A IA leu e disse que é propaganda: sai da Entrada sozinha.
create or replace function public.comercial_caixa_tirar_promocao() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.classe = 'promocao' and new.pasta = 'entrada' and new.direcao = 'entrada' then new.pasta := 'promocoes'; new.pasta_antes := 'entrada';
  elsif old.classe = 'promocao' and new.classe is distinct from 'promocao' and new.pasta = 'promocoes' then new.pasta := 'entrada'; new.pasta_antes := null; end if; -- a pessoa corrigiu: volta
  return new;
end $$;
drop trigger if exists comercial_caixa_tirar_promocao on public.prospeccao_caixa_mensagens;
create trigger comercial_caixa_tirar_promocao before update of classe on public.prospeccao_caixa_mensagens for each row when (old.classe is distinct from new.classe) execute function public.comercial_caixa_tirar_promocao();

drop trigger if exists comercial_caixa_enfileirar on public.prospeccao_caixa_mensagens;
create trigger comercial_caixa_enfileirar after insert on public.prospeccao_caixa_mensagens for each row execute function public.comercial_caixa_enfileirar();

-- Todo e-mail que sai pelo sistema (ficha, caixa ou robô) aparece em Saída e, quando o servidor aceita, passa para Enviados.
-- Ao ser enviado, marca a mensagem do cliente como respondida e guarda o par "sugerido x enviado" para a IA aprender.
create or replace function public.comercial_caixa_espelhar_saida() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pasta text; v_orig public.prospeccao_caixa_mensagens%rowtype; v_cnpj text; v_emp uuid;
begin
  if new.direcao <> 'saida' or new.message_id is null or new.status_envio not in ('aprovado','enviado','falhou','incerto') then return null; end if;
  v_pasta := case when new.status_envio = 'enviado' then 'enviados' else 'saida' end;
  select k.cnpj, k.empresa_id into v_cnpj, v_emp from public.prospeccao_conversas k where k.id = new.conversa_id;
  insert into public.prospeccao_caixa_mensagens (caixa, pasta, message_id, in_reply_to, "references", de, para, cc, assunto, corpo_texto, recebido_em, lida, empresa_id, cnpj, direcao, criado_por, envio_erro, anexos)
    values (lower(new.de), v_pasta, new.message_id, new.in_reply_to, new.referencias, new.de, new.para, new.cc, new.assunto, new.corpo_texto, new.recebido_em, true, v_emp, v_cnpj, 'saida', new.aprovado_por, new.erro, coalesce(new.anexos, '[]'::jsonb))
    on conflict (caixa, message_id) where message_id is not null
    do update set pasta = case when prospeccao_caixa_mensagens.pasta = 'saida' then excluded.pasta else prospeccao_caixa_mensagens.pasta end, envio_erro = excluded.envio_erro, recebido_em = excluded.recebido_em;
  if new.status_envio = 'enviado' and new.in_reply_to is not null then
    update public.prospeccao_caixa_mensagens set respondida_em = coalesce(respondida_em, now()), lida = true
      where caixa = lower(new.de) and message_id = new.in_reply_to and direcao = 'entrada' returning * into v_orig;
    if v_orig.id is not null and v_orig.sugestao is not null and char_length(coalesce(new.corpo_texto, '')) >= 10 then
      insert into public.comercial_ia_aprendizado (tipo, mensagem_id, classe, pergunta, sugerido, enviado, mudou, pessoa_id)
        values ('resposta', v_orig.id, coalesce(v_orig.classe, 'outro'), left(coalesce(v_orig.corpo_texto, ''), 900), v_orig.sugestao, left(new.corpo_texto, 1500),
                regexp_replace(v_orig.sugestao, '\s+', ' ', 'g') is distinct from regexp_replace(btrim(new.corpo_texto), '\s+', ' ', 'g'), new.aprovado_por)
        on conflict (tipo, mensagem_id) do nothing;
    end if;
  end if;
  return null;
exception when others then
  raise warning 'comercial_caixa_espelhar_saida: %', sqlerrm; -- a caixa é um espelho: falha aqui nunca segura nem desfaz um envio
  return null;
end $$;
drop trigger if exists comercial_caixa_espelhar_saida on public.prospeccao_emails;
create trigger comercial_caixa_espelhar_saida after insert or update of status_envio on public.prospeccao_emails for each row execute function public.comercial_caixa_espelhar_saida();

-- 3) O que a tela usa ----------------------------------------------------------------------------------------
create or replace function public.comercial_caixa_ve(p_caixa text, p_cnpj text, p_criado_por uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case public.prospeccao_trab_papel()
    when 'gestor' then true
    when 'vendedor' then p_criado_por is not distinct from public.current_pessoa_id()
      or p_caixa = (select lower(email) from public.pessoas where id = public.current_pessoa_id())
      or exists (select 1 from public.prospeccao_trabalho t where t.cnpj = p_cnpj and t.responsavel_id = public.current_pessoa_id())
    else false end
$$;

create or replace function public.comercial_caixa_listar(p_pasta text default 'entrada', p_busca text default null, p_limite int default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_itens jsonb; v_cont jsonb; v_b text := nullif(lower(btrim(coalesce(p_busca, ''))), '');
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.recebido_em desc), '[]'::jsonb) into v_itens from (
    select m.id, m.caixa, m.pasta, m.direcao, m.de, m.para, m.assunto, left(regexp_replace(coalesce(m.corpo_texto, ''), '\s+', ' ', 'g'), 140) as trecho, m.recebido_em, m.lida,
           jsonb_array_length(m.anexos) as anexos, m.classe, m.resumo, m.respondida_em, m.envio_erro, m.cnpj, coalesce(nullif(b.nome_fantasia, ''), b.razao_social) as empresa
      from public.prospeccao_caixa_mensagens m left join public.prospeccao_base b on b.cnpj = m.cnpj
     where (case when p_pasta = 'entrada' then m.pasta in ('entrada','quentes') else m.pasta = p_pasta end)
       and (v_b is null or position(v_b in lower(concat_ws(' ', m.de, m.para, m.assunto, m.corpo_texto, b.razao_social, b.nome_fantasia))) > 0)
       and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por)
     order by m.recebido_em desc limit least(greatest(coalesce(p_limite, 100), 1), 200)) x;
  select jsonb_build_object('entrada', count(*) filter (where pasta in ('entrada','quentes') and not lida), 'saida', count(*) filter (where pasta = 'saida'),
                            'rascunhos', count(*) filter (where pasta = 'rascunhos'), 'spam', count(*) filter (where pasta = 'spam' and not lida)) into v_cont
    from public.prospeccao_caixa_mensagens m where (pasta in ('saida','rascunhos') or not lida) and public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por);
  return jsonb_build_object('itens', v_itens, 'contagem', v_cont);
end $$;

-- Abre a mensagem com a conversa inteira (mesmo contato ou mesma empresa) e o estado do pedido à IA. Abrir marca como lida.
create or replace function public.comercial_caixa_abrir(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.prospeccao_caixa_mensagens%rowtype; v_fio jsonb; v_ia text; v_emp text;
begin
  select * into m from public.prospeccao_caixa_mensagens where id = p_id;
  if not found or not public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then raise exception 'Mensagem não encontrada.'; end if;
  if not m.lida then update public.prospeccao_caixa_mensagens set lida = true where id = p_id; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'direcao', f.direcao, 'de', f.de, 'para', f.para, 'quando', f.recebido_em, 'texto', left(coalesce(f.corpo_texto, ''), 20000), 'anexos', f.anexos) order by f.recebido_em), '[]'::jsonb) into v_fio
    from (select * from public.prospeccao_caixa_mensagens c where c.id = m.id
             or (m.pasta <> 'rascunhos' and c.caixa = m.caixa and c.pasta in ('entrada','quentes','enviados','arquivados') and (c.contato = m.contato or (m.cnpj is not null and c.cnpj = m.cnpj)))
          order by (c.id = m.id) desc, c.recebido_em desc limit 20) f;
  select p.status into v_ia from public.prospeccao_ia_pedidos p where p.mensagem_id = m.id order by p.criado_em desc limit 1;
  select coalesce(nullif(b.nome_fantasia, ''), b.razao_social) into v_emp from public.prospeccao_base b where b.cnpj = m.cnpj;
  return jsonb_build_object('id', m.id, 'caixa', m.caixa, 'pasta', m.pasta, 'direcao', m.direcao, 'de', m.de, 'para', m.para, 'cc', m.cc, 'assunto', m.assunto, 'corpo', m.corpo_texto, 'anexos', m.anexos, 'recebido_em', m.recebido_em,
    'cnpj', m.cnpj, 'empresa', v_emp, 'contato', m.contato, 'responder_a', m.responder_a, 'respondida_em', m.respondida_em, 'envio_erro', m.envio_erro,
    'classe', m.classe, 'resumo', m.resumo, 'dados', m.dados, 'sugestao', m.sugestao, 'sugestao_motivo', m.sugestao_motivo, 'ia', v_ia, 'fio', v_fio,
    -- resposta já começada: a tela continua dela em vez de abrir outra
    'rascunho', (select jsonb_build_object('id', r.id, 'para', r.para, 'cc', r.cc, 'assunto', r.assunto, 'corpo', r.corpo_texto, 'anexos', r.anexos) from public.prospeccao_caixa_mensagens r where r.responder_a = m.id and r.pasta = 'rascunhos' order by r.recebido_em desc limit 1),
    'com_voce', exists (select 1 from public.prospeccao_trabalho t where t.cnpj = m.cnpj and t.responsavel_id = public.current_pessoa_id()));
end $$;

create or replace function public.comercial_caixa_mudar(p_id uuid, p_acao text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.prospeccao_caixa_mensagens%rowtype;
begin
  select * into m from public.prospeccao_caixa_mensagens where id = p_id for update;
  if not found or not public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then raise exception 'Mensagem não encontrada.'; end if;
  if p_acao in ('lida','nao_lida') then update public.prospeccao_caixa_mensagens set lida = (p_acao = 'lida') where id = p_id;
  elsif p_acao in ('arquivar','excluir','spam') then
    update public.prospeccao_caixa_mensagens set pasta_antes = case when pasta in ('arquivados','lixeira','spam') then pasta_antes else pasta end,
      pasta = case p_acao when 'arquivar' then 'arquivados' when 'excluir' then 'lixeira' else 'spam' end where id = p_id;
  elsif p_acao = 'restaurar' then update public.prospeccao_caixa_mensagens set pasta = coalesce(pasta_antes, case when direcao = 'saida' then 'enviados' else 'entrada' end), pasta_antes = null where id = p_id;
  else raise exception 'Ação inválida.'; end if;
end $$;

-- Anexos: o arquivo sobe antes para o armazenamento, na pasta da própria pessoa. Aqui se confere que existe, de quem é e o tamanho (até 10 arquivos, 15 MB somados).
create or replace function public.comercial_anexos_conferir(p_anexos jsonb) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a jsonb; v_out jsonb := '[]'::jsonb; v_soma bigint := 0; v_tam bigint; v_cam text;
begin
  if p_anexos is null or jsonb_typeof(p_anexos) <> 'array' then return v_out; end if;
  if jsonb_array_length(p_anexos) > 10 then raise exception 'No máximo 10 anexos por e-mail.'; end if;
  for a in select * from jsonb_array_elements(p_anexos) loop
    v_cam := a->>'caminho';
    if coalesce(v_cam, '') !~ '^saida/[0-9a-f-]{36}/[^/]+/[^/]+$' or (split_part(v_cam, '/', 2) <> public.current_pessoa_id()::text and public.prospeccao_trab_papel() is distinct from 'gestor') then raise exception 'Anexo inválido.'; end if;
    select (o.metadata->>'size')::bigint into v_tam from storage.objects o where o.bucket_id = 'prospeccao-anexos' and o.name = v_cam;
    if not found then raise exception 'O anexo % não terminou de subir. Anexe de novo.', left(a->>'nome', 80); end if;
    v_soma := v_soma + coalesce(v_tam, 0);
    v_out := v_out || jsonb_build_object('nome', left(regexp_replace(coalesce(nullif(btrim(a->>'nome'), ''), 'anexo'), '[\r\n"/\\]', '_', 'g'), 120), 'tipo', left(coalesce(a->>'tipo', 'application/octet-stream'), 100), 'tamanho', v_tam, 'caminho', v_cam);
  end loop;
  if v_soma > 15 * 1024 * 1024 then raise exception 'Os anexos passam de 15 MB. Tire algum ou mande um link.'; end if;
  return v_out;
end $$;
drop policy if exists comercial_anexos_ins on storage.objects;
create policy comercial_anexos_ins on storage.objects for insert to authenticated with check (bucket_id = 'prospeccao-anexos' and public.prospeccao_trab_papel() is not null and (storage.foldername(name))[1] = 'saida' and (storage.foldername(name))[2] = public.current_pessoa_id()::text);
drop policy if exists comercial_anexos_sel on storage.objects;
create policy comercial_anexos_sel on storage.objects for select to authenticated using (bucket_id = 'prospeccao-anexos' and public.prospeccao_trab_papel() is not null and (storage.foldername(name))[1] = 'saida' and (storage.foldername(name))[2] = public.current_pessoa_id()::text);

-- Rascunho: cria ou atualiza (a tela grava sozinha enquanto a pessoa escreve).
create or replace function public.comercial_caixa_rascunho(p_id uuid, p_responder_a uuid, p_para text, p_cc text, p_assunto text, p_corpo text, p_anexos jsonb default '[]'::jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_caixa text; v_cnpj text; o public.prospeccao_caixa_mensagens%rowtype; v_anexos jsonb := public.comercial_anexos_conferir(p_anexos);
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  if p_id is not null then
    update public.prospeccao_caixa_mensagens set para = left(coalesce(p_para, ''), 500), cc = nullif(left(btrim(coalesce(p_cc, '')), 500), ''), assunto = left(coalesce(p_assunto, ''), 300), corpo_texto = left(coalesce(p_corpo, ''), 8000), recebido_em = now(),
        contato = public.comercial_email_de(p_para), anexos = v_anexos
      where id = p_id and pasta = 'rascunhos' and public.comercial_caixa_ve(caixa, cnpj, criado_por) returning id into v_id;
    if v_id is null then raise exception 'Este rascunho não existe mais.'; end if;
    return v_id;
  end if;
  if p_responder_a is not null then
    select * into o from public.prospeccao_caixa_mensagens where id = p_responder_a;
    if not found or not public.comercial_caixa_ve(o.caixa, o.cnpj, o.criado_por) then raise exception 'Mensagem não encontrada.'; end if;
    v_caixa := o.caixa; v_cnpj := o.cnpj;
  else select lower(endereco) into v_caixa from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio(); end if;
  if v_caixa is null then raise exception 'Nenhuma caixa de e-mail pronta.'; end if;
  insert into public.prospeccao_caixa_mensagens (caixa, pasta, de, para, cc, assunto, corpo_texto, lida, direcao, responder_a, cnpj, criado_por, anexos)
    values (v_caixa, 'rascunhos', v_caixa, left(coalesce(p_para, ''), 500), nullif(left(btrim(coalesce(p_cc, '')), 500), ''), left(coalesce(p_assunto, ''), 300), left(coalesce(p_corpo, ''), 8000), true, 'saida', p_responder_a, v_cnpj, public.current_pessoa_id(), v_anexos)
    returning id into v_id;
  return v_id;
end $$;

-- Corrigir a classificação ensina a IA.
create or replace function public.comercial_caixa_classe(p_id uuid, p_classe text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.prospeccao_caixa_mensagens%rowtype;
begin
  select * into m from public.prospeccao_caixa_mensagens where id = p_id for update;
  if not found or not public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then raise exception 'Mensagem não encontrada.'; end if;
  update public.prospeccao_caixa_mensagens set classe = p_classe where id = p_id;
  if m.classe is distinct from p_classe then
    insert into public.comercial_ia_aprendizado (tipo, mensagem_id, classe, classe_ia, pergunta, mudou, pessoa_id)
      values ('classe', p_id, p_classe, m.classe, left(coalesce(m.corpo_texto, m.assunto), 500), true, public.current_pessoa_id())
      on conflict (tipo, mensagem_id) do update set classe = excluded.classe, ativo = true, pessoa_id = excluded.pessoa_id, criado_em = now();
  end if;
end $$;

-- "Outra versão" da resposta, com ou sem um pedido do vendedor ("mais curto", "pergunte o peso").
create or replace function public.comercial_caixa_pedir_ia(p_id uuid, p_instrucao text default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.prospeccao_caixa_mensagens%rowtype;
begin
  select * into m from public.prospeccao_caixa_mensagens where id = p_id for update;
  if not found or m.direcao <> 'entrada' or not public.comercial_caixa_ve(m.caixa, m.cnpj, m.criado_por) then raise exception 'Mensagem não encontrada.'; end if;
  if exists (select 1 from public.prospeccao_ia_pedidos where mensagem_id = p_id and status in ('pendente','lendo')) then return; end if;
  insert into public.prospeccao_ia_pedidos (cnpj, tipo, mensagem_id, instrucao, solicitante) values (m.cnpj, 'caixa', p_id, left(nullif(btrim(coalesce(p_instrucao, '')), ''), 300), public.current_pessoa_id());
end $$;

-- "O que a IA aprendeu": números dos últimos 90 dias e os últimos exemplos. Só o gestor pode mandar esquecer.
create or replace function public.comercial_ia_resumo() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  return (select jsonb_build_object('respostas', count(*) filter (where tipo = 'resposta'), 'sem_mudar', count(*) filter (where tipo = 'resposta' and not mudou), 'correcoes', count(*) filter (where tipo = 'classe'),
      'pode_esquecer', public.prospeccao_trab_papel() = 'gestor',
      'exemplos', case when public.prospeccao_trab_papel() = 'gestor' then (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from (select id, tipo, classe, classe_ia, left(pergunta, 160) as pergunta, left(enviado, 240) as enviado, mudou, criado_em
         from public.comercial_ia_aprendizado where ativo order by criado_em desc limit 10) e) else '[]'::jsonb end)
    from public.comercial_ia_aprendizado where ativo and criado_em > now() - interval '90 days');
end $$;
create or replace function public.comercial_ia_esquecer(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.prospeccao_trab_papel() is distinct from 'gestor' then raise exception 'Só o gestor pode fazer isso.'; end if;
  update public.comercial_ia_aprendizado set ativo = false where id = p_id;
end $$;

-- Confere e reserva um envio feito pela caixa (resposta, encaminhamento ou e-mail novo). Mesmas travas da ficha: chave ligada, não contatar, limite do dia, repetido.
create or replace function public.comercial_caixa_email_preparar(p_responder_a uuid, p_rascunho uuid, p_para text, p_cc text, p_assunto text, p_corpo text, p_message_id text, p_anexos jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_eu uuid := public.current_pessoa_id(); v_est jsonb; c public.prospeccao_caixas%rowtype; o public.prospeccao_caixa_mensagens%rowtype; v_conv uuid; v_email uuid; v_resp text; v_refs text; e text;
  v_para text[] := array(select btrim(x) from unnest(regexp_split_to_array(lower(coalesce(p_para, '')), '[,;\s]+')) x where btrim(x) <> '');
  v_cc text[] := array(select btrim(x) from unnest(regexp_split_to_array(lower(coalesce(p_cc, '')), '[,;\s]+')) x where btrim(x) <> '');
  v_assunto text := btrim(regexp_replace(coalesce(p_assunto, ''), '[\r\n]+', ' ', 'g')); v_corpo text := btrim(coalesce(p_corpo, '')); v_anexos jsonb;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  v_est := public.prospeccao_trab_envio_estado();
  if not (v_est->>'ligado')::boolean then raise exception 'O envio pelo sistema ainda está desligado.'; end if;
  if cardinality(v_para) = 0 or cardinality(v_para) + cardinality(v_cc) > 5 then raise exception 'Informe de 1 a 5 destinatários.'; end if;
  foreach e in array v_para || v_cc loop
    if e !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' then raise exception 'Confira o e-mail %.', e; end if;
    if exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'email' and n.valor = e) or exists (select 1 from public.prospeccao_bloqueio b where lower(b.valor) in (e, split_part(e, '@', 2))) then
      raise exception '% pediu para não receber e-mail.', e; end if;
  end loop;
  if char_length(v_assunto) not between 3 and 200 then raise exception 'Escreva o assunto.'; end if;
  if char_length(v_corpo) not between 10 and 8000 then raise exception 'Escreva o texto do e-mail.'; end if;
  v_anexos := public.comercial_anexos_conferir(p_anexos);
  if coalesce(p_message_id, '') !~ '^<[^<>\s]+@[^<>\s]+>$' then raise exception 'Envio inválido.'; end if;

  if p_responder_a is not null then
    select * into o from public.prospeccao_caixa_mensagens where id = p_responder_a;
    if not found or not public.comercial_caixa_ve(o.caixa, o.cnpj, o.criado_por) then raise exception 'Mensagem não encontrada.'; end if;
    if o.cnpj is not null and exists (select 1 from public.prospeccao_nao_contatar n where n.tipo = 'cnpj' and n.valor = o.cnpj) then raise exception 'Esta empresa pediu para não ser contatada.'; end if;
    -- responde pela caixa que recebeu; trava a caixa: dois cliques entram em fila
    select * into c from public.prospeccao_caixas where lower(endereco) = o.caixa and ativa and parada_motivo is null for update;
    if not found then raise exception 'A caixa % não está pronta para enviar.', o.caixa; end if;
    v_resp := o.message_id; v_refs := nullif(concat_ws(' ', o."references", o.message_id), '');
  else
    select * into c from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio() for update;
    if not found then raise exception 'Nenhuma caixa de e-mail pronta para enviar.'; end if;
  end if;
  if (select count(*) from public.prospeccao_emails m where m.caixa_id = c.id and m.direcao = 'saida' and m.status_envio in ('enviado','aprovado')
        and m.criado_em >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') >= c.limite_diario then
    raise exception 'A caixa % já mandou o limite de hoje (%).', c.endereco, c.limite_diario;
  end if;
  if exists (select 1 from public.prospeccao_emails m where m.caixa_id = c.id and m.direcao = 'saida' and m.status_envio in ('enviado','aprovado','incerto') and m.para = array_to_string(v_para, ', ')
              and m.corpo_texto = v_corpo and m.criado_em > now() - interval '10 minutes') then raise exception 'Este mesmo e-mail acabou de ser enviado.'; end if;

  if v_resp is not null then select m.conversa_id into v_conv from public.prospeccao_emails m where m.caixa_id = c.id and m.message_id = v_resp limit 1; end if;
  if v_conv is null then
    insert into public.prospeccao_conversas (empresa_id, caixa_id, assunto, thread_raiz, status, cnpj) values (o.empresa_id, c.id, v_assunto, coalesce(v_resp, p_message_id), 'aguardando_cliente', o.cnpj) returning id into v_conv;
  end if;
  insert into public.prospeccao_emails (conversa_id, caixa_id, direcao, message_id, in_reply_to, referencias, de, para, cc, assunto, corpo_texto, anexos, lido, status_envio, aprovado_por, aprovado_em)
    values (v_conv, c.id, 'saida', p_message_id, v_resp, v_refs, lower(c.endereco), array_to_string(v_para, ', '), nullif(array_to_string(v_cc, ', '), ''), v_assunto, v_corpo, v_anexos, true, 'aprovado', v_eu, now()) returning id into v_email;
  -- o rascunho vira o e-mail que está saindo (a cópia em Saída já foi criada pelo gatilho)
  if p_rascunho is not null then delete from public.prospeccao_caixa_mensagens where id = p_rascunho and pasta = 'rascunhos' and public.comercial_caixa_ve(caixa, cnpj, criado_por); end if;
  return jsonb_build_object('email_id', v_email, 'conversa_id', v_conv, 'caixa_id', c.id, 'para', to_jsonb(v_para), 'cc', to_jsonb(v_cc), 'assunto', v_assunto, 'corpo', v_corpo, 'em_resposta', v_resp, 'referencias', v_refs, 'cnpj', o.cnpj, 'anexos', v_anexos);
end $$;

-- 4) A conversa da ficha passa a ler a mesma caixa (e não repete o e-mail que também virou toque) ---------------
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
  select coalesce(jsonb_agg(x order by (x->>'quando')::timestamptz desc), '[]'::jsonb) into v_msgs from (
    select jsonb_build_object('quando', q.quando, 'direcao', q.direcao, 'canal', q.canal, 'de', q.de, 'texto', q.texto) as x from (
      select tq.criado_em as quando, 'nos' as direcao, tq.canal, null::text as de, left(coalesce(tq.anotacao, tq.resultado), 1000) as texto
        from public.prospeccao_toques tq where tq.cnpj = p_cnpj
         and not (tq.canal = 'email' and exists (select 1 from public.prospeccao_caixa_mensagens s where s.cnpj = p_cnpj and s.direcao = 'saida' and s.message_id is not null and abs(extract(epoch from s.recebido_em - tq.criado_em)) < 300))
      union all
      select m.recebido_em, case when m.direcao = 'saida' then 'nos' else 'eles' end, 'email', left(m.de, 120), left(coalesce(m.corpo_texto, ''), 1500)
        from public.prospeccao_caixa_mensagens m where (m.cnpj = p_cnpj or m.empresa_id = v_emp) and m.pasta in ('entrada','quentes','enviados','arquivados')
      order by 1 desc limit 30) q) s;
  select case when p.status = 'dispensada' then null
              else jsonb_build_object('id', p.id, 'status', p.status, 'texto', p.texto, 'motivo', p.motivo, 'criado_em', p.criado_em) end into v_sug
    from public.prospeccao_ia_pedidos p where p.cnpj = p_cnpj and p.tipo <> 'caixa' order by p.criado_em desc limit 1;
  return jsonb_build_object('mensagens', v_msgs, 'sugestao', v_sug);
end $$;
-- pedido da ficha não se confunde com o da caixa (mesma empresa pode ter os dois)
create or replace function public.prospeccao_trab_pedir_sugestao(p_cnpj text, p_tipo text default 'resposta', p_instrucao text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_papel text := public.prospeccao_trab_papel(); v_eu uuid := public.current_pessoa_id();
  t public.prospeccao_trabalho%rowtype; v_id uuid; v_ctx jsonb;
begin
  if v_papel is null then raise exception 'Sem permissão.'; end if;
  if p_tipo not in ('resposta','primeiro_contato') then raise exception 'Tipo inválido.'; end if;
  select * into t from public.prospeccao_trabalho where cnpj = p_cnpj;
  if not found or (t.responsavel_id is distinct from v_eu and v_papel <> 'gestor') then raise exception 'Pegue a empresa antes de pedir sugestão.'; end if;
  select id into v_id from public.prospeccao_ia_pedidos where cnpj = p_cnpj and tipo <> 'caixa' and status in ('pendente','lendo') limit 1;
  if v_id is not null then return jsonb_build_object('id', v_id, 'status', 'pendente', 'ja_existia', true); end if;
  v_ctx := public.prospeccao_trab_conversa(p_cnpj);
  insert into public.prospeccao_ia_pedidos (cnpj, tipo, instrucao, contexto, solicitante)
    values (p_cnpj, p_tipo, left(nullif(btrim(coalesce(p_instrucao, '')), ''), 300), jsonb_build_object('mensagens', v_ctx->'mensagens'), v_eu) returning id into v_id;
  return jsonb_build_object('id', v_id, 'status', 'pendente', 'ja_existia', false);
end $$;

revoke all on function public.comercial_email_de(text), public.comercial_parece_promocao(text, text, text), public.comercial_caixa_tirar_promocao(), public.comercial_anexos_conferir(jsonb), public.comercial_caixa_preencher(), public.comercial_caixa_enfileirar(), public.comercial_caixa_espelhar_saida(), public.comercial_caixa_ve(text, text, uuid),
  public.comercial_caixa_listar(text, text, int), public.comercial_caixa_abrir(uuid), public.comercial_caixa_mudar(uuid, text), public.comercial_caixa_rascunho(uuid, uuid, text, text, text, text, jsonb), public.comercial_caixa_classe(uuid, text),
  public.comercial_caixa_pedir_ia(uuid, text), public.comercial_ia_resumo(), public.comercial_ia_esquecer(uuid), public.comercial_caixa_email_preparar(uuid, uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.comercial_caixa_listar(text, text, int), public.comercial_caixa_abrir(uuid), public.comercial_caixa_mudar(uuid, text), public.comercial_caixa_rascunho(uuid, uuid, text, text, text, text, jsonb), public.comercial_caixa_classe(uuid, text),
  public.comercial_caixa_pedir_ia(uuid, text), public.comercial_ia_resumo(), public.comercial_ia_esquecer(uuid), public.comercial_caixa_email_preparar(uuid, uuid, text, text, text, text, text, jsonb) to authenticated;
