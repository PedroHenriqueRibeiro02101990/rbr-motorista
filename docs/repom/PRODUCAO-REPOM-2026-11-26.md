# Repom em produção: preparação para a primeira operação real (26/11/2026)

Nada foi emitido, cadastrado, comprado nem cancelado. Nenhum segredo foi lido (só os NOMES dos segredos do Vault).

## Item 0. O que o repo já tinha de Repom (5 linhas)
1. Existem as funções `repom-vpo` (vale 9501), `repom-frete` (contrato, CIOT, pagamento 9520), `repom-pedagio-rota`, `repom-status` e `calcular-cotacao-rota`, todas com `verify_jwt` e só `gestor_rbr`, travas nascendo desligadas, limite diário e estado gravado antes de enviar.
2. Já havia no código o saldo da 9520 como "devolve o que vier" (`consultar_saldo`), sem tela, sem leitura do formato e sem login financeiro.
3. Não havia NENHUMA tela de emissão da Repom: o gestor só tinha "Dados para a Repom (copiar)" e o cálculo de pedágio.
4. Os segredos de produção (`REPOM_FRETE_*`, `REPOM_VPR_*`) já existem no Vault (só os nomes; não sei se os valores são os reais). `REPOM_AMBIENTE` está em qa.
5. Achei e corrigi dois riscos: `repom-vpo`/`repom-pedagio-rota` liam sempre o login de produção, e `repom-qa-teste` tinha fallback para o login de produção do 9501. Agora QA lê só `REPOM_QA_*` e produção só `REPOM_*`.

## Item 1. Saldo pela API
- **9520 Frete:** só existe o NOME do método no guia (`GET /Balance/Financial/GetByDateInicialDateFinal`). Sem formato, host, campos, exemplo. No QA já deu HTTP 401 com o login do Frete (RODADA-QA-2026-11-24); não gastei mais chamadas. A função responde **"Saldo por API ainda não configurado"** até duas coisas acontecerem: a Karen informar o formato/login e o leitor `interpretarSaldoFrete` (`_shared/repomSaldo.ts`, a ÚNICA camada a ajustar) ser preenchido, e o segredo `REPOM_FRETE_SALDO_API_CONFIRMADA` ficar "sim". Nunca inventa campo.
- **9501 VPR:** não há API de saldo. Só saldo manual (tela do portal e relatório "Extrato VPR Pré-Pago").
- Login financeiro separado (opcional, ainda não criado): `REPOM_FRETE_FIN_USUARIO`, `REPOM_FRETE_FIN_SENHA`, `REPOM_FRETE_FIN_TOKEN` (em QA: `REPOM_QA_FRETE_FIN_*`). Só o Relatório usa; o resto do Frete continua no login normal.
- Para ver o formato real (resposta crua) sem mexer em código: ação `consultar_saldo` da `repom-frete` (já existia), com `dados: {inicio, fim}` em AAAA-MM-DD, depois que a Repom liberar o login.

## Item 2. Tela e função "Saldo Repom"
- Função `repom-saldo` (publicada, trava `REPOM_SALDO_LIBERADA` ausente = 503 "Consulta de saldo Repom desligada"; sem login responde 401). Devolve por conta: saldo, moeda, consultado_em, ambiente, origem (api ou manual). Cache de 60 s; "Consultar saldo" força nova consulta no máximo 1 vez a cada 15 s.
- Tela: **Financeiro > aba "Saldo Repom"** (dinheiro da operação). Duas linhas (Frete 9520 e Vale-pedágio 9501) com saldo, data/hora, botão "Consultar saldo", aviso de ambiente (QA = "valor de teste"), estados de carregando, erro simples e "a API não informa saldo desta conta". Campo "Saldo conferido no portal" (gravado em `repom_saldo_manual` e `auditoria_log`, com quem digitou e quando; aparece como "informado manualmente"). Campo extra "Saldo no portal (só para comparar)" que mostra a diferença na tela e não grava.
- Migration `20261126-1300-repom-saldo-manual.sql`: **aplicada** (aditiva, tabela nova, RLS só gestor lê).

