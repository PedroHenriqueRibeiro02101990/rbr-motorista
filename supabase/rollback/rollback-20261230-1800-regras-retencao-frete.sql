-- Tira as regras de retenção do frete (o TMS volta a travar o CIOT de pessoa física por falta de regra). O teto do INSS gravado em retencoes_parceiro fica (é o valor da Portaria 13/2026).
delete from public.parametros_sistema where chave = 'retencoes_frete_regras';
