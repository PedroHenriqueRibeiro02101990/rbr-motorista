-- CT-e sem NF-e: documentos da carga que não são NF-e (ex.: declaração de conteúdo de cliente não contribuinte).
-- Aplicada em produção em 04/12/2026 (OP-9187). O emitir-cte manda em outros_documentos (infOutros) quando a
-- operação não tem NF-e do cliente.
alter table public.operacoes add column if not exists documentos_outros jsonb;
comment on column public.operacoes.documentos_outros is 'Documentos da carga que não são NF-e (ex.: declaração de conteúdo de cliente não contribuinte). Lista de {tipo_documento 00/10/59/65/99, numero, data_emissao, valor, peso_kg, descricao_documento}. Usado pelo emitir-cte (infOutros) quando a operação não tem NF-e do cliente.';
