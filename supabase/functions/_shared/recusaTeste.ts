// Defesa em camadas: logins de teste (auditor = só leitura, testador = grava só TESTE) NUNCA enviam, emitem nem pagam.
// O banco já barra a gravação deles; isto recusa na própria função, antes de qualquer envio ou chamada externa.
// Use com o cliente que carrega o Authorization de quem chamou (o banco responde por auth.uid()).
// deno-lint-ignore no-explicit-any
export async function loginDeTeste(comoUsuario: any): Promise<boolean> {
  const [a, t] = await Promise.all([comoUsuario.rpc("eh_somente_leitura"), comoUsuario.rpc("eh_testador")]);
  // se a pergunta falhar, trata como login de teste (mais seguro): quem fica sem resposta não envia.
  if (a.error || t.error) return true;
  return a.data === true || t.data === true;
}
export const MSG_LOGIN_DE_TESTE = "Login de teste: esta ação (enviar, emitir ou pagar) não é permitida.";
