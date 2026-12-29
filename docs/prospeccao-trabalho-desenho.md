# Prospecção no Comercial: desenho (19/12/2026)

**Ideia:** não copiar as 66 mil empresas. A aba usa `prospeccao_base` como está (site, WhatsApp, melhor e-mail, nota) e guarda só o que o comercial faz.

## Telas (menu Comercial: Prospecção, Cotações, Clientes, Relatório)
- **Trabalho** (vendedor e gestor): minha fila (retorno vencido primeiro), sugeridas do dia pela nota com filtro de estado, cidade e segmento, botões Ligar / WhatsApp / E-mail, resultado da ligação, anotação, "Pegar" (reserva) e "Devolver". Só vira lead depois de uma conversa registrada; daí segue para a cotação.
- **Controle** (só gestor): ligações, conversas e leads por pessoa, empresas livres, lista "não contatar"; atalhos para Radar (robôs, e-mail desligado, respostas, saúde do envio), Robôs e Para ligar.

## Tabelas novas
`prospeccao_trabalho` (uma linha por empresa reservada/trabalhada), `prospeccao_toques` (histórico, só entra linha), `prospeccao_nao_contatar` (CNPJ, telefone, e-mail). Nada em `prospeccao_base`, `prospeccao_empresas` ou `leads` é alterado. Rollback em `supabase/rollback/`.

## Acesso (tudo por função `prospeccao_trab_*`; as tabelas ficam fechadas)
- Vendedor (papel comercial) vê só a fila dele e as livres. Gestor vê tudo. Auditor só lê. Outros papéis: nada.
- Flag `PROSPECCAO_TRAB_LIBERADA` = "nao": só o Pedro vê (em teste). "sim" libera gestor e comercial.
- Reserva atômica (dois vendedores não pegam a mesma). Máximo de 30 reservadas por pessoa; reserva sem toque por 7 dias volta para a fila.

## LGPD e horário
- "Pediu para não ser contatado" fecha a empresa, o CNPJ e os telefones dela para sempre. E-mails e domínios da `prospeccao_bloqueio` não entram. Clientes atuais, empresas do robô (`ja_na_lista`) e carga restrita não entram.
- Ligar: segunda a sexta, 9h às 18h (parâmetros). A tela avisa fora do horário; o registro não é bloqueado. **Confirmar a regra com o jurídico antes de abrir a lista inteira.**
- Nenhum envio automático. Envio de e-mail dos robôs continua desligado.

## Fora deste PR (decisões de 19/12 a fazer em seguida)
Quadro único do lead à operação (Prospecção, Em conversa, Criar cotação, Enviada, Negociação, Ganha/Perdida com motivo); Cotações e Quadro numa tela; botão "+ Nova cotação" no Quadro, no card da Prospecção e na ficha do cliente; cliente existente entra por Clientes (já marcado na fila para ninguém ligar); cliente parado há mais de 30 dias em "reativar". O botão "Virou lead" hoje leva para `/cotacao` (a cotação ainda não lê o lead).
