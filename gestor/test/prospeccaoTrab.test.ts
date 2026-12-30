// node --test --experimental-strip-types gestor/test/prospeccaoTrab.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { telefoneNacional, formatarTelefone, linkLigar, linkWhatsapp, linkEmail, visibilidadeTrabalho, situacaoIa, retornoVencido, amanhaNove, textoRetorno, paraCampo, atalhosRetorno, type ItemTrab, travaEnvio, NAO_CONTATAR, faltaNoResultado, oQueAcontece, ordemDoDia, canalSugerido } from '../src/lib/prospeccaoTrab.ts'

test('telefone: tira o 55 e aceita só 10 ou 11 dígitos', () => {
  assert.equal(telefoneNacional('+55 (11) 98888-7777'), '11988887777')
  assert.equal(telefoneNacional('1133334444'), '1133334444')
  assert.equal(telefoneNacional('123'), '')
  assert.equal(telefoneNacional(null), '')
})

test('formata e monta links; telefone ruim não vira link', () => {
  assert.equal(formatarTelefone('11988887777'), '(11) 98888-7777')
  assert.equal(formatarTelefone('1133334444'), '(11) 3333-4444')
  assert.equal(linkLigar('11988887777'), 'tel:+5511988887777')
  assert.equal(linkWhatsapp('(11) 98888-7777', 'Oi & tudo bem'), 'https://wa.me/5511988887777?text=Oi%20%26%20tudo%20bem')
  assert.equal(linkWhatsapp('abc'), null)
  assert.equal(linkEmail('compras@empresa.com.br'), 'mailto:compras@empresa.com.br')
  assert.equal(linkEmail('sem arroba'), null)
})

test('menu: sem papel do banco não aparece; em teste leva o selo', () => {
  assert.deepEqual(visibilidadeTrabalho(null), { visivel: false, emTeste: false, prospeccao: false })
  assert.deepEqual(visibilidadeTrabalho({ papel: null, em_teste: true }), { visivel: false, emTeste: false, prospeccao: false })
  assert.deepEqual(visibilidadeTrabalho({ papel: 'vendedor', em_teste: false }), { visivel: true, emTeste: false, prospeccao: true })
  assert.deepEqual(visibilidadeTrabalho({ papel: 'gestor', em_teste: true }), { visivel: true, emTeste: true, prospeccao: true })
})

test('retorno vencido só vale para "ligar depois" com data passada', () => {
  const base = { status: 'ligar_depois', retornar_em: '2026-12-19T12:00:00Z' } as ItemTrab
  assert.equal(retornoVencido(base, new Date('2026-12-19T13:00:00Z')), true)
  assert.equal(retornoVencido(base, new Date('2026-12-19T11:00:00Z')), false)
  assert.equal(retornoVencido({ ...base, status: 'reservada' }, new Date('2026-12-20T00:00:00Z')), false)
})

test('"ligar depois" padrão é amanhã às 9h', () => {
  const d = amanhaNove(new Date(2026, 11, 19, 15, 30))
  assert.equal(d.getDate(), 20); assert.equal(d.getHours(), 9); assert.equal(d.getMinutes(), 0)
})

import { rascunhoModelo, resumoConversa, MODELOS_TEXTO } from '../src/lib/prospeccaoTrab.ts'
test('rascunhoModelo: sem resposta é primeiro contato; pedido de cotação pede dados; resposta simples agradece', () => {
  assert.equal(rascunhoModelo([]).assunto, MODELOS_TEXTO.primeiro.assunto)
  assert.equal(rascunhoModelo([{ quando: '2026-12-20T10:00:00Z', direcao: 'nos', canal: 'ligacao', de: null, texto: 'ligou' }]).assunto, MODELOS_TEXTO.primeiro.assunto)
  assert.equal(rascunhoModelo([{ quando: '2026-12-21T10:00:00Z', direcao: 'eles', canal: 'email', de: 'a@b.com', texto: 'Conseguem cotar uma carga para Curitiba?' }]).assunto, MODELOS_TEXTO.cotacao.assunto)
  assert.equal(rascunhoModelo([{ quando: '2026-12-21T10:00:00Z', direcao: 'eles', canal: 'email', de: 'a@b.com', texto: 'Obrigado, por ora não.' }]).assunto, MODELOS_TEXTO.agradecer.assunto)
})
test('resumoConversa junta só o que eles disseram, cortado', () => {
  const m = [{ quando: '2', direcao: 'eles' as const, canal: 'email', de: null, texto: 'Carga  para\nCuritiba' }, { quando: '1', direcao: 'nos' as const, canal: 'email', de: null, texto: 'oi' }]
  assert.equal(resumoConversa(m), 'Carga para Curitiba')
  assert.ok(resumoConversa([{ ...m[0], texto: 'x'.repeat(900) }]).length <= 400)
})
test('linkEmail com corpo', () => {
  assert.equal(linkEmail('a@b.com', 'Oi', 'Texto 1'), 'mailto:a@b.com?subject=Oi&body=Texto%201')
  assert.equal(linkEmail('inválido', 'Oi'), null)
})

