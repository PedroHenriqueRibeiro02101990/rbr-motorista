import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dadosDaCarga, encaminhar, fraseAprendizado, obsCotacao, passoSugerido, responder, retomar, separarEntrada, travaAnexos, travaEscrita, type ItemCaixa, type MsgAberta } from '../src/lib/comercialCaixa.ts'

const item = (id: string, x: Partial<ItemCaixa>): ItemCaixa => ({ id, caixa: 'c', pasta: 'entrada', direcao: 'entrada', de: 'A <a@b.com>', para: '', assunto: '', trecho: '', recebido_em: '2026-12-22T10:00:00Z', lida: true, anexos: 0, classe: null, resumo: null, respondida_em: null, envio_erro: null, cnpj: null, empresa: null, ...x })
const msg = (x: Partial<MsgAberta> = {}): MsgAberta => ({ id: 'm', caixa: 'c', pasta: 'entrada', direcao: 'entrada', de: 'Carla <carla@agro.com>', para: 'c', cc: null, assunto: 'RE: Re: Frete', corpo: 'Oi', recebido_em: '', anexos: [], cnpj: null, empresa: null, contato: 'carla@agro.com', responder_a: null, respondida_em: null, envio_erro: null, classe: 'cotacao', resumo: null, dados: {}, sugestao: null, sugestao_motivo: null, ia: 'ok', fio: [], com_voce: false, ...x })

test('entrada: reclamação e cotação primeiro, a mais antiga na frente; respondida e sem classe ficam no resto', () => {
  const r = separarEntrada([item('nova', { classe: 'cotacao', recebido_em: '2026-12-22T12:00:00Z' }), item('velha', { classe: 'cotacao' }), item('recl', { classe: 'reclamacao', recebido_em: '2026-12-22T13:00:00Z' }), item('ok', { classe: 'cotacao', respondida_em: 'x' }), item('spam', { classe: 'outro' }), item('s', {})])
  assert.deepEqual(r.primeiro.map((x) => x.id), ['recl', 'velha', 'nova'])
  assert.deepEqual(r.resto.map((x) => x.id), ['ok', 'spam', 's'])
})
test('direcionamento: diz o que falta, e quando não falta nada manda cotar', () => {
  assert.match(passoSugerido(msg({ dados: { origem: 'SP', destino: 'BH' } })).texto, /pedindo: carga, peso, veículo, valor da mercadoria/)
  const cheio = msg({ dados: { origem: 'SP', destino: 'BH', tipo_carga: 'aço', peso: '27 t', veiculo: 'carreta', valor_mercadoria: '100 mil' } })
  assert.deepEqual(passoSugerido(cheio), { texto: 'Já tem tudo para cotar.', acao: 'cotacao', rotulo: 'Fazer a cotação' })
  assert.equal(dadosDaCarga(cheio.dados).falta.length, 0)
  assert.equal(passoSugerido(msg({ classe: 'sair', cnpj: '1', com_voce: true })).acao, 'nao_contatar')
  assert.equal(passoSugerido(msg({ classe: 'sair', cnpj: '1' })).acao, 'arquivar') // empresa de outra pessoa
  assert.equal(passoSugerido(msg({ classe: 'reclamacao' })).acao, undefined)
  assert.match(obsCotacao(cheio), /Carla, carla@agro\.com\. Origem: SP\. Destino: BH/)
})
test('responder, encaminhar e retomar', () => {
  assert.deepEqual(responder(msg({ sugestao: 'Fechou!' })), { responder_a: 'm', rascunho: null, para: 'carla@agro.com', cc: '', assunto: 'Re: Frete', corpo: 'Fechou!', anexos: [] })
  assert.equal(responder(msg({ sugestao: 'Fechou!', rascunho: { id: 'r', para: 'a@b.com', cc: null, assunto: 'x', corpo: 'meu texto' } })).corpo, 'meu texto')
  const e = encaminhar(msg()); assert.equal(e.assunto, 'Enc: Frete'); assert.equal(e.para, ''); assert.equal(e.responder_a, null)
  assert.equal(retomar(msg({ pasta: 'rascunhos', responder_a: 'z' })).rascunho, 'm'); assert.equal(retomar(msg({ pasta: 'saida' })).rascunho, null)
})
test('trava do envio', () => {
  const b = { para: 'a@b.com', cc: '', assunto: 'Frete', corpo: 'texto bem longo' }
  assert.equal(travaEscrita(b), null)
  assert.equal(travaEscrita({ ...b, para: '' }), 'Preencha para quem vai.')
  assert.equal(travaEscrita({ ...b, cc: 'ruim' }), 'Confira o e-mail ruim.')
  assert.match(travaEscrita({ ...b, cc: 'a@a.co b@a.co c@a.co d@a.co e@a.co' })!, /No máximo 5/)
})
test('frase do aprendizado', () => {
  const z = { respostas: 0, sem_mudar: 0, correcoes: 0, pode_esquecer: true, exemplos: [] }
  assert.match(fraseAprendizado(z), /ainda não aprendeu/)
  assert.equal(fraseAprendizado({ ...z, respostas: 4, sem_mudar: 3, correcoes: 1 }), 'Aprendeu com 4 respostas em 90 dias. 75% saíram do jeito que ela escreveu. Você corrigiu 1 classificação.')
})

test('anexos: quantidade, tamanho e tipos que o e-mail barra', () => {
  const mb = 1024 * 1024
  assert.equal(travaAnexos([], [{ name: 'proposta.pdf', size: mb }]), null)
  assert.match(travaAnexos([{ tamanho: 14 * mb }], [{ name: 'foto.jpg', size: 2 * mb }])!, /15 MB/)
  assert.match(travaAnexos(Array(10).fill({ tamanho: 1 }), [{ name: 'a.pdf', size: 1 }])!, /10 anexos/)
  assert.match(travaAnexos([], [{ name: 'x.exe', size: 9 }])!, /barrado/)
})
