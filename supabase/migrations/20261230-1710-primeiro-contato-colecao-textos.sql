-- Primeiro contato sem IA, parte 2 (30/12/2026). Vem depois da 1700.
-- 1) Colecao inicial: 38 textos (15 familias com 2 variacoes + geral com 5), para o Pedro rever na previa; editaveis depois (prospeccao_texto_salvar). Marcadores: {saudacao} {abertura} {empresa} {cidade} {produto} {cta}.
-- 2) Parametro PROSPECCAO_PRIMEIRO_CONTATO_FONTE: 'colecao' (padrao: texto da colecao, sem IA externa) ou 'ia' (Groq/Cloudflare/Claude). A chave mestra continua PROSPECCAO_IA_DIRETA (nasce 'nao').
-- 3) prospeccao_trab_envio_estado: 'ia_ligada.primeiro_contato' tambem vale para a colecao; devolve 'assinatura' (a que o envio poe sozinho) para a tela mostrar o e-mail como vai chegar.
begin;
insert into public.prospeccao_textos_primeiro_contato (id, familia, texto) values
  ('atacadistas_1', 'atacadistas', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Queria me apresentar: fazemos carga fechada com baú, sider e truck, sempre com motorista homologado.

Hoje as entregas de vocês saem com frota própria ou com transportadora?

{cta}$t$),
  ('atacadistas_2', 'atacadistas', $t${saudacao}! {abertura}

Estou me apresentando a empresas de {cidade}. Fazemos carga fechada com baú e sider, e o motorista já chega homologado na hora da coleta.

Quem cuida do transporte por aí hoje?

{cta}$t$),
  ('atacadistas_3', 'atacadistas', $t${saudacao}! {abertura}

Passei para deixar meu contato com a {empresa}, para quando precisarem de um caminhão fechado. Temos truck e baú, com carga segurada.

Vocês já têm uma transportadora de confiança ou costumam cotar a cada carga?

{cta}$t$),
  ('atacadistas_4', 'atacadistas', $t${saudacao}! {abertura}

Trabalhamos com caminhoneiros parceiros credenciados e homologados, com pesquisa de risco antes de cada viagem. Fazemos carga fechada de truck, baú e sider.

De quem vocês costumam contratar frete hoje?

{cta}$t$),
  ('atacadistas_5', 'atacadistas', $t${saudacao}! {abertura}

Queria me colocar à disposição da {empresa} para quando surgir carga fechada. Temos baú, sider e truck, e a coleta é ágil depois que o frete é aprovado.

Com quem posso falar sobre frete aí?

{cta}$t$),
  ('metalurgia_1', 'metalurgia', $t${saudacao}! {abertura}

Vi que a {empresa} é de {cidade} e trabalha com {produto}. Somos a RBR, de carga fechada: temos carreta, truck e prancha, com motorista homologado e carga segurada.

Hoje o frete de vocês é por conta de quem compra ou vocês contratam o transporte?

{cta}$t$),
  ('metalurgia_2', 'metalurgia', $t${saudacao}! {abertura}

Escrevo para me apresentar e deixar contato para quando vocês tiverem carga pesada para despachar. Trabalhamos com carreta e truck, e a coleta é ágil depois que o frete é aprovado.

Quem cuida da parte de transporte aí?

{cta}$t$),
  ('autopecas_1', 'autopecas', $t${saudacao}! {abertura}

Vi que a {empresa} fica em {cidade}. Queria me apresentar: fazemos carga fechada de baú, truck e sider, com motoristas homologados.

Hoje vocês recebem e despacham com transportadora parceira?

{cta}$t$),
  ('autopecas_2', 'autopecas', $t${saudacao}! {abertura}

Estou entrando em contato para deixar a RBR à disposição quando vocês precisarem de carga fechada. Temos baú e sider, com carga segurada.

Vocês costumam fechar frete por viagem ou têm uma transportadora fixa?

{cta}$t$),
  ('maquinas_1', 'maquinas', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Para equipamento mais pesado temos prancha, munck e carreta, todos com motorista homologado.

Hoje o transporte das máquinas de vocês fica com quem?

{cta}$t$),
  ('maquinas_2', 'maquinas', $t${saudacao}! {abertura}

Queria me apresentar e deixar contato para quando precisarem de prancha ou munck. Trabalhamos com caminhoneiros parceiros homologados, com pesquisa de risco.

Quem cuida do frete aí na empresa?

{cta}$t$),
  ('alimentos_1', 'alimentos', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}, em {cidade}. Fazemos carga fechada de baú, truck e carreta, com motorista homologado e carga segurada.

As entregas de vocês saem com frota própria ou terceirizada?

