# Validação de e-mails na nuvem (robô `validar_emails`)

Substitui a etapa E6 do garimpo do PC. Roda no Supabase (Edge Function + pg_cron), sem depender de computador ligado.

- **O que faz:** pega o `melhor_email` de `prospeccao_base` que ainda não tem `email_verificado` (gigantes e maior nota primeiro, só com MX), confere no QEV (95/dia) e, se faltar cota ou falhar, na Verifalia (24/dia), e grava o resultado.
- **Quando roda:** job `central-validar-emails`, de hora em hora das 8h às 19h (São Paulo), só se `CENTRAL_VALIDAR_EMAIL_NUVEM = "sim"`. Nasce `"nao"`.
- **Cota:** compartilhada com o PC. `central_uso.usado` é do PC; `usado_nuvem` é da nuvem; vale a soma. A cota é reservada antes da chamada e devolvida se ela falhar.
- **Memória:** `central_email_validacao` guarda o resultado por e-mail. Se o CSV do PC for reimportado e apagar `email_verificado`, a próxima rodada copia de volta sem gastar cota. `radar_gravar_linhas_base` não foi alterada.
- **E-mail inválido:** igual ao que a importação do PC faz: tira o `melhor_email` e volta ao e-mail da Receita, se não for de contador.
- **Não rodar em dobro:** (1) trava `central_trava` (uma rodada por vez, expira sozinha); (2) antes de ligar, as chaves QEV/Verifalia saem do `chaves.txt` do PC, que então pula a etapa.
- **Chaves:** Vault, `PROSPECCAO_QEV_KEY`, `PROSPECCAO_VERIFALIA_USER`, `PROSPECCAO_VERIFALIA_PASS`. Nunca em código, log ou resposta.
- **Tela:** o cartão aparece na Mesa de despacho da Central (Nuvem, liga/desliga, última rodada e resultado). Aviso "está parado" se ligado e sem rodada há mais de 3 h no horário de trabalho; resultado que começa com `erro` também acende aviso. Os limites mostram PC + nuvem.
- **Teste sem gastar cota:** `{"simular": true}` na função lista os próximos e a cota, sem chamar fornecedor. Os testes de lógica (`_shared/validarEmails.test.ts`) usam fornecedores falsos.
- **Fora desta entrega:** aviso por e-mail/WhatsApp quando parar (hoje só na Central).
- **Rollback:** `supabase/rollback/rollback-20261223-1000-validar-emails-nuvem.sql` (não desfaz o que já foi gravado em `prospeccao_base`).
