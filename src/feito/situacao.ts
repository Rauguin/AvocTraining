/** Estado final de um treino no app: manual OU pareado com uma atividade. Lógica pura. */
import type { Treino } from "../dados/esquema";
import type { Atividade } from "./esquema";
import { faixaDaAderencia, type Faixa } from "./aderencia";

export interface Situacao {
  feito: boolean;
  /** de onde vem o "feito": atividade do Garmin (sync) ou marcação manual */
  origem: "garmin" | "manual" | null;
  pct?: number;
  faixa?: Faixa;
}

export function situacaoDoTreino(t: Treino, atividade: Atividade | undefined, manual: boolean, hoje: string): Situacao {
  if (atividade) {
    const pct = atividade.aderencia;
    return { feito: true, origem: "garmin", pct, faixa: pct === undefined ? "verde" : faixaDaAderencia(pct) };
  }
  if (manual) return { feito: true, origem: "manual", faixa: "verde" };
  // o dia passou sem atividade
  if (t.data < hoje) return { feito: false, origem: null, faixa: "vermelho" };
  return { feito: false, origem: null };
}
