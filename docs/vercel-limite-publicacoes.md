# Vercel: como não estourar o limite de 100 publicações por dia

Plano grátis (Hobby): 100 publicações por dia no time. São 5 projetos ligados ao mesmo repositório
(rbr-gestor, rbr-motorista, rbr-agenciador, rbr-calculadora, efrete-proxy), então cada push podia gastar até 5.

## O que mudou (vercel.json dos 5 projetos)
- `git.deploymentEnabled`: só a `main` e branches que começam com `preview/` publicam. Qualquer outra
  branch (as `claude/...`) nem cria publicação. Documentação: https://vercel.com/docs/project-configuration/git-configuration
- efrete-proxy ganhou `ignoreCommand` (já existia nos outros 4): só publica se algo em `vercel/efrete-proxy` mudou.

## Pedir prévia quando precisar
Criar a branch com o nome `preview/assunto`. Ela ganha prévia; as outras não.

## Limite que continua
Na `main`, os projetos sem mudança ainda aparecem como publicação cancelada pelo "ignored build step",
e isso pode contar para a cota. Se ainda incomodar: desligar a integração Git dos 5 projetos e publicar
pelo GitHub Actions só o que mudou (não implementado; precisa de token da Vercel como segredo).
