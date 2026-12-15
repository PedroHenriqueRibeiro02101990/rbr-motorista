// Regras e montagem do payload do CT-e (Focus NFe /v2/cte), sem I/O: recebe os dados já lidos do banco e
// devolve payload + bloqueios + avisos. Separado do index.ts para ser testado (cte.test.ts) sem Supabase/Focus.
//
// Princípio: homologação e produção passam pelo MESMO caminho. A única diferença é a que a SEFAZ exige em
// homologação (tpAmb=2): o nome (xNome) de remetente/destinatário tem que ser o texto literal
// NOME_HOMOLOGACAO (rejeições 646/647/648/649). Todo o resto — NF-e, endereços, IBGE, tomador — é igual.

import { situacaoRntrc } from "../_shared/regrasExternas.ts";

export const NOME_HOMOLOGACAO = "CT-E EMITIDO EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";

// Natureza da operação do CT-e: sempre transporte. Não vem da cotação (lá pode estar a natureza da NF-e, ex.: "Venda").
export const NATUREZA_OPERACAO_CTE = "Prestação de serviço de transporte";

export type Ambiente = "homologacao" | "producao";

// Endereço como o parser de NF-e grava em cotacoes.nf_remetente_endereco / nf_destinatario_endereco.
export interface EnderecoNf {
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  cep?: string | null;
  codigo_ibge?: string | null;
  telefone?: string | null; // <fone> do XML da NF-e (gravado a partir de 2026-10-07)
}

// Cliente da cotação (tabela clientes) — usado como tomador "terceiro" e como reserva de telefone/endereço.
export interface ClienteCte {
  cnpj: string | null;
  cpf: string | null;
  razao_social: string | null;
  nome_fantasia: string | null;
  inscricao_estadual: string | null;
  celular_whatsapp: string | null;
  email: string | null;
  logradouro: string | null;
  numero_endereco: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
}

// deno-lint-ignore no-explicit-any
type Linha = Record<string, any>;

export interface DadosCte {
  op: Linha; // linha de v_checklist_prontidao
  pf: Linha | null; // parametros_fiscais
  cotacao: {
    peso_bruto_kg: number | null;
    nf_remetente_endereco: EnderecoNf | null;
    nf_remetente_ie: string | null;
    nf_destinatario_endereco: EnderecoNf | null;
    nf_destinatario_ie: string | null;
    tomador_papel: string | null;
  } | null;
  cliente: ClienteCte | null;
  // Códigos IBGE resolvidos em municipios_ibge (null = não encontrado).
  ibge: { inicio: string | null; fim: string | null };
  // Nome do município da sede da RBR (de parametros_fiscais.endereco_codigo_municipio).
  municipioEmitente: string | null;
  agora: Date;
  // Passo 4: NF-e do CLIENTE na operação (operacao_nfes). Com notas, o CT-e cita todas e usa a soma de valor/peso.
  // Sem notas, a chave da cotação só vale em homologação ou em operação de teste (a RBR não emite NF-e em operação real).
  nfesCliente?: { chave_acesso: string; valor: number | null; peso_kg: number | null }[];
  // Documentos que não são NF-e (operacoes.documentos_outros), ex.: declaração de conteúdo de cliente não
  // contribuinte. Vão no grupo infOutros (Focus: outros_documentos) quando a operação não tem NF-e do cliente.
  outrosDocumentos?: OutroDocumento[];
  ehTeste?: boolean;
}

export interface OutroDocumento {
  tipo_documento: string; // tpDoc: 00 declaração, 10 dutoviário, 59 CF-e SAT, 65 NFC-e, 99 outros
  numero?: string | null;
  data_emissao?: string | null; // AAAA-MM-DD
  valor?: number | null;
  peso_kg?: number | null;
  descricao_documento?: string | null; // obrigatória quando tipo 99
}

// Origem de cada regra (C1, 2026-10-15): "sefaz" (SEFAZ/Focus) e "antt" (ANTT ou lei) bloqueiam; "rbr" (política
// interna) só avisa; "info" é aviso informativo. Hoje o CT-e não tem regra só da RBR: tudo que bloqueia é SEFAZ/ANTT.
export type OrigemRegra = "sefaz" | "antt" | "rbr" | "info";
export interface ItemRegra {
  tipo: "bloqueio" | "aviso";
  origem: OrigemRegra;
  mensagem: string;
}

