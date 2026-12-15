// Login de teste que grava (papel 'testador', criado em 11/12/2026 para o Muse testar o fluxo de ponta a ponta).
// Regra: o testador só age em operação de TESTE (operacoes.eh_teste) marcada para homologação (operacoes.homologacao),
// e só quando o ambiente fiscal resolvido é 'homologacao'. Qualquer outra coisa: 403. Nada sai em produção.
// O banco tem a mesma trava (gatilho a01_testador_so_teste); aqui é a segunda camada, antes de chamar a Focus.

export const PAPEL_TESTADOR = "testador";

export type OpTeste = { eh_teste?: boolean | null; homologacao?: boolean | null } | null | undefined;

/** null = pode seguir; string = motivo do bloqueio. Para quem não é testador, sempre null. */
export function motivoBloqueioTestador(papel: string | null | undefined, op: OpTeste, ambiente: string | null | undefined): string | null {
  if (papel !== PAPEL_TESTADOR) return null;
  if (!op) return "Login de teste: operação não encontrada.";
  if (op.eh_teste !== true || op.homologacao !== true) {
    return "Login de teste: só pode agir em operação de TESTE em homologação.";
  }
  if (ambiente !== "homologacao") {
    return "Login de teste: o ambiente fiscal desta operação não é homologação. Nada foi enviado.";
  }
  return null;
}

/** Papéis que podem chamar as funções de emissão: gestor e (com a trava acima) o testador. */
export function podeEmitir(papel: string | null | undefined): boolean {
  return papel === "gestor_rbr" || papel === PAPEL_TESTADOR;
}

// deno-lint-ignore no-explicit-any
export async function bloqueioTestador(admin: any, papel: string | null | undefined, operacaoId: string, ambiente: string | null | undefined): Promise<string | null> {
  if (papel !== PAPEL_TESTADOR) return null;
  const { data } = await admin.from("operacoes").select("eh_teste, homologacao").eq("id", operacaoId).maybeSingle();
  return motivoBloqueioTestador(papel, data, ambiente);
}
