# Mudanças no banco pelo GitHub (sem o computador do Pedro)

## Como funciona
1. Eu escrevo a migration em `supabase/migrations/AAAAMMDD-HHMM-assunto.sql` e o desfazer em `supabase/rollback/rollback-<mesmo nome>.sql`, num PR.
2. No PR o GitHub só **confere** os arquivos (nome, rollback, sem chave dentro). Não toca no banco.
3. O Pedro faz o merge (app do GitHub).
4. O Pedro abre **Actions > banco > Run workflow** (pelo navegador do celular) e escolhe a ação. **Esse toque é a aprovação:** nada é aplicado sem ele.
   - `ensaio`: roda tudo numa transação e desfaz. Mostra se daria erro.
   - `aplicar`: ensaia tudo de novo e, só se passar, grava na ordem e anota em `public.migracoes_aplicadas`. Se algo falhar, nada fica gravado.
5. Eu aviso no chat o que está pendente e qual ação tocar.

Funciona com o repositório público **ou privado no plano grátis**. (Conferido na [documentação do GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments): em plano grátis, "revisor obrigatório" e segredos de ambiente só existem em repositório público, por isso o fluxo não usa nenhum dos dois.)

Histórico antigo (aplicado à mão) está em `supabase/migrations/_baseline.txt` e nunca roda de novo. A `20261125-0100-leituras-pendentes.sql` está lá mas **não foi aplicada** no banco (decisão pendente).

## Configuração única (pelo celular, ~10 min, sem computador)
1. **Token do Supabase:** supabase.com/dashboard/account/tokens > Generate new token, nome `github-migrations`. Copie (aparece uma vez). Dá acesso à sua conta Supabase: nunca cole em chat.
2. **GitHub > rbr-motorista > Settings > Secrets and variables > Actions > New repository secret:** nome `SUPABASE_ACCESS_TOKEN`, valor = o token.
3. **Primeira vez:** Actions > banco > Run workflow > ação `iniciar`. Cria a tabela de controle.

## Primeiro uso previsto
PR 146 (validar e-mails na nuvem): depois do merge, `ensaio` e então `aplicar` para `20261223-1000-validar-emails-nuvem.sql`.

## Cuidados
- Migration já aplicada não é editada: crie outra. Se o arquivo mudar, o script só avisa.
- O ensaio roda todas as pendentes juntas, na ordem, numa transação só; uma enxerga a anterior.
- Quem tem permissão de escrita no repositório consegue ler o segredo por um workflow novo numa branch (em repositório grátis não dá para travar isso). Hoje só você e as sessões do Claude escrevem. Não dê acesso de escrita a mais ninguém sem pensar, e troque o token se suspeitar.
- Rollback: rodar o arquivo de `supabase/rollback/` (peça no chat; eu aplico pelo mesmo caminho).

## Testado
Em Postgres 16 descartável (fora do banco da RBR): iniciar, ensaio sem gravar nada, aplicar na ordem (uma com e outra sem begin/commit, uma dependendo da outra), segunda execução sem nada novo, e migration quebrada que não deixa nada gravado nem deixa a seguinte rodar. Ainda não rodado contra o Supabase real: a API de gerenciamento é a parte não verificada, por isso o 1º uso é `iniciar`/`ensaio`.