export interface ResultadoCte {
  ambiente: Ambiente;
  bloqueios: string[];
  // O que muda só porque é homologação + checagens que só a SEFAZ responde (para conferir depois).
  avisos: string[];
  // Os mesmos bloqueios e avisos com a origem de cada um (para a tela mostrar SEFAZ / ANTT / Regra da RBR).
  regras: ItemRegra[];
  intramunicipal: boolean;
  payload: Linha;
}

export function normalizarCidade(nome: string | null | undefined): string {
  if (!nome) return "";
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

// A tag <RNTRC> do CT-e exige exatamente 8 dígitos ou "ISENTO" (schema SEFAZ).
export function formatarRntrc(valor: string): string {
  const limpo = valor.trim().toUpperCase();
  if (limpo === "ISENTO") return limpo;
  return limpo.replace(/^0+(?=\d{8}$)/, "");
}

// Data/hora de emissão no fuso de Brasília (-03:00, sem horário de verão desde 2019): mesmo instante que o
// toISOString() em UTC, só escrito com o fuso da SEFAZ-SP (ex.: 2026-10-08T12:17:13-03:00).
export function dataEmissaoBrasilia(agora: Date): string {
  const local = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  return `${local.toISOString().slice(0, 19)}-03:00`;
}

function digitos(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "");
}

