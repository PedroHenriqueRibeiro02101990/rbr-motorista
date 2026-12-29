# E-mail enviado por pessoa: publicar e ligar pelo celular

O robô e as pessoas têm modos de teste separados:

| Quem envia | Liga em | Modo teste |
|---|---|---|
| Robô de prospecção | `PROSPECCAO_ENVIO_LIBERADO` | `PROSPECCAO_MODO_TESTE` |
| Pessoa (ficha e Conversas) | `PROSPECCAO_ENVIO_FICHA_LIBERADO` | `PROSPECCAO_MODO_TESTE_PESSOA` |

Em teste, o e-mail vai só para `prospeccao_destinos_teste`. As duas nascem em teste. Resposta automática e texto que nasceu do robô seguem sempre a chave do robô, mesmo aprovados na tela.

## Ordem de publicação
1. Actions > **banco**: `ensaio` e `aplicar` (migrations `20261230-1100` e `20261230-1200`).
2. Actions > **funcoes**: `prospeccao-enviar-ficha` (é a que Conversas e a ficha usam).
3. Actions > **funcoes**: `prospeccao-enviar` (respostas da fila antiga). Pode ficar para depois: enquanto não for publicada, essas respostas seguem a chave do robô, como hoje.

Se a ordem for trocada nada sai para cliente por engano: função nova sem a chave no banco fica em teste, e função antiga com o banco novo segue a chave do robô.
`prospeccao-ler`, `prospeccao-agente` e `prospeccao-analista` não precisam ser publicadas.

## Ligar
Actions > **chaves-equipe** > Run workflow, na branch `main`:
1. `1 - ligar em teste`. Mande um e-mail por Conversas e confira que chegou com `[TESTE]` no endereço de teste.
2. `2 - tirar do teste (vai para o cliente)`. A partir daqui a equipe responde cliente de verdade.

Para voltar atrás: `voltar para teste` ou `desligar`. `ver` só mostra o estado. A ação não alcança nenhuma chave do robô.
