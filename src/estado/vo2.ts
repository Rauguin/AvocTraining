/** VO2max digitado à mão (o Garmin não expõe o valor): histórico por esporte, guardado no aparelho. */
import type { Armazem } from "./marcacoes";

export const CHAVE_VO2 = "treinos:vo2:v1";
export type EsporteVo2 = "corrida" | "bike";
export interface RegistroVo2 { data: string; valor: number }
export type Vo2 = Record<EsporteVo2, RegistroVo2[]>;

const vazio = (): Vo2 => ({ corrida: [], bike: [] });

export function normalizarVo2(o: unknown): Vo2 {
  const r = vazio();
  if (!o || typeof o !== "object") return r;
  for (const esp of ["corrida", "bike"] as const) {
    const lista = (o as Record<string, unknown>)[esp];
    if (!Array.isArray(lista)) continue;
    for (const x of lista) {
      if (x && typeof x.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.data) && typeof x.valor === "number" && x.valor >= 10 && x.valor <= 100) {
        r[esp].push({ data: x.data, valor: x.valor });
      }
    }
    r[esp].sort((a, b) => a.data.localeCompare(b.data));
  }
  return r;
}

export function lerVo2(a: Armazem): Vo2 {
  try { return normalizarVo2(JSON.parse(a.getItem(CHAVE_VO2) ?? "{}")); } catch { return vazio(); }
}
function gravar(a: Armazem, v: Vo2) {
  try { a.setItem(CHAVE_VO2, JSON.stringify(v)); } catch { /* ignora */ }
}
/** Um valor por dia e esporte: registrar de novo na mesma data substitui. */
export function registrarVo2(a: Armazem, esporte: EsporteVo2, data: string, valor: number): Vo2 {
  const v = lerVo2(a);
  v[esporte] = [...v[esporte].filter((r) => r.data !== data), { data, valor }].sort((x, y) => x.data.localeCompare(y.data));
  gravar(a, v);
  return v;
}
export function removerVo2(a: Armazem, esporte: EsporteVo2, data: string): Vo2 {
  const v = lerVo2(a);
  v[esporte] = v[esporte].filter((r) => r.data !== data);
  gravar(a, v);
  return v;
}
/** Junta um backup com o que já existe (o que está no aparelho vence na mesma data). */
export function juntarVo2(a: Armazem, backup: unknown): void {
  const novo = normalizarVo2(backup), atual = lerVo2(a);
  for (const esp of ["corrida", "bike"] as const) {
    const datas = new Set(atual[esp].map((r) => r.data));
    atual[esp] = [...atual[esp], ...novo[esp].filter((r) => !datas.has(r.data))].sort((x, y) => x.data.localeCompare(y.data));
  }
  gravar(a, atual);
}