{cta}$t$),
  ('alimentos_2', 'alimentos', $t${saudacao}! {abertura}

Sou da RBR e queria deixar nosso contato para quando vocês precisarem de carga fechada. Temos baú e truck, e a coleta é ágil depois que o frete é aprovado.

Vocês já têm transportadora parceira para as saídas?

{cta}$t$),
  ('plasticos_1', 'plasticos', $t${saudacao}! {abertura}

Vi que a {empresa} é de {cidade} e trabalha com {produto}. Fazemos carga fechada de baú, sider e truck, com motoristas homologados.

Hoje vocês contratam transportadora ou entregam com frota própria?

{cta}$t$),
  ('plasticos_2', 'plasticos', $t${saudacao}! {abertura}

Escrevo para me apresentar. Temos baú e sider, com carga segurada, e caminhoneiros parceiros credenciados e homologados.

Com quem eu falo sobre frete aí?

{cta}$t$),
  ('eletro_eletronicos_1', 'eletro_eletronicos', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Fazemos carga fechada de baú e truck, com pesquisa de risco e carga segurada em cada viagem.

Hoje quem faz o transporte das entregas de vocês?

{cta}$t$),
  ('eletro_eletronicos_2', 'eletro_eletronicos', $t${saudacao}! {abertura}

Queria me apresentar e deixar contato para quando precisarem de carga fechada. Temos baú, truck e sider, com motorista homologado.

Vocês trabalham com transportadora parceira ou cotam por carga?

{cta}$t$),
  ('eventos_shows_1', 'eventos_shows', $t${saudacao}! {abertura}

Vi que a {empresa} atua com eventos em {cidade}. Fazemos carga fechada de baú, truck e munck, com motorista homologado e carga segurada.

Para levar e trazer material de evento, vocês têm transportadora fixa?

{cta}$t$),
  ('eventos_shows_2', 'eventos_shows', $t${saudacao}! {abertura}

Escrevo para me apresentar. Temos baú e truck para carga fechada, e a coleta é ágil depois que o frete é aprovado.

Quem cuida da logística dos eventos aí?

{cta}$t$),
  ('moveis_colchoes_1', 'moveis_colchoes', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Fazemos carga fechada de baú, sider e truck, com motorista homologado e carga segurada.

As entregas de vocês saem com frota própria?

{cta}$t$),
  ('moveis_colchoes_2', 'moveis_colchoes', $t${saudacao}! {abertura}

Queria me apresentar e deixar a RBR à disposição para quando precisarem de carga fechada. Temos truck e baú, com pesquisa de risco nos motoristas.

Hoje vocês contratam transportadora para as saídas?

{cta}$t$),
  ('reciclagem_sucata_1', 'reciclagem_sucata', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}, em {cidade}. Temos truck, carreta e munck para carga fechada, com motorista homologado.

Quando vocês fecham um lote, quem costuma levar?

{cta}$t$),
  ('reciclagem_sucata_2', 'reciclagem_sucata', $t${saudacao}! {abertura}

Sou da RBR e queria deixar nosso contato para quando precisarem de truck ou carreta. Os motoristas são homologados e a coleta é rápida depois do frete aprovado.

Quem cuida do transporte aí com vocês?

{cta}$t$),
  ('papel_embalagens_1', 'papel_embalagens', $t${saudacao}! {abertura}

Vi que a {empresa} é de {cidade} e trabalha com {produto}. Fazemos carga fechada de sider, baú e carreta, com motorista homologado e carga segurada.

Hoje vocês têm transportadora fixa para as saídas?

{cta}$t$),
  ('papel_embalagens_2', 'papel_embalagens', $t${saudacao}! {abertura}

Escrevo para me apresentar. Temos sider e baú, com caminhoneiros parceiros credenciados e homologados.

Com quem posso falar sobre frete na empresa?

{cta}$t$),
  ('locacao_maquinas_1', 'locacao_maquinas', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Temos prancha, munck e truck para carga fechada, com motorista homologado e carga segurada.

Hoje vocês levam e buscam os equipamentos com frota própria ou terceirizam?

{cta}$t$),
  ('locacao_maquinas_2', 'locacao_maquinas', $t${saudacao}! {abertura}

Queria me apresentar e deixar contato para quando precisarem de prancha ou munck. A coleta é ágil depois que o frete é aprovado.

Quem cuida dessa parte de transporte aí?

{cta}$t$),
  ('bebidas_1', 'bebidas', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}, em {cidade}. Fazemos carga fechada de baú, sider e truck, com motorista homologado e carga segurada.

As entregas de vocês saem com frota própria ou terceirizada?

