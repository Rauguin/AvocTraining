/**
 * Formato canônico de data/plano.json: JSON com 2 espaços e uma linha em branco no fim.
 * O app e o Claude gravam sempre assim, para os diffs mostrarem só o que mudou.
 */
export function serializarPlano(plano: unknown): string {
  return JSON.stringify(plano, null, 2) + "\n";
}
