/**
 * Sincronização do plano com o calendário do intervals.icu, que repassa os treinos
 * planejados ao Garmin Connect ("Upload planned workouts") e daí ao relógio.
 *
 * Regras:
 * - Só treinos de hoje em diante são criados; evento que já passou só é tocado se o treino for movido para a frente.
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

/**
 * Decide o que criar, atualizar e apagar. `existentes` deve cobrir também o passado recente,
 * para achar o evento de um treino que mudou de data.
 *
 * - Treino de hoje em diante: garante o evento. Se ele já existe em qualquer data (o treino foi
 *   movido, inclusive do passado para a frente), o mesmo evento é atualizado: nunca nasce um segundo
 *   com o mesmo external_id.
 * - Treino movido para o passado: o evento futuro vai junto para a data nova, em vez de ser apagado.
 * - Evento nosso de hoje em diante sem treino no plano: apagado.
 * - Evento que já está no passado e cujo treino não foi movido para a frente: nunca é tocado.
 */
export function planejarSync(plano: Plano, existentes: EventoIcu[], hoje: string): PlanoSync {
  const dia = (e: EventoIcu) => e.start_date_local.slice(0, 10);
  const nossos = new Map<string, EventoIcu[]>();
  for (const e of existentes) {
    if (e.external_id?.startsWith(PREFIXO)) nossos.set(e.external_id, [...(nossos.get(e.external_id) ?? []), e]);
  }
  const r: PlanoSync = { criar: [], atualizar: [], apagar: [] };
  const vistos = new Set<string>();
  for (const t of plano.treinos) {
    if (t.exemplo) continue;
    const ev = paraEvento(t, plano.config.piscinaPadrao);
    const eventos = nossos.get(ev.external_id) ?? [];
    const futuro = t.data >= hoje;
    // treino no passado só interessa se o evento dele ficou para trás, no futuro
    if (!futuro && !eventos.some((e) => dia(e) >= hoje)) continue;
    vistos.add(ev.external_id);
    if (!eventos.length) { r.criar.push(ev); continue; }
    // um só evento por treino: fica o que já está na data certa, senão o mais recente
    const atual = eventos.find((e) => dia(e) === t.data) ?? [...eventos].sort((a, b) => dia(b).localeCompare(dia(a)))[0];
    // só reenvia o que mudou: cada atualização faz o intervals.icu mandar o treino de novo ao Garmin
    if (!igual(atual, ev)) r.atualizar.push({ id: atual.id, evento: ev });
    for (const e of eventos) if (e !== atual && dia(e) >= hoje) r.apagar.push(e);
  }
  for (const [ext, eventos] of nossos) {
    if (vistos.has(ext)) continue;
    for (const e of eventos) if (dia(e) >= hoje) r.apagar.push(e);
  }
  return r;
}