{cta}$t$),
  ('bebidas_2', 'bebidas', $t${saudacao}! {abertura}

Escrevo para me apresentar. Temos baú e truck para carga fechada, com pesquisa de risco em cada viagem.

Vocês já trabalham com alguma transportadora parceira?

{cta}$t$),
  ('cimento_1', 'cimento', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Fazemos carga fechada de carreta, sider e truck, com motorista homologado e carga segurada.

Hoje o frete de vocês fica com quem?

{cta}$t$),
  ('cimento_2', 'cimento', $t${saudacao}! {abertura}

Queria me apresentar e deixar contato para quando precisarem de carga fechada. Temos truck e carreta, e a coleta é ágil depois que o frete é aprovado.

Quem cuida do transporte aí?

{cta}$t$),
  ('estruturas_galpoes_1', 'estruturas_galpoes', $t${saudacao}! {abertura}

Vi que a {empresa} trabalha com {produto}. Para peças grandes temos prancha, carreta e munck, com motorista homologado.

Hoje quem faz o transporte das peças de vocês?

{cta}$t$),
  ('estruturas_galpoes_2', 'estruturas_galpoes', $t${saudacao}! {abertura}

Escrevo para me apresentar. Temos prancha e carreta para carga fechada, com pesquisa de risco nos motoristas e carga segurada.

Com quem posso falar sobre frete aí?

{cta}$t$),
  ('geral_1', 'geral', $t${saudacao}! {abertura}

Vi que a {empresa} fica em {cidade} e queria me apresentar. Fazemos carga fechada de truck, carreta e baú, com motorista homologado e carga segurada.

Hoje o transporte de vocês é feito com frota própria ou terceirizado?

{cta}$t$),
  ('geral_2', 'geral', $t${saudacao}! {abertura}

Sou da RBR e queria deixar nosso contato para quando vocês precisarem de carga fechada. Temos truck e carreta, e a coleta é ágil depois que o frete é aprovado.

Quem cuida do frete aí na empresa?

{cta}$t$),
  ('geral_3', 'geral', $t${saudacao}! {abertura}

Estou me apresentando a empresas que podem precisar de transporte de carga fechada. Trabalhamos com caminhoneiros parceiros credenciados e homologados, com pesquisa de risco.

Vocês já têm uma transportadora de confiança?

{cta}$t$),
  ('geral_4', 'geral', $t${saudacao}! {abertura}

Escrevo para deixar a RBR à disposição da {empresa}. Temos truck, carreta e baú, e a carga vai segurada.

Posso saber com quem falo sobre fretes?

{cta}$t$),
  ('geral_5', 'geral', $t${saudacao}! {abertura}

Queria me colocar à disposição para quando surgir carga fechada. Fazemos truck, carreta e baú, com motorista já homologado.

Hoje vocês contratam frete ou entregam com frota própria?

{cta}$t$)
on conflict (id) do nothing;

insert into public.parametros_sistema (chave, valor, descricao) values
  ('PROSPECCAO_PRIMEIRO_CONTATO_FONTE', '"colecao"'::jsonb, 'Quem escreve o primeiro contato: colecao (textos da RBR por ramo, sem IA externa) ou ia. Vale quando PROSPECCAO_IA_DIRETA = sim.')
on conflict (chave) do nothing;

create or replace function public.prospeccao_trab_envio_estado() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.prospeccao_caixas%rowtype; v_direta boolean;
begin
  if public.prospeccao_trab_papel() is null then raise exception 'Sem permissão.'; end if;
  select * into c from public.prospeccao_caixas where id = public.prospeccao_trab_caixa_envio();
  v_direta := coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_IA_DIRETA'), 'nao') = 'sim'
    and (coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_PRIMEIRO_CONTATO_FONTE'), 'colecao') = 'colecao'
         or public.prospeccao_segredo('GROQ_API_KEY') is not null or public.prospeccao_segredo('CLOUDFLARE_AI_TOKEN') is not null or public.prospeccao_segredo('ANTHROPIC_API_KEY') is not null);
  return jsonb_build_object(
    'ligado', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_ENVIO_FICHA_LIBERADO'), 'nao') = 'sim',
    'teste', coalesce((select valor #>> '{}' from public.parametros_sistema where chave = 'PROSPECCAO_MODO_TESTE_PESSOA'), 'sim') <> 'nao',
    'de', c.endereco,
    -- alguém atende a fila da IA? Por tipo de pedido. A IA direta so atende primeiro_contato (resposta e caixa seguem com o Agente do PC).
    'ia_ligada', (select jsonb_object_agg(t.tipo,
        (t.tipo = 'primeiro_contato' and v_direta)
        or exists (select 1 from public.prospeccao_ia_pedidos p where p.tipo = t.tipo and p.status in ('ok','erro','lendo') and p.atualizado_em > now() - interval '10 minutes')
        or (exists (select 1 from public.prospeccao_ia_pedidos p where p.tipo = t.tipo and p.status in ('ok','erro'))
            and not exists (select 1 from public.prospeccao_ia_pedidos p where p.tipo = t.tipo and p.status = 'pendente' and p.atualizado_em < now() - interval '2 minutes')))
      from unnest(array['caixa','resposta','primeiro_contato']) as t(tipo)),
    -- assinatura que o envio poe sozinho no fim (a tela mostra o e-mail como vai chegar): perfil de quem envia, ou a da caixa
    'assinatura', coalesce(nullif(btrim(public.comercial_minha_assinatura()), ''), c.assinatura || E'\n' || c.endereco || E'\nwww.rbrcargo.com.br'),
    'tem_senha', c.id is not null and public.prospeccao_segredo(c.segredo_senha) is not null);
end $$;
commit;
