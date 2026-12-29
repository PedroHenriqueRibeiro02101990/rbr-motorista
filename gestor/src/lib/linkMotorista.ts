// Link do motorista · montagem da mensagem de WhatsApp (texto aprovado pelo Pedro em 02/12/2026). Função pura.

export type DadosMensagem = {
  nome: string | null
  carga: string | null
  pesoKg: number | null
  coletaCidade: string | null
  coletaUf: string | null
  coletaPrevista: string | null // ISO
  entregaCidade: string | null
  entregaUf: string | null
  placa: string | null
  link: string
}

const cidadeUf = (c: string | null, uf: string | null) => [c, uf].map((x) => (x ?? '').trim()).filter(Boolean).join('/')

export function primeiroNome(nome: string | null | undefined): string {
  const n = String(nome ?? '').trim().split(/\s+/)[0] ?? ''
  return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : ''
}

export function montarMensagemLink(d: DadosMensagem): string {
  const nome = primeiroNome(d.nome)
  const peso = d.pesoKg ? `${Number(d.pesoKg).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kg` : ''
  const carga = [d.carga?.trim(), peso].filter(Boolean).join(' · ')
  let quando = ''
  if (d.coletaPrevista) {
    const dt = new Date(d.coletaPrevista)
    const dia = dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
    const hora = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
    quando = `${dia} às ${hora}`
  }
  const coleta = [cidadeUf(d.coletaCidade, d.coletaUf), quando].filter(Boolean).join(' · ')
  const entrega = cidadeUf(d.entregaCidade, d.entregaUf)

  const linhas = [
    `Fala${nome ? `, ${nome}` : ''}! 👋 Aqui é o Eduardo, da *RBR Cargo* 🚛`,
    'Sua carga está confirmada ✅',
    carga && `📦 *Carga:* ${carga}`,
    coleta && `📍 *Coleta:* ${coleta}`,
    entrega && `🏁 *Entrega:* ${entrega}`,
    d.placa && `🚚 *Placa:* ${d.placa}`,
    'Toda a viagem fica neste link 👇',
    `🔗 ${d.link}`,
    'Comece quando chegar na coleta. É um botão por vez: 1️⃣ *Cheguei para carregar* 2️⃣ *Foto carregado* 3️⃣ *Cheguei no cliente* 4️⃣ *Foto vazio* e 5️⃣ *Foto do canhoto* 📸',
    '⚠️ Só saia com a carga quando os *documentos* aparecerem lá.',
    'Se algo der errado, toque em *Deu problema*.',
    'Sem senha, sem app. Qualquer coisa, me chama aqui. Boa viagem! 🙏',
  ]
  return linhas.filter(Boolean).join('\n')
}

// Celular do cadastro → número do wa.me (com 55). Sem celular, abre o WhatsApp para escolher o contato.
export function linkWhatsApp(celular: string | null | undefined, texto: string): string {
  const dig = String(celular ?? '').replace(/\D/g, '')
  const numero = dig.length >= 10 ? (dig.length <= 11 ? `55${dig}` : dig) : ''
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}
