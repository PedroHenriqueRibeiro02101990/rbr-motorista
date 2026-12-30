-- Regras de retenção do frete pago a motorista autônomo (INSS, SEST, SENAT, IRRF), com data de vigência. NÃO APLICADA.
-- confirmado_em = 19/11/2026 (resposta do contador Alan). Duas decisões seguem abertas (desconto simplificado e redução da Lei 15.270 no IRRF
-- do frete), nulas de propósito: o TMS calcula as leituras possíveis e só emite se derem o mesmo IRRF (ex.: zero); senão trava e explica.
-- Janela de transição de janeiro de 2027 (transicao_ate): carga pequena emite com os valores de 2026, MARCADA como "calculado com valores de 2026";
-- a margem está escrita aqui: o mês do CPF só pode usar 50% do teto do INSS e 80% da faixa isenta do IRRF. Acima disso trava até cadastrar a regra de 2027.
-- Cada vigência tem início e fim: competência fora dela (ex.: janeiro de 2027) trava até alguém cadastrar a nova e o contador confirmar.
-- Valores de partida: tabela mensal 2026 (Lei 15.191/2025, igual à de 2025) e Lei 15.270/2025. Conferir tabela vigente em janeiro de 2027.
insert into public.parametros_sistema (chave, valor, descricao) values (
  'retencoes_frete_regras',
  jsonb_build_object('vigencias', jsonb_build_array(jsonb_build_object(
    'inicio', '2026-01-01',
    'ate', '2026-12-31',
    'fonte', 'Regras confirmadas pelo contador (Alan) em 19/11/2026: INSS 11% sobre 20% do frete com teto por CPF no mês, SEST 1,5% e SENAT 1% sobre os 20% sem teto, IRRF sobre 10% do frete menos o INSS retido, vale-pedágio fora das bases. Tabela IRRF 2026 (Lei 15.191/2025). EM ABERTO: desconto simplificado e redução da Lei 15.270 no IRRF do frete.',
    'transicao_ate', '2027-01-31',
    'transicao_margem_teto', 0.5,
    'transicao_margem_irrf', 0.8,
    'base_legal', jsonb_build_object(
      'consulta', '2026-12-30',
      'sest_senat', 'Decreto 1.007/1993, arts. 1º a 3º (SEST 1,5% e SENAT 1%); sem norma achada que mude em 2027, vale a lei atual (sem prazo de fim); a base de 20% do frete é do contador',
      'inss', 'Retenção de 11% sobre 20% do frete: confirmada pelo contador em 19/11/2026; texto da Lei 10.666/2003 e do Decreto 3.048/1999 não conferido; teto: Portaria Interministerial MPS/MF 13/2026 (o de 2027 ainda não saiu)',
      'irrf', 'RIR/2018 (Decreto 9.580) arts. 677, 685, 686; IN RFB 1.500/2014; base mínima de 10% do frete (MAFON 2025, código 0588); tabela mensal sem reajuste automático (Lei 11.482/2007, art. 1º, XII); Lei 15.270/2025 sem prazo de fim',
      'aviso', 'Nenhuma fonte oficial confirma as alíquotas para 2027: valem as leis atuais enquanto nenhuma norma as mudar'),
    'confirmado_em', '2026-11-19',
    'inss', jsonb_build_object('aliquota', 0.11, 'base_frete', 0.20, 'teto_mensal', 8475.55, 'fonte_teto', 'Portaria Interministerial MPS/MF nº 13, de 9/1/2026 (teto do salário de contribuição 2026)'),
    'sest_senat', jsonb_build_object('sest', 0.015, 'senat', 0.01, 'base_frete', 0.20),
    'irrf', jsonb_build_object(
      'base_frete', 0.10,
      'deduz_inss', true,
      'faixas', jsonb_build_array(
        jsonb_build_object('ate', 2428.80, 'aliquota', 0, 'deduzir', 0),
        jsonb_build_object('ate', 2826.65, 'aliquota', 0.075, 'deduzir', 182.16),
        jsonb_build_object('ate', 3751.05, 'aliquota', 0.15, 'deduzir', 394.16),
        jsonb_build_object('ate', 4664.68, 'aliquota', 0.225, 'deduzir', 675.49),
        jsonb_build_object('ate', null, 'aliquota', 0.275, 'deduzir', 908.73)),
      'desconto_simplificado', jsonb_build_object('aplica', null, 'valor', 607.20),
      'reducao_lei_15270', jsonb_build_object('aplica', null, 'ate_rendimento', 5000, 'reducao_maxima', 312.89, 'faixa_ate', 7350, 'a', 978.62, 'b', 0.133145))
  ))),
  'Regras de retenção do frete ao autônomo por vigência. Só calcula com confirmado_em preenchido; decisões nulas (aplica) só emitem se todas as leituras derem o mesmo IRRF.'
) on conflict (chave) do nothing;

-- O cálculo do INSS da carga (calcular_retencao_inss) lê o teto de 'retencoes_parceiro'; estava vazio. Preenche só se vazio, com o teto de 2026.
update public.parametros_sistema
   set valor = jsonb_set(valor, '{inss_teto_salario_contribuicao}', to_jsonb(8475.55))
 where chave = 'retencoes_parceiro' and nullif(valor->>'inss_teto_salario_contribuicao', '') is null;
