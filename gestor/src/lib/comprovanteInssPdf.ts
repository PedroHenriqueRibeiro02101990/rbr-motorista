import { jsPDF } from 'jspdf'
import { brl } from './financeiro'
import { nomeMes, type LinhaInss } from './inss'

const txt = (s: string) => s.replace(/→/g, '->').replace(/—/g, '-')

/** Comprovante do INSS descontado do motorista autônomo no mês (IN RFB 2.110/2022, art. 27, V). */
export function comprovanteInssPdf(l: LinhaInss, empresa: { razao_social?: string; cnpj?: string }): Blob {
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' })
  const m = 14
  const dir = 210 - m
  doc.setTextColor(31, 35, 48)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Comprovante de pagamento e retenção de INSS', m, 18)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(txt(`${empresa.razao_social ?? 'RBR Cargo'}${empresa.cnpj ? ` · CNPJ ${empresa.cnpj}` : ''}`), m, 25)
  doc.setDrawColor(215, 219, 228)
  doc.line(m, 30, dir, 30)

  const linhas: [string, string][] = [
    ['Transportador autônomo', txt(l.parceiro_nome)],
    ['CPF', l.parceiro_cpf ?? '-'],
    ['Mês dos fretes', nomeMes(l.competencia)],
    ['Viagens', String(l.operacoes)],
    ['Frete bruto', brl(Number(l.frete_bruto))],
    ['Base do INSS', brl(Number(l.base))],
    ['INSS descontado', brl(Number(l.inss_retido))],
    ['Valor líquido', brl(Number(l.frete_bruto) - Number(l.inss_retido))],
  ]
  let y = 40
  for (const [rotulo, valor] of linhas) {
    doc.setFont('helvetica', 'normal')
    doc.text(rotulo, m, y)
    doc.setFont('helvetica', 'bold')
    doc.text(valor, dir, y, { align: 'right' })
    y += 8.5
  }
  doc.line(m, y - 2, dir, y - 2)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(95, 101, 118)
  doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR')}. O pedágio não entra na base de cálculo.`, m, y + 5)
  return doc.output('blob')
}
