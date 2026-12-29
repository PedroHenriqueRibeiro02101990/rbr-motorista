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

## Para colocar no ar (pelo celular, sem computador; cada toque do Pedro e a aprovacao)
Atualizado 29/12/2026 sobre a main com os PRs 157-163. A migration agora e `20261230-1300-agente-muse-papel.sql` (so cria o valor do papel). O trigger novo `trg_pessoas_vinculo_login` (20261230-1200) so barra gravacao direta pela tela/API; a acao abaixo roda como dono do banco, entao passa. `agente_muse` nao aparece em nenhuma regra de `prospeccao_liberados` nem de caixa por pessoa: sem pessoa de gestor/comercial, ele nao tem caixa nem tela.
1. Merge deste PR no app do GitHub.
2. Actions > `banco` > `aplicar` (grava o valor do papel; qualquer outra migration pendente entra junto, na ordem).
3. Actions > `funcoes` > funcao `prospeccao-sugestao`, commit = o do merge, `ensaio` e depois `publicar` (versao_no_ar = a que o ensaio mostrou).
4. Supabase > Authentication > Add user: `muse.freellm@rbrcargo.com.br`, "Auto Confirm User", senha forte so no cofre de senhas do Muse.
5. Actions > `ligar-muse` > `ligar` (cria a linha em `pessoas` com papel `agente_muse` e liga ao login; `ver` mostra o estado; `desligar` tira). Separado do passo 2 porque o valor novo do enum so pode ser usado depois de gravado.
6. Muse instala `ponte_muse.py` (rbr-robos, pasta MUSE-FREELLM) com a chave publica do Supabase, o login do passo 4 e as chaves das IAs gratis (cofre de senhas do Muse). Nota da tarefa no cofre: de `rascunho` para `nova`.
7. Conferir o log do Muse e a ficha da Prospeccao.

Nao entra: leitura de fotos (CNH/CRLV), caixa de e-mail, conversa de prospeccao. Foto so depois de analise e ok do Pedro.
