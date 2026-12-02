-- DESFAZER da migration 20261127-1000-pendencias-sem-teste.sql: devolve v_pendencias_painel à definição anterior
-- (lida do banco de produção em 27/11/2026, antes da troca). Não entra na pasta de migrations de propósito.
create or replace view public.v_pendencias_painel with (security_invoker = on) as
 SELECT 'fiscal'::text AS modulo, o.id AS ref_id, 'operacao'::text AS ref_tipo,
    ((p.value ->> 'doc'::text) || ': '::text) || (p.value ->> 'motivo'::text) AS titulo,
    p.value ->> 'doc'::text AS grupo, 'bloqueia'::text AS gravidade
   FROM operacoes o CROSS JOIN LATERAL jsonb_array_elements(checar_pre_voo(o.id) -> 'pendencias'::text) p(value)
  WHERE o.deleted_at IS NULL AND o.finalizada_em IS NULL AND o.cancelada_em IS NULL AND ((p.value ->> 'doc'::text) = ANY (ARRAY['CT-e'::text, 'MDF-e'::text, 'Geral'::text]))
UNION ALL
 SELECT 'risco'::text, o.id, 'operacao'::text, ((p.value ->> 'item'::text) || ': '::text) || (p.value ->> 'motivo'::text), p.value ->> 'doc'::text, 'bloqueia'::text
   FROM operacoes o CROSS JOIN LATERAL jsonb_array_elements(checar_pre_voo(o.id) -> 'pendencias'::text) p(value)
  WHERE o.deleted_at IS NULL AND o.finalizada_em IS NULL AND o.cancelada_em IS NULL AND (p.value ->> 'doc'::text) = 'Risco'::text
UNION ALL
 SELECT 'cadastros'::text, pessoas.id, 'pessoa'::text, 'Motorista aguardando aprovação: '::text || COALESCE(pessoas.nome, ''::text), 'aprovacao'::text, 'atencao'::text
   FROM pessoas WHERE pessoas.deleted_at IS NULL AND (COALESCE(pessoas.aprovacao_status, ''::text) = ANY (ARRAY['pendente'::text, 'em_analise'::text]))
UNION ALL
 SELECT 'cadastros'::text, veiculos.id, 'veiculo'::text, 'Veículo aguardando aprovação: '::text || COALESCE(veiculos.placa, ''::text), 'aprovacao'::text, 'atencao'::text
   FROM veiculos WHERE veiculos.deleted_at IS NULL AND (COALESCE(veiculos.aprovacao_status, ''::text) = ANY (ARRAY['pendente'::text, 'em_analise'::text]))
UNION ALL
 SELECT 'financeiro'::text, h.fatura_id, 'fatura'::text,
    ((('Fatura '::text || COALESCE(h.numero::text, ''::text)) || ' em atraso há '::text) || h.dias_atraso) || ' dia(s)'::text, 'atraso'::text,
    CASE WHEN h.dias_atraso > 15 THEN 'bloqueia'::text ELSE 'atencao'::text END
   FROM v_historico_pagamento_cliente h WHERE h.situacao_pagamento = 'em_atraso'::text AND NOT h.atraso_confirmado_banco
UNION ALL
 SELECT 'cotacoes'::text, c.id, 'cotacao'::text, ('Cotação em rascunho há '::text || (CURRENT_DATE - c.created_at::date)) || ' dias sem envio'::text, 'rascunho'::text, 'atencao'::text
   FROM cotacoes c WHERE c.status = 'rascunho'::status_cotacao AND c.created_at < (now() - '3 days'::interval)
UNION ALL
 SELECT 'cotacoes'::text, c.id, 'cotacao'::text, 'Cotação enviada com validade vencida'::text, 'validade'::text, 'atencao'::text
   FROM cotacoes c WHERE c.status = 'enviada'::status_cotacao AND (c.created_at + ((COALESCE(c.validade_dias::integer, 7) || ' days'::text)::interval)) < now()
UNION ALL
 SELECT 'cotacoes'::text, s.cotacao_id, 'cotacao'::text, ('Várias entregas: '::text || (s.cargas_total - s.cargas_abertas)) || ' carga(s) ainda sem operação aberta'::text, 'saldo'::text, 'atencao'::text
   FROM v_cotacao_saldo s JOIN cotacoes c ON c.id = s.cotacao_id
  WHERE c.status = 'convertida'::status_cotacao AND s.tipo_cotacao = 'varias_entregas'::text AND s.cargas_total > s.cargas_abertas
UNION ALL
 SELECT 'operacoes'::text, o.id, 'operacao'::text, 'Operação aguardando motorista e veículo'::text, 'alocacao'::text, 'bloqueia'::text
   FROM operacoes o WHERE o.deleted_at IS NULL AND o.status = 'alocando_motorista'::status_operacao AND (o.pessoa_alocada_id IS NULL OR o.veiculo_id IS NULL)
UNION ALL
 SELECT 'operacoes'::text, o.id, 'operacao'::text, 'Entregue há mais de 1 dia e ainda não fechada'::text, 'fechamento'::text, 'atencao'::text
   FROM operacoes o WHERE o.deleted_at IS NULL AND o.status = 'entregue'::status_operacao AND o.entregue_em < (now() - '1 day'::interval)
UNION ALL
 SELECT 'operacoes'::text, i.id, 'indicacao'::text, (('Agenciador indicou '::text || COALESCE(m.nome, 'motorista'::text)) || ' para a operação '::text) || "left"(i.operacao_id::text, 8), 'indicacao'::text, 'atencao'::text
   FROM indicacoes_motorista i JOIN pessoas m ON m.id = i.motorista_id WHERE i.status = 'pendente'::text;
