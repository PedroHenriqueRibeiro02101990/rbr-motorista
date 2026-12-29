// Dados de EXEMPLO do protótipo, usados só no botão "Ver com exemplos" (nada é gravado). Empresas e pessoas são inventadas.
import type { Etapa, EmpresaBase } from '../lib/radar'

export type EmpresaEx = {
  id: string; nome: string; cidade: string; km: number; segmento: string; porte: string; nota: number; mail: string; validado: boolean
  etapa: Etapa; toque: string; proxima: string; contato: string; nova: boolean
}
export const EXEMPLO_EMPRESAS: EmpresaEx[] = [
  { id: 'e1', nome: 'Metalúrgica Vale Azul', cidade: 'Jundiaí', km: 58, segmento: 'Metalurgia', porte: 'EPP', nota: 82, mail: 'compras@valeazul.ind.br', validado: true, etapa: 'quente', toque: 'T1', proxima: 'Assumir e mandar cotação', contato: 'Carla Menezes · Compras', nova: false },
  { id: 'e2', nome: 'Estruturas Palco Forte', cidade: 'São Paulo', km: 6, segmento: 'Eventos e shows', porte: 'ME', nota: 79, mail: 'logistica@palcoforte.com.br', validado: true, etapa: 'quente', toque: 'T1', proxima: 'Cotar 2 carretas para sábado', contato: 'Rodrigo Alves · Logística', nova: false },
  { id: 'e3', nome: 'Alimentos Serra Nova', cidade: 'Atibaia', km: 61, segmento: 'Alimentos', porte: 'Demais', nota: 66, mail: 'expedicao@serranova.com.br', validado: true, etapa: 'repouso', toque: 'T1', proxima: 'Volta em 17/02/2027', contato: 'Juliana Prado · Expedição', nova: false },
  { id: 'e4', nome: 'Plásticos Rio Claro', cidade: 'Rio Claro', km: 149, segmento: 'Plásticos', porte: 'EPP', nota: 63, mail: 'marcos.pcp@plasticosrc.com.br', validado: true, etapa: 'sequencia', toque: 'T1', proxima: 'Toque 1 para o Marcos amanhã 08:30', contato: 'Marcos · PCP', nova: false },
  { id: 'e5', nome: 'Autopeças Anhanguera', cidade: 'Cajamar', km: 37, segmento: 'Autopeças', porte: 'Demais', nota: 71, mail: 'compras@anhangueraautopecas.com.br', validado: true, etapa: 'sequencia', toque: 'T2', proxima: 'Toque 2 em 26/11 09:10', contato: 'Fora do escritório até 25/11', nova: false },
  { id: 'e6', nome: 'LED Show Estruturas', cidade: 'Guarulhos', km: 19, segmento: 'Eventos e shows', porte: 'EPP', nota: 77, mail: 'eventos@ledshowestruturas.com.br', validado: true, etapa: 'nova', toque: '—', proxima: 'Entrar na fila do agente', contato: 'sem contato ainda', nova: true },
  { id: 'e7', nome: 'Papelão Ondulado Mairiporã', cidade: 'Mairiporã', km: 35, segmento: 'Papel e embalagens', porte: 'Demais', nota: 84, mail: 'logistica@ondumai.com.br', validado: true, etapa: 'nova', toque: '—', proxima: 'Entrar na fila do agente', contato: 'sem contato ainda', nova: true },
  { id: 'e8', nome: 'Distribuidora Bandeirantes', cidade: 'Santana de Parnaíba', km: 33, segmento: 'Atacadistas', porte: 'Demais', nota: 74, mail: 'transportes@distbandeirantes.com.br', validado: true, etapa: 'sequencia', toque: 'T3', proxima: 'Toque 3 em 21/11', contato: 'Setor de transportes', nova: false },
  { id: 'e9', nome: 'Cerâmica São Roque', cidade: 'São Roque', km: 63, segmento: 'Cerâmica', porte: 'EPP', nota: 58, mail: 'contato@ceramicasaoroque.com.br', validado: false, etapa: 'nova', toque: '—', proxima: 'Validar domínio', contato: 'sem contato ainda', nova: true },
  { id: 'e10', nome: 'Locadora Guindaste Leste', cidade: 'Mogi das Cruzes', km: 52, segmento: 'Locação de máquinas pesadas', porte: 'EPP', nota: 69, mail: 'operacao@guindasteleste.com.br', validado: true, etapa: 'respondeu', toque: 'T2', proxima: 'Responder pergunta sobre seguro', contato: 'Paulo · Operação', nova: false },
  { id: 'e11', nome: 'Móveis Planalto', cidade: 'Itatiba', km: 80, segmento: 'Móveis e colchões', porte: 'Demais', nota: 72, mail: 'expedicao@moveisplanalto.com.br', validado: true, etapa: 'cliente', toque: '—', proxima: 'Cliente desde 10/11', contato: 'Ana · Expedição', nova: false },
  { id: 'e12', nome: 'Bebidas Ômega', cidade: 'Sorocaba', km: 92, segmento: 'Bebidas', porte: 'Demais', nota: 61, mail: '', validado: false, etapa: 'bloqueada', toque: '—', proxima: 'Pediu para sair em 15/11', contato: '—', nova: false },
]
export const EXEMPLO_BASE: EmpresaBase[] = EXEMPLO_EMPRESAS.map((e, i) => ({
  cnpj: String(10000000000000 + i), razao_social: e.nome, segmento_rbr: e.segmento, porte: e.porte, municipio: e.cidade, distancia_km: e.km, email: e.mail || null,
  dominio_valido: e.validado, ja_na_lista: !e.nova, gigante: false, prioridade: e.nota >= 70 ? 'A' : 'B',
}))

