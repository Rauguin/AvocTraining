/**
 * Monta o feito.json a partir das respostas brutas do intervals.icu.
 * É aqui que fica o filtro de privacidade: cada campo publicado é copiado à mão;
 * o que não está nesta lista não sai (nome, hora de início, GPS, peso, sono, HRV...).
 */
import type { Plano } from "../dados/esquema";
import { aderencia } from "./aderencia";
import { esporteDoTipo, parear, type AtividadeBruta, type EventoBruto } from "./parear";
import type { Atividade, Feito } from "./esquema";

type Bruto = Record<string, unknown>;

/** Velocidade média (km/h) acima da qual a distância é tratada como erro de sensor. */
const VELOCIDADE_MAXIMA: Record<Atividade["esporte"], number> = { corrida: 30, natacao: 10, bike: 70, outro: 120 };

const n = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const arred = (v: number | undefined, casas = 0) => (v === undefined ? undefined : +v.toFixed(casas));
const limpar = <T extends object>(o: T): T => {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
};

export function montarFeito(plano: Plano, eventos: Bruto[], atividades: Bruto[], wellness: Bruto[], agora: Date): Feito {
  const validas = atividades.filter((a) => typeof a.id === "string" && typeof a.start_date_local === "string");
  const evs = eventos.filter((e) => typeof e.id === "number") as unknown as (EventoBruto & Bruto)[];
  const par = parear(plano.treinos, evs, validas as unknown as AtividadeBruta[]);
  const porId = new Map(plano.treinos.map((t) => [t.id, t]));

  const cargaPlanejada: Record<string, number> = {};
  for (const e of evs) {
    const carga = n(e.icu_training_load);
    const ext = typeof e.external_id === "string" && e.external_id.startsWith("avoc-") ? e.external_id.slice(5) : null;
    if (ext && porId.has(ext) && carga && carga > 0) cargaPlanejada[ext] = carga;
  }

  const lista: Atividade[] = [...validas]
    .sort((a, b) => String(a.start_date_local).localeCompare(String(b.start_date_local)))
    .map((a) => {
      const treino = par.get(a.id as string);
      const at: Atividade = limpar({
        id: a.id as string,
        data: (a.start_date_local as string).slice(0, 10),
        esporte: esporteDoTipo(a.type as string | null),
        treino,
        duracao: arred(n(a.moving_time)),
        distancia: arred(n(a.distance)),
        velocidade: arred(n(a.average_speed), 3),
        potencia: arred(n(a.icu_weighted_avg_watts) ?? n(a.icu_average_watts)),
        fc: arred(n(a.average_heartrate)),
        cadencia: arred(n(a.average_cadence)),
        carga: arred(n(a.icu_training_load)),
        intensidade: arred(n(a.icu_intensity)),
      });
      const t = treino ? porId.get(treino) : undefined;
      if (t) {
        const ad = aderencia(t, { duracao: at.duracao, distancia: at.distancia, carga: at.carga, compliance: n(a.compliance) }, cargaPlanejada[t.id]);
        if (ad) { at.aderencia = ad.pct; at.base = ad.base; }
      }
      if (!at.distancia) delete at.distancia;
      // sensor mal configurado (ex.: rolo lido como roda): distância impossível não entra nos totais
      const media = at.distancia && at.duracao ? (at.distancia / at.duracao) * 3.6 : 0;
      if (media > VELOCIDADE_MAXIMA[at.esporte]) { delete at.distancia; delete at.velocidade; }
      return at;
    });

  const forma = wellness
    .filter((w) => typeof w.id === "string" && n(w.ctl) !== undefined && n(w.atl) !== undefined)
    .map((w) => ({ data: w.id as string, ctl: arred(n(w.ctl), 1)!, atl: arred(n(w.atl), 1)! }))
    .sort((a, b) => a.data.localeCompare(b.data));

  let eftpBike: number | null = null;
  for (const w of [...wellness].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    const info = Array.isArray(w.sportInfo) ? (w.sportInfo as Bruto[]) : [];
    const e = n(info.find((s) => s.type === "Ride")?.eftp);
    if (e) eftpBike = Math.round(e);
  }

  return { versao: 1, geradoEm: agora.toISOString(), atividades: lista, cargaPlanejada, forma, eftpBike };
}
