/**
 * Sync ao abrir o app: o agendamento do GitHub falha demais para contar com ele, então,
 * com token guardado no aparelho, o próprio app pede a atualização quando os dados estão velhos.
 */
import type { Armazem } from "../estado/marcacoes";

export const IDADE_MAXIMA_MS = 30 * 60_000;
/** intervalo mínimo entre duas tentativas automáticas (evita repetir a cada toque se algo falhar) */
export const ESPERA_ENTRE_TENTATIVAS_MS = 10 * 60_000;
const CHAVE = "treinos:sync-auto:v1";

export interface Situacao { temToken: boolean; online: boolean; geradoEm: string | null; ultimaTentativa: number | null; agora: number }

export function deveSincronizar(s: Situacao): boolean {
  if (!s.temToken || !s.online) return false;
  if (s.ultimaTentativa !== null && s.agora - s.ultimaTentativa < ESPERA_ENTRE_TENTATIVAS_MS) return false;
  if (!s.geradoEm) return true;
  const gerado = Date.parse(s.geradoEm);
  return Number.isNaN(gerado) || s.agora - gerado > IDADE_MAXIMA_MS;
}

export function lerUltimaTentativa(a: Armazem): number | null {
  try { const n = Number(a.getItem(CHAVE)); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; }
}
export function marcarTentativa(a: Armazem, agora: number) {
  try { a.setItem(CHAVE, String(agora)); } catch { /* ignora */ }
}
