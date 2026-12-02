-- Lote 3: o painel "O que fazer agora" deixa de contar operação e cotação de teste (eh_teste).
-- Mesma view, mesmas colunas, mesma opção security_invoker; só ganha "AND NOT eh_teste" nos blocos de operação e cotação.
-- NÃO APLICADA: aplicar só com autorização do Pedro. Reversível: reaplicar a definição anterior (sem os filtros).
create or replace view public.v_pendencias_painel with (security_invoker = on) as
 SELECT 'fiscal'::text AS modulo, o.id AS ref_id, 'operacao'::text AS ref_tipo,
    ((p.value ->> 'doc') || ': ') || (p.value ->> 'motivo') AS titulo, p.value ->> 'doc' AS grupo, 'bloqueia'::text AS gravidade
   FROM operacoes o CROSS JOIN LATERAL jsonb_array_elements(checar_pre_voo(o.id) -> 'pendencias') p(value)
  WHERE o.deleted_at IS NULL AND o.finalizada_em IS NULL AND o.cancelada_em IS NULL AND NOT o.eh_teste
    AND (p.value ->> 'doc') = ANY (ARRAY['CT-e','MDF-e','Geral'])
UNION ALL
 SELECT 'risco', o.id, 'operacao', ((p.value ->> 'item') || ': ') || (p.value ->> 'motivo'), p.value ->> 'doc', 'bloqueia'
   FROM operacoes o CROSS JOIN LATERAL jsonb_array_elements(checar_pre_voo(o.id) -> 'pendencias') p(value)
  WHERE o.deleted_at IS NULL AND o.finalizada_em IS NULL AND o.cancelada_em IS NULL AND NOT o.eh_teste
    AND (p.value ->> 'doc') = 'Risco'
UNION ALL
 SELECT 'cadastros', pessoas.id, 'pessoa', 'Motorista aguardando aprovação: ' || COALESCE(pessoas.nome, ''), 'aprovacao', 'atencao'
   FROM pessoas WHERE pessoas.deleted_at IS NULL AND (COALESCE(pessoas.aprovacao_status, '') = ANY (ARRAY['pendente','em_analise']))
UNION ALL
 SELECT 'cadastros', veiculos.id, 'veiculo', 'Veículo aguardando aprovação: ' || COALESCE(veiculos.placa, ''), 'aprovacao', 'atencao'
   FROM veiculos WHERE veiculos.deleted_at IS NULL AND (COALESCE(veiculos.aprovacao_status, '') = ANY (ARRAY['pendente','em_analise']))
UNION ALL
 SELECT 'financeiro', h.fatura_id, 'fatura',
    (('Fatura ' || COALESCE(h.numero::text, '')) || ' em atraso há ') || h.dias_atraso || ' dia(s)', 'atraso',
    CASE WHEN h.dias_atraso > 15 THEN 'bloqueia' ELSE 'atencao' END
   FROM v_historico_pagamento_cliente h WHERE h.situacao_pagamento = 'em_atraso' AND NOT h.atraso_confirmado_banco
UNION ALL
 SELECT 'cotacoes', c.id, 'cotacao', ('Cotação em rascunho há ' || (CURRENT_DATE - c.created_at::date)) || ' dias sem envio', 'rascunho', 'atencao'
   FROM cotacoes c WHERE c.status = 'rascunho'::status_cotacao AND c.created_at < (now() - interval '3 days') AND NOT c.eh_teste AND c.cancelada_em IS NULL
UNION ALL
 SELECT 'cotacoes', c.id, 'cotacao', 'Cotação enviada com validade vencida', 'validade', 'atencao'
   FROM cotacoes c WHERE c.status = 'enviada'::status_cotacao AND NOT c.eh_teste AND c.cancelada_em IS NULL
    AND (c.created_at + ((COALESCE(c.validade_dias::integer, 7) || ' days')::interval)) < now()
UNION ALL
 SELECT 'cotacoes', s.cotacao_id, 'cotacao', ('Várias entregas: ' || (s.cargas_total - s.cargas_abertas)) || ' carga(s) ainda sem operação aberta', 'saldo', 'atencao'
   FROM v_cotacao_saldo s JOIN cotacoes c ON c.id = s.cotacao_id
  WHERE c.status = 'convertida'::status_cotacao AND NOT c.eh_teste AND s.tipo_cotacao = 'varias_entregas' AND s.cargas_total > s.cargas_abertas
UNION ALL
 SELECT 'operacoes', o.id, 'operacao', 'Operação aguardando motorista e veículo', 'alocacao', 'bloqueia'
   FROM operacoes o WHERE o.deleted_at IS NULL AND NOT o.eh_teste AND o.status = 'alocando_motorista'::status_operacao AND (o.pessoa_alocada_id IS NULL OR o.veiculo_id IS NULL)
UNION ALL
 SELECT 'operacoes', o.id, 'operacao', 'Entregue há mais de 1 dia e ainda não fechada', 'fechamento', 'atencao'
   FROM operacoes o WHERE o.deleted_at IS NULL AND NOT o.eh_teste AND o.status = 'entregue'::status_operacao AND o.entregue_em < (now() - interval '1 day')
UNION ALL
 SELECT 'operacoes', i.id, 'indicacao', (('Agenciador indicou ' || COALESCE(m.nome, 'motorista')) || ' para a operação ') || "left"(i.operacao_id::text, 8), 'indicacao', 'atencao'
   FROM indicacoes_motorista i JOIN pessoas m ON m.id = i.motorista_id WHERE i.status = 'pendente';