export function cnpjValido(valor: unknown): boolean {
  const c = digitos(valor);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (base: string, pesos: number[]) => {
    const r = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(c, p1) === Number(c[12]) && dv(c, [6, ...p1]) === Number(c[13]);
}

// Chave de acesso NF-e: 44 dígitos, modelo 55 (posições 21-22) e dígito verificador módulo 11.
export function chaveNfeValida(valor: unknown): boolean {
  const k = digitos(valor);
  if (k.length !== 44 || k.slice(20, 22) !== "55") return false;
  let soma = 0;
  let peso = 2;
  for (let i = 42; i >= 0; i--) {
    soma += Number(k[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = soma % 11;
  return (r < 2 ? 0 : 11 - r) === Number(k[43]);
}

// fone do CT-e: só dígitos, 6 a 14 (Focus/SEFAZ). Devolve null se não der um telefone válido.
export function telefone(valor: unknown): string | null {
  const t = digitos(valor);
  return t.length >= 6 && t.length <= 14 ? t : null;
}

function enderecoCompleto(e: EnderecoNf | null | undefined): e is EnderecoNf {
  return Boolean(e?.logradouro && e?.numero && e?.bairro && e?.cep && e?.municipio && e?.uf);
}

// tomador_papel da cotação -> código da Focus (toma): 0 remetente, 3 destinatário, 4 outros (o cliente da
// cotação, com os dados do cadastro dele). null mantém o comportamento anterior (remetente).
const TOMADOR: Record<string, string> = { remetente: "0", destinatario: "3", terceiro: "4" };

export function montarCte(d: DadosCte): ResultadoCte {
  const { op, pf, cotacao, ibge, cliente } = d;
  const cnpjCliente = digitos(cliente?.cnpj);
  // Telefone do cadastro do cliente, quando a parte (remetente/destinatário) é o próprio cliente.
  const foneSeCliente = (cnpj: unknown) =>
    cnpjCliente && digitos(cnpj) === cnpjCliente ? telefone(cliente?.celular_whatsapp) : null;
  const ambiente: Ambiente = op.ambiente_fiscal === "producao" ? "producao" : "homologacao";
  const bloqueios: string[] = [];
  const avisos: string[] = [];
  const regras: ItemRegra[] = [];
  const bloqueio = (origem: "sefaz" | "antt", mensagem: string) => {
    bloqueios.push(mensagem);
    regras.push({ tipo: "bloqueio", origem, mensagem });
  };
  const aviso = (origem: OrigemRegra, mensagem: string) => {
    avisos.push(mensagem);
    regras.push({ tipo: "aviso", origem, mensagem });
  };

  // RNTRC de veículo/motorista: a ANTT valida no CIOT e a SEFAZ no MDF-e. Só bloqueia status explicitamente impeditivo
  // (inativo/cancelado/suspenso vindo de consulta à ANTT); nunca consultado (NULL) é aviso da RBR.
  const avisarRntrc = (quem: string, id: unknown, status: unknown, ativoLegado: unknown) => {
    if (!id) return;
    const s = status !== undefined ? situacaoRntrc(status) : ativoLegado ? "ativo" : "nao_consultado";
    if (s === "impeditivo") bloqueio("antt", `RNTRC do ${quem} consta como "${String(status).trim()}" na consulta à ANTT — regularize antes de emitir.`);
    else if (s === "nao_consultado") aviso("rbr", `RNTRC do ${quem} ainda não foi consultado na ANTT (a validação é feita no CIOT e no MDF-e).`);
    else if (s === "desconhecido") aviso("rbr", `RNTRC do ${quem} com situação "${String(status).trim()}" no cadastro: confira (a ANTT valida no CIOT e no MDF-e).`);
  };

  const intramunicipal = Boolean(
    op.uf_origem &&
      op.uf_destino &&
      op.uf_origem === op.uf_destino &&
      op.cidade_origem &&
      op.cidade_destino &&
      normalizarCidade(op.cidade_origem) === normalizarCidade(op.cidade_destino),
  );
  if (intramunicipal) {
    bloqueio("sefaz", `Frete intramunicipal (${op.cidade_origem}/${op.uf_origem} -> ${op.cidade_destino}/${op.uf_destino}) — transporte que começa e termina na mesma cidade não é tributado por ICMS/CT-e, e sim por ISS/NFS-e (LC 116/2003, item 16). Esta função não emite CT-e pra esse caso — use a função emitir-nfse-intramunicipal.`,);
  }

  // --- Emitente, veículo, motorista, cotação -----------------------------------------------------------
  if (!op.ie_configurada) {
    bloqueio("sefaz", "Inscrição Estadual da RBR ainda não cadastrada em parametros_fiscais.inscricao_estadual — bloqueia o emitente do CT-e.",);
  }
  if (!op.veiculo_id) bloqueio("antt", "Nenhum veículo alocado nesta operação.");
  avisarRntrc("veículo", op.veiculo_id, op.veiculo_rntrc_status, op.veiculo_rntrc_ativo);
  if (!op.motorista_id) bloqueio("antt", "Nenhum motorista alocado nesta operação.");
  avisarRntrc("motorista", op.motorista_id, op.motorista_rntrc_status, op.motorista_rntrc_ativo);
  if (!op.cotacao_id) bloqueio("sefaz", "Operação sem cotação vinculada — não há dados de NF-e/rota pra montar o CT-e.");
  if (!op.cidade_origem || !op.uf_origem || !op.cidade_destino || !op.uf_destino) {
    bloqueio("sefaz", "Cotação sem origem/destino completos.");
  }
  if (!op.valor_total_cotacao) {
    bloqueio("sefaz", "Cotação sem valor_total (valor do serviço de transporte) preenchido.");
  }

  if (!pf?.endereco_logradouro || !pf?.endereco_numero || !pf?.endereco_bairro || !pf?.endereco_cep) {
    bloqueio("sefaz", "Endereço do emitente incompleto em parametros_fiscais (logradouro/número/bairro/CEP) — obrigatório no CT-e.");
  }
  if (!pf?.endereco_codigo_municipio || !d.municipioEmitente) {
    bloqueio("sefaz", "Município da RBR não resolvido: parametros_fiscais.endereco_codigo_municipio vazio ou não encontrado em municipios_ibge.",);
  }
  if (!pf?.responsavel_tecnico_cnpj || !pf?.responsavel_tecnico_email) {
    bloqueio("sefaz", "Dados do responsável técnico incompletos em parametros_fiscais (cnpj/email) — exigência da SEFAZ.");
  }
  if (!pf?.rntrc) {
    bloqueio("antt", "RNTRC da RBR não configurado em parametros_fiscais.rntrc — obrigatório no grupo modal rodoviário (modal_rodoviario) do CT-e.",);
  }

  // --- Percurso: códigos IBGE de início e fim (cMunIni/cMunFim) ----------------------------------------
  if (op.cidade_origem && op.uf_origem && !ibge.inicio) {
    bloqueio("sefaz", `Município de origem "${op.cidade_origem}/${op.uf_origem}" não encontrado em municipios_ibge — sem o código IBGE de início da prestação (cMunIni) a SEFAZ recusa o CT-e. Confira a grafia da cidade na cotação.`,);
  }
  if (op.cidade_destino && op.uf_destino && !ibge.fim) {
    bloqueio("sefaz", `Município de destino "${op.cidade_destino}/${op.uf_destino}" não encontrado em municipios_ibge — sem o código IBGE de fim da prestação (cMunFim) a SEFAZ recusa o CT-e. Confira a grafia da cidade na cotação.`,);
  }

  // --- Documento transportado: NF-e --------------------------------------------------------------------
  const notasCliente = d.nfesCliente ?? [];
  const usaNotasCliente = notasCliente.length > 0;
  const outrosDocs = usaNotasCliente ? [] : (d.outrosDocumentos ?? []);
  const usaOutrosDocs = outrosDocs.length > 0;
  if (usaOutrosDocs) {
    for (const o of outrosDocs) {
      const tipo = String(o.tipo_documento ?? "");
      if (!["00", "10", "59", "65", "99"].includes(tipo)) {
        bloqueio("sefaz", `Documento da carga com tipo inválido (${tipo || "vazio"}): use 00 declaração, 10, 59, 65 ou 99 outros.`);
      }
      if (tipo === "99" && !o.descricao_documento) bloqueio("sefaz", "Documento da carga do tipo 99 (outros) sem descrição.");
      if (o.valor == null || !(Number(o.valor) > 0)) bloqueio("sefaz", "Documento da carga sem valor — obrigatório no CT-e.");
    }
    aviso("info", "CT-e sem NF-e: a carga vai coberta por documento que não é NF-e (ex.: declaração de conteúdo). Leve a via assinada com o motorista.");
  } else if (usaNotasCliente) {
    for (const n of notasCliente) {
      if (!chaveNfeValida(n.chave_acesso)) {
        bloqueio("sefaz", `NF-e do cliente com chave inválida (${digitos(n.chave_acesso)}): precisa de 44 dígitos, modelo 55 e dígito verificador correto.`);
      }
    }
    const emitentes = new Set(notasCliente.map((n) => digitos(n.chave_acesso).slice(6, 20)));
    if (op.nf_remetente_cnpj && !emitentes.has(digitos(op.nf_remetente_cnpj))) {
      aviso("info", "Nenhuma NF-e do cliente foi emitida pelo remetente informado na cotação — confira se as notas são da carga certa.");
    }
  } else if (ambiente === "producao" && !d.ehTeste) {
    bloqueio("sefaz", "Operação sem NF-e do cliente: suba o XML (ou digite a chave) no bloco \"NF-e do cliente\" da operação. A chave da cotação só vale em homologação ou em operação de teste.");
  } else if (!op.nf_chave_acesso) {
    bloqueio("sefaz", "Cotação sem chave de acesso da NF-e (44 dígitos) — o CT-e exige o grupo Documentos Transportados (SEFAZ rejeita sem ele).",);
  } else if (!chaveNfeValida(op.nf_chave_acesso)) {
    bloqueio("sefaz", "Chave de acesso da NF-e inválida (precisa de 44 dígitos, modelo 55 e dígito verificador correto) — confira na aba NF-e da cotação.",);
  } else {
    const cnpjEmitenteNf = digitos(op.nf_chave_acesso).slice(6, 20);
    if (op.nf_remetente_cnpj && cnpjEmitenteNf !== digitos(op.nf_remetente_cnpj)) {
      aviso("info", "O CNPJ dentro da chave da NF-e (emitente da nota) é diferente do CNPJ do remetente informado na cotação — confira se a chave é da nota certa.",);
    }
    if (op.uf_origem === "SP") {
      aviso("info", ambiente === "homologacao"
          ? "SEFAZ-SP confere se a NF-e existe (rejeição 661): em homologação a chave precisa ser de uma NF-e AUTORIZADA EM HOMOLOGAÇÃO — chave de produção ou inventada é recusada."
          : "SEFAZ-SP confere se a NF-e existe (rejeição 661): a chave precisa ser de uma NF-e autorizada em produção.",);
    }
  }

  // --- Remetente: a própria RBR (parametros_fiscais) ou terceiro (endereço da NF-e na cotação) -----------
  if (!op.nf_remetente_cnpj || !op.nf_destinatario_cnpj) {
    bloqueio("sefaz", "Cotação sem remetente/destinatário da NF-e preenchidos.");
  }
  if (op.nf_remetente_cnpj && !cnpjValido(op.nf_remetente_cnpj)) {
    bloqueio("sefaz", "CNPJ do remetente inválido (dígito verificador) — confira na aba NF-e da cotação.");
  }
  if (op.nf_destinatario_cnpj && !cnpjValido(op.nf_destinatario_cnpj)) {
    bloqueio("sefaz", "CNPJ do destinatário inválido (dígito verificador) — confira na aba NF-e da cotação.");
  }

  const remetenteEhRBR = Boolean(op.nf_remetente_cnpj) && digitos(op.nf_remetente_cnpj) === digitos(op.emitente_cnpj);
  const endRemNf = cotacao?.nf_remetente_endereco ?? null;
  let remetente: Linha;
  if (remetenteEhRBR) {
    if (!pf?.telefone_contato) {
      bloqueio("sefaz", "Telefone não configurado em parametros_fiscais.telefone_contato — obrigatório como telefone do remetente quando o remetente é a própria RBR.",);
    }
    remetente = {
      inscricao_estadual_remetente: op.emitente_ie,
      telefone_remetente: telefone(pf?.telefone_contato) ?? undefined,
      logradouro_remetente: pf?.endereco_logradouro,
      numero_remetente: pf?.endereco_numero,
      complemento_remetente: pf?.endereco_complemento || undefined,
      bairro_remetente: pf?.endereco_bairro,
      municipio_remetente: d.municipioEmitente,
      codigo_municipio_remetente: pf?.endereco_codigo_municipio,
      uf_remetente: pf?.endereco_uf,
      cep_remetente: pf?.endereco_cep,
    };
  } else {
    if (op.nf_remetente_cnpj && !enderecoCompleto(endRemNf)) {
      bloqueio("sefaz", "Endereço do remetente incompleto na aba NF-e da cotação (logradouro/número/bairro/CEP/cidade/UF) — obrigatório no CT-e. Importe o XML da NF-e ou complete à mão.",);
    }
    const foneRem = telefone(endRemNf?.telefone) ?? foneSeCliente(op.nf_remetente_cnpj);
    if (op.nf_remetente_cnpj && !foneRem) {
      bloqueio("sefaz", "Telefone do remetente não encontrado — obrigatório no CT-e (Focus). Informe no endereço do remetente, na aba NF-e da cotação (o XML da NF-e costuma trazer).",);
    }
    remetente = {
      inscricao_estadual_remetente: cotacao?.nf_remetente_ie || undefined,
      telefone_remetente: foneRem ?? undefined,
      logradouro_remetente: endRemNf?.logradouro,
      numero_remetente: endRemNf?.numero,
      complemento_remetente: endRemNf?.complemento || undefined,
      bairro_remetente: endRemNf?.bairro,
      municipio_remetente: endRemNf?.municipio,
      codigo_municipio_remetente: endRemNf?.codigo_ibge || undefined,
      uf_remetente: endRemNf?.uf,
      cep_remetente: digitos(endRemNf?.cep) || undefined,
    };
  }

  // --- Destinatário: endereço da NF-e (cotação) ou, sem ele, o cadastro do cliente ----------------------
  const endDestNf = cotacao?.nf_destinatario_endereco ?? null;
  const foneDest =
    telefone(endDestNf?.telefone) ?? foneSeCliente(op.nf_destinatario_cnpj) ??
      (enderecoCompleto(endDestNf) ? null : telefone(op.destinatario_telefone));
  // A doc da Focus marca o fone do destinatário como obrigatório, mas o leiaute da SEFAZ não exige — CT-e real
  // autorizado em SP (DACTE de referência, 2026-07) saiu sem ele. Por isso só avisa; se a Focus recusar, o erro dela
  // aparece na tela Fiscal.
  if (op.nf_destinatario_cnpj && !foneDest) {
    aviso("info", "Destinatário sem telefone — vai sem (a SEFAZ aceita). Se a Focus recusar por isso, informe o telefone no endereço do destinatário, na aba NF-e da cotação.",);
  }
  let destinatario: Linha;
  if (enderecoCompleto(endDestNf)) {
    destinatario = {
      inscricao_estadual_destinatario: cotacao?.nf_destinatario_ie || undefined,
      telefone_destinatario: foneDest ?? undefined,
      logradouro_destinatario: endDestNf.logradouro,
      numero_destinatario: endDestNf.numero,
      complemento_destinatario: endDestNf.complemento || undefined,
      bairro_destinatario: endDestNf.bairro,
      municipio_destinatario: endDestNf.municipio,
      codigo_municipio_destinatario: endDestNf.codigo_ibge || undefined,
      uf_destinatario: endDestNf.uf,
      cep_destinatario: digitos(endDestNf.cep),
    };
  } else {
    if (
      !op.destinatario_logradouro ||
      !op.destinatario_numero ||
      !op.destinatario_bairro ||
      !op.destinatario_cep ||
      !op.destinatario_cidade ||
      !op.destinatario_uf
    ) {
      bloqueio("sefaz", "Endereço do destinatário incompleto: a aba NF-e da cotação não tem o endereço e o cadastro do cliente também está incompleto (logradouro/número/bairro/CEP/cidade/UF) — obrigatório no CT-e.",);
    }
    destinatario = {
      inscricao_estadual_destinatario: cotacao?.nf_destinatario_ie || undefined,
      telefone_destinatario: foneDest ?? undefined,
      logradouro_destinatario: op.destinatario_logradouro,
      numero_destinatario: op.destinatario_numero,
      complemento_destinatario: op.destinatario_complemento || undefined,
      bairro_destinatario: op.destinatario_bairro,
      municipio_destinatario: op.destinatario_cidade,
      uf_destinatario: op.destinatario_uf,
      cep_destinatario: op.destinatario_cep,
    };
  }

  // --- Tomador do serviço ------------------------------------------------------------------------------
  const papel = cotacao?.tomador_papel || "remetente";
  const codigoTomador = TOMADOR[papel];
  let tomadorOutros: Linha = {};
  let ieTomador: unknown;
  if (!codigoTomador) {
    bloqueio("sefaz", `Tomador do serviço "${papel}" não reconhecido — ajuste "Quem paga o frete" na cotação.`);
  } else if (papel === "terceiro") {
    // Tomador = o cliente da cotação, com os dados do cadastro dele (grupo toma4).
    const docCliente = digitos(cliente?.cnpj) || digitos(cliente?.cpf);
    const foneTomador = telefone(cliente?.celular_whatsapp);
    if (
      !cliente || !docCliente || !cliente.razao_social || !foneTomador || !cliente.logradouro ||
      !cliente.numero_endereco || !cliente.bairro || !cliente.cidade || !cliente.uf || !cliente.cep
    ) {
      bloqueio("sefaz", "Tomador é o cliente da cotação (terceiro), mas o cadastro dele está incompleto — o CT-e exige CNPJ/CPF, razão social, telefone e endereço completo (logradouro/número/bairro/CEP/cidade/UF). Complete o cadastro do cliente.",);
    }
    ieTomador = cliente?.inscricao_estadual || undefined;
    tomadorOutros = {
      ...(digitos(cliente?.cnpj) ? { cnpj_tomador: digitos(cliente?.cnpj) } : { cpf_tomador: digitos(cliente?.cpf) || undefined }),
      inscricao_estadual_tomador: ieTomador,
      nome_tomador: cliente?.razao_social,
      nome_fantasia_tomador: cliente?.nome_fantasia || undefined,
      telefone_tomador: foneTomador ?? undefined,
      logradouro_tomador: cliente?.logradouro,
      numero_tomador: cliente?.numero_endereco,
      complemento_tomador: cliente?.complemento || undefined,
      bairro_tomador: cliente?.bairro,
      municipio_tomador: cliente?.cidade,
      uf_tomador: cliente?.uf,
      cep_tomador: digitos(cliente?.cep) || undefined,
      codigo_pais_tomador: "1058",
      pais_tomador: "Brasil",
      email_tomador: cliente?.email || undefined,
    };
  } else {
    ieTomador = papel === "destinatario"
      ? destinatario.inscricao_estadual_destinatario
      : remetente.inscricao_estadual_remetente;
  }

  // --- Peso ------------------------------------------------------------------------------------------
  const valorNotas = usaNotasCliente && notasCliente.every((n) => n.valor != null)
    ? Math.round(notasCliente.reduce((s, n) => s + Number(n.valor), 0) * 100) / 100
    : usaOutrosDocs && outrosDocs.every((o) => o.valor != null)
    ? Math.round(outrosDocs.reduce((s, o) => s + Number(o.valor), 0) * 100) / 100
    : null;
  const pesoNotas = usaNotasCliente
    ? notasCliente.reduce((s, n) => s + (Number(n.peso_kg) || 0), 0)
    : outrosDocs.reduce((s, o) => s + (Number(o.peso_kg) || 0), 0);
  const pesoBrutoKg = pesoNotas > 0 ? Math.round(pesoNotas * 1000) / 1000 : (cotacao?.peso_bruto_kg ?? null);
  if (!pesoBrutoKg || pesoBrutoKg <= 0) {
    bloqueio("sefaz", "Cotação sem peso bruto da carga (kg) — obrigatório no CT-e (quantidades).");
  }

  // --- Nomes: em homologação a SEFAZ exige o texto literal (646/649) ------------------------------------
  let nomeRemetente = op.nf_remetente_razao_social;
  let nomeDestinatario = op.nf_destinatario_razao_social;
  if (ambiente === "homologacao") {
    nomeRemetente = NOME_HOMOLOGACAO;
    nomeDestinatario = NOME_HOMOLOGACAO;
    if (tomadorOutros.nome_tomador) tomadorOutros.nome_tomador = NOME_HOMOLOGACAO;
    aviso("info", `Homologação: nome do remetente e do destinatário${tomadorOutros.nome_tomador ? " (e do tomador)" : ""} enviados como "${NOME_HOMOLOGACAO}" (exigência da SEFAZ, rejeições 646/649). Em produção vão os nomes reais: ${op.nf_remetente_razao_social ?? "—"} / ${op.nf_destinatario_razao_social ?? "—"}.`,);
  }

  const intraestadual = op.uf_origem && op.uf_destino && op.uf_origem === op.uf_destino;
  let cfop = intraestadual ? "5353" : "6353";
  // v24 (2026-11-03): prestação iniciada em UF diferente da UF da RBR (ex.: Brasília -> SP) usa 5932/6932 (a SEFAZ
  // recusa 5353/6353: "CFOP inválido, informar 5932 ou 6932"). O 1º dígito segue início x fim da prestação:
  // mesma UF = 5932; UFs diferentes = 6932 (a UF do tomador não decide: 5932 em Brasília -> SP deu rejeição 519).
  const ufEmitente = String(pf?.endereco_uf ?? "SP").toUpperCase();
  if (op.uf_origem && String(op.uf_origem).toUpperCase() !== ufEmitente) {
    cfop = intraestadual ? "5932" : "6932";
    aviso("info", `CFOP ${cfop}: prestação iniciada em ${op.uf_origem}, fora da UF da RBR (${ufEmitente}).`);
  }

  const payload: Linha = {
    natureza_operacao: NATUREZA_OPERACAO_CTE,
    data_emissao: dataEmissaoBrasilia(d.agora),
    tipo_documento: "0",
    tipo_servico: "0",
    modal: "01",
    modal_rodoviario: {
      rntrc: pf?.rntrc ? formatarRntrc(String(pf.rntrc)) : null,
    },
    cfop,
    // "envio" = onde o CT-e é emitido (sede da RBR); "início"/"fim" = percurso da prestação (cMunIni/cMunFim).
    municipio_envio: d.municipioEmitente,
    uf_envio: pf?.endereco_uf,
    codigo_municipio_envio: pf?.endereco_codigo_municipio,
    municipio_inicio: op.cidade_origem,
    uf_inicio: op.uf_origem,
    codigo_municipio_inicio: ibge.inicio,
    municipio_fim: op.cidade_destino,
    uf_fim: op.uf_destino,
    codigo_municipio_fim: ibge.fim,
    // A RBR sempre entrega no endereço do destinatário: retirar_mercadoria "1" = Não.
    retirar_mercadoria: "1",
    detalhes_retirar: "Entrega no endereço do destinatário — sem retirada em filial/porto/aeroporto.",

    tomador: codigoTomador ?? "0",
    indicador_inscricao_estadual_tomador: ieTomador ? "1" : "9",
    ...tomadorOutros,

    cnpj_emitente: op.emitente_cnpj,
    inscricao_estadual_emitente: op.emitente_ie,
    nome_emitente: op.emitente_razao_social,
    logradouro_emitente: pf?.endereco_logradouro,
    numero_emitente: pf?.endereco_numero,
    complemento_emitente: pf?.endereco_complemento || undefined,
    bairro_emitente: pf?.endereco_bairro,
    cep_emitente: pf?.endereco_cep,
    municipio_emitente: d.municipioEmitente,
    codigo_municipio_emitente: pf?.endereco_codigo_municipio,
    uf_emitente: pf?.endereco_uf,

    cnpj_remetente: op.nf_remetente_cnpj,
    nome_remetente: nomeRemetente,
    ...remetente,
    codigo_pais_remetente: "1058",
    pais_remetente: "Brasil",

    cnpj_destinatario: op.nf_destinatario_cnpj,
    nome_destinatario: nomeDestinatario,
    ...destinatario,
    codigo_pais_destinatario: "1058",
    pais_destinatario: "Brasil",

    valor_total: op.valor_total_cotacao,
    valor_receber: op.valor_total_cotacao,
    // Componente do valor da prestação (como nos CT-e reais): o frete inteiro.
    componentes_valor: op.valor_total_cotacao ? [{ nome: "Frete", valor: op.valor_total_cotacao }] : undefined,
    // Valor da carga = soma das NF-e do cliente (é o que a averbação recebe pelo XML do CT-e).
    valor_total_carga: valorNotas ?? op.valor_nf ?? op.valor_total_cotacao,
    produto_predominante: op.tipo_carga || "Carga geral",
    quantidades: [
      {
        codigo_unidade_medida: "01",
        tipo_medida: "PESO BRUTO",
        quantidade: pesoBrutoKg ?? 0,
      },
    ],
    nfes: usaNotasCliente
      ? notasCliente.map((n) => ({ chave_nfe: digitos(n.chave_acesso) }))
      : usaOutrosDocs ? undefined
      : op.nf_chave_acesso ? [{ chave_nfe: digitos(op.nf_chave_acesso) }] : [],
    outros_documentos: usaOutrosDocs
      ? outrosDocs.map((o) => ({
        tipo_documento: String(o.tipo_documento),
        descricao_documento: o.descricao_documento || undefined,
        numero: o.numero || undefined,
        data_emissao: o.data_emissao || undefined,
        valor: o.valor != null ? Number(o.valor) : undefined,
      }))
      : undefined,

    // ICMS pra Simples Nacional no CT-e: código fixo "90_simples_nacional" + indicador "1", sem destaque de valor.
    icms_situacao_tributaria: "90_simples_nacional",
    icms_indicador_simples_nacional: "1",

    observacoes_contribuinte: [
      {
        campo: "Regime Tributário",
        conteudo: "Documento emitido por ME ou EPP optante pelo SIMPLES Nacional",
      },
    ],

    // Responsável técnico (infRespTec): campos planos, como na doc da Focus.
    cnpj_responsavel_tecnico: digitos(pf?.responsavel_tecnico_cnpj) || undefined,
    contato_responsavel_tecnico: pf?.responsavel_tecnico_contato || "RBR Cargo",
    email_responsavel_tecnico: pf?.responsavel_tecnico_email,
    telefone_responsavel_tecnico: telefone(pf?.responsavel_tecnico_telefone) ?? undefined,
  };

  return { ambiente, bloqueios, avisos, regras, intramunicipal, payload };
}