## Item 3. Alerta antes de emitir
Em `repom-vpo` (emitir vale, conta 9501) e `repom-frete` (emitir contrato = adiantamento; autorizar pagamento e quitar, conta 9520): usa o saldo conhecido (consulta da API de até 10 min ou valor digitado de até 24 h; não chama a Repom de novo). Saldo menor que o valor: **bloqueia** com "Saldo insuficiente na conta 9501: faltam R$ x". Saldo desconhecido: responde 409 pedindo confirmação explícita (a janela tem a caixa "conferi o saldo no portal"); com a confirmação emite e grava em `auditoria_log`. Bloqueios também vão para a auditoria.

## Item 4. Segredos de produção
**Já existem no Vault (nomes):** Frete 9520: `REPOM_FRETE_USER`, `REPOM_FRETE_PASSWORD`, `REPOM_FRETE_PARTNER`, `REPOM_FRETE_URL_TOKEN`, `REPOM_FRETE_URL_BASE`. VPR 9501: `REPOM_VPR_ROTEIRIZACAO_LOGIN`, `REPOM_VPR_ROTEIRIZACAO_SENHA`, `REPOM_VPR_VALEPEDAGIO_LOGIN`, `REPOM_VPR_VALEPEDAGIO_SENHA`, `REPOM_VPR_CODIGO_CLIENTE`. Também `REPOM_AMBIENTE` (qa), `REPOM_API_LIBERADA`, `REPOM_ROTEIRIZACAO_LIBERADA`, `REPOM_VALOR_MAXIMO_OPERACAO`.
**Faltam / são novos (todos opcionais ou interruptores; ausente = desligado):** `REPOM_SALDO_LIBERADA`, `REPOM_FRETE_SALDO_API_CONFIRMADA`, `REPOM_PRODUCAO_LIBERADA`, `REPOM_LIMITE_EMISSAO_DIA` (padrão 1), `REPOM_FRETE_FIN_USUARIO`/`_SENHA`/`_TOKEN` (só se a Repom der login financeiro).
**Ainda não rodei as leituras em produção** (tokens das três APIs, TAG da sua placa, saldo): dependem de você conferir os valores, mudar `REPOM_AMBIENTE` para `prd` e me dizer "segredos criados" e a placa. Atenção: trocar `REPOM_AMBIENTE` para `prd` também faz a Calculadora e a Cotação consultarem a Repom de produção (com custo) quando a trava de roteirização estiver ligada.
**Travas de teste:** `repom-qa-teste` só roda em QA (base e token fixos no código, recusa `prd`) e só com `REPOM_QA_TESTE_LIBERADO = sim`; **o segredo continua existindo no Vault** (a exclusão foi negada pelo classificador). Não interfere na produção, mas apague na sua vez (item 4 da Minha Parte).

## Item 5. Proteções da primeira emissão real (construídas, NÃO ligadas)
Interruptor `REPOM_PRODUCAO_LIBERADA` (ausente = "nao"; só o texto exato "sim" liga). Em produção: sem o interruptor nada emite (503); só `gestor_rbr` (já era regra); limite de 1 vale e 1 contrato por dia (`REPOM_LIMITE_EMISSAO_DIA`); uma emissão por vez (bloqueia se houver outra "enviada" sem conferir); vale só emite se a TAG da placa estiver ativa e apta (consulta antes; se não conseguir confirmar, não emite); erro 316 e qualquer outro erro nunca geram nova tentativa automática (só botão manual; testado: 1 chamada). Registro completo em `repom_requisicoes`, `repom_operacoes` e `auditoria_log`. Tela: componente `ConfirmarEmissaoRepom` (operação, placa, TAG, valor, conta debitada, nome de quem confirma, aviso de produção) e `CancelarComContagem` (15 min regressivos).
**Limite honesto:** o componente de confirmação e o de cancelar com contagem estão prontos e testados na parte de regra, mas **não estão ligados a nenhuma tela da operação**, porque hoje não existe tela que chame `repom-vpo`/`repom-frete` e o pedido do vale exige dados que a operação ainda não mapeia (transportador, roteiro, eixos, documento). Amanhã a emissão pode ser feita **pelo portal da Repom** (ver Minha Parte), com o ERP só conferindo saldo.

