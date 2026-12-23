-- Papel proprio da ponte do FreeLLM no computador do Muse (23/12/2026). SO cria o valor do papel; nao cria pessoa, login nem permissao.
-- O valor novo nao aparece em nenhuma politica nem funcao existente: sem a edge function prospeccao-sugestao (que so lhe entrega pedidos
-- de primeiro contato, sem conversa), ele nao le nem altera nada. extrair-documento (fotos/CNH) e a caixa de e-mail seguem so para agente_central.
-- (O valor novo so pode ser USADO depois do commit; por isso nao ha nada alem do enum aqui.)
alter type public.papel_pessoa add value if not exists 'agente_muse';
