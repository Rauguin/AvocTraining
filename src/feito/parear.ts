/** Liga cada atividade executada a um treino do plano. Lógica pura, sem rede. */
import type { Treino } from "../dados/esquema";
import type { EsporteFeito } from "./esquema";
import { PREFIXO } from "../intervals/sync";

/** O mínimo de uma atividade do intervals.icu para parear. */
export interface AtividadeBruta {
  id: string;
  start_date_local: string; // usado só para ordenar; não é publicado
  type?: string | null;
  paired_event_id?: number | null;
}
export interface EventoBruto { id: number; external_id?: string | null }

const RIDE = new Set(["Ride", "VirtualRide", "MountainBikeRide", "GravelRide", "TrackRide", "Cyclocross", "EBikeRide"]);
const RUN = new Set(["Run", "VirtualRun", "TrailRun"]);
const SWIM = new Set(["Swim", "OpenWaterSwim"]);

export function esporteDoTipo(tipo: string | null | undefined): EsporteFeito {
  if (!tipo) return "outro";
  if (RUN.has(tipo)) return "corrida";
  if (SWIM.has(tipo)) return "natacao";
  if (RIDE.has(tipo)) return "bike";
  return "outro";
}

/** Devolve id da atividade → id do treino. */
export function parear(treinos: Treino[], eventos: EventoBruto[], atividades: AtividadeBruta[]): Map<string, string> {
  const par = new Map<string, string>();
  const treinoUsado = new Set<string>();
  const porId = new Map(treinos.map((t) => [t.id, t]));
  const ligar = (a: string, t: string) => { par.set(a, t); treinoUsado.add(t); };
  const idsAtiv = new Set(atividades.map((a) => a.id));

  // 1. correção manual no plano (campo "atividade")
  for (const t of treinos) if (t.atividade && idsAtiv.has(t.atividade)) ligar(t.atividade, t.id);

  // 2. pareamento do próprio intervals.icu, pelos eventos avoc-<id>
  const treinoDoEvento = new Map<number, string>();
  for (const e of eventos) {
    if (e.external_id?.startsWith(PREFIXO)) treinoDoEvento.set(e.id, e.external_id.slice(PREFIXO.length));
  }
  for (const a of atividades) {
    if (par.has(a.id) || a.paired_event_id == null) continue;
    const t = treinoDoEvento.get(a.paired_event_id);
    if (t && porId.has(t) && !treinoUsado.has(t)) ligar(a.id, t);
  }

  // 3. mesma data e mesmo esporte; vários no dia: ordem de início × ordem do plano (T2 por combinado.ordem)
  const ordemPlano = new Map(treinos.map((t, i) => [t.id, i]));
  const chave = (data: string, esporte: string) => `${data}|${esporte}`;
  const livresA = new Map<string, AtividadeBruta[]>();
  for (const a of atividades) {
    if (par.has(a.id)) continue;
    const esp = esporteDoTipo(a.type);
    if (esp === "outro") continue;
    const k = chave(a.start_date_local.slice(0, 10), esp);
    livresA.set(k, [...(livresA.get(k) ?? []), a]);
  }
  const livresT = new Map<string, Treino[]>();
  for (const t of treinos) {
    if (treinoUsado.has(t.id)) continue;
    const k = chave(t.data, t.esporte);
    livresT.set(k, [...(livresT.get(k) ?? []), t]);
  }
  for (const [k, as] of livresA) {
    const ts = livresT.get(k);
    if (!ts) continue;
    as.sort((x, y) => x.start_date_local.localeCompare(y.start_date_local));
    ts.sort((x, y) => (x.combinado?.ordem ?? 0) - (y.combinado?.ordem ?? 0) || ordemPlano.get(x.id)! - ordemPlano.get(y.id)!);
    for (let i = 0; i < Math.min(as.length, ts.length); i++) ligar(as[i].id, ts[i].id);
  }
  return par;
}
