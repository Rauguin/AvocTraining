/**
 * Sincronização do plano com o calendário do intervals.icu, que repassa os treinos
 * planejados ao Garmin Connect ("Upload planned workouts") e daí ao relógio.
 *
 * Regras:
 * - Só treinos de hoje em diante (o passado nunca é tocado).
 * - Treinos com "exemplo": true não sobem.
 * - Cada evento leva external_id = PREFIXO + id do treino; só esses são alterados ou apagados.
 */
import type { Plano, Treino } from "../dados/esquema";
import { treinoParaFit, nomeArquivo } from "../fit/converter";

export const PREFIXO = "avoc-";

export interface EventoIcu {
  id: number;
  external_id?: string | null;
  start_date_local: string;
  name?: string | null;
  category?: string;
}

export interface EventoNovo {
  category: "WORKOUT";
  start_date_local: string;
  type: "Run" | "Ride" | "VirtualRide" | "Swim";
  indoor: boolean;
  name: string;
  external_id: string;
  filename: string;
  file_contents_base64: string;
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

function base64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function paraEvento(t: Treino, piscinaPadrao: number): EventoNovo {
  return {
    category: "WORKOUT",
    start_date_local: `${t.data}T00:00:00`,
    type: TIPO[t.esporte](t),
    indoor: t.esporte === "bike" && t.ambiente === "rolo",
    name: t.titulo,
    external_id: PREFIXO + t.id,
    filename: nomeArquivo(t),
    // data fixa: o mesmo treino gera sempre o mesmo arquivo
    file_contents_base64: base64(treinoParaFit(t, piscinaPadrao, new Date(`${t.data}T00:00:00Z`))),
  };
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
    if (atual) r.atualizar.push({ id: atual.id, evento: ev });
    else r.criar.push(ev);
  }
  for (const [ext, e] of nossos) if (!vistos.has(ext)) r.apagar.push(e);
  return r;
}