## Item 6. O que bloqueia o pagamento do frete (diagnóstico, sem agir)
- **Erro 2768 (ControleSaldo da 9520 não configurado):** só a Repom configura. Enquanto não for resolvido, quitação e autorização de pagamento pela API **não funcionam**: o motorista PF não recebe o saldo do frete por aqui. Amanhã o pagamento do saldo teria de ser feito pelo portal da Repom.
- **SEST/impostos do prestador PF:** a regra real (retenção e quem calcula) precisa ser definida com o Alan. Sem isso o valor líquido ao motorista pode sair errado.
- **Adiantamento maior que zero falhou por saldo zero:** a 9520 em QA não tem crédito. Em produção o adiantamento exige saldo na conta pré-paga (ou crédito aprovado, se pós-paga); com saldo menor o ERP agora bloqueia antes.
**Pedir à Karen (8 linhas):** (1) O que precisa ligar para tirar o erro 2768 na 9520, e vocês fazem isso em produção? (2) A conta 9520 de produção é pré-paga ou pós-paga, e qual o saldo/limite hoje? (3) A consulta de saldo por API funciona com o mesmo login ou precisa de login financeiro? Pode mandar um exemplo de resposta? (4) Para o 9501, existe saldo por API ou só o portal? (5) Quem calcula SEST/INSS/IRRF do motorista PF: vocês ou nós? (6) O parâmetro 57 (autorização de pagamento) está ligado na 9520? (7) Como colocar crédito de teste no QA? (8) Quando a homologação é liberada?

## MINHA PARTE (para o Pedro, nesta ordem)
1. Apagar `REPOM_QA_TESTE_LIBERADO` no painel do Supabase (Vault).
2. Conferir no Vault que os segredos de produção existentes têm os valores reais: `REPOM_FRETE_USER`/`_PASSWORD`/`_PARTNER`/`_URL_TOKEN`/`_URL_BASE` e `REPOM_VPR_ROTEIRIZACAO_LOGIN`/`_SENHA`, `REPOM_VPR_VALEPEDAGIO_LOGIN`/`_SENHA`, `REPOM_VPR_CODIGO_CLIENTE`. (Nunca me mande valores.)
3. Criar `REPOM_SALDO_LIBERADA` = `sim`. Isso liga a aba Financeiro > Saldo Repom.
4. Abrir o portal da Repom do 9501 e do 9520, ver o saldo de cada um e digitar na aba Saldo Repom ("Saldo conferido no portal"). Isso vale por 24 h.
5. Mandar para a Karen as perguntas da seção Item 6. Quando ela responder o formato do saldo, me avise: eu ajusto `interpretarSaldoFrete`, e você cria `REPOM_FRETE_SALDO_API_CONFIRMADA` = `sim` (e os `REPOM_FRETE_FIN_*` se ela der login financeiro).
6. Para eu rodar as leituras de produção (tokens, TAG, saldo): mudar `REPOM_AMBIENTE` para `prd`, criar `REPOM_API_LIBERADA` = `sim` e me escrever "segredos criados" com a placa do caminhão de amanhã. Depois das leituras, volto `REPOM_API_LIBERADA` para `nao`.
7. Falar com o Alan sobre SEST/INSS/IRRF do motorista PF antes de pagar o saldo pelo ERP.
8. Checklist de amanhã antes do caminhão sair: (a) saldo do 9501 no portal cobre o vale; (b) saldo do 9520 cobre o adiantamento; (c) TAG da placa ativa e apta no "Consulta TAG" do portal; (d) rota/roteiro com as praças certas conferidas no portal; (e) motorista, transportador (RNTRC) e veículo cadastrados; (f) emitir o vale (portal ou ERP), imprimir o comprovante e conferir IDVPO, praças e valor; (g) o cancelamento vale 15 minutos para TAG: se algo estiver errado, cancele nesse prazo; (h) conferir CIOT e MDF-e; (i) guardar os comprovantes na operação; (j) o saldo do frete (quitação) amanhã só com a Karen resolvendo o erro 2768, senão pelo portal.

**Frase exata para ligar a produção:** `ligar producao`
(Ao escrever essa frase, você mesmo cria no painel do Supabase o segredo `REPOM_PRODUCAO_LIBERADA` com o valor `sim`; eu não crio segredos.)
