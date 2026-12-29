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

## Para colocar no ar (pelo GitHub, sem computador; cada passo precisa do ok do Pedro)
Atualizado 29/12/2026 (fluxo `docs/BANCO-PELO-GITHUB.md`). O PR 151 (papel `testador`) cria outro valor de papel e outras tabelas; nao toca em `agente_muse` nem em `prospeccao-sugestao`, entao nao se atrapalham.
1. Merge deste PR (so o papel `agente_muse` + a trava na funcao + testes). Depois: Actions > banco > `ensaio` e `aplicar` (entra o `20261223-0100-agente-muse-papel.sql`).
2. Publicar a edge function `prospeccao-sugestao` (Actions de funcoes / Claude do CMD). Sem isso o Muse recebe 403 e nada muda para ninguem.
3. Pedro cria o usuario em Supabase > Authentication > Add user: e-mail `muse.freellm@rbrcargo.com.br`, "Auto Confirm User", senha so no cofre de senhas do Muse.
4. Claude copia `docs/FREELLM-NO-MUSE-pessoa.sql` para `supabase/migrations` (PR curto) e o Pedro faz merge + `ensaio` + `aplicar`. (Separado do passo 1 porque o valor novo do enum so pode ser usado depois de gravado.)
5. Muse instala `ponte_muse.py` (rbr-robos, pasta MUSE-FREELLM) com a chave publica do Supabase, o login do passo 3 e as chaves das IAs gratis (cofre de senhas do Muse). Nota da tarefa no cofre muda de `rascunho` para `nova`.
6. Conferir o log do Muse e a ficha da Prospeccao.

Nao entra: leitura de fotos (CNH/CRLV), caixa de e-mail, conversa de prospeccao. Foto so depois de analise e ok do Pedro.
