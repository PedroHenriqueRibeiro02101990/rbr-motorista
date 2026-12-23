# FreeLLM no computador do Muse (23/12/2026) - rascunho, nada aplicado

Decisao do Pedro: o FreeLLM roda no computador do Muse (teste de uma semana). O PC continua como esta.

## Ligacao
Programa pequeno no Muse (`MUSE-FREELLM/ponte_muse.py`, repositorio `rbr-robos`): a cada 15 s chama a edge function `prospeccao-sugestao`
(modos `agente_pegar` / `agente_resultado`) com o login **agente_muse**, pergunta ao FreeLLM em `127.0.0.1` e devolve o texto. Sem porta aberta, sem IA do Muse, sem chave de servico.

## Trava (no codigo, `_shared/prospeccaoSugestao.ts` + `prospeccao-sugestao/index.ts`)
- `agente_muse` so recebe pedidos `tipo = primeiro_contato`: o prompt leva nome/cidade/atividade da empresa (base publica da Receita) e o ajuste de ate 300 caracteres do vendedor, mascarado (e-mail, CNPJ, CPF, telefone).
- O contexto de conversa e descartado para esse papel. Tipos `resposta` (conversa de prospeccao) e `caixa` (e-mail de cliente) nunca saem para ele.
- `agente_resultado` de pedido de outro tipo: 403. `extrair-documento` (fotos, CNH, CRLV) continua exigindo `agente_central`: o Muse recebe 403.
- Pega atomica (`pendente` -> `lendo`): PC e Muse nao atendem o mesmo pedido em dobro; pedido preso 180 s volta para a fila.
- Teste: `node --test supabase/functions/_shared/prospeccaoSugestao.test.ts`.

## Para colocar no ar (cada passo precisa do ok do Pedro)
1. Aplicar `20261223-0100-agente-muse-papel.sql` (so cria o valor do papel).
2. Publicar a edge function `prospeccao-sugestao`.
3. Criar o usuario em Authentication (e-mail e senha escolhidos pelo Pedro, senha so no cofre de senhas do Muse) e a linha em `pessoas` com `papel = 'agente_muse'` e `auth_user_id` do usuario (SQL, pelo Claude do PC). Nenhuma outra permissao.
4. Muse instala `ponte_muse.py`, preenche `ponte-config.json` (url, anon_key publica, e-mail, senha, freellm_chave) fora do repositorio.
5. Conferir no log do Muse e na tela da ficha da Prospeccao.

Nao entra: leitura de fotos (CNH/CRLV), caixa de e-mail, conversa de prospeccao. Foto so depois de analise e ok do Pedro.
