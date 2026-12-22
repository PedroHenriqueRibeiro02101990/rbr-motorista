// Conferência visual do Comercial contra o protótipo aprovado (19/12): sobe o build local com dados de exemplo (nenhuma chamada vai ao Supabase real)
// e tira as capturas. Como rodar (da pasta gestor/): npx vite build && npx vite preview --port 4173 --strictPort  e, em outro terminal,
// OUT=/tmp/prova node e2e/prova-visual-comercial.cjs   (PW_MODULE=<caminho do playwright> se estiver fora daqui)
const { chromium } = require(process.env.PW_MODULE || 'playwright')
const BASE = process.env.BASE_URL || 'http://localhost:4173'
const OUT = process.env.OUT || '/tmp/prova'
const USER = '11111111-1111-4111-8111-111111111111'
const h = (n) => new Date(Date.now() - n * 3_600_000).toISOString()
const cot = (id, num, st, cli, o, d, v, extra = {}) => ({ id, numero_servico: num, status: st, cidade_origem: o, cidade_destino: d, origem: null, valor_total: v, margem_ajustada: 0.185, cliente_id: cli, eh_teste: false, updated_at: h(30), perdida_em: null, cancelada_em: null, motivo_perda: null, created_at: h(100), ...extra })
const FX = {
  parametros_sistema: [{ chave: 'PROSPECCAO_UI_LIBERADA', valor: 'nao' }],
  pessoas: [{ id: 'pes-1', auth_user_id: USER, nome: 'Pedro Ribeiro', papel: 'gestor_rbr', status: 'ativo', cpf: null, email: 'p@x' }],
  clientes: [
    { id: 'c1', razao_social: 'Logik Transportes', nome_fantasia: null, cidade: 'Belo Horizonte', uf: 'MG', celular_whatsapp: '31999990000', condicoes_pagamento_prazo: '30 dias', created_at: h(24 * 200) },
    { id: 'c2', razao_social: 'Radiomex', nome_fantasia: null, cidade: 'São Paulo', uf: 'SP', celular_whatsapp: '11999990000', condicoes_pagamento_prazo: '28 dias', created_at: h(24 * 300) },
    { id: 'c3', razao_social: 'Consórcio Manancial', nome_fantasia: null, cidade: 'Belo Horizonte', uf: 'MG', celular_whatsapp: null, condicoes_pagamento_prazo: '30 dias', created_at: h(24 * 120) },
    { id: 'c4', razao_social: 'Hospitalar Norte', nome_fantasia: null, cidade: 'Manaus', uf: 'AM', celular_whatsapp: '92999990000', condicoes_pagamento_prazo: '21 dias', created_at: h(24 * 400) },
  ],
  cotacoes: [
    cot('k1', 421, 'enviada', 'c1', 'Belo Horizonte', 'Caçapava', 18400, { updated_at: h(10), created_at: h(24 * 12) }),
    cot('k2', 417, 'enviada', 'c3', 'Belo Horizonte', 'Contagem', 42000, { updated_at: h(24 * 5), created_at: h(24 * 8) }),
    cot('k3', 425, 'rascunho', 'c4', 'São Paulo', 'Londrina', 0, { created_at: h(24 * 63) }),
    cot('k4', 412, 'convertida', 'c2', 'Belo Horizonte', 'São Paulo', 22000, { created_at: h(24 * 41) }),
    cot('k5', 409, 'perdida', 'c4', 'Campinas', 'Curitiba', 9800, { motivo_perda: 'preco', perdida_em: h(48), created_at: h(24 * 63) }),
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
const RPC = {
  prospeccao_trab_conversa: () => ({
    mensagens: [...MSGS].reverse(),
    sugestao: modoConv === 'ia' ? { id: 's1', status: 'ok', criado_em: h(1), motivo: 'Pediu cotação: pede só o que falta, no máximo 2 perguntas.', texto: 'Fechou, Carla!\n\nPara já te devolver a cotação certinha, me confirma só:\n1) Endereço de coleta em Londrina e porto de entrega em Santos;\n2) Valor aproximado da mercadoria e o CNPJ.\n\nSe preferir, me chama no WhatsApp.' }
      : modoConv === 'fila' ? { id: 's2', status: 'pendente', criado_em: h(0), motivo: null, texto: null } : null,
  }),
  prospeccao_trab_pedir_sugestao: () => { modoConv = 'fila'; return { id: 's2', status: 'pendente' } },
  current_papel: () => 'gestor_rbr',
  prospeccao_eh_pedro: () => true,
  central_eh_admin: () => true,
  central_eh_sdr: () => true,
  central_sdr_lista: () => [],
  central_sdr_encher: () => 0,
  prospeccao_trab_acesso: () => ({ papel: 'gestor', em_teste: true }),
  prospeccao_trab_quadro: () => [
    { cnpj: '1', empresa: 'Frigorífico Vale Verde', municipio: 'Anápolis', uf: 'GO', nota: 88, status: 'reservada', atualizado_em: h(3), responsavel_nome: 'José Carlos' },
    { cnpj: '2', empresa: 'Laticínios Serra', municipio: 'Passos', uf: 'MG', nota: 91, status: 'reservada', atualizado_em: h(6), responsavel_nome: 'Pedro' },
    { cnpj: '3', empresa: 'Agro Sul Grãos', municipio: 'Londrina', uf: 'PR', nota: 92, status: 'atendeu', atualizado_em: h(9), responsavel_nome: 'Pedro' },
  ],
  prospeccao_trab_resumo: () => ({ dias: 7, base: { total: 66652, livres_agora: 61890, nao_contatar: 112 }, funil: { virou_lead: 3 },
    por_pessoa: [{ pessoa_id: 'a', nome: 'Pedro', ligacoes: 31, whatsapp: 12, emails: 9, atendeu: 11, sem_interesse: 6, reservas_abertas: 14, leads: 2 }, { pessoa_id: 'b', nome: 'José Carlos', ligacoes: 24, whatsapp: 8, emails: 14, atendeu: 7, sem_interesse: 4, reservas_abertas: 9, leads: 1 }] }),
  prospeccao_trab_virar_lead: () => ({ lead_id: 'l9' }),
  prospeccao_trab_fila: () => ({
    horario_ok: true, reservas_abertas: 2, reservas_max: 30,
    minhas: [item('3', 'Agro Sul Grãos', 'Londrina', 'PR', 'Agro', 92, { status: 'reservada', responsavel_nome: null }), item('4', 'Metalúrgica Ibiporã', 'Ibiporã', 'PR', 'Indústria', 79, { status: 'reservada' })],
    livres: [item('1', 'Frigorífico Vale Verde', 'Anápolis', 'GO', 'Alimentos', 88), item('2', 'Laticínios Serra', 'Passos', 'MG', 'Alimentos', 85), item('5', 'Cerâmica Tatuí', 'Tatuí', 'SP', 'Indústria', 74)],
  }),
}
async function rodar(browser, nome, vp, rotas) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: Number(process.env.DSF || 2) })
  const exp = Math.floor(Date.now() / 1000) + 86400
  const jwt = `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: USER, role: 'authenticated', exp })).toString('base64url')}.assinatura`
  const sessao = { access_token: jwt, refresh_token: 'r', expires_in: 86400, expires_at: exp, token_type: 'bearer', user: { id: USER, aud: 'authenticated', email: 'gestor@teste', app_metadata: {}, user_metadata: {} } }
  await ctx.addInitScript((s) => { try { localStorage.setItem('sb-kwscmegsfbtvlnyxougt-auth-token', JSON.stringify(s)) } catch { /* sem storage */ } }, sessao)
  await ctx.route(/supabase\.co\//, async (route) => {
    const req = route.request(); const url = new URL(req.url())
    const json = (c, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(c) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    if (url.pathname.startsWith('/auth/v1/user')) return json(sessao.user)
    if (url.pathname.startsWith('/auth/v1/')) return json(sessao)
    if (url.pathname.startsWith('/rest/v1/rpc/')) { const f = RPC[url.pathname.split('/').pop()]; return json(f ? f() : null) }
    if (url.pathname.startsWith('/rest/v1/')) {
      let linhas = FX[url.pathname.split('/').pop()] ?? []
      if (linhas.length && (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')) return json(linhas[0])
      if ((req.headers()['accept'] ?? '').includes('vnd.pgrst.object')) return json({ code: 'PGRST116', message: 'sem linhas' }, 406)
      return json(linhas)
    }
    return json({})
  })
  const p = await ctx.newPage()
  const erros = []
  p.on('pageerror', (e) => erros.push(String(e)))
  for (const [arq, caminho, acao] of rotas) {
    await p.goto(BASE + caminho, { waitUntil: 'networkidle' })
    await p.waitForTimeout(900)
    if (acao) await acao(p)
    await p.screenshot({ path: `${OUT}/${nome}-${arq}.png`, fullPage: false })
  }
  if (erros.length) console.log('ERROS DE PÁGINA', nome, erros)
  await ctx.close()
}
;(async () => {
  const browser = await chromium.launch()
  const rotas = [
    ['1-quadro', '/quadros?q=comercial'],
    ['2-lista', '/quadros?q=comercial&vista=lista'],
    ['3-meudia', '/prospeccao'],
    ['4-ficha', '/prospeccao', async (p) => { await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(300) }],
    ['4a-ficha-ia', '/prospeccao', async (p) => { modoConv = 'ia'; await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(500); await p.getByText('Sugestão do agente').scrollIntoViewIfNeeded(); await p.waitForTimeout(200) }],
    ['4b-ficha-editar', '/prospeccao', async (p) => { modoConv = 'ia'; await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Usar e editar' }).click(); await p.waitForTimeout(300); await p.getByLabel('Assunto').scrollIntoViewIfNeeded() }],
    ['4c-ficha-modelo', '/prospeccao', async (p) => { modoConv = 'modelo'; await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(500); await p.getByText('Sugestão do agente').scrollIntoViewIfNeeded(); await p.waitForTimeout(200) }],
    ['4d-ficha-na-fila', '/prospeccao', async (p) => { modoConv = 'modelo'; await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Outra versão' }).click(); await p.waitForTimeout(700); await p.getByText('Sugestão do agente').scrollIntoViewIfNeeded() }],
    ['5-clientes', '/meus-clientes'],
    ['6-relatorio', '/quadros?q=comercial', async (p) => { await p.getByText('📊 Relatório').click(); await p.waitForTimeout(800) }],
    ['7-config', '/configuracoes'],
    ['8-lead-cotacao', '/prospeccao', async (p) => {
      await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(300)
      await p.getByRole('button', { name: 'Virou lead' }).click()
      await p.getByLabel('Nome de quem conversou').fill('Marcos (compras)')
      await p.getByPlaceholder('Anotação').fill('Quer cotar 2 cargas por semana de Londrina para SP')
      await p.getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(2500)
      const t = p.locator('textarea').filter({ hasText: 'Lead da Prospecção' }).first()
      if (await t.count()) await t.scrollIntoViewIfNeeded()
    }],
  ]
  if (process.env.TODAS) {
    const cl = async (p, t) => { await p.getByText('Agro Sul Grãos').first().click(); await p.waitForTimeout(500) }
    const todas = [
      ['01-quadro', '/quadros?q=comercial'],
      ['02-lista-de-cotacoes', '/quadros?q=comercial&vista=lista'],
      ['03-nova-cotacao', '/cotacao?nova=1'],
      ['04-relatorio', '/quadros?q=comercial', async (p) => { await p.getByText('📊 Relatório').click(); await p.waitForTimeout(800) }],
      ['05-meu-dia', '/prospeccao'],
      ['06-ficha-com-sugestao-da-ia', '/prospeccao', async (p) => { modoConv = 'ia'; await cl(p); await p.getByText('Sugestão do agente').scrollIntoViewIfNeeded(); await p.waitForTimeout(200) }],
      ['07-ficha-editar-texto', '/prospeccao', async (p) => { modoConv = 'ia'; await cl(p); await p.getByRole('button', { name: 'Usar e editar' }).click(); await p.waitForTimeout(300); await p.getByLabel('Assunto').scrollIntoViewIfNeeded() }],
      ['08-ficha-sem-ia-modelo', '/prospeccao', async (p) => { modoConv = 'modelo'; await cl(p); await p.getByText('Sugestão do agente').scrollIntoViewIfNeeded(); await p.waitForTimeout(200) }],
      ['09-lead-vira-cotacao', '/prospeccao', async (p) => {
        modoConv = 'ia'; await cl(p)
        await p.getByRole('button', { name: 'Virou lead' }).click()
        await p.getByLabel('Nome de quem conversou').fill('Carla Menezes (compras)')
        await p.getByPlaceholder('Anotação').fill('Quer cotar 2 cargas por semana de Londrina para Santos')
        await p.getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(2500)
        const t = p.locator('textarea').filter({ hasText: 'Lead da Prospecção' }).first(); if (await t.count()) await t.scrollIntoViewIfNeeded() }],
      ...[['geral', 'radar'], ['geral', 'kpis'], ['geral', 'equipe'], ['lista', 'buscar'], ['lista', 'lista'], ['respostas', 'fila'], ['textos', 'jornada'], ['robos', 'procs'], ['robos', 'limites'], ['ajustes', 'ajustes']]
        .map(([aba, parte]) => [`10-controle-${aba}-${parte}`, `/controle?aba=${aba}&parte=${parte}`]),
      ['11-controle-caixa-de-email-exemplo', '/controle?parte=caixa', async (p) => { await p.getByText('Ver com exemplos').click(); await p.waitForTimeout(500); await p.getByText('Re: Carga fechada saindo de SP').first().click(); await p.waitForTimeout(500) }],
      ['12-engrenagem-configuracoes', '/configuracoes'],
      ['13-clientes-cadastros', '/meus-clientes'],
    ]
    await rodar(browser, 'computador', { width: 1440, height: 900 }, todas)
    await rodar(browser, 'celular', { width: 390, height: 844 }, todas)
    await browser.close(); return
  }
  await rodar(browser, 'mobile', { width: 390, height: 800 }, rotas)
  await rodar(browser, 'desktop', { width: 1100, height: 760 }, rotas)
  await rodar(browser, 'largo', { width: 1800, height: 700 }, [['1-quadro', '/quadros?q=comercial']])
  await browser.close()
})()
