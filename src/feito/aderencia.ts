/** % de feito de um treino: executado ÷ planejado, na base que o plano define. Lógica pura. */
import type { PassoSimples, Treino } from "../dados/esquema";
import type { Base } from "./esquema";

export interface Executado {
  duracao?: number | null;
  distancia?: number | null;
  carga?: number | null;
  /** aderência calculada pelo intervals.icu, quando ele tem carga planejada */
  compliance?: number | null;
}

function ativos(t: Treino): PassoSimples[] {
  const r: PassoSimples[] = [];
  for (const p of t.passos) {
    const lista = p.tipo === "repeticao" ? Array.from({ length: p.vezes }, () => p.passos).flat() : [p];
    for (const q of lista) if (q.tipo !== "descanso") r.push(q);
  }
  return r;
}

/** O que o plano define: só distância, só tempo, ou nada mensurável (misto ou botão lap). */
export function planejado(t: Treino): { base: "distancia" | "tempo"; valor: number } | null {
  const ps = ativos(t);
  if (!ps.length) return null;
  if (ps.every((p) => "distancia" in p.duracao)) {
    return { base: "distancia", valor: ps.reduce((s, p) => s + ("distancia" in p.duracao ? p.duracao.distancia : 0), 0) };
  }
  if (ps.every((p) => "tempo" in p.duracao)) {
    // o relógio conta o tempo dos descansos por tempo; o plano também
    let seg = 0;
    for (const p of t.passos) {
      const lista = p.tipo === "repeticao" ? Array.from({ length: p.vezes }, () => p.passos).flat() : [p];
      for (const q of lista) if ("tempo" in q.duracao) seg += q.duracao.tempo;
    }
    return { base: "tempo", valor: seg };
  }
  return null;
}

export function aderencia(t: Treino, ex: Executado, cargaPlanejada?: number | null): { pct: number; base: Base } | null {
  const arred = (x: number) => Math.round(x);
  if (cargaPlanejada && cargaPlanejada > 0 && ex.carga != null) {
    return { pct: arred(ex.compliance ?? (ex.carga / cargaPlanejada) * 100), base: "carga" };
  }
  const p = planejado(t);
  if (p?.base === "distancia" && ex.distancia != null) return { pct: arred((ex.distancia / p.valor) * 100), base: "distancia" };
  if (p?.base === "tempo" && ex.duracao != null) return { pct: arred((ex.duracao / p.valor) * 100), base: "tempo" };
  return null;
}

export type Faixa = "verde" | "amarelo" | "laranja" | "vermelho";

/** Verde 80–120%, amarelo 50–79% ou 121–150%, laranja fora disso. */
export function faixaDaAderencia(pct: number): Exclude<Faixa, "vermelho"> {
  if (pct >= 80 && pct <= 120) return "verde";
  if ((pct >= 50 && pct < 80) || (pct > 120 && pct <= 150)) return "amarelo";
  return "laranja";
}