test('botão Enviar e-mail: só acende com envio ligado, senha cadastrada e campos preenchidos', () => {
  const ok = { ligado: true, teste: false, de: 'a@rbr.invalid', tem_senha: true }
  const texto = 'Oi, tudo bem? Segue a cotação.'
  assert.equal(travaEnvio(ok, 'cliente@exemplo.com.br', 'Cotação', texto), null)
  assert.match(travaEnvio({ ...ok, ligado: false }, 'cliente@exemplo.com.br', 'Cotação', texto)!, /desligado/)
  assert.match(travaEnvio({ ...ok, tem_senha: false }, 'cliente@exemplo.com.br', 'Cotação', texto)!, /senha/)
  assert.match(travaEnvio(ok, 'a@x.com, b@x.com', 'Cotação', texto)!, /e-mail do cliente/)
  assert.ok(travaEnvio(null, 'cliente@exemplo.com.br', 'Cotação', texto))
})

test('retorno marcado: vencido, hoje, amanhã e outro dia', () => {
  const agora = new Date(2026, 11, 22, 10, 0)
  const r = (d: Date) => textoRetorno({ status: 'ligar_depois', retornar_em: d.toISOString() }, agora)
  assert.deepEqual(r(new Date(2026, 11, 21, 9, 0)), { texto: 'Era para ligar ontem às 09:00', tom: 'vencido' })
  assert.deepEqual(r(new Date(2026, 11, 22, 14, 30)), { texto: 'Ligar hoje às 14:30', tom: 'hoje' })
  assert.deepEqual(r(new Date(2026, 11, 23, 9, 0)), { texto: 'Ligar amanhã às 09:00', tom: 'futuro' })
  assert.deepEqual(r(new Date(2026, 11, 28, 9, 0)), { texto: 'Ligar 28/12 às 09:00', tom: 'futuro' })
  assert.equal(textoRetorno({ status: 'reservada', retornar_em: agora.toISOString() }, agora), null)
})

test('atalhos do retorno pulam o fim de semana e o campo usa a hora local', () => {
  const sexta = new Date(2026, 11, 18, 15, 0)
  const util = atalhosRetorno(sexta).find((a) => a.rotulo === 'Próximo dia útil')!.quando
  assert.equal(util.getDate(), 21); assert.equal(util.getDay(), 1)
  assert.equal(paraCampo(new Date(2026, 0, 5, 9, 7)), '2026-01-05T09:07')
})

