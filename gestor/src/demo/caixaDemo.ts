// @ts-nocheck
// Caixa de e-mail INVENTADA da prévia sem login. Empresas, pessoas e textos são fictícios; nada sai do navegador.
const h = (n) => new Date(Date.now() - n * 3_600_000).toISOString()
const EU = 'pedro@rbrcargo.com.br'
let n = 0
const m = (x) => ({ id: `cx${++n}`, caixa: EU, pasta: 'entrada', direcao: 'entrada', de: EU, para: EU, cc: null, assunto: '', corpo: '', recebido_em: h(1), lida: false, anexos: [], classe: null, resumo: null, dados: {}, sugestao: null, sugestao_motivo: null, ia: null, respondida_em: null, envio_erro: null, cnpj: null, empresa: null, responder_a: null, contato: null, ...x })
const CX = [
  m({ contato: 'compras@agrosul.invalid', de: 'Carla Menezes <compras@agrosul.invalid>', empresa: 'Agro Sul Grãos', cnpj: '3', assunto: 'Re: Carga fechada saindo de SP', recebido_em: h(2), classe: 'cotacao', ia: 'ok',
    corpo: 'Oi, temos uma carga de grãos para Santos semana que vem, conseguem cotar? São uns 30 mil kg, carreta graneleira.', resumo: 'Quer cotar 30 t de grãos para Santos, em carreta graneleira.', dados: { destino: 'Santos/SP', tipo_carga: 'grãos', peso: '30.000 kg', veiculo: 'carreta graneleira' },
    sugestao: 'Fechou, Carla!\n\nPara já te devolver a cotação certinha, me confirma só o endereço de coleta e o valor aproximado da mercadoria?', sugestao_motivo: 'Pediu cotação: pede só o que falta.' }),
  m({ contato: 'expedicao@palcoforte.invalid', de: 'Rodrigo Alves <expedicao@palcoforte.invalid>', empresa: 'Estruturas Palco Forte', assunto: 'Frete para evento em Campinas', recebido_em: h(4), classe: 'cotacao', ia: 'ok', anexos: [{ nome: 'lista-de-material.pdf', tamanho: 182000, caminho: 'entrada/demo/1/0-lista-de-material.pdf' }],
    corpo: 'Bom dia. Precisamos levar treliças e painel de LED de Guarulhos para Campinas no sábado. São 12 toneladas, uma carreta sider. O material vale uns R$ 400 mil.', resumo: 'Precisa de uma carreta sider de Guarulhos para Campinas, no sábado.', dados: { origem: 'Guarulhos/SP', destino: 'Campinas/SP', tipo_carga: 'treliças e painel de LED', peso: '12 t', veiculo: 'carreta sider', valor_mercadoria: 'R$ 400 mil' },
    sugestao: 'Combinado, Rodrigo!\n\nRecebi a lista e já tenho o que preciso. Vou montar a cotação e te mando ainda por aqui.\n\nSó me confirma o CNPJ para o cadastro?', sugestao_motivo: 'Já mandou os dados da carga: falta só o CNPJ.' }),
  m({ contato: 'paulo@guindasteleste.invalid', de: 'Paulo Teixeira <paulo@guindasteleste.invalid>', empresa: 'Locadora Guindaste Leste', assunto: 'Re: Transporte de equipamentos', recebido_em: h(20), lida: true, classe: 'duvida', ia: 'ok',
    corpo: 'Vocês têm seguro para carga de equipamento de alto valor?', resumo: 'Pergunta se a carga de alto valor vai segurada.',
    sugestao: 'Oi Paulo, temos sim. Toda carga vai segurada e é averbada uma a uma.\n\nQuer me passar origem, destino e o valor do equipamento para eu já ver a cobertura?', sugestao_motivo: 'Dúvida sobre seguro: responde e puxa para a carga.' }),
  m({ contato: 'suprimentos@moinhocl.invalid', de: 'Fernanda Rocha <suprimentos@moinhocl.invalid>', empresa: 'Moinho Campo Largo', assunto: 'Frete semanal de farinha', recebido_em: h(0.1), ia: 'pendente',
    corpo: 'Olá, vocês fazem rota fixa toda semana de Campo Largo para Joinville? Farinha ensacada, truck.' }),
  m({ contato: 'contato@tintasdiadema.invalid', de: 'Marcelo Dias <contato@tintasdiadema.invalid>', empresa: 'Tintas Diadema', assunto: 'Re: Apresentação RBR', recebido_em: h(27), lida: true, classe: 'agora_nao', ia: 'ok', corpo: 'Obrigado, mas já temos transportadora fixa no momento.', resumo: 'Já tem transportadora fixa.',
    sugestao: 'Combinado, Marcelo, obrigado pelo retorno!\n\nSe um dia precisar de um reforço, é só me chamar.', sugestao_motivo: 'Agradece e deixa a porta aberta.' }),
  m({ contato: 'promo@rastreador.invalid', pasta: 'promocoes', de: 'Promoções Rastreador <promo@rastreador.invalid>', assunto: 'Rastreador com 70% de desconto', recebido_em: h(30), classe: 'promocao', ia: 'ok', corpo: 'Aproveite a oferta de rastreadores para a sua frota.', resumo: 'Propaganda de rastreador.' }),
  m({ contato: 'ofertas@combustivel.invalid', pasta: 'promocoes', de: 'Cartão Combustível Já <ofertas@combustivel.invalid>', assunto: 'Última chance: 30% OFF', recebido_em: h(44), classe: 'promocao', ia: 'ok', corpo: 'Cartão combustível com 30% OFF. Para sair da lista, clique em descadastrar.' }),
  m({ contato: 'compras@agrosul.invalid', pasta: 'enviados', direcao: 'saida', lida: true, para: 'compras@agrosul.invalid', empresa: 'Agro Sul Grãos', cnpj: '3', assunto: 'Carga fechada saindo de SP', recebido_em: h(29), corpo: 'Oi Carla, tudo bem?\n\nSou da RBR Cargo. A gente atende indústria da região com caminhoneiros parceiros credenciados e homologados.' }),
  m({ contato: 'logistica@pneus.invalid', pasta: 'rascunhos', direcao: 'saida', lida: true, para: 'logistica@pneus.invalid', empresa: null, assunto: 'Rota para o Sul', recebido_em: h(6), corpo: 'Oi, tudo bem?\n\nVi que vocês entregam no Sul toda semana.' }),
  m({ contato: 'frete@ceramica.invalid', pasta: 'saida', direcao: 'saida', lida: true, para: 'frete@ceramica.invalid', empresa: 'Cerâmica Tatuí', assunto: 'Dados para a cotação', recebido_em: h(3), envio_erro: 'conexão', corpo: 'Fechou!\n\nPara cotar certinho, me passa origem, destino, peso e o valor da mercadoria?' }),
  m({ contato: 'promo2@brindes.invalid', pasta: 'spam', de: 'Brindes Já <promo2@brindes.invalid>', assunto: 'Canetas personalizadas', recebido_em: h(50), corpo: 'Compre 1000 canetas.' }),
]
let APR = [
  { id: 'ap1', tipo: 'resposta', classe: 'cotacao', classe_ia: null, pergunta: 'Conseguem cotar uma carga de Londrina para Santos?', enviado: 'Fechou! Me passa o peso e o valor da mercadoria que eu já faço a conta.', mudou: true, criado_em: h(40) },
  { id: 'ap2', tipo: 'classe', classe: 'duvida', classe_ia: 'preco', pergunta: 'Qual o valor máximo que o seguro cobre?', enviado: null, mudou: true, criado_em: h(60) },
  { id: 'ap3', tipo: 'resposta', classe: 'agora_nao', classe_ia: null, pergunta: 'No momento não precisamos.', enviado: 'Combinado, obrigado pelo retorno! Fico à disposição.', mudou: false, criado_em: h(80) },
]
const soma = { respostas: 14, sem_mudar: 9, correcoes: 3 }
const acha = (id) => CX.find((x) => x.id === id)
const naPasta = (x, p) => x.pasta === p
export const RPC_CAIXA = {
  comercial_caixa_listar: (a) => {
    const b = (a.p_busca ?? '').toLowerCase(), c = (f) => CX.filter(f).length
    return {
      itens: CX.filter((x) => naPasta(x, a.p_pasta) && (!b || `${x.de} ${x.para} ${x.assunto} ${x.corpo} ${x.empresa}`.toLowerCase().includes(b))).sort((x, y) => y.recebido_em.localeCompare(x.recebido_em)).map((x) => ({ ...x, trecho: x.corpo.replace(/\s+/g, ' ').slice(0, 140), anexos: x.anexos.length })),
      contagem: { entrada: c((x) => x.pasta === 'entrada' && !x.lida), saida: c((x) => x.pasta === 'saida'), rascunhos: c((x) => x.pasta === 'rascunhos'), spam: c((x) => x.pasta === 'spam' && !x.lida), promocoes: c((x) => x.pasta === 'promocoes' && !x.lida) },
    }
  },
  comercial_caixa_abrir: (a) => {
    const x = acha(a.p_id); x.lida = true
    if (x.ia === 'pendente') { // na prévia a "IA" responde na segunda leitura
      if (x.viu) Object.assign(x, x.volta ?? { ia: 'ok', classe: 'cotacao', resumo: 'Quer uma rota fixa semanal de Campo Largo para Joinville.', dados: { origem: 'Campo Largo/PR', destino: 'Joinville/SC', tipo_carga: 'farinha ensacada', veiculo: 'truck' }, sugestao: 'Oi Fernanda, tudo bem? Fazemos sim!\n\nPara montar a rota, me passa o peso por viagem e o valor aproximado da carga?', sugestao_motivo: 'Rota fixa: pede só o que falta.' }, { volta: null })
      x.viu = true
    }
    return { ...x, rascunho: CX.filter((y) => y.responder_a === x.id && y.pasta === 'rascunhos').pop() ?? null, com_voce: x.cnpj === '3', fio: CX.filter((y) => y.id === x.id || (x.pasta !== 'rascunhos' && y.contato === x.contato && ['entrada', 'enviados', 'arquivados'].includes(y.pasta))).sort((p, q) => p.recebido_em.localeCompare(q.recebido_em)).map((y) => ({ id: y.id, direcao: y.direcao, de: y.de, para: y.para, quando: y.recebido_em, texto: y.corpo, anexos: y.anexos })) }
  },
  comercial_caixa_mudar: (a) => {
    const x = acha(a.p_id); if (!x) return null
    if (a.p_acao === 'nao_lida') x.lida = false
    else if (a.p_acao === 'restaurar') { x.pasta = x.antes ?? 'entrada'; x.antes = null } else { x.antes = x.pasta; x.pasta = { arquivar: 'arquivados', excluir: 'lixeira', spam: 'spam' }[a.p_acao] }
    return null
  },
  comercial_caixa_rascunho: (a) => {
    let x = a.p_id && acha(a.p_id)
    if (!x) { x = m({ pasta: 'rascunhos', direcao: 'saida', lida: true, responder_a: a.p_responder_a, empresa: acha(a.p_responder_a)?.empresa ?? null }); CX.push(x) }
    Object.assign(x, { para: a.p_para, contato: a.p_para, cc: a.p_cc, assunto: a.p_assunto, corpo: a.p_corpo, anexos: a.p_anexos ?? [], recebido_em: h(0) })
    return x.id
  },
  comercial_caixa_classe: (a) => { const x = acha(a.p_id); APR = [{ id: `ap${Date.now()}`, tipo: 'classe', classe: a.p_classe, classe_ia: x.classe, pergunta: x.corpo.slice(0, 160), enviado: null, mudou: true, criado_em: h(0) }, ...APR]; soma.correcoes++; x.classe = a.p_classe; if (a.p_classe === 'promocao') x.pasta = 'promocoes'; else if (x.pasta === 'promocoes') x.pasta = 'entrada'; return null },
  comercial_caixa_pedir_ia: (a) => {
    const x = acha(a.p_id), nome = x.de.split(' ')[0]
    const textos = { 'Mais curto': `Fechou, ${nome}! Me passa só o que falta da carga?`, 'Mais formal': `Prezado(a) ${nome}, agradecemos o contato.\n\nPara elaborarmos a cotação, poderia nos informar os dados que faltam da carga?`, 'Mais simpático': `Oi ${nome}, que bom falar com você!\n\nVou cuidar disso pessoalmente. Me conta o que falta da carga que eu já monto tudo?` }
    Object.assign(x, { ia: 'pendente', viu: false, volta: { ia: 'ok', sugestao: textos[a.p_instrucao] ?? `Combinado, ${nome}!\n\nMe manda os dados que faltam da carga e eu já preparo a cotação para você.` } }); return null
  },
  comercial_ia_resumo: () => ({ ...soma, pode_esquecer: true, exemplos: APR }),
  comercial_ia_esquecer: (a) => { APR = APR.filter((x) => x.id !== a.p_id); return null },
}
/** Botão "Enviar" da caixa: na prévia só muda de pasta. */
export function enviarCaixa(a) {
  const o = a.responder_a && acha(a.responder_a), k = CX.findIndex((x) => x.id === a.rascunho)
  if (k >= 0) CX.splice(k, 1)
  CX.push(m({ pasta: 'enviados', direcao: 'saida', lida: true, para: a.para, contato: a.para, cc: a.cc, assunto: a.assunto, corpo: a.corpo, anexos: a.anexos ?? [], empresa: o?.empresa ?? null, cnpj: o?.cnpj ?? null, recebido_em: h(0) }))
  if (o) {
    o.respondida_em = h(0)
    if (o.sugestao) { const mudou = o.sugestao.trim() !== a.corpo.trim(); soma.respostas++; if (!mudou) soma.sem_mudar++; APR = [{ id: `ap${Date.now()}`, tipo: 'resposta', classe: o.classe ?? 'outro', classe_ia: null, pergunta: o.corpo.slice(0, 160), enviado: a.corpo.slice(0, 240), mudou, criado_em: h(0) }, ...APR] }
  }
  return { ok: true, teste: false, de: EU }
}
