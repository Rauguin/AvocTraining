/**
 * Sincronização do plano com o calendário do intervals.icu, que repassa os treinos
 * planejados ao Garmin Connect ("Upload planned workouts") e daí ao relógio.
 *
 * Regras:
 * - Só treinos de hoje em diante (o passado nunca é tocado).
 * - Treinos com "exemplo": true não sobem.
 * - O treino vai como texto de treino do intervals.icu (alvos absolutos, passo livre sem alvo).
 * - Cada evento leva external_id = PREFIXO + id do treino; só esses são alterados ou apagados.
 */
import type { Plano, Treino } from "../dados/esquema";
import { treinoParaTextoIcu } from "./texto";

export const PREFIXO = "avoc-";

export interface EventoIcu {
  id: number;
  external_id?: string | null;
  start_date_local: string;
  name?: string | null;
  category?: string;
  description?: string | null;
  type?: string | null;
  indoor?: boolean | null;
}

export interface EventoNovo {
  category: "WORKOUT";
  start_date_local: string;
  type: "Run" | "Ride" | "VirtualRide" | "Swim";
  indoor: boolean;
  name: string;
  external_id: string;
  description: string;
}

export interface PlanoSync {
  criar: EventoNovo[];
  atualizar: { id: number; evento: EventoNovo }[];
  apagar: EventoIcu[];
}

const TIPO: Record<Treino["esporte"], (t: Treino) => EventoNovo["type"]> = {
  corrida: () => "Run",
  natacao: () => "Swim",
  bike: (t) => (t.esporte === "bike" && t.ambiente === "rolo" ? "VirtualRide" : "Ride"),
};

export function paraEvento(t: Treino, piscinaPadrao = 25): EventoNovo {
  return {
    category: "WORKOUT",
    start_date_local: `${t.data}T00:00:00`,
    type: TIPO[t.esporte](t),
    indoor: t.esporte === "bike" && t.ambiente === "rolo",
    name: t.titulo,
    external_id: PREFIXO + t.id,
    description: treinoParaTextoIcu(t, piscinaPadrao),
  };
}

const norm = (t: string | null | undefined) => (t ?? "").replace(/\r/g, "").trim();
function igual(atual: EventoIcu, novo: EventoNovo): boolean {
  if (atual.description === undefined) return false; // listagem sem os campos: não dá para comparar
  return atual.start_date_local.slice(0, 10) === novo.start_date_local.slice(0, 10)
    && atual.name === novo.name && atual.type === novo.type
    && !!atual.indoor === novo.indoor && norm(atual.description) === norm(novo.description);
}

/** Decide o que criar, atualizar e apagar, a partir de hoje. */
export function planejarSync(plano: Plano, existentes: EventoIcu[], hoje: string): PlanoSync {
  const alvo = plano.treinos.filter((t) => !t.exemplo && t.data >= hoje);
  const nossos = new Map<string, EventoIcu>();
  for (const e of existentes) {
    if (e.external_id?.startsWith(PREFIXO) && e.start_date_local.slice(0, 10) >= hoje) nossos.set(e.external_id, e);
  }
  const r: PlanoSync = { criar: [], atualizar: [], apagar: [] };
  const vistos = new Set<string>();
  for (const t of alvo) {
    const ev = paraEvento(t, plano.config.piscinaPadrao);
    vistos.add(ev.external_id);
    const atual = nossos.get(ev.external_id);
    if (atual) {
      // só reenvia o que mudou: cada atualização faz o intervals.icu mandar o treino de novo ao Garmin
      if (!igual(atual, ev)) r.atualizar.push({ id: atual.id, evento: ev });
    }
    else r.criar.push(ev);
  }
  for (const [ext, e] of nossos) if (!vistos.has(ext)) r.apagar.push(e);
  return r;
}
