/** "1 pendente" / "2 pendentes". Evita o "(s)" na tela. */
export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`
}
