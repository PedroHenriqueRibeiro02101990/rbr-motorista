-- Papel proprio da ponte do FreeLLM no computador do Muse (23/12/2026, ajustado 29/12). Cria o valor do papel e deixa as duas travas de documento aceitarem esse papel.
-- O papel nao le nem altera nada do sistema: nenhuma politica o menciona; so a edge function prospeccao-sugestao lhe entrega pedidos de primeiro contato (sem conversa).
-- extrair-documento (fotos/CNH) e a caixa de e-mail seguem so para agente_central.
-- As travas pf_tem_cpf e pj_tem_cnpj ja abriam excecao para agente_central e auditor (login de maquina nao tem CPF nem CNPJ); entra agente_muse na mesma lista.
-- Elas comparam papel::text, entao nao usam o valor novo do enum e cabem na mesma transacao do ADD VALUE.
alter type public.papel_pessoa add value if not exists 'agente_muse';

alter table public.pessoas
  drop constraint pf_tem_cpf,
  add constraint pf_tem_cpf check (tipo_pessoa_doc <> 'PF'::tipo_pessoa_doc or cpf is not null or status = 'excluido'::status_ciclo_vida
    or (papel)::text = any (array['agente_central'::text, 'auditor'::text, 'agente_muse'::text]));
alter table public.pessoas
  drop constraint pj_tem_cnpj,
  add constraint pj_tem_cnpj check (tipo_pessoa_doc <> 'PJ'::tipo_pessoa_doc or cnpj is not null or status = 'excluido'::status_ciclo_vida
    or (papel)::text = any (array['agente_central'::text, 'auditor'::text, 'agente_muse'::text]));
