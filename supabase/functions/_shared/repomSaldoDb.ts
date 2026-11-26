// Acesso ao banco para o saldo Repom e para as proteções de produção (código Deno; a regra está em repomSaldo.ts e repomProducao.ts).
// Recebe o cliente admin (service_role) por parâmetro. Nunca grava nem devolve segredo.
import type { ContaRepom, SaldoManual } from "./repomSaldo.ts";
import { inicioDoDia } from "./repomTrava.ts";
import type { TipoEmissao } from "./repomProducao.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;

export function dbSaldo(admin: Admin, ambiente: "qa" | "prd") {
  return {
    async lerManual(conta: ContaRepom): Promise<SaldoManual | null> {
      const { data } = await admin.from("repom_saldo_manual").select("valor, informado_por, informado_em").eq("conta", conta).eq("ambiente", ambiente).order("informado_em", { ascending: false }).limit(1).maybeSingle();
      return data ? { valor: Number(data.valor), informado_por: String(data.informado_por), informado_em: String(data.informado_em) } : null;
    },
    /** Última consulta da API da 9520 (guardada na própria resposta registrada em repom_requisicoes; serve de cache). */
    async ultimaApi(conta: ContaRepom): Promise<{ em: number; saldo: number } | null> {
      if (conta !== "9520") return null;
      const { data } = await admin.from("repom_requisicoes").select("response_json").eq("acao", "saldo-consultar").eq("ambiente", ambiente).eq("status", "ok").order("criado_em", { ascending: false }).limit(5);
      for (const l of (data ?? []) as { response_json?: { contas?: { conta: string; origem: string | null; saldo: number | null; consultado_em: string | null }[] } }[]) {
        const c = l.response_json?.contas?.find((x) => x.conta === "9520" && x.origem === "api" && x.saldo != null && x.consultado_em);
        if (c) return { em: Date.parse(c.consultado_em as string), saldo: Number(c.saldo) };
      }
      return null;
    },
    async gravarManual(conta: ContaRepom, valor: number, userId: string): Promise<SaldoManual> {
      const { data: p } = await admin.from("pessoas").select("id, nome").eq("auth_user_id", userId).maybeSingle();
      const nome = String(p?.nome ?? "gestor").slice(0, 80);
      const { data, error } = await admin.from("repom_saldo_manual").insert({ conta, ambiente, valor, informado_por: nome, informado_por_pessoa: p?.id ?? null }).select("valor, informado_por, informado_em").single();
      if (error) throw new Error("Não consegui gravar o saldo informado.");
      await admin.from("auditoria_log").insert({ pessoa_id_ator: p?.id ?? null, papel: "gestor_rbr", acao: "repom_saldo_manual", entidade: "repom_conta", entidade_id: conta, dado_depois: { conta, ambiente, valor, informado_por: nome } });
      return { valor: Number(data.valor), informado_por: String(data.informado_por), informado_em: String(data.informado_em) };
    },
  };
}

export function dbProducao(admin: Admin) {
  return {
    async emitidasHoje(tipo: TipoEmissao): Promise<number> {
      const { count } = await admin.from("repom_operacoes").select("id", { count: "exact", head: true }).eq("ambiente", "prd").eq("tipo", tipo === "vpo" ? "vpo" : "ciot").in("estado", ["emitido", "enviado"]).gte("criado_em", inicioDoDia());
      return count ?? 0;
    },
    async emAndamento(): Promise<boolean> {
      const { count } = await admin.from("repom_operacoes").select("id", { count: "exact", head: true }).eq("ambiente", "prd").eq("estado", "enviado");
      return (count ?? 0) > 0;
    },
  };
}

export async function auditar(admin: Admin, userId: string, evento: string, dados: Record<string, unknown>) {
  const { data: p } = await admin.from("pessoas").select("id").eq("auth_user_id", userId).maybeSingle();
  await admin.from("auditoria_log").insert({ pessoa_id_ator: p?.id ?? null, papel: "gestor_rbr", acao: evento, entidade: "repom", entidade_id: String(dados.operacao_id ?? dados.conta ?? ""), dado_depois: dados });
}
