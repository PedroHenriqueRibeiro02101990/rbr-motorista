// @ts-nocheck
// Dados INVENTADOS da prévia sem login (VITE_DEMO=true). Nenhuma chamada vai ao banco real; empresas, pessoas e valores são fictícios.
// Mesma base usada nas capturas de tela (e2e/prova-visual-comercial.cjs).
import { enviarCaixa, RPC_CAIXA } from './caixaDemo'
import { criarRadarDemo } from './radarDemo'
import { baixar, baixarAoFinalizar, criarDocumento, criarLancamentos, FX_FIN, lerDocumento, RPC_FIN } from './financeiroDemo'
import { criarRepomDemo } from './repomDemo'
import { passoAtual, primeiroNome, statusPelosToques } from '../../../supabase/functions/link-motorista/regras.ts'
import { conviteFechado, faltamObrigatorios, TERMO, validarAceite } from '../../../supabase/functions/convite-cadastro/regras.ts'
import { previaAssinatura } from '../lib/comercialPerfil'
export const USER = '11111111-1111-4111-8111-111111111111'
const h = (n) => new Date(Date.now() - n * 3_600_000).toISOString()
const cot = (id, num, st, cli, o, d, v, extra = {}) => ({ id, numero_servico: num, status: st, cidade_origem: o.split('/')[0], uf_origem: o.split('/')[1], cidade_destino: d.split('/')[0], uf_destino: d.split('/')[1], origem: null, validade_dias: 10, lucro_pct: 0.4, aliquota_imposto_pct: 0.12, pedagio: 0, tabela_antt: 'A', preco_modo: 'lucro_pct', forma_recebimento: 'boleto', qtd_veiculos: 1, tipo_cotacao: 'carga_unica', valor_total: v, margem_ajustada: 0.185, cliente_id: cli, eh_teste: false, updated_at: h(30), perdida_em: null, cancelada_em: null, motivo_perda: null, created_at: h(100), ...extra })
const pronta = (frete, pedagio, km) => ({ valor_frete_motorista: frete, pedagio, distancia_km: km, tipo_carga: 'Carga Geral', eixos: 5, valor_nf: 180000, faixa_risco_seguro: 'baixo', taxa_seguro_tag_pct: 0.0008, piso_antt_calculado: Math.round(frete * 0.8), margem_ajustada: 0.286 })
const CARGA = { peso_bruto_kg: 15000, ncms_produtos: ['84798999'], valor_nf: 240000 }
const operacao = (id, cotacao_id, cliente_id, extra = {}) => ({ id, cotacao_id, cliente_id, sequencia: 1, grupo_saida_id: null, status: 'alocando_motorista', pessoa_alocada_id: null, veiculo_id: null, assumida_por: null, assumida_em: null, coleta_prevista: null, entrega_prevista: null, entregue_em: null, finalizada_em: null, comprovante_entrega_path: null, pagamento_pos_entrega_confirmado_em: null, bloqueio_fiscal: false, carga_complexa: false, eh_teste: false, tipo_documento_cliente: 'cte_mdfe', deleted_at: null, ...extra })
const mot = (id, nome, cidade, uf, extra = {}) => ({ id, auth_user_id: null, nome, papel: 'titular_motorista', titular_id: null, status: 'ativo', aprovacao_status: 'aprovado', rntrc_status: 'ativo', cnh_validade: '2029-05-10', cnh_categoria: 'E', cpf: '00000000000', data_nascimento: '1980-01-01', pix: 'demo', celular: '11900000000', cidade, uf, status_online: false, email: null, deleted_at: null, ...extra })
const vei = (id, placa, titular_id, tipo_veiculo, extra = {}) => ({ id, placa, titular_id, tipo_veiculo, quantidade_eixos: 3, e_reboque: false, ativo: true, deleted_at: null, aprovacao_status: 'aprovado', rntrc_status: 'ativo', tara_kg: 8000, capacidade_carga: 32000, crlv_exercicio: 2026, seguro_veiculo_vencimento: null, is_veiculo_proprio: false, uf_licenciamento: 'SP', updated_at: null, ...extra })
const OPF = (n) => `00000000-0000-4000-8000-000000000${n}`
const linkNovo = (operacao_id) => ({ id: `lk-${operacao_id}`, codigo: operacao_id, operacao_id, revogado_em: null, enviado_em: null, dispensado_em: null, aberturas: 0, primeira_abertura_em: null, ultima_abertura_em: null, ultima_lat: null, ultima_lng: null, ultima_localizacao_em: null, cheguei_em: null, carregado_em: null, carregado_path: null, estou_aqui_em: null, chegou_cliente_em: null, descarregado_em: null, descarregado_path: null, canhoto_em: null, canhoto_path: null })
const novoConvite = (id, codigo, nome, celular) => ({ id, codigo, nome, celular, criado_em: h(0), expira_em: h(-168), aberto_em: null, pix: null, aceite_nome: null, aceite_cpf: null, aceite_texto: null, aceite_ip: null, assinatura_path: null, concluido_em: null, conferido_em: null, revogado_em: null, cadastro_convites_arquivos: [] })
export const FX = {
  parametros_sistema: [{ chave: 'PROSPECCAO_UI_LIBERADA', valor: 'nao' }],
  pessoas: [{ id: 'pes-1', auth_user_id: USER, nome: 'Pedro Ribeiro', papel: 'gestor_rbr', created_at: h(24 * 200), status: 'ativo', cpf: null, email: 'p@x' }, { id: 'pes-2', auth_user_id: null, nome: 'Marina Souza', papel: 'gestor_rbr', created_at: h(24 * 200), status: 'ativo', cpf: null, email: 'm@x' }, mot('mot-1', 'João Exemplo', 'Itu', 'SP'), mot('mot-2', 'Carlos Modelo', 'São Paulo', 'SP', { status_online: true }), mot('mot-3', 'Antônio Fictício', 'Betim', 'MG'), mot('mot-4', 'Rui Demonstração', 'Contagem', 'MG'), mot('mot-5', 'Paulo Teste', 'Jundiaí', 'SP', { pix: null, cnh_validade: '2026-10-01' })],
  clientes: [
    { id: 'c1', cnpj: '11111111000101', status: 'ativo', deleted_at: null, razao_social: 'Logik Transportes', nome_fantasia: null, nome_contato_comercial: 'Rafael Lima', email: 'frete@logik.invalid', cidade: 'Belo Horizonte', uf: 'MG', celular_whatsapp: '31999990000', condicoes_pagamento_prazo: '30 dias', created_at: h(24 * 200) },
    { id: 'c2', cnpj: '22222222000102', status: 'ativo', deleted_at: null, razao_social: 'Radiomex', nome_fantasia: null, nome_contato_comercial: 'Paula Nunes', email: 'compras@radiomex.invalid', cidade: 'São Paulo', uf: 'SP', celular_whatsapp: '11999990000', condicoes_pagamento_prazo: '28 dias', created_at: h(24 * 300) },
    { id: 'c3', cnpj: '33333333000103', status: 'ativo', deleted_at: null, razao_social: 'Consórcio Manancial', nome_fantasia: null, cidade: 'Belo Horizonte', uf: 'MG', celular_whatsapp: null, condicoes_pagamento_prazo: '30 dias', created_at: h(24 * 120) },
    { id: 'c4', cnpj: '44444444000104', status: 'ativo', deleted_at: null, razao_social: 'Hospitalar Norte', nome_fantasia: null, cidade: 'Manaus', uf: 'AM', celular_whatsapp: '92999990000', condicoes_pagamento_prazo: '21 dias', created_at: h(24 * 400) },
  ],
  cotacoes: [
    cot('k1', 421, 'enviada', 'c1', 'Belo Horizonte/MG', 'Caçapava/SP', 19559.62, { updated_at: h(10), created_at: h(24 * 3), ...pronta(11000, 480, 590) }),
    cot('k2', 417, 'enviada', 'c3', 'Belo Horizonte/MG', 'Contagem/MG', 42000, { updated_at: h(24 * 5), created_at: h(24 * 8), ...pronta(25500, 0, 30) }),
    cot('k3', 425, 'rascunho', 'c4', 'Manaus/AM', 'Londrina/PR', 0, { created_at: h(24 * 2), margem_ajustada: null }),
    cot('k4', 412, 'convertida', 'c2', 'São Paulo/SP', 'Belo Horizonte/MG', 22000, { created_at: h(24 * 41), ...pronta(13200, 520, 590) }),
    cot('k6', 398, 'convertida', 'c1', 'Contagem/MG', 'Campinas/SP', 16800, { created_at: h(24 * 9), ...pronta(10100, 390, 580) }),
    cot('k7', 407, 'convertida', 'c1', 'Contagem/MG', 'Jundiaí/SP', 14200, { created_at: h(24 * 4), ...pronta(8600, 310, 560), ...CARGA }),
    cot('k8', 405, 'convertida', 'c3', 'Betim/MG', 'Campinas/SP', 15800, { created_at: h(24 * 5), ...pronta(9400, 342.6, 575), ...CARGA }),
    cot('k9', 403, 'convertida', 'c2', 'Itu/SP', 'Niterói/RJ', 11900, { created_at: h(24 * 6), ...pronta(7100, 418.3, 510), ...CARGA }),
    cot('k5', 409, 'perdida', 'c4', 'Manaus/AM', 'Curitiba/PR', 9800, { motivo_perda: 'preco', perdida_em: h(48), created_at: h(24 * 63) }),
  ],
  // Uma carga que o Comercial fechou e ninguém assumiu, e uma já com responsável.
  operacoes: [
    operacao('00000000-0000-4000-8000-000000000412', 'k4', 'c2', { updated_at: h(2), created_at: h(2) }),
    operacao('00000000-0000-4000-8000-000000000398', 'k6', 'c1', { assumida_por: 'pes-2', assumida_em: h(20), updated_at: h(20), created_at: h(26) }),
    operacao(OPF('380'), 'k12', 'c2', { status: 'finalizada', pessoa_alocada_id: 'mot-2', veiculo_id: 'v3', assumida_por: 'pes-2', entregue_em: h(24 * 35), finalizada_em: h(24 * 34), liberada_em: h(24 * 38), updated_at: h(24 * 34), created_at: h(24 * 40) }),
    ...[['407', 'k7', 'c1'], ['405', 'k8', 'c3'], ['403', 'k9', 'c2']].map(([n, k, c], i) => operacao(OPF(n), k, c, { status: 'aguardando_liberacao_fiscal', pessoa_alocada_id: 'mot-1', veiculo_id: 'v1', assumida_por: 'pes-2', assumida_em: h(40), coleta_prevista: h(-12 - i * 6), updated_at: h(4 + i), created_at: h(48 + i) })),
  ],
  cadastro_convites: [
    { id: 'cv1', codigo: 'demo23456789', nome: 'Ivan Exemplo', celular: '11900000001', criado_em: h(20), expira_em: h(-140), aberto_em: h(5), pix: 'ivan@exemplo.invalid', aceite_nome: 'Ivan Exemplo da Silva', aceite_cpf: '52998224725', aceite_texto: TERMO.texto, aceite_ip: '203.0.113.7', assinatura_path: 'convite/cv1/assinatura.png', concluido_em: h(4), conferido_em: null, revogado_em: null, cadastro_convites_arquivos: [{ tipo: 'cnh', path: 'convite/cv1/cnh-1.jpg' }, { tipo: 'crlv_cavalo', path: 'convite/cv1/crlv_cavalo-1.jpg' }] },
    novoConvite('cv2', 'demo98765432', 'Tiago Modelo', '11900000002'),
  ],
  links_motorista: [], links_motorista_eventos: [],
  // Um aviso solto e um de carga que já terminou (este não aparece em lugar nenhum).
  notificacoes: [['n1', null, 'A CNH de Antônio Fictício vence em 20 dias.', 6], ['n2', OPF('380'), 'Canhoto da S-0380 recebido.', 24 * 34]].map(([id, referencia_id, conteudo, t]) => ({ id, pessoa_id: 'pes-1', tipo: 'geral', referencia_id, conteudo, status_entrega: 'enviado', criado_em: h(t) })),
  // Fiscal: uma carga em cada ponto (nada emitido, só o CT-e, tudo emitido). Números e nomes inventados.
  veiculos: [vei('v1', 'ABC1D23', 'mot-1', 'Cavalo'), vei('v2', 'XYZ4E56', 'mot-1', 'Carreta', { e_reboque: true, tipo_carroceria: 'Sider' }), vei('v3', 'DEF2G34', 'mot-2', 'Cavalo'), vei('v4', 'GHI3J45', 'mot-2', 'Carreta', { e_reboque: true, tipo_carroceria: 'Baú' }), vei('v5', 'JKL4M56', 'mot-3', 'Truck', { capacidade_carga: 14000 }), vei('v6', 'MNO5P67', 'mot-4', 'Cavalo'), vei('v7', 'QRS6T78', 'mot-4', 'Carreta', { e_reboque: true, tipo_carroceria: 'Grade baixa' }), vei('v8', 'UVW7X89', 'mot-5', 'Truck')],
  operacao_reboques: [...['407', '405', '403'].map((n) => ({ operacao_id: OPF(n), veiculo_id: 'v2', ordem: 1 })), { operacao_id: OPF('380'), veiculo_id: 'v4', ordem: 1 }],
  condicoes_pagamento_operacao: [['407', 8600], ['405', 9400], ['403', 7100]].map(([n, v]) => ({ operacao_id: OPF(n), valor_total_contrato: v, valor_adiantamento: v * 0.8 })),
  operacao_nfes: [['407', '1201'], ['405', '1188'], ['403', '1175']].map(([n, nf]) => ({ id: `nf${n}`, operacao_id: OPF(n), chave_acesso: `3526121111111100010155001${nf.padStart(9, '0')}1000000000`, numero: nf, serie: '1', emitente_cnpj: '11111111000101', emitente_nome: 'Indústria Exemplo Ltda', destinatario_cnpj: '22222222000102', destinatario_nome: 'Comércio Modelo S.A.', valor: 240000, peso_kg: 15000, ncm: '84798999', ncms: ['84798999'], origem: 'xml', arquivo_xml_path: null, created_at: h(30) })),
  operacao_ciot_vpo: [{ operacao_id: OPF('403'), vpo_idvpo: '10000000000000000001', vpo_valor: 418.3, ciot: '100000000001', ciot_verificador: '0001', ciot_status: 'emitido', ciot_ambiente: 'producao', ciot_origem: 'rbr_repom', averbacao_rcv_status: 'emitido', averbacao_rcv_numero: '900000001' }],
  documentacao_operacao: [['405', 'cte', '31'], ['405', 'atm', '800000031'], ['403', 'cte', '30'], ['403', 'atm', '800000030'], ['403', 'vpo', '10000000000000000001'], ['403', 'ciot', '100000000001'], ['403', 'mdfe', '18']].map(([n, tipo, num], i) => ({ id: `doc${i}`, operacao_id: OPF(n), tipo, status: 'emitido', numero_documento: num, chave_acesso: null, emitido_em: h(5), atualizado_em: h(5), ambiente: 'producao', exigido: true, encerrado_em: null, mensagem_erro: null, arquivo_nome: null })),
  leads: [{ id: 'l1', nome: 'Marcos', empresa: 'Embalagens Primavera', origem: 'Prospecção', status: 'em_contato', atualizado_em: h(5), origem_cidade: 'Londrina', origem_uf: 'PR' }],
}
const item = (cnpj, empresa, mun, uf, seg, nota, extra = {}) => ({ cnpj, empresa, razao_social: empresa, municipio: mun, uf, segmento: seg, porte: 'Médio', nota, classe: null, telefone: '4330000000', whatsapp: '43900000000', email: 'contato@exemplo.com.br', site: 'www.exemplo.com.br', veiculo: null, status: 'livre', ...extra })
let modoConv = 'ia' // 'ia' = sugestão da IA pronta; 'modelo' = IA desligada; 'fila' = pedido na fila
const MSGS = [
  { quando: h(30), direcao: 'nos', canal: 'ligacao', de: null, texto: 'Atendeu: Carla (compras). Pediu para mandar e-mail.' },
  { quando: h(29), direcao: 'nos', canal: 'email', de: null, texto: 'Oi Carla, tudo bem?\n\nSou da RBR Cargo. A gente atende indústria da região com caminhoneiros parceiros credenciados e homologados.' },
  { quando: h(2), direcao: 'eles', canal: 'email', de: 'Carla Menezes <compras@agrosul.ind.br>', texto: 'Oi, temos uma carga de grãos para Santos semana que vem, conseguem cotar? São uns 30 mil kg, carreta graneleira.' },
]
// O banco devolve cliente junto da cotação, e cliente e cotação junto da operação.
function comCliente(c) { return Object.assign(c, { clientes: FX.clientes.find((x) => x.id === c.cliente_id) ?? null }) }
const completar = (o) => Object.assign(o, { clientes: FX.clientes.find((c) => c.id === o.cliente_id), cotacoes: FX.cotacoes.find((c) => c.id === o.cotacao_id) })
// Duas cargas já na rua: uma na estrada e uma que descarregou e ainda não mandou o canhoto.
FX.cotacoes.push(cot('k12', 380, 'convertida', 'c2', 'São Paulo/SP', 'Belo Horizonte/MG', 21000, { created_at: h(24 * 45), ...pronta(12800, 520, 590) }), cot('k10', 396, 'convertida', 'c3', 'Campinas/SP', 'Contagem/MG', 15400, { created_at: h(24 * 8), ...pronta(9200, 360, 560), ...CARGA }), cot('k11', 391, 'convertida', 'c4', 'Itu/SP', 'Curitiba/PR', 12600, { created_at: h(24 * 10), ...pronta(7600, 290, 450), ...CARGA }))
;[['396', 'k10', 'c3', 'em_transito', 'mot-2', 'v3', 'v4', { cheguei_em: h(9), carregado_em: h(7), estou_aqui_em: h(2) }], ['391', 'k11', 'c4', 'entregue', 'mot-3', 'v5', null, { cheguei_em: h(30), carregado_em: h(27), chegou_cliente_em: h(6), descarregado_em: h(4) }]].forEach(([n, k, c, status, m, v, r, link]) => {
  FX.operacoes.push(operacao(OPF(n), k, c, { status, pessoa_alocada_id: m, veiculo_id: v, assumida_por: 'pes-2', liberada_em: h(32), coleta_em: link.cheguei_em, entregue_em: link.descarregado_em ?? null, updated_at: h(2), created_at: h(24 * 5) }))
  if (r) FX.operacao_reboques.push({ operacao_id: OPF(n), veiculo_id: r, ordem: 1 })
  FX.links_motorista.push({ ...linkNovo(OPF(n)), enviado_em: h(32), ...link, aberturas: 6, primeira_abertura_em: h(31), ultima_abertura_em: h(2) })
  FX.condicoes_pagamento_operacao.push({ operacao_id: OPF(n), valor_total_contrato: 8000, valor_adiantamento: 6400 })
  FX.operacao_nfes.push({ ...FX.operacao_nfes[0], id: `nf${n}`, operacao_id: OPF(n) })
  FX.operacao_ciot_vpo.push({ ...FX.operacao_ciot_vpo[0], operacao_id: OPF(n) })
  FX.documentacao_operacao.push(...FX.documentacao_operacao.filter((d) => d.operacao_id === OPF('403')).map((d) => ({ ...d, id: `${d.id}-${n}`, operacao_id: OPF(n) })))
})
// O banco devolve o veículo junto da carreta.
const comVeiculo = (r) => Object.assign(r, { veiculos: FX.veiculos.find((v) => v.id === r.veiculo_id) ?? null })
FX.operacao_reboques.forEach(comVeiculo)
// Exigências que o banco cria sozinho em toda carga.
for (const n of ['405', '407']) for (const tipo of ['cte', 'atm', 'vpo', 'ciot', 'mdfe']) if (!FX.documentacao_operacao.some((d) => d.operacao_id === OPF(n) && d.tipo === tipo)) FX.documentacao_operacao.push({ id: `pend-${n}-${tipo}`, operacao_id: OPF(n), tipo, status: 'pendente', exigido: true, numero_documento: null, conferencia_status: null, atualizado_em: h(1) })
// S-0380 já terminou: todos os documentos existem e o MDF-e está encerrado.
FX.documentacao_operacao.push(...FX.documentacao_operacao.filter((d) => d.operacao_id === OPF('403')).map((d) => ({ ...d, id: `${d.id}-380`, operacao_id: OPF('380'), encerrado_em: d.tipo === 'mdfe' ? h(24 * 34) : null })))
FX.operacao_ciot_vpo.push({ ...FX.operacao_ciot_vpo[0], operacao_id: OPF('380') })
FX.operacao_nfes.push({ ...FX.operacao_nfes[0], id: 'nf380', operacao_id: OPF('380') })
// O que a Repom precisa para montar o vale e o contrato (tudo inventado).
FX.operacoes.forEach((o) => Object.assign(o, { peso_bruto: o.veiculo_id === 'v5' ? 9000 : 15000, valor_declarado_nfe: 240000, ncm: '84798999', entrega_prevista: o.coleta_prevista ? new Date(Date.parse(o.coleta_prevista) + 36 * 3_600_000).toISOString() : null }))
FX.cotacoes.forEach((c) => Object.assign(c, { ibge_origem: '3550308', ibge_destino: '3106200' }))
FX.documentacao_operacao.filter((d) => d.tipo === 'cte' && d.numero_documento).forEach((d) => { d.ambiente = 'producao'; d.chave_acesso = `3526${d.operacao_id === OPF('380') ? '11' : '12'}0000000000010057001${d.numero_documento.padStart(9, '0')}1000000000` })
FX.parametros_sistema.push({ chave: 'dados_empresa', valor: { razao_social: 'RBR Cargo (exemplo)', cnpj: '00000000000100', inscricao_estadual: '000000000000' } }, { chave: 'assessoria_contato', valor: { nome: 'Assessoria Exemplo', whatsapp: '11900000000', email: 'fiscal@exemplo.invalid' } }, { chave: 'saldo_minimo_alerta', valor: 10000 }, { chave: 'margem_cotacao_min', valor: 0.26 }, { chave: 'retencoes_parceiro', valor: { inss_aliquota_retencao: 0.11, inss_base_frete: 0.2, inss_teto_salario_contribuicao: null, sest_senat_ativo: false, irrf_ativo: false } }, { chave: 'contador_xml', valor: { email: 'contador@exemplo.invalid', ultimo_mes: null } })
FX.apolices_seguro = [['RCTR-C', 'Seguradora Exemplo', 3000000], ['RCDC', 'Seguradora Exemplo', 3000000], ['RCV', 'Seguradora Modelo', 500000]].map(([tipo, seguradora_nome, teto_cobertura_por_embarque], i) => ({ id: `ap${i}`, tipo, seguradora_nome, seguradora_cnpj: '77777777000107', numero_apolice: `EX-000${i}`, responsavel_seguro: 'emitente', teto_cobertura_por_embarque, premio_minimo_mensal: 780, vigencia_inicio: '2026-03-01', vigencia_fim: '2027-03-01', detalhes: null }))
FX.parametros_fiscais = [{ id: 'pf1', provedor: 'focusnfe', ambiente: 'producao', ativo: true, razao_social: 'RBR Cargo (exemplo)', cnpj: '00000000000100', inscricao_estadual: '000000000000', inscricao_municipal: '0000000', csosn: '102', item_lista_servico_transporte_municipal: '16.02', endereco_logradouro: 'Rua Exemplo', endereco_numero: '100', endereco_bairro: 'Centro', endereco_cep: '00000000', endereco_uf: 'SP', endereco_codigo_municipio: '3550308', rntrc: '00000000', nfse_nacional_habilitada: false }]
Object.assign(FX, FX_FIN)
FX.operacoes.forEach(completar)
FX.cotacoes.forEach(comCliente)
const QUADRO = [
    { cnpj: '1', empresa: 'Frigorífico Vale Verde', municipio: 'Atibaia', uf: 'SP', nota: 88, status: 'reservada', atualizado_em: h(3), responsavel_nome: 'José Carlos' },
    { cnpj: '2', empresa: 'Laticínios Serra', municipio: 'Serra Negra', uf: 'SP', nota: 91, status: 'reservada', atualizado_em: h(6), responsavel_nome: 'Pedro' },
    { cnpj: '4', empresa: 'Metalúrgica Ibiporã', municipio: 'Ibiporã', uf: 'PR', nota: 79, status: 'ligar_depois', retornar_em: h(1), atualizado_em: h(26), responsavel_nome: 'Pedro' },
    { cnpj: '3', empresa: 'Agro Sul Grãos', municipio: 'Londrina', uf: 'PR', nota: 92, status: 'atendeu', atualizado_em: h(9), responsavel_nome: 'Pedro' },
]
const MINHAS = [
  item('3', 'Agro Sul Grãos', 'Londrina', 'PR', 'atacadistas', 92, { status: 'atendeu', tentativas: 2, ultimo_canal: 'email', ultimo_em: h(2), ultima_anotacao: 'Respondeu: quer cotar grãos para Santos.', responsavel_nome: null }),
  item('4', 'Metalúrgica Ibiporã', 'Ibiporã', 'PR', 'metalurgia', 79, { status: 'ligar_depois', retornar_em: h(1), ultima_anotacao: 'Falar com o Renato, da expedição.' }),
]
const MSGS_OUTRAS = []
const LIVRES = [
  item('1', 'Frigorífico Vale Verde', 'ATIBAIA', 'SP', 'alimentos', 88), item('2', 'Laticínios Serra', 'SERRA NEGRA', 'SP', 'alimentos', 85), item('5', 'Cerâmica Tatuí', 'TATUI', 'SP', 'ceramica', 74),
  item('6', 'Moinho Campo Largo', 'JUNDIAI', 'SP', 'alimentos', 82), item('7', 'Papel e Embalagem Itu', 'ITU', 'SP', 'papel_embalagens', 80), item('8', 'Fertilizantes Rondon', 'PAULINIA', 'SP', 'atacadistas', 77), item('9', 'Tintas Diadema', 'DIADEMA', 'SP', 'atacadistas', 71),
]
const tirar = (lista, cnpj) => { const k = lista.findIndex((x) => x.cnpj === cnpj); return k < 0 ? null : lista.splice(k, 1)[0] }
// Contato corrigido pelo vendedor e perfil de quem vende (assinatura do e-mail): só na memória da aba.
const CONTATOS = new Map()
const contatoDe = (cnpj) => { const e = MINHAS.find((x) => x.cnpj === cnpj); return CONTATOS.get(cnpj) ?? { nome: cnpj === '3' ? 'Carla Menezes' : null, cargo: cnpj === '3' ? 'Compras' : null, info: null, telefone: e?.telefone ?? null, whatsapp: e?.whatsapp ?? null, email: e?.email ?? null, outros: ['4330001234'], errados: [] } }
const PERFIS = { 'pes-1': { nome: 'Pedro Ribeiro', cargo: 'Comercial', telefone: '', whatsapp: '(11) 90000-0000', email: 'pedro@rbrcargo.com.br', frase: '' }, 'pes-3': { nome: 'José Carlos', cargo: 'Comercial', telefone: '', whatsapp: '(11) 90000-0001', email: 'comercial@rbrcargo.com.br', frase: '' } }
const assinar = (p) => previaAssinatura(p)
const IA_PRONTA = new Map() // cnpj -> hora do pedido feito no Radar
const linkDe = (op) => { let l = FX.links_motorista.find((x) => x.operacao_id === op); if (!l) { l = linkNovo(op); FX.links_motorista.push(l) } return l }
/** A página do motorista na prévia: mesmas regras da função link-motorista, só na memória da aba. */
function linkMotoristaDemo(a) {
  const o = FX.operacoes.find((x) => x.id === a.codigo); if (!o) return { ok: false, mensagem: 'Este link não é válido.' }
  const l = linkDe(o.id), agora = h(0)
  const CAMPO = { cheguei: 'cheguei_em', carregado: 'carregado_em', estou_aqui: 'estou_aqui_em', chegou_cliente: 'chegou_cliente_em', descarregado: 'descarregado_em', canhoto: 'canhoto_em' }
  const toque = a.acao === 'marcar' ? a.passo : a.acao === 'foto' ? a.etapa : a.acao === 'canhoto' ? 'canhoto' : null
  if (a.acao === 'ver') Object.assign(l, { aberturas: l.aberturas + 1, ultima_abertura_em: agora, primeira_abertura_em: l.primeira_abertura_em ?? agora })
  if (a.acao === 'problema') FX.links_motorista_eventos.push({ id: agora, operacao_id: o.id, tipo: 'problema', detalhe: 'Vou atrasar', criado_em: agora })
  if (toque) {
    l[CAMPO[toque]] = agora
    FX.links_motorista_eventos.push({ id: agora, operacao_id: o.id, tipo: toque, detalhe: null, criado_em: agora })
    const novo = statusPelosToques(l, o.status, !!o.liberada_em)
    if (novo) Object.assign(o, { status: novo, coleta_em: o.coleta_em ?? agora, ...(novo === 'entregue' ? { entregue_em: agora } : {}) })
    if (toque === 'canhoto') Object.assign(o, { comprovante_entrega_path: 'demo', entregue_em: o.entregue_em ?? agora })
    o.updated_at = agora
  }
  const emitidos = FX.documentacao_operacao.filter((d) => d.operacao_id === o.id && d.status === 'emitido')
  const liberado = !!o.liberada_em || emitidos.some((d) => d.tipo === 'mdfe'), c = o.cotacoes ?? {}
  return {
    ok: true, liberado, passos: { ...l }, passo_atual: passoAtual(l, liberado),
    documentos: emitidos.filter((d) => ['mdfe', 'cte'].includes(d.tipo)).map((d) => ({ tipo: d.tipo, rotulo: d.tipo === 'mdfe' ? 'MDF-e (DAMDFE)' : 'CT-e (DACTE)', url: '#' })),
    viagem: { operacao: `S-0${c.numero_servico}`, motorista: primeiroNome(FX.pessoas.find((p) => p.id === o.pessoa_alocada_id)?.nome), carga: 'Carga geral', peso_kg: 15000, coleta: `${c.cidade_origem}/${c.uf_origem}`, coleta_prevista: o.coleta_prevista, entrega: `${c.cidade_destino}/${c.uf_destino}`, placa: FX.veiculos.find((v) => v.id === o.veiculo_id)?.placa ?? null },
  }
}
export function reboque(metodo, operacao_id, corpo) {
  if (metodo === 'DELETE') FX.operacao_reboques = FX.operacao_reboques.filter((r) => r.operacao_id !== operacao_id)
  else for (const r of [corpo].flat()) FX.operacao_reboques.push(comVeiculo({ ...r }))
}
FX.v_checklist_prontidao = FX.operacoes.map((o) => { const c = FX.cotacoes.find((x) => x.id === o.cotacao_id); return { operacao_id: o.id, placa: FX.veiculos.find((v) => v.id === o.veiculo_id)?.placa ?? null, motorista_nome: FX.pessoas.find((x) => x.id === o.pessoa_alocada_id)?.nome ?? null, cidade_destino: c?.cidade_destino, uf_destino: c?.uf_destino } })
export const RPC = {
  iniciar_finalizacao: (a) => { const o = FX.operacoes.find((x) => x.id === a.p_operacao); if (o) o.status = 'finalizando'; return null },
  terminar_finalizacao: (a) => { const o = FX.operacoes.find((x) => x.id === a.p_operacao); if (o) { o.status = a.p_ok ? 'finalizada' : 'entregue'; o.finalizada_em = h(0); if (a.p_ok) baixarAoFinalizar(o.id) } return null },
  criar_lancamentos: (a) => criarLancamentos(a.p),
  registrar_baixa: (a) => { baixar(a.p?.lancamento_id); return null },
  ...RPC_FIN,
  calcular_retencao_inss: (a) => { const f = Number(a.p_frete), inss_retido = Math.round(f * 2.2) / 100, m = new Date(); return { frete_bruto: f, aplica: true, base: f * 0.2, aliquota: 0.11, inss_retido, valor_liquido: f - inss_retido, motivo: 'Motorista autônomo: desconta 11% sobre 20% do frete.', avisos: [], competencia: h(0).slice(0, 10), vencimento_recolhimento: new Date(m.getFullYear(), m.getMonth() + 1, 20, 12).toISOString().slice(0, 10) } },
  painel_inicio: () => {
    const abertas = FX.operacoes.filter((o) => !['finalizada', 'cancelada', 'fechada'].includes(o.status)), hoje = (d) => d && new Date(d).toDateString() === new Date().toDateString()
    return { gerado_em: h(0), operacao: { ativas: abertas.length, coletas_hoje: abertas.filter((o) => o.status !== 'em_transito' && hoje(o.coleta_prevista)).length, entregas_hoje: abertas.filter((o) => o.status !== 'entregue' && hoje(o.entrega_prevista)).length, motoristas_online: 1 }, caixa: { saldo_contas: 48250, receber_30: 61400, pagar_30: 39800, saldo_minimo: 10000 } }
  },
  mapa_operacional: () => ({ motoristas: [], cargas: FX.operacoes.filter((o) => o.pessoa_alocada_id && !['finalizada', 'cancelada', 'fechada'].includes(o.status)).map((o) => {
    const p = FX.pessoas.find((x) => x.id === o.pessoa_alocada_id), v = FX.veiculos.find((x) => x.id === o.veiculo_id), rodando = o.status === 'em_transito', total = o.cotacoes?.distancia_km ?? 500
    return { id: o.id, status: o.status, origem: o.cotacoes?.cidade_origem, destino: o.cotacoes?.cidade_destino, cliente: o.clientes?.razao_social, origem_coord: [-22.9, -47.06], destino_coord: [-19.93, -44.05], motorista: p?.nome ?? null, motorista_id: p?.id ?? null, celular: null, placa: v?.placa ?? null, tipo_veiculo: v?.tipo_veiculo ?? null, rastreador: null, perigosa: false, coleta_em: o.coleta_prevista,
      ultima: rodando ? { lat: -21.2, lng: -45.6, em: h(0.2), fonte: 'app_celular' } : null, sinal: rodando ? 'ok' : null, trilha: [], distancia_total_km: total, distancia_total_e_real: true, restante_km: rodando ? Math.round(total * 0.38) : null }
  }) }),
  convite_cadastro_criar: (a) => { const c = novoConvite(crypto.randomUUID(), Math.random().toString(36).slice(2, 14).padEnd(12, 'x'), a.p_nome, a.p_celular); FX.cadastro_convites.unshift(c); return c.codigo },
  convite_cadastro_acao: (a) => { const c = FX.cadastro_convites.find((x) => x.id === a.p_convite); if (c) Object.assign(c, a.p_acao === 'renovar' ? { expira_em: h(-168) } : a.p_acao === 'cancelar' ? { revogado_em: h(0) } : { conferido_em: h(0) }); return null },
  confirmar_cadastro_por_documentos: (a) => { const m = a.p_payload.motorista ?? {}, id = crypto.randomUUID(); FX.pessoas.push(mot(id, m.nome ?? 'Motorista novo', m.cidade ?? 'São Paulo', m.uf ?? 'SP', { cpf: m.cpf, cnh_categoria: m.cnh_categoria })); const v = a.p_payload.cavalo; if (v) FX.veiculos.push(vei(`v-${id}`, v.placa, id, 'Cavalo')); return { motorista_id: id, cavalo_id: v ? `v-${id}` : undefined, avisos: [] } },
  gerar_link_proposta: () => 'exemplo-da-previa',
  marcar_aviso_lido: (a) => { for (const n of FX.notificacoes) if (!a.p_aviso || n.id === a.p_aviso) n.status_entrega = 'confirmado_lido'; return null },
  obter_link_motorista: (a) => { const l = linkDe(a.p_operacao_id); l.dispensado_em = null; l.enviado_em ??= h(0); return l.codigo },
  dispensar_link_motorista: (a) => { const l = linkDe(a.p_operacao_id); if (!l.enviado_em) l.dispensado_em = h(0); return null },
  avancar_em_nome_do_motorista: (a) => { const o = FX.operacoes.find((x) => x.id === a.p_operacao); Object.assign(o, { status: a.p_status, updated_at: h(0), ...(a.p_status === 'entregue' ? { entregue_em: h(0) } : {}) }); return null },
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
    if (['sem_interesse', 'telefone_errado', 'nao_contatar'].includes(a.p_resultado)) { tirar(MINHAS, a.p_cnpj); tirar(QUADRO, a.p_cnpj) }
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
  prospeccao_trab_virar_lead: (a) => { const m = MINHAS.find((x) => x.cnpj === a.p_cnpj); if (m) Object.assign(m, { status: 'virou_lead', lead_id: 'l9', retornar_em: null }); tirar(QUADRO, a.p_cnpj); FX.leads.unshift({ id: `l${a.p_cnpj}`, nome: a.p_contato || m?.empresa, empresa: m?.empresa, cnpj: a.p_cnpj, whatsapp: null, email: null, origem: 'prospeccao', status: 'em_contato', atualizado_em: h(0), origem_cidade: m?.municipio, origem_uf: m?.uf }); return { lead_id: 'l9' } },
  prospeccao_trab_contato: (a) => contatoDe(a.p_cnpj),
  prospeccao_trab_contato_salvar: (a) => { const c = contatoDe(a.p_cnpj), d = a.p_dados, so = (x) => (x ?? '').replace(/\D/g, '') || null; CONTATOS.set(a.p_cnpj, Object.assign(c, { nome: d.nome || null, cargo: d.cargo || null, info: d.info || null, email: d.email || null, telefone: so(d.telefone), whatsapp: so(d.whatsapp) })); return { ...c } },
  prospeccao_trab_telefone_errado: (a) => {
    const c = contatoDe(a.p_cnpj); c.errados.push(a.p_numero); c.telefone = a.p_certo?.replace(/\D/g, '') || c.outros.shift() || null; if (c.whatsapp === a.p_numero) c.whatsapp = null
    CONTATOS.set(a.p_cnpj, c); const fica = !!(c.telefone || c.email); if (!fica) tirar(MINHAS, a.p_cnpj)
    return { fica, contato: { ...c } }
  },
  comercial_perfil_ler: (a) => { const p = PERFIS[a.p_pessoa ?? 'pes-1']; return { pessoa_id: a.p_pessoa ?? 'pes-1', ...p, preenchido: true, assinatura: assinar(p), equipe: Object.entries(PERFIS).map(([id, x]) => ({ id, nome: x.nome })) } },
  comercial_perfil_salvar: (a) => assinar(Object.assign(PERFIS[a.p_pessoa ?? 'pes-1'], a.p_dados)),
  comercial_minha_assinatura: () => assinar(PERFIS['pes-1']),
  prospeccao_trab_fila: (a) => ({
    horario_ok: true, reservas_abertas: MINHAS.length, reservas_max: 30, minhas: MINHAS.filter((x) => x.status !== 'virou_lead'), livres: LIVRES.filter((x) => (!a.p_cidade || x.municipio === a.p_cidade) && (!a.p_segmento || x.segmento === a.p_segmento)).sort((x, y) => y.nota - x.nota).slice(0, a.p_limite ?? 20),
  }),
}
function conviteDemo(a) {
  const c = FX.cadastro_convites.find((x) => x.codigo === a.codigo); if (!c) return { ok: false, mensagem: 'Este link não é válido.' }
  const f = conviteFechado(c, Date.now()); if (f) return { ok: false, motivo: f, mensagem: 'Este link já foi usado ou venceu.' }
  const enviados = () => c.cadastro_convites_arquivos.map((x) => x.tipo)
  if (a.acao === 'ver') { c.aberto_em ??= h(0); return { ok: true, nome: c.nome.split(' ')[0], enviados: enviados(), termo: TERMO.texto } }
  if (a.acao === 'arquivo') { c.cadastro_convites_arquivos = [...c.cadastro_convites_arquivos.filter((x) => x.tipo !== a.tipo), { tipo: a.tipo, path: `convite/${c.id}/${a.tipo}-1.jpg` }]; return { ok: true, enviados: enviados() } }
  const v = validarAceite(a); if (!v.ok) return { ok: false, mensagem: v.erro }
  const falta = faltamObrigatorios(enviados()); if (falta.length) return { ok: false, mensagem: `Falta mandar: ${falta.join(' e ')}.` }
  Object.assign(c, { aceite_nome: v.nome, aceite_cpf: v.cpf, pix: v.pix, aceite_texto: TERMO.texto, aceite_ip: '203.0.113.7', assinatura_path: 'x', concluido_em: h(0) }); return { ok: true }
}
// A prévia não lê o arquivo de verdade: devolve um documento de exemplo do tipo pedido.
function lerDocumentoDemo(a) {
  const alta = (o) => ({ avisos: [], deducoes: {}, campos: Object.fromEntries(Object.entries(o).map(([k, valor]) => [k, { valor, confianca: 'alta' }])) })
  return { sucesso: true, resultados: (a.arquivos ?? []).map((x) => { const tipo = x.tipo ?? (/crlv|caminh|carreta/i.test(x.path) ? 'crlv' : 'cnh')
    return { path: x.path, sucesso: true, tipo, campos_faltantes: [], origem_leitura: 'texto', normalizado: { tipo, ...alta(tipo === 'crlv' ? { placa: 'RTU5V67', renavam: '00891749372', chassi: '9BWZZZ377VT004251', especie_tipo: 'TRACAO CAMINHAO TRATOR', marca_modelo: 'MODELO EXEMPLO', quantidade_eixos: 3, tara: 8900, cmt: 74000, uf: 'SP', exercicio: 2026, nome_proprietario: 'Ivan Exemplo da Silva', cpf_cnpj_proprietario: '52998224725' } : tipo === 'cnh' ? { nome: 'Ivan Exemplo da Silva', cpf: '52998224725', data_nascimento: '1984-03-12', numero_registro: '02650306461', categoria: 'AE', validade: '2030-08-10', ear: 'sim' } : {}) } } }) }
}
// Funções da nuvem: a prévia só faz de conta. Nenhum e-mail sai daqui.
// Conferência antes de emitir: os mesmos campos que a função devolve, com dados inventados.
function payloadDemo(id) {
  const o = FX.operacoes.find((x) => x.id === id); const c = FX.cotacoes.find((x) => x.id === o?.cotacao_id); if (!c) return {}
  const m = FX.pessoas.find((x) => x.id === o.pessoa_alocada_id)
  const lado = (l, nome, cnpj, cid, uf) => ({ [`nome_${l}`]: nome, [`cnpj_${l}`]: cnpj, [`telefone_${l}`]: '1140000000', [`logradouro_${l}`]: 'Rua Exemplo', [`numero_${l}`]: '100', [`bairro_${l}`]: 'Distrito Industrial', [`municipio_${l}`]: cid, [`uf_${l}`]: uf, [`cep_${l}`]: '13300000' })
  return {
    ...lado('emitente', 'RBR Cargo (exemplo)', '00000000000100', 'São Paulo', 'SP'), inscricao_estadual_emitente: '000000000000', ...lado('remetente', 'Indústria Exemplo Ltda', '11111111000101', c.cidade_origem, c.uf_origem), ...lado('destinatario', 'Comércio Modelo S.A.', '22222222000102', c.cidade_destino, c.uf_destino),
    municipio_inicio: c.cidade_origem, uf_inicio: c.uf_origem, municipio_fim: c.cidade_destino, uf_fim: c.uf_destino, cfop: c.uf_origem === c.uf_destino ? '5353' : '6353', nfes: [{ chave_nfe: '35261211111111000101550010000012011000000000' }], valor_total_carga: 240000, quantidades: [{ quantidade: 15000 }], produto_predominante: 'Máquinas', natureza_operacao: 'Prestação de serviço de transporte', valor_total: c.valor_total, tomador: '4', cnpj_tomador: '33333333000103', icms_situacao_tributaria: '90_simples_nacional', contato_responsavel_tecnico: 'RBR Cargo', email_responsavel_tecnico: 'fiscal@exemplo.invalid',
    municipios_carregamento: [{ nome: c.cidade_origem }], municipios_descarregamento: [{ nome: c.cidade_destino, conhecimentos_transporte: [{ chave_cte: '35261200000000000100570010000000311000000310' }] }], tipo_carga: 'Carga geral', descricao_produto: 'Máquinas', codigo_ncm_produto: '84798999', peso_bruto: 15000,
    modal_rodoviario: { rntrc: '00000000', registro_nacional_transporte: '00000000', placa_veiculo: 'ABC1D23', tara_veiculo: 8900, tipo_rodado_veiculo: '03', tipo_carroceria_veiculo: '00', uf_licenciamento_veiculo: 'SP', condutores: [{ nome: m?.nome, cpf: '00000000000' }], contratantes: [{ nome: 'Cliente da cotação', cnpj: '33333333000103' }] }, seguros_carga: [{ nome_seguradora: 'Seguradora Exemplo', numero_apolice: '000000', responsavel_seguro: '1' }],
    prestador: { cnpj: '00000000000100', inscricao_municipal: '00000000', codigo_municipio: '3550308' }, optante_simples_nacional: true, servico: { item_lista_servico: '16.02', discriminacao: `Transporte de carga em ${c.cidade_origem}`, codigo_municipio: '3550308', valor_servicos: c.valor_total, aliquota: 0.05, valor_iss: c.valor_total * 0.05 },
  }
}
const semEmitir = (a) => a.previa ? { sucesso: true, previa: true, bloqueios: [], avisos: [], regras: [], payload: payloadDemo(a.operacao_id) } : { sucesso: false, erro: 'Esta é a prévia: nenhum documento é emitido aqui.' }
export const FUNCOES = {
  'link-motorista': linkMotoristaDemo,
  'convite-cadastro': conviteDemo,
  'extrair-documento': lerDocumentoDemo,
  'consulta-cadastros': (a) => a.acao === 'cep' ? { sucesso: true, dados: { cep: a.cep, logradouro: 'Rua Exemplo', bairro: 'Centro', cidade: 'São Paulo', uf: 'SP' } } : { sucesso: true, dados: { cnpj: a.cnpj, razao_social: 'Indústria Fictícia Ltda', nome_fantasia: 'Fictícia', inscricao_estadual: '111222333444', email: 'contato@ficticia.invalid', telefone: '1130000000', cnae: '2511000', cep: '01000000', logradouro: 'Rua Exemplo', numero_endereco: '100', complemento: '', bairro: 'Centro', cidade: 'São Paulo', uf: 'SP', ativa: true } },
  'assistente-ajuda': () => ({ sucesso: true, resposta: 'Na prévia eu não respondo de verdade. No sistema, aqui aparece o passo a passo da sua dúvida.' }),
  'resumo-dia': () => ({ ok: true, gerado_em: h(0), texto: 'Exemplo de resumo: um caminhão está a caminho de Contagem e deve chegar hoje. A carga da Radiomex ainda está sem responsável, e o canhoto da entrega em Curitiba não chegou. No Comercial, um cliente espera resposta sobre uma carga de grãos para Santos.' }),
  'xmls-contador': (a) => ({ sucesso: true, faltas: [], arquivos: FX.documentacao_operacao.filter((d) => d.tipo === 'cte' && d.chave_acesso?.slice(2, 6) === a.mes.slice(2).replace('-', '')).map((d) => ({ nome: `CTe-${d.numero_documento}.xml`, xml: '<exemplo/>' })) }),
  'financeiro-ia': (a) => (a.acao === 'ler_documento' ? lerDocumento(a.documento_id) : { sucesso: true }),
  'eventos-fiscais': (a) => { const d = FX.documentacao_operacao.find((x) => x.operacao_id === a.operacao_id && x.tipo === 'mdfe'); if (d) Object.assign(d, { encerrado_em: h(0), encerramento_origem: 'manual' }); return { sucesso: true } },
  ...criarRepomDemo((op, campos) => { const l = FX.operacao_ciot_vpo.find((x) => x.operacao_id === op); if (l) Object.assign(l, campos); else FX.operacao_ciot_vpo.push({ operacao_id: op, ...campos }) }),
  'emitir-cte': semEmitir, 'emitir-mdfe': semEmitir, 'emitir-nfse-intramunicipal': semEmitir, 'averbar-seguro': semEmitir, 'cancelar-documento-fiscal': semEmitir,
  'prospeccao-enviar-ficha': (a) => { if (a.caixa) return enviarCaixa(a); const m = MINHAS.find((x) => x.cnpj === a.cnpj); if (m) m.tentativas = (m.tentativas ?? 0) + 1; (a.cnpj === '3' ? MSGS : MSGS_OUTRAS).push({ cnpj: a.cnpj, quando: h(0), direcao: 'nos', canal: 'email', de: null, texto: `${a.assunto}\n\n${a.corpo}` }); modoConv = 'modelo'; return { ok: true, teste: false, de: 'pedro@rbrcargo.com.br' } },
}
/** Cliente ou cotação nova: fica na memória da aba. Como no banco, a cotação tira o lead do mesmo CNPJ de "Em conversa". */
export function criar(tabela, linha) {
  if (tabela === 'documentos_financeiros') return criarDocumento(linha)
  const id = crypto.randomUUID()
  if (tabela === 'clientes') { const c = { id, nome_fantasia: null, cidade: null, uf: null, celular_whatsapp: null, created_at: h(0), deleted_at: null, status: 'ativo', ...linha }; FX.clientes.push(c); return c }
  const nova = comCliente({ ...cot(id, Math.max(...FX.cotacoes.map((c) => c.numero_servico)) + 1, 'rascunho', linha.cliente_id, '/', '/', 0, { created_at: h(0), updated_at: h(0) }), ...Object.fromEntries(Object.entries(linha).filter(([, v]) => v != null)) })
  FX.cotacoes.unshift(nova); fecharLead(nova)
  return nova
}
function fecharLead(c) {
  const cnpj = String(FX.clientes.find((x) => x.id === c.cliente_id)?.cnpj ?? '').replace(/\D/g, '')
  if (!cnpj) return
  tirar(QUADRO, cnpj)
  const m = MINHAS.find((x) => x.cnpj === cnpj); if (m) Object.assign(m, { status: 'virou_lead', retornar_em: null })
  FX.leads.filter((l) => l.cnpj === cnpj).forEach((l) => { l.status = 'cotando' })
}
/** Ao fechar a cotação o banco cria a operação; aqui é a mesma coisa, só na memória da aba. */
export function aoGravar(tabela, linha) {
  // Como no banco: com motorista e veículo a carga sai da alocação; liberar grava a hora.
  if (tabela === 'operacoes' && linha.status === 'alocando_motorista' && linha.pessoa_alocada_id && linha.veiculo_id) linha.status = 'aguardando_liberacao_fiscal'
  if (tabela === 'operacoes' && linha.status === 'liberada_coleta') linha.liberada_em ??= h(0)
  if (tabela === 'cotacoes' && linha.status === 'convertida' && !FX.operacoes.some((o) => o.cotacao_id === linha.id)) FX.operacoes.unshift(completar(operacao(`00000000-0000-4000-8000-000000000${linha.numero_servico}`, linha.id, linha.cliente_id, { updated_at: h(0), created_at: h(0) })))
}
