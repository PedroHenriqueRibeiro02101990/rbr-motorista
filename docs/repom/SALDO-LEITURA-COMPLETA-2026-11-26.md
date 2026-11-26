# Leitura completa dos documentos da Repom: tudo sobre SALDO (26/11/2026)

Somente leitura. Nenhuma API foi chamada, nada foi alterado fora deste arquivo, nenhum segredo foi lido ou copiado
(o arquivo `repom-qa-segredos.txt` da Desktop **não foi aberto**; nas coleções Postman só li nomes de requisições, URLs e nomes de variáveis, nunca valores).
Citações entre aspas são copiadas do texto extraído dos PDFs (acentos podem aparecer sem acento por causa da extração).

## 1. Arquivos encontrados e o que foi lido

| # | Arquivo (caminho) | Páginas | Lido |
|---|---|---|---|
| 1 | `C:\Users\Aline\Desktop\credenciais repom 24112026\GUIA TÉCNICO - API REPOM FRETE 3.0 Atual.pdf` (cópia idêntica, mesmo hash, em `C:\Users\Aline\rbr-motorista\docs\repom\GUIA-API-REPOM-FRETE-3.0.pdf` e `rbr-motorista-repom\docs\repom\`) | **159** | texto das páginas 1 a 159, linha por linha; figuras vistas: p. 8 (token) e p. 155 (portal de testes). A figura da p. 156 (menu Cenários) não foi aberta |
| 2 | `C:\Users\Aline\rbr-motorista\docs\repom\API-VPR-v2.0.pdf` (cópia em `rbr-motorista-repom\docs\repom\`) = "API Vale Pedágio Repom VPR, versão 2.0, nov/2025" | **45** | texto das páginas 1 a 45, linha por linha. Figuras (fluxo p. 3 e p. 5) não abertas: o texto do PDF não indica saldo nelas |
| 3 | `C:\Users\Aline\Downloads\Manual Vale Pedágio Nov2025.pdf 1.pdf` (cópia idêntica na Desktop) = "Manual de Emissão de Vale-Pedágio" | **29** | texto das páginas 1 a 29 e **todas as telas olhadas como imagem** (pp. 3 a 29) |
| 4 | `...\Desktop\credenciais repom 24112026\API Vale-Pedágio Repom.postman_collection.json` | 12 requisições | nomes, métodos, URLs |
| 5 | `...\Desktop\credenciais repom 24112026\API Repom Frete.postman.json` | só ambiente (variáveis) | só os nomes das variáveis |
| 6 | `...\Desktop\credenciais repom 24112026\PRESTADOR OK ANTT.xlsx` | 1 aba | só cabeçalhos: é lista de placas/RNTRC; sem saldo |
| 7 | Notas do próprio repo: `docs/repom/DUVIDAS-PARA-REPOM.md`, `ESPECIFICACAO-FRETE.md`, `RODADA-QA-2026-11-24.md`, `CHECKLIST-HOMOLOGACAO.md`, `PERGUNTAS-KAREN-SEGUNDA.md`, `docs/REPOM-ENDURECIMENTO-2026-11-18.md` | , | só para a comparação da seção 4 |

**NÃO encontrados no PC nem no repo**
- **Manual de Emissão de Frete (25 páginas): não existe nesta máquina.** O único manual é o de Vale-Pedágio (29 páginas). Por isso **não posso confirmar nem corrigir** o que os resumos antigos diziam sobre as "páginas 18 a 25 do Manual de Frete" (consulta TAG, piso mínimo, solicitação de cartão, relatórios, roteiros, criação de login, movimentos, centrais). Esses temas só aparecem, em parte, no Manual de **Vale-Pedágio** (itens 2, 4 a 6, 10, 11 do sumário dele).
- Swagger/JSON da Repom: não há. O único `openapi.json` (Downloads) é da BrasilAPI, sem relação.
- E-mails e anexos da Karen: não há arquivo salvo (pasta "Arquivos do Outlook" vazia). O que a Karen disse está só nas notas do repo.
- Planilhas de teste da Repom além da lista de placas: não há.

**Sobre "nenhum manual traz API":** confirmado para o **Manual de Vale-Pedágio** (é só tela do portal). Quem traz API são o Guia Frete 3.0 e o API VPR 2.0.

## 2. Tabela de ocorrências (A = API, B = tela do portal, C = relatório do portal, D = só menção)

### 2.1 Guia Frete 3.0 (conta 9520)

| Pág. | Trecho copiado | Tipo |
|---|---|---|
| 11 (tabela de métodos, item 32) | "Consulta Método para consultar o saldo do cliente da Repom / GET/ Balance/Financial/GetByDateInicialDateFinal" | **D** (só nome; o corpo do guia não tem seção para esse método) |
| 10-11 (itens 30 e 31) | "GET/ Statement/Financial/GetByCustomerStartDateEndDate" e "GET/Statement/Accounting/GetByCustomerDateInicialDateFinal" ("relatório financeiro / contábil por data inicial e data final") | D (detalhados nas pp. 139-148, ver abaixo) |
| 4 e 85 (item 54) | "MÉTODO PARA ADICIONAR SALDO FRETE": "PATCH/ Shipping/AdvanceFreightBalanceByIdentifier/{identifier}" (envia identificador e valor a antecipar; corpo não mostrado) | A (altera, não consulta saldo) |
| 37, 58 (item 36) | "o atributo: CardNumber deverá ser enviado com valor 0. ... o sistema vai disponibilizar os valores na conta Digital." | A (emissão em conta digital; sem consulta) |
| 60-61, 64-66 | em `AccountingAdjustments` da resposta do contrato: "Description": "Saldo de Emissao de Viagem", "AdjustmentType": "Credit" / "Debit", "Taxa Ativação Cartão Debito" | A (lançamentos de **um contrato**, não saldo da conta) |
| 75-77 (itens 45-46) | `LiberaSaldo` (B, "Enviar true ou false") e na consulta `"ReleaseBalance": false`; "incluir débitos e créditos após a emissão do contrato" | A (parâmetro de tipo de movimento) |
| 83 (item 53) | "adicionar créditos e débitos no contrato emitido"; erro 113 "O tipo de movimento 6449 não é válido para o Cliente." | A |
| 87-88 (item 58) | validação do cartão: `CardValidate`, `PayCardActivationFee`, `ValueCardActivationFee` | A (valida cartão; **não** devolve saldo) |
| 96 (item 66) | "API: Liberação de Saldo ... Uma vez que o parâmetro 57 está habilitado na Repom, todas as viagens que são quitadas só serão pagas apenas quando o cliente enviar a autorização de pagamento." | A |
| 99-100 (item 71) | "A Agenda de Pagamento é configurada através do parâmetro (58) no sistema Repom ... o saldo será liberado apenas na data pré-agendada." | A/D |
| 100 (item 72) | "Pré-Pago: deve haver saldo disponível; Pós-Pago: é realizada análise de crédito para liberação de valor." e "A REPOM não tem vínculo bancário, porém é homologada pelo Banco Central e o fundo de crédito é gerido pela Edenred." | **D** (única frase do guia sobre saldo pré-pago) |
| 103-138 (itens 76-78) | faturas: `lancamentosFaturados` com `"tipoLancamento": "D"`, `"valorLancamento"`, `"saldoInicialLancamento": 849983.38`, `"saldoFinalLancamento": 846383.38` (p. 104-105); também p. 107. Métodos `GET/Statement/Billing/GetByCustomerOrder/{orderId}` e `.../GetByCustomerStartDateEndDate/{startDate}/{endDate}[/{status}]` (faturas, até 90 dias; status 0 aberto, 1 pago, 2 pago parcial, 3 atraso, 4 todas) | A (saldo inicial/final **por lançamento de um contrato**, dentro da fatura; não é consulta de saldo da conta) |
| 139 (item 79) | "Toda e qualquer movimentação financeira poderá ser consultada após a movimentação ser lançada no contrato. Todas as movimentações contábeis poderão ser extraídas após a quitação." | A |
| 139-143 (itens 80-82) | `GET /Statement/Financial/GetByCustomer` (últimos 90 dias), `.../GetByCustomerDate/{date}`, `.../GetByCustomerStartDateEndDate/{startDate}/{endDate}`; host `Repom.Relatorio.WebAPI`; saída: `financialTransactionType`, `financialTransactionTypeDescription` ("Saldo de frete"), `financialTransactionValue`, `financialTransactionDate`, `bankSlip`, `bankSlipValue`, `paymentBatchCode`, `transactionID` | A (**extrato financeiro por transação**, não saldo) |
| 143-148 (itens 83-86) | contábil: `Statement/Accounting/...` (`accountingTransactionValue`, "Estorno Provisão SEST/INSS") | A |
| 150-155 (itens 88-93) | Adiantamento Flexível: "respeitar o limite concedido por setup global"; "o valor para consumo de combustível estará disponível em cartão ou conta digital vinculado ao motorista na TicketLog"; máximo 80% | D (limite de %, não saldo) |
| 8-9 | "Mesmo que implementado os métodos existe um conjunto de parâmetros, os quais são determinados por regras de negócios. Essa configuração é realizada com o implantador responsável de cada cliente"; 48: "A configuração é realizada através do banco de dados no ato do cadastro do cliente no ambiente de homologação" | D (configuração da conta é feita pela Repom) |

Não aparecem em lugar nenhum do guia: `ControleSaldo`, `2768`, "Saldo Insuficiente", "extrato" (como função de saldo), "recarga", "depósito", "tarifa" (como saldo). A única lista de erros do guia é a do TAC-Agregado (40, 41, 43, 44, 45, 47 e 1 a 6) mais o exemplo 113.

### 2.2 API VPR v2.0 (conta 9501)

| Pág. | Trecho copiado | Tipo |
|---|---|---|
| 24-25 | `codigoStatusTag`: "1 = Ativa, 2 = Bloqueada, Cancelada = 3, Saldo Negativo = 4, 5 = Não Localizado, 6 = Parceiro Não Autorizado" | A (saldo **da TAG na operadora**, não da conta VPR) |
| 28 | `numeroCartao`: "Número do cartão para carga do Vale-Pedágio. Em desuso devido à obrigatoriedade de carga via TAG." | A |
| 32, 40-41 | `valor` "Valor total do pedágio"; `dataDescarga` "utilizado apenas para carga em cartão" | A (valor da viagem, não saldo) |
| 37 | cancelamento: "cada OSA define seu próprio limite máximo para cancelamento" | D (limite de prazo) |

Nenhuma ocorrência de saldo da conta, extrato, crédito, débito, recarga ou limite financeiro. Endpoints do documento: Token (roteirização e viagem), `POST /Api/Rota`, `GET /api/rota`, `POST /Api/Roteiro`, `GET .../RepomVeiculo/tags/placa`, `POST .../RepomViagem/ValePedagio`, `POST .../CancelaViagem`, `POST .../ID?ID=`. Códigos de erro vistos: 347, 325, 205. **Nenhum** é de saldo.

Coleção Postman VPR (não está no PDF): tem também `GET {{baseUrl}}/api/RepomViagem/ProcessoCodigoCliente?processoCodigoCliente=` e `GET {{baseUrl}}/api/RepomRelatorio/Relatorio?inicio=&termino=` ("Consulta Viagens por período"). Sem exemplos de resposta e sem os termos saldo/extrato/balance. **Não é saldo**.

### 2.3 Manual de Emissão de Vale-Pedágio (conta 9501)

| Pág. | Trecho / o que a imagem mostra | Tipo |
|---|---|---|
| 4 | "Na tela inicial, será possível verificar: Dados do Cliente, Dados do Usuário, **Saldo disponível**, Menu para ações: Viagens, Relatórios, Roteiros, Cadastros, Usuários e Consulta TAG." A imagem mostra a caixa "**Saldo disponível para emissão de Vale Pedágio** / Saldo" e o menu com "Gestão de Cartões" | **B** |
| 27 | "Clique na opção Relatórios > Vales Pedágio Emitidos ... para possíveis conciliações ... Confira aqui como visualizar o relatório de Extrato." A imagem mostra o menu: "Vales Pedagio Emitidos", "Descarga de Cartão", "**Relatório de Extrato VPR Pré-Pago**" | **C** |
| 28 | imagem do "Relatório de Extrato VPR": filtro "Data Inicial / Data Final (dd/mm/aaaa)" + "Pesquisar"; tabela **Data, Saldo Inicial, Crédito, Débito, Saldo Final**; botões "Voltar" e "Exportar Excel" (exemplo com valores de 06/2025) | **C** |
| 3, 5-26, 29 | jornada, Consulta TAG, cadastros, roteiros, emissão, cancelamento, comprovante, centrais (WhatsApp 4020-8203 empresas; 4020-8201 terceiros): **sem saldo** | , |

## 3. O que já se sabia do QA, contra os documentos

| Observação do QA | O que os documentos dizem |
|---|---|
| Adiantamento > 0 falhou por "Saldo Insuficiente" na 9520 | Guia p. 100: "Pré-Pago: deve haver saldo disponível; Pós-Pago: ... análise de crédito". **Consistente**, mas o texto "Saldo Insuficiente" e qualquer código para ele **não constam**. Também não consta como colocar saldo de teste. |
| Quitação e PaymentAuthorization bloqueadas pelo erro 2768 (ControleSaldo da 9520 não configurado) | **"2768" e "ControleSaldo" não constam em nenhum documento.** O que consta: a configuração da conta é feita pela Repom (pp. 8-9, 48) e há parâmetros numerados ligados por ela: 57 (autorização), 58 (agenda), 156 (TAC-Agregado). Ou seja, "configuração que só a Repom faz" é coerente, mas o significado do 2768 vem só da Karen (nota do repo), não do material. |
| Saldo pré-pago do VPR na tela inicial e no relatório "Extrato VPR Pré-Pago" | **Confirmado pelo Manual**, p. 4 (B) e pp. 27-28 (C), com os campos Saldo Inicial, Crédito, Débito, Saldo Final. |
| (nota do repo) Karen, 13/11, passou fora da documentação: `GET {Relatório}/Balance/Financial/GetByDateInicialDateFinal/{AAAA-MM-DD}/{AAAA-MM-DD}` | Os PDFs só trazem o **nome** `Balance/Financial/GetByDateInicialDateFinal` (Guia p. 11). Os trechos `{datas}` e o host `Repom.Relatorio.WebAPI` são consistentes com os métodos de Statement (pp. 139-148), mas **o formato de data e o host do Balance não estão escritos para o Balance**. No QA, esse caminho e o de Statement deram HTTP 401 com o token do Frete (RODADA-QA-2026-11-24). O ambiente Postman do Frete traz as variáveis `userFinan`, `passFinan`, `tokenFinan` (só nomes lidos), o que sugere login financeiro separado; **nenhum texto do guia diz isso**. |

## 4. Conclusões, uma por conta

### (a) Frete 9520: existe API de saldo?
- **Existe só como nome, sem especificação: "consta apenas na tabela de métodos".**
- Endpoint: `GET /Balance/Financial/GetByDateInicialDateFinal` (Guia p. 11, item 32, tipo "Consulta", "consultar o saldo do cliente da Repom").
- Método HTTP: GET (da tabela). Parâmetros: o nome sugere data inicial e final, mas **não consta** formato, posição na URL ou host.
- Campos de requisição: **não consta**. Campos de resposta: **não consta**. Exemplo: **não consta**.
- Código de erro de saldo: **não consta** (nem 2768, nem "Saldo Insuficiente").
- O mais próximo que o guia traz com números de saldo: (1) `saldoInicialLancamento`/`saldoFinalLancamento` por lançamento dentro do detalhamento de fatura (pp. 104-107, método `GET /Statement/Billing/GetByCustomerOrder/{orderId}`, só faturamento automático) e (2) extrato financeiro por transação (`Statement/Financial/...`, pp. 139-143). Nenhum é "saldo atual da conta".

### (b) VPR 9501: existe API de saldo?
- **Não consta.** O API VPR 2.0 (45 páginas) não tem endpoint de saldo, extrato, crédito, débito ou limite. A coleção Postman só tem "Consulta Viagens por período" (`/api/RepomRelatorio/Relatorio`), que lista viagens e não está documentada no PDF.

### (c) O que os documentos oferecem no lugar, e ControleSaldo
- **Saldo VPR pré-pago:** só pelo portal. Tela inicial ("Saldo disponível para emissão de Vale Pedágio", Manual p. 4) e relatório **Relatórios > Relatório de Extrato VPR Pré-Pago** (pp. 27-28: Data, Saldo Inicial, Crédito, Débito, Saldo Final, com "Exportar Excel"). Não há e-mail, alerta nem limite documentados.
- **Saldo do Frete:** só a menção do método Balance (acima), o pré-pago/pós-pago (p. 100) e o extrato financeiro/contábil por API (pp. 139-148). Nada diz como ver o saldo no portal do Frete.
- **Cobrança:** faturas por boleto (pp. 103-138): "Volume Frete", "Volume VPR", taxas, mensalidade, "ATIVACAO CARTAO".
- **ControleSaldo e erro 2768: não consta em nenhum documento lido.**
- Limite de leitura: Manual de Frete (25 p.) ausente, e nenhum e-mail da Karen está salvo; pode haver resposta sobre saldo neles.

## 5. Perguntas para a Karen (WhatsApp)

1. Karen, para a conta 9520: a consulta de saldo `Balance/Financial/GetByDateInicialDateFinal` funciona com o mesmo login do Frete ou precisa de um login financeiro à parte? Pode mandar um exemplo da resposta (quais campos vêm)?
2. O erro 2768 ("controle de saldo não configurado") na 9520: o que precisa ser ligado e vocês fazem isso aí? Dá para ligar no QA?
3. No QA da 9520, quanto saldo existe e como colocamos crédito de teste? Em produção a conta é pré-paga ou pós-paga?
4. Para a conta 9501 (vale-pedágio): existe alguma forma de ver o saldo pré-pago por API ou só pelo portal (tela inicial e relatório "Extrato VPR Pré-Pago")? O `/api/RepomRelatorio/Relatorio` traz saldo ou só as viagens?
5. Pode nos mandar o Manual de Emissão de Frete (25 páginas) e confirmar qual versão do Guia do Frete é a atual (o nosso é de setembro/2023)?
