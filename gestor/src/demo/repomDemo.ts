// @ts-nocheck
// Repom de mentira da prévia: mesmas respostas das funções repom-frete e repom-vpo, sem sair do navegador. Mostra como fica com a integração LIGADA.
const REG = {}
let num = 482913300
/** `esteira(operacao, campos)` grava o número na linha da operação, como a função de verdade faz. */
export function criarRepomDemo(esteira) {
  const fluxo = (tipo) => (a) => {
    const k = `${tipo}-${a.operacao_id}`, vpo = tipo === 'vpo'
    if (a.acao === 'rota') return { ok: true, roteiro: 148993, percurso: 4, filial: '1', ambiente: 'prd' }
    if (a.acao === 'tag') return { ok: true, tags: [{ placa: a.placa }], ambiente: 'prd' }
    if (a.acao.startsWith('previa')) {
      const p = a.pedido ?? {}, c = a.contrato ?? {}
      return { ok: true, ambiente: 'prd', previa_hash: 'demo', previa: { valor: a.valor, motorista: vpo ? p.nomeMotorista : '*******0000', placa: vpo ? p.placa : (c.placas ?? [])[0] ?? '', carreta: vpo ? p.carretaPlaca ?? null : (c.placas ?? [])[1] ?? null, rota: a.rota_descricao ?? 'Roteiro 148993 / percurso 4', eixos: 6 } }
    }
    if (a.acao.startsWith('emitir')) {
      const n = String(++num)
      REG[k] = { estado: 'emitido', valor: a.valor, confirmado_por: a.confirmacao?.nome, ...(vpo ? { idvpo: `1000000000${n}` } : { ciot: `100${n}/0001` }) }
      esteira(a.operacao_id, vpo ? { vpo_idvpo: REG[k].idvpo, vpo_valor: a.valor } : { ciot: `100${n}`, ciot_verificador: '0001', ciot_origem: 'rbr_repom', ciot_status: 'emitido', ciot_ambiente: 'producao' })
      return { ok: true, registro: REG[k], ambiente: 'prd' }
    }
    if (a.acao.startsWith('cancelar')) {
      REG[k] = { ...REG[k], estado: 'cancelado' }
      esteira(a.operacao_id, vpo ? { vpo_idvpo: null, vpo_valor: null } : { ciot: null, ciot_verificador: null, ciot_status: 'cancelado' })
      return { ok: true, registro: REG[k], ambiente: 'prd' }
    }
    return { ok: true, registro: REG[k] ?? null, ambiente: 'prd' }
  }
  return { 'repom-frete': fluxo('ciot'), 'repom-vpo': fluxo('vpo') }
}
