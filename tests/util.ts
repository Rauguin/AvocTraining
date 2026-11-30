import { validarPlano, type Plano, type Treino } from "../src/dados/esquema";

export function plano(treinos: unknown[], config: Record<string, unknown> = {}): Plano {
  const r = validarPlano({ versao: 1, config: { inicioDaSemana: "segunda", piscinaPadrao: 25, relogio: "fenix-5x", ...config }, treinos });
  if (!r.ok) throw new Error(r.erros.join("\n"));
  return r.plano;
}
export function treino(t: Record<string, unknown>, config: Record<string, unknown> = {}): Treino {
  return plano([{ id: "t", data: "2026-12-01", titulo: "Teste", ...t }], config).treinos[0];
}
