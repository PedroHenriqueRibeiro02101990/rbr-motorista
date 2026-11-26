# Repom nos botões da Fiscal: fornecedores por operação (26/11/2026)

Nada foi emitido em produção. `REPOM_PRODUCAO_LIBERADA` não existe no Vault (desligado). Nada do efrete/NSPEDAGIO foi migrado ou alterado.

## Item 0. O que existia (6 linhas)
1. Na aba Fiscal e na etapa CIOT da operação havia **cartões separados por fornecedor**: `CiotEfrete` (efrete), `CartaoVpo` (NSPEDAGIO) e `CartaoFiscalManual` (modo fiscal manual V3, o de produção). **Não havia seletor de fornecedor** nem tela que chamasse a Repom.
2. As funções `repom-vpo`, `repom-frete`, `repom-status` e `repom-saldo` existiam (as três primeiras só no repo), sem nenhum botão.
3. `operacao_ciot_vpo` (uma linha por operação: `vpo_idvpo`, `vpo_valor`, `ciot` 12 + `ciot_verificador` 4, `ciot_origem`) é de onde o MDF-e lê IDVPO e CIOT; `emitir-mdfe` já aceita `ciot_origem = rbr_repom` (CIOT preenchido à mão).
4. `documentacao_operacao` guarda CT-e/MDF-e; `eventos_fiscais_operacao` é a trilha fiscal (origem só `manual` ou `automatico`); `auditoria_log.entidade_id` é uuid.
5. A emissão do vale gravava o IDVPO na operação (só em produção); o CIOT da Repom **não** gravava: corrigido.
6. Faltavam: cadastro de fornecedores, escolha por operação, interruptor visível na tela, janela de confirmação ligada, registro manual com PDF e o botão de pagamento com o aviso do 2768.

## O que foi ligado
- **Cadastro:** `fornecedores_fiscais` (NSPEDAGIO e Repom 9501 atendem VPO; efrete e Repom 9520 atendem CIOT e pagamento do frete) e `operacao_fornecedores` (escolha por operação). Padrão global editável em `parametros_sistema` (agora **Repom**). Regra dura no banco, no contrato e nas funções: VPO nunca pela 9520 e CIOT nunca pela 9501. Cada escolha e cada mudança de padrão vão para `auditoria_log`; depois de emitido não troca sem cancelar. Documento já emitido continua apontando para quem emitiu. Novo fornecedor no futuro = um adaptador + uma linha no cadastro.
- **Contrato de adaptador** (`_shared/fornecedorFiscal.ts`): `vpo` (TAG, emitir, consultar, cancelar), `ciot_frete` (emitir, consultar, cancelar, pagamento) e `saldo`. efrete e NSPEDAGIO entram como `cartao_legado` (seus cartões homologados, intactos); Repom como `api`.
- **Painel "Fornecedores fiscais (VPO e CIOT)"** na Fiscal e na operação, com a ordem CT-e, VPO, CIOT, MDF-e (cada um só habilita com o anterior). Repom VPO: Consultar TAG, prévia, janela de confirmação (operação, placa, TAG, valor, conta 9501), emitir, consultar e Cancelar com contagem de 15 min. Repom CIOT: contrato padrão, conta digital (`CardNumber 0`), adiantamento da operação, assíncrono (consulta até 30 s sem reemitir), CIOT 12+4 gravado na operação (só em produção), cancelar em até 24 h. Erro 316 e demais erros aparecem em português simples e só o botão manual tenta de novo.
- **Saldo antes de emitir:** bloqueia se insuficiente, pede confirmação explícita se desconhecido (auditoria).
- **Interruptores:** QA funciona inteiro com faixa "Ambiente de teste". Produção só com `REPOM_PRODUCAO_LIBERADA`; sem ele a faixa diz "Emissão pelo ERP desligada: emita no portal da Repom e registre aqui" e o formulário manual abre sozinho. Limite de 1 vale e 1 contrato por dia (`REPOM_LIMITE_EMISSAO_DIA`), uma emissão por vez, TAG apta obrigatória.
- **Registro manual (portal):** IDVPO de 20 dígitos, código da viagem, valor, CIOT de 16 dígitos, PDF do comprovante (bucket privado `repom-comprovantes`), quem e quando. Grava em `operacao_ciot_vpo` como a emissão pela API (CIOT com `ciot_origem = rbr_repom`), em `repom_registros_manuais`, `eventos_fiscais_operacao` e `auditoria_log`. Testado no banco de produção dentro de uma transação desfeita: formatos inválidos recusados, gravação correta, troca bloqueada depois de emitido.
- **Pagamento do saldo:** o botão mostra "Aguardando a Repom configurar o controle de saldo da conta 9520" (quitação e autorização bloqueadas pelo 2768) e permite "Registrar pagamento feito no portal" (data, valor, comprovante), sem chamar a API.
- **Trilha:** toda emissão, cancelamento e pagamento pela Repom grava `eventos_fiscais_operacao` e `auditoria_log`.

## O que NÃO está pronto
- **Esteira real no QA: não executada.** As funções exigem sessão de gestor e eu não tenho login nem posso criar usuário. A esteira completa foi provada com a Repom simulada (`esteiraRepomMock.test.ts`: VPO emitir, consultar, cancelar; contrato com CIOT e adiantamento zero, um POST só, consultar, cancelar; MDF-e bloqueado; troca bloqueada; sem segredo no front). Por regra, isso não basta para GO.
- **CIOT pela Repom de prestador pessoa física:** o contrato só é montado se os impostos (SEST/SENAT/INSS/IRRF) estiverem definidos; essa regra é pendência com o Alan. Para prestador PJ monta normalmente.
- **Roteiro e percurso da Repom e filial** são digitados na tela (copie do portal, em Roteiros > Consultar roteiros), porque o ERP ainda não guarda o roteiro da rota por operação.
- **Quitação e autorização de pagamento (2768):** só a Repom configura.
- O front novo está no branch, **não publicado** (nada de deploy de produção do gestor). As funções (`repom-vpo`, `repom-frete`, `repom-status`, `repom-saldo`) estão publicadas com as travas desligadas.
