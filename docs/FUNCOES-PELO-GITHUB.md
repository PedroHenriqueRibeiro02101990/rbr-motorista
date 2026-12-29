# Publicar Edge Function pelo celular (sem o notebook)

Mesmo modelo do "banco": ação manual no GitHub. Arquivo: `.github/workflows/funcoes.yml` (+ `scripts/funcoes.mjs`).

## Como usar
GitHub > Actions > **funcoes** > Run workflow (navegador do celular), na branch `main`:
1. `funcao`: nome (ex.: `validar-emails`). `commit`: os 7+ primeiros caracteres do commit da main que tem o código. `acao`: **ensaio**.
2. O resumo do ensaio mostra a **versão no ar**, o `verify_jwt`, os arquivos e o último commit que mexeu na função.
3. Rode de novo com `acao = publicar` e `versao_no_ar` = a versão que o ensaio mostrou (função nova: `0`).

## Travas
- Só publica commit que está na **main** (código revisado/mesclado).
- Recusa se a versão no ar for diferente da informada (alguém publicou no meio).
- Mantém o `verify_jwt` que está no ar (lido antes e conferido depois; se mudar, a ação falha e avisa). Função nova nasce com `verify_jwt` ligado.
- **Bloqueadas:** `emitir-*`, `cancelar-*`, `eventos-fiscais`, `sincronizar-documentos-fiscais`, `enviar-averbacao*`, `repom-*`, `efrete-*`, `nspedagio-*` e qualquer nome com pagamento, pix, cobrança, boleto ou ciot. Essas só saem pelo Claude do CMD com aprovação do Pedro.
- Uma função por vez; fila única (`concurrency`).

## Token novo (configuração única, ~5 min)
O token do banco tem só **Database**; esta ação precisa de outro, **com nome separado**:
1. supabase.com/dashboard/account/tokens > gerar novo token, nome `github-funcoes`, escopo **só o projeto ERP RBR**.
2. Permissão: grupo **Application services** > **Edge Functions** > **Read and write**. Nenhuma outra. (Cobre "Get a function" e "Deploy a function"; fonte: [Personal Access Tokens](https://supabase.com/docs/guides/platform/personal-access-tokens).)
3. GitHub > repositório > Settings > Secrets and variables > Actions > New repository secret: nome **`SUPABASE_FUNCOES_TOKEN`** (não reaproveite o do banco).
4. Se der erro 401/403 no primeiro ensaio, a permissão ficou faltando.

## Custo de publicar este arquivo na Vercel
`workflow_dispatch` só aparece com o arquivo na **main**; então este PR precisa ser mesclado antes. O merge dispara a Vercel, mas gestor, motorista e agenciador usam `ignoreCommand` (`git diff HEAD^ HEAD -- . ../shared`) e pulam: nenhum deles publica. O `efrete-proxy` pode fazer uma publicação sem mudança de código (a configuração de ignorar dele não foi verificada). Depois, cada execução desta ação **não** mexe na Vercel.

## Limites
- Não testado contra o Supabase real: `GET .../functions/{slug}` foi testado com um servidor falso; o `supabase functions deploy --use-api` só roda de verdade no 1º uso. Por isso o 1º uso deve ser uma função de baixo risco (ex.: `validar-emails`, flag desligada).
- Não publica segredos (Vault/Edge secrets) nem mexe em cron; migrations seguem pela ação `banco`.