test('ordem do dia: retorno que venceu, depois reservada sem contato, depois a melhor livre', () => {
  const agora = new Date('2026-12-22T15:00:00-03:00')
  const e = (cnpj: string, nota: number, x: Partial<ItemTrab> = {}) => ({ cnpj, empresa: cnpj, nota, status: 'livre', telefone: '1133334444', whatsapp: null, email: null, ...x }) as ItemTrab
  const minhas = [
    e('reservada', 70, { status: 'reservada', tentativas: 0 }),
    e('ja-falei', 99, { status: 'reservada', tentativas: 1 }),
    e('em-conversa', 98, { status: 'atendeu', tentativas: 1 }),
    e('retorno-futuro', 97, { status: 'ligar_depois', retornar_em: '2026-12-22T16:00:00-03:00' }),
    e('retorno-hoje', 60, { status: 'ligar_depois', retornar_em: '2026-12-22T14:00:00-03:00' }),
    e('retorno-velho', 50, { status: 'ligar_depois', retornar_em: '2026-12-20T09:00:00-03:00' }),
  ]
  const livres = [e('livre-80', 80), e('livre-90', 90), e('reservada', 70)]
  assert.deepEqual(ordemDoDia({ minhas, livres }, new Set(), agora).map((p) => p.item.cnpj), ['retorno-velho', 'retorno-hoje', 'reservada', 'livre-90', 'livre-80'])
  assert.deepEqual(ordemDoDia({ minhas, livres }, new Set(['retorno-velho', 'reservada', 'livre-90']), agora).map((p) => p.item.cnpj), ['retorno-hoje', 'livre-80'])
})

test('canal sugerido: liga no horário; fora dele WhatsApp, depois e-mail', () => {
  const i = { telefone: '1133334444', whatsapp: '11988887777', email: 'a@b.com' } as ItemTrab
  assert.equal(canalSugerido(i, true), 'ligacao')
  assert.equal(canalSugerido(i, false), 'whatsapp')
  assert.equal(canalSugerido({ ...i, whatsapp: null }, false), 'email')
})

test('resultado: o que falta para salvar e o que o sistema faz depois', () => {
  assert.match(faltaNoResultado(null, '', null)!, /como foi/)
  assert.match(faltaNoResultado('atendeu', ' ', null)!, /conversaram/)
  assert.equal(faltaNoResultado('atendeu', 'Falei com a Ana', null), null)
  assert.match(faltaNoResultado('sem_interesse', '', null)!, /motivo/)
  assert.equal(faltaNoResultado('sem_interesse', '', 'Achou caro'), null)
  assert.equal(faltaNoResultado('sem_resposta', '', null), null)
  const x = { tentativas: 0, motivo: null, seguinte: null, temEmail: true }
  assert.match(oQueAcontece('sem_resposta', x), /Tentativa 1 de 4.*2 dias/)
  assert.match(oQueAcontece('sem_resposta', { ...x, tentativas: 3 }), /descansa 30 dias/)
  assert.match(oQueAcontece('sem_interesse', { ...x, motivo: NAO_CONTATAR }), /para sempre/)
  assert.match(oQueAcontece('telefone_errado', { ...x, seguinte: '(11) 4000-0000' }), /4000-0000/)
})

test('quem falou e não disse como foi vem antes de tudo, mesmo se já não estava na ordem', () => {
  const base = { cnpj: '1', empresa: 'A', razao_social: 'A', municipio: null, uf: null, segmento: null, porte: null, nota: 50, classe: null, telefone: null, whatsapp: null, email: null, site: null, veiculo: null } as const
  const f = { minhas: [{ ...base, status: 'reservada' as const, nota: 90 }, { ...base, cnpj: '2', status: 'reservada' as const, tentativas: 1 }], livres: [] }
  assert.deepEqual(ordemDoDia(f, new Set(), new Date(), '2').map((p) => [p.item.cnpj, p.tipo]), [['2', 'pendente'], ['1', 'reservada']])
  assert.deepEqual(ordemDoDia(f, new Set(), new Date(), 'x').map((p) => p.item.cnpj), ['1'])
})

test('quem usa só Conversas não ganha a Prospecção; resposta antiga do banco vale como sim', () => {
  assert.deepEqual(visibilidadeTrabalho({ papel: 'gestor', em_teste: true, prospeccao: false }), { visivel: true, emTeste: true, prospeccao: false })
})
test('espera da IA: vence, e com a fila sem ninguém não espera nada', () => {
  assert.equal(situacaoIa(true, false, true), 'esperando')
  assert.equal(situacaoIa(true, false, undefined), 'esperando')
  assert.equal(situacaoIa(true, true, true), 'sem_resposta')
  assert.equal(situacaoIa(true, false, false), 'desligada')
  assert.equal(situacaoIa(false, false, false), 'desligada')
  assert.equal(situacaoIa(false, false, true), 'livre')
})
