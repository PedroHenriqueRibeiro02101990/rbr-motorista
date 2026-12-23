# Mudanças no banco pelo GitHub (sem o computador do Pedro)

## Como funciona
1. Eu escrevo a migration em `supabase/migrations/AAAAMMDD-HHMM-assunto.sql` e o rollback em `supabase/rollback/rollback-<mesmo nome>.sql`, num PR.
2. No PR o GitHub só **confere** os arquivos (nome, rollback, sem chave dentro). Não toca no banco.
3. O Pedro faz o merge no celular (app do GitHub).
4. O job **aplicar** abre e **espera a aprovação do Pedro** (notificação no celular: "Review deployments > producao > Approve").
5. Aprovado, ele **ensaia** cada migration (roda e desfaz). Se todas passarem, aplica na ordem e anota na tabela `public.migracoes_aplicadas`. Se alguma falhar, nada é gravado.

Histórico antigo (aplicado à mão) está em `supabase/migrations/_baseline.txt` e nunca roda de novo. A `20261125-0100-leituras-pendentes.sql` está lá mas **não foi aplicada** no banco (decisão pendente).

## Configuração única (tudo pelo celular, ~10 min, sem computador)
1. **Token do Supabase:** supabase.com/dashboard/account/tokens > Generate new token, nome `github-migrations`. Copie (aparece uma vez). Ele dá acesso à sua conta Supabase: nunca cole em chat.
2. **GitHub > repositório rbr-motorista > Settings > Environments > New environment**, nome `producao`.
   - Marque **Required reviewers** e escolha só você. Salve.
   - Em **Environment secrets** > Add secret: nome `SUPABASE_ACCESS_TOKEN`, valor = o token.
   - Se "Required reviewers" não aparecer (repo privado em plano grátis não tem), **não ligue o passo 4**: me avise.
3. **Primeira vez:** Actions > banco > Run workflow > ação `iniciar` > aprovar em `producao`. Cria a tabela de controle.
4. **Ligar o automático:** Settings > Secrets and variables > Actions > Variables > `MIGRACOES_LIGADO` = `sim`. (Sem isso, merge nunca aplica nada; só o botão manual aplica.)

## Primeiro uso previsto
PR 146 (validar e-mails na nuvem): depois do merge, o job aplica `20261223-1000-validar-emails-nuvem.sql`.

## Cuidados
- Migration já aplicada não é editada: crie outra. Se mudar, o script só avisa.
- O ensaio não enxerga o efeito de uma migration sobre a seguinte: se uma depende da anterior, aplique uma por vez.
- O token do Supabase vale para a conta toda: ambiente `producao` com revisor obrigatório é a trava. Se o repo ficar privado em plano sem revisores, a trava some; ver a decisão no chat.
- Rollback: rodar o arquivo de `supabase/rollback/` (pelo mesmo caminho, depois de pedir).