export type AprovarEx = { id: string; empresa: string; para: string; nome: string; toque: number; caixa: string; risco: 'baixo' | 'medio'; assunto: string; motivos: string[]; corpo: string }
const corpoEx = (nome: string, seg: string) => `Oi, ${nome}, tudo bem?\n\nSou o Pedro, da RBR Cargo. Atendemos ${seg} e indústria da região com caminhoneiros parceiros credenciados e homologados: pesquisa de risco do motorista e do veículo, seguro e documentação em dia.\n\nSe fizer sentido, queria entrar na lista de cotação de vocês para carga fechada, de truck a carreta.\n\nPedro · RBR Cargo\n(11) 95101-2846`
export const EXEMPLO_APROVAR: AprovarEx[] = [
  { id: 'a1', empresa: 'Papelão Ondulado Mairiporã', para: 'logistica@ondumai.com.br', nome: 'pessoal da logística', toque: 1, caixa: 'pedro@rbrcargo.com.br', risco: 'baixo', assunto: 'Papelão Ondulado Mairiporã: carga fechada saindo de SP', motivos: ['Faixa A, nota 84', 'E-mail de logística', 'Segmento com boa resposta'], corpo: corpoEx('pessoal da logística', 'fábricas de embalagem') },
  { id: 'a2', empresa: 'LED Show Estruturas', para: 'eventos@ledshowestruturas.com.br', nome: 'equipe', toque: 1, caixa: 'comercial@rbrcargo.com.br', risco: 'baixo', assunto: 'LED Show Estruturas: frete para seus eventos', motivos: ['Faixa A, nota 77', 'Eventos responde 14%', 'Chegaria quinta de manhã'], corpo: corpoEx('equipe', 'empresas de eventos') },
  { id: 'a3', empresa: 'Distribuidora Bandeirantes', para: 'transportes@distbandeirantes.com.br', nome: 'pessoal de transportes', toque: 3, caixa: 'pedro@rbrcargo.com.br', risco: 'baixo', assunto: 'Re: carga fechada saindo de SP', motivos: ['Abriu os toques 1 e 2', 'Sem resposta ainda', 'Último toque antes do 4'], corpo: corpoEx('pessoal de transportes', 'atacadistas') },
  { id: 'a4', empresa: 'Implementos Piracicaba', para: 'vendas@implpira.com.br', nome: 'equipe de vendas', toque: 1, caixa: 'comercial@rbrcargo.com.br', risco: 'medio', assunto: 'Transporte de máquinas e implementos', motivos: ['Faixa A, nota 80', '152 km: fora do raio padrão', 'E-mail de vendas, não de logística'], corpo: corpoEx('equipe de vendas', 'implementos agrícolas') },
]

