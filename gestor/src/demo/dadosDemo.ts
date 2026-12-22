// @ts-nocheck
// Dados INVENTADOS da prévia sem login (VITE_DEMO=true). Nenhuma chamada vai ao banco real; empresas, pessoas e valores são fictícios.
// Mesma base usada nas capturas de tela (e2e/prova-visual-comercial.cjs).
import { enviarCaixa, RPC_CAIXA } from './caixaDemo'
import { criarRadarDemo } from './radarDemo'
export const USER = '11111111-1111-4111-8111-111111111111'
const h = (n) => new Date(Date.now() - n * 3_600_000).toISOString()
const cot = (id, num, st, cli, o, d, v, extra = {}) => ({ id, numero_servico: num, status: st, cidade_origem: o.split('/')[0], uf_origem: o.split('/')[1], cidade_destino: d.split('/')[0], uf_destino: d.split('/')[1], origem: null, validade_dias: 10, lucro_pct: 0.4, aliquota_imposto_pct: 0.12, pedagio: 0, tabela_antt: 'A', preco_modo: 'lucro_pct', forma_recebimento: 'boleto', qtd_veiculos: 1, tipo_cotacao: 'carga_unica', valor_total: v, margem_ajustada: 0.185, cliente_id: cli, eh_teste: false, updated_at: h(30), perdida_em: null, cancelada_em: null, motivo_perda: null, created_at: h(100), ...extra })
const pronta = (frete, pedagio, km) => ({ valor_frete_motorista: frete, pedagio, distancia_km: km, tipo_carga: 'Carga Geral', eixos: 5, valor_nf: 180000, faixa_risco_seguro: 'baixo', taxa_seguro_tag_pct: 0.0008, piso_antt_calculado: Math.round(frete * 0.8), margem_ajustada: 0.286 })
const operacao = (id, cotacao_id, cliente_id, extra = {}) => ({ id, cotacao_id, cliente_id, sequencia: 1, grupo_saida_id: null, status: 'alocando_motorista', pessoa_alocada_id: null, veiculo_id: null, assumida_por: null, assumida_em: null, coleta_prevista: null, entrega_prevista: null, entregue_em: null, finalizada_em: null, comprovante_entrega_path: null, pagamento_pos_entrega_confirmado_em: null, bloqueio_fiscal: false, carga_complexa: false, eh_teste: false, deleted_at: null, ...extra })
export const FX = {
  parametros_sistema: [{ chave: 'PROSPECCAO_UI_LIBERADA', valor: 'nao' }],
  pessoas: [{ id: 'pes-1', auth_user_id: USER, nome: 'Pedro Ribeiro', papel: 'gestor_rbr', status: 'ativo', cpf: null, email: 'p@x' }, { id: 'pes-2', auth_user_id: null, nome: 'Marina Souza', papel: 'gestor_rbr', status: 'ativo', cpf: null, email: 'm@x' }],
  clientes: [
    { id: 'c1', razao_social: 'Logik Transportes', nome_fantasia: null, cidade: 'Belo Horizonte', uf: 'MG', celular_whatsapp: '31999990000', condicoes_pagamento_prazo: '30 dias', created_at: h(24 * 200) },
    { id: 'c2', razao_social: 'Radiomex', nome_fantasia: null, cidade: 'São Paulo', uf: 'SP', celular_whatsapp: '11999990000', condicoes_pagamento_prazo: '28 dias', created_at: h(24 * 300) },
    { id: 'c3', razao_social: 'Consórcio Manancial', nome_fantasia: null, cidade: 'Belo Horizonte', uf: 'MG', celular_whatsapp: null, condicoes_pagamento_prazo: '30 dias', created_at: h(24 * 120) },
    { id: 'c4', razao_social: 'Hospitalar Norte', nome_fantasia: null, cidade: 'Manaus', uf: 'AM', celular_whatsapp: '92999990000', condicoes_pagamento_prazo: '21 dias', created_at: h(24 * 400) },
  ],
  cotacoes: [
    cot('k1', 421, 'enviada', 'c1', 'Belo Horizonte/MG', 'Caçapava/SP', 18400, { updated_at: h(10), created_at: h(24 * 3), ...pronta(11000, 480, 590) }),
    cot('k2', 417, 'enviada', 'c3', 'Belo Horizonte/MG', 'Contagem/MG', 42000, { updated_at: h(24 * 5), created_at: h(24 * 8), ...pronta(25500, 0, 30) }),
    cot('k3', 425, 'rascunho', 'c4', 'Manaus/AM', 'Londrina/PR', 0, { created_at: h(24 * 2), margem_ajustada: null }),
    cot('k4', 412, 'convertida', 'c2', 'São Paulo/SP', 'Belo Horizonte/MG', 22000, { created_at: h(24 * 41), ...pronta(13200, 520, 590) }),
    cot('k6', 398, 'convertida', 'c1', 'Contagem/MG', 'Campinas/SP', 16800, { created_at: h(24 * 9), ...pronta(10100, 390, 580) }),
    cot('k5', 409, 'perdida', 'c4', 'Manaus/AM', 'Curitiba/PR', 9800, { motivo_perda: 'preco', perdida_em: h(48), created_at: h(24 * 63) }),
  ],
  // Uma carga que o Comercial fechou e ninguém assumiu, e uma já com responsável.
  operacoes: [
    operacao('00000000-0000-4000-8000-000000000412', 'k4', 'c2', { updated_at: h(2), created_at: h(2) }),
    operacao('00000000-0000-4000-8000-000000000398', 'k6', 'c1', { assumida_por: 'pes-2', assumida_em: h(20), updated_at: h(20), created_at: h(26) }),
  ],
  leads: [{ id: 'l1', nome: 'Marcos', empresa: 'Agro Sul Grãos', origem: 'Prospecção', status: 'em_contato', atualizado_em: h(5), origem_cidade: 'Londrina', origem_uf: 'PR' }],
}
const item = (cnpj, empresa, mun, uf, seg, nota, extra = {}) => ({ cnpj, empresa, razao_social: empresa, municipio: mun, uf, segmento: seg, porte: 'Médio', nota, classe: null, telefone: '4330000000', whatsapp: '43900000000', email: 'contato@exemplo.com.br', site: 'www.exemplo.com.br', veiculo: null, status: 'livre', ...extra })
let modoConv = 'ia' // 'ia' = sugestão da IA pronta; 'modelo' = IA desligada; 'fila' = pedido na fila
const MSGS = [
  { quando: h(30), direcao: 'nos', canal: 'ligacao', de: null, texto: 'Atendeu: Carla (compras). Pediu para mandar e-mail.' },
  { quando: h(29), direcao: 'nos', canal: 'email', de: null, texto: 'Oi Carla, tudo bem?\n\nSou da RBR Cargo. A gente atende indústria da região com caminhoneiros parceiros credenciados e homologados.' },
  { quando: h(2), direcao: 'eles', canal: 'email', de: 'Carla Menezes <compras@agrosul.ind.br>', texto: 'Oi, temos uma carga de grãos para Santos semana que vem, conseguem cotar? São uns 30 mil kg, carreta graneleira.' },
]
// O banco devolve cliente e cotação junto da operação.
const completar = (o) => Object.assign(o, { clientes: FX.clientes.find((c) => c.id === o.cliente_id), cotacoes: FX.cotacoes.find((c) => c.id === o.cotacao_id) })
FX.operacoes.forEach(completar)
const QUADRO = [
    { cnpj: '1', empresa: 'Frigorífico Vale Verde', municipio: 'Atibaia', uf: 'SP', nota: 88, status: 'reservada', atualizado_em: h(3), responsavel_nome: 'José Carlos' },
    { cnpj: '2', empresa: 'Laticínios Serra', municipio: 'Serra Negra', uf: 'SP', nota: 91, status: 'reservada', atualizado_em: h(6), responsavel_nome: 'Pedro' },
    { cnpj: '4', empresa: 'Metalúrgica Ibiporã', municipio: 'Ibiporã', uf: 'PR', nota: 79, status: 'ligar_depois', retornar_em: h(1), atualizado_em: h(26), responsavel_nome: 'Pedro' },
    { cnpj: '3', empresa: 'Agro Sul Grãos', municipio: 'Londrina', uf: 'PR', nota: 92, status: 'atendeu', atualizado_em: h(9), responsavel_nome: 'Pedro' },
]
const MINHAS = [
  item('3', 'Agro Sul Grãos', 'Londrina', 'PR', 'atacadistas', 92, { status: 'reservada', responsavel_nome: null }),
  item('4', 'Metalúrgica Ibiporã', 'Ibiporã', 'PR', 'metalurgia', 79, { status: 'ligar_depois', retornar_em: h(1), ultima_anotacao: 'Falar com o Renato, da expedição.' }),
]
const MSGS_OUTRAS = []
const LIVRES = [
  item('1', 'Frigorífico Vale Verde', 'ATIBAIA', 'SP', 'alimentos', 88), item('2', 'Laticínios Serra', 'SERRA NEGRA', 'SP', 'alimentos', 85), item('5', 'Cerâmica Tatuí', 'TATUI', 'SP', 'ceramica', 74),
  item('6', 'Moinho Campo Largo', 'JUNDIAI', 'SP', 'alimentos', 82), item('7', 'Papel e Embalagem Itu', 'ITU', 'SP', 'papel_embalagens', 80), item('8', 'Fertilizantes Rondon', 'PAULINIA', 'SP', 'atacadistas', 77), item('9', 'Tintas Diadema', 'DIADEMA', 'SP', 'atacadistas', 71),
]
const tirar = (lista, cnpj) => { const k = lista.findIndex((x) => x.cnpj === cnpj); return k < 0 ? null : lista.splice(k, 1)[0] }
const IA_PRONTA = new Map() // cnpj -> hora do pedido feito no Radar
export const RPC = {
  ...RPC_CAIXA,
  ...criarRadarDemo({ LIVRES, MINHAS, item, h, IA_PRONTA }),
  prospeccao_trab_pegar: (a) => { const e = tirar(LIVRES, a.p_cnpj); if (!e) return { ok: false, motivo: 'indisponivel', com: null }; MINHAS.push(Object.assign(e, { status: 'reservada', tentativas: 0 })); return { ok: true } },
  prospeccao_trab_liberar: (a) => { const e = tirar(MINHAS, a.p_cnpj); if (e) LIVRES.push(Object.assign(e, { status: 'livre' })); return null },
  prospeccao_trab_conversa: (a) => a.p_cnpj !== '3' ? { mensagens: MSGS_OUTRAS.filter((m) => m.cnpj === a.p_cnpj).reverse(), sugestao: IA_PRONTA.get(a.p_cnpj) ?? null } : ({
    mensagens: [...MSGS].reverse(),
    sugestao: modoConv === 'ia' ? { id: 's1', status: 'ok', criado_em: h(1), motivo: 'Pediu cotação: pede só o que falta, no máximo 2 perguntas.', texto: 'Fechou, Carla!\n\nPara já te devolver a cotação certinha, me confirma só:\n1) Endereço de coleta em Londrina e porto de entrega em Santos;\n2) Valor aproximado da mercadoria e o CNPJ.\n\nSe preferir, me chama no WhatsApp.' }
      : modoConv === 'fila' ? { id: 's2', status: 'pendente', criado_em: h(0), motivo: null, texto: null } : null,
  }),
  prospeccao_trab_pedir_sugestao: () => { modoConv = 'fila'; return { id: 's2', status: 'pendente' } },
  prospeccao_trab_envio_estado: () => ({ ligado: true, teste: false, de: 'pedro@rbrcargo.com.br', tem_senha: true }),
  prospeccao_trab_registrar: (a) => {
    if (a.p_cnpj !== '3' && a.p_anotacao) MSGS_OUTRAS.push({ cnpj: a.p_cnpj, quando: h(0), direcao: 'nos', canal: a.p_canal, de: null, texto: a.p_anotacao })
    const minha = MINHAS.find((x) => x.cnpj === a.p_cnpj)
    if (minha) Object.assign(minha, { ultimo_canal: a.p_canal, ultimo_em: h(0), ultima_anotacao: a.p_anotacao || minha.ultima_anotacao })
    if (minha && a.p_resultado !== 'ligar_depois') minha.tentativas = (minha.tentativas ?? 0) + 1
    if (minha && a.p_resultado === 'atendeu') Object.assign(minha, { status: 'atendeu', retornar_em: null })
    if (minha && a.p_resultado === 'sem_resposta') Object.assign(minha, { status: 'ligar_depois', retornar_em: h(-48) })
    if (['sem_interesse', 'telefone_errado', 'nao_contatar'].includes(a.p_resultado)) tirar(MINHAS, a.p_cnpj)
    const t = QUADRO.find((x) => x.cnpj === a.p_cnpj)
    if (t && a.p_resultado === 'atendeu') t.status = 'atendeu'
    if (a.p_resultado === 'ligar_depois') {
      const m = MINHAS.find((x) => x.cnpj === a.p_cnpj)
      if (m) Object.assign(m, { status: 'ligar_depois', retornar_em: a.p_retornar_em, ultima_anotacao: a.p_anotacao || m.ultima_anotacao })
      const novo = { status: 'ligar_depois', retornar_em: a.p_retornar_em, atualizado_em: h(0) }
      if (t) Object.assign(t, novo); else if (m) QUADRO.push({ cnpj: m.cnpj, empresa: m.empresa, municipio: m.municipio, uf: m.uf, nota: m.nota, responsavel_nome: 'Pedro', ...novo })
    }
    return { ok: true }
  },
  assumir_operacao: (a) => { Object.assign(FX.operacoes.find((o) => o.id === a.p_operacao) ?? {}, { assumida_por: 'pes-1', assumida_em: h(0), updated_at: h(0) }); return null },
  largar_operacao: (a) => { Object.assign(FX.operacoes.find((o) => o.id === a.p_operacao) ?? {}, { assumida_por: null, assumida_em: null }); return null },
  current_pessoa_id: () => 'pes-1',
  current_papel: () => 'gestor_rbr',
  prospeccao_eh_pedro: () => true,
  central_eh_admin: () => true,
  central_eh_sdr: () => true,
  central_sdr_lista: () => [],
  central_sdr_encher: () => 0,
  prospeccao_trab_acesso: () => ({ papel: 'gestor', em_teste: true }),
  prospeccao_trab_quadro: () => QUADRO,
  prospeccao_trab_resumo: () => ({ dias: 7, base: { total: 66652, livres_agora: 61890, nao_contatar: 112 }, funil: { virou_lead: 3 },
    por_pessoa: [{ pessoa_id: 'a', nome: 'Pedro', ligacoes: 31, whatsapp: 12, emails: 9, atendeu: 11, sem_interesse: 6, reservas_abertas: 14, leads: 2 }, { pessoa_id: 'b', nome: 'José Carlos', ligacoes: 24, whatsapp: 8, emails: 14, atendeu: 7, sem_interesse: 4, reservas_abertas: 9, leads: 1 }] }),
  prospeccao_trab_virar_lead: () => ({ lead_id: 'l9' }),
  prospeccao_trab_fila: (a) => ({
    horario_ok: true, reservas_abertas: MINHAS.length, reservas_max: 30, minhas: MINHAS, livres: LIVRES.filter((x) => (!a.p_cidade || x.municipio === a.p_cidade) && (!a.p_segmento || x.segmento === a.p_segmento)).sort((x, y) => y.nota - x.nota).slice(0, a.p_limite ?? 20),
  }),
}
// Funções da nuvem: a prévia só faz de conta. Nenhum e-mail sai daqui.
export const FUNCOES = {
  'prospeccao-enviar-ficha': (a) => { if (a.caixa) return enviarCaixa(a); const m = MINHAS.find((x) => x.cnpj === a.cnpj); if (m) m.tentativas = (m.tentativas ?? 0) + 1; (a.cnpj === '3' ? MSGS : MSGS_OUTRAS).push({ cnpj: a.cnpj, quando: h(0), direcao: 'nos', canal: 'email', de: null, texto: `${a.assunto}\n\n${a.corpo}` }); modoConv = 'modelo'; return { ok: true, teste: false, de: 'pedro@rbrcargo.com.br' } },
}
/** Ao fechar a cotação o banco cria a operação; aqui é a mesma coisa, só na memória da aba. */
export function aoGravar(tabela, linha) {
  if (tabela === 'cotacoes' && linha.status === 'convertida' && !FX.operacoes.some((o) => o.cotacao_id === linha.id)) FX.operacoes.unshift(completar(operacao(`00000000-0000-4000-8000-000000000${linha.numero_servico}`, linha.id, linha.cliente_id, { updated_at: h(0), created_at: h(0) })))
}
