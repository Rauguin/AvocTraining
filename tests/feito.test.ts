import { describe, expect, it } from "vitest";
import { parear, esporteDoTipo } from "../src/feito/parear";
import { aderencia, faixaDaAderencia, planejado } from "../src/feito/aderencia";
import { montarFeito } from "../src/feito/montar";
import { AtividadeSchema, FeitoSchema, lerFeito, FEITO_VAZIO } from "../src/feito/esquema";
import { plano, treino } from "./util";

const tempo = [{ tipo: "ativo", duracao: { tempo: 3600 } }];
const dist = [{ tipo: "ativo", duracao: { distancia: 6000 } }];
const P = plano([
  { id: "seg-corrida", data: "2026-12-01", titulo: "Rodagem", esporte: "corrida", passos: dist },
  { id: "ter-rolo", data: "2026-12-02", titulo: "Rolo", esporte: "bike", ambiente: "rolo", passos: tempo },
  { id: "sab-bike", data: "2026-12-05", titulo: "T2 bike", esporte: "bike", ambiente: "rua", combinado: { grupo: "t2", ordem: 1 }, passos: tempo },
  { id: "sab-corrida", data: "2026-12-05", titulo: "T2 corrida", esporte: "corrida", combinado: { grupo: "t2", ordem: 2 }, passos: dist },
  { id: "dom-corrida-a", data: "2026-12-06", titulo: "Manhã", esporte: "corrida", passos: dist },
  { id: "dom-corrida-b", data: "2026-12-06", titulo: "Tarde", esporte: "corrida", passos: dist },
]);
const at = (id: string, quando: string, type: string, extra: Record<string, unknown> = {}) => ({ id, start_date_local: quando, type, ...extra });

describe("pareamento", () => {
  it("usa o pareamento do intervals.icu pelo evento avoc-", () => {
    const r = parear(P.treinos, [{ id: 10, external_id: "avoc-seg-corrida" }, { id: 11, external_id: "outro-app" }],
      [at("i1", "2026-12-01T06:00:00", "Run", { paired_event_id: 10 }), at("i2", "2026-12-03T06:00:00", "Run", { paired_event_id: 11 })]);
    expect([...r]).toEqual([["i1", "seg-corrida"]]);
  });
  it("sem evento: mesma data e esporte, um por dia", () => {
    const r = parear(P.treinos, [], [at("i1", "2026-12-01T06:00:00", "Run")]);
    expect(r.get("i1")).toBe("seg-corrida");
  });
  it("rua × rolo não importa", () => {
    expect(parear(P.treinos, [], [at("i1", "2026-12-02T19:00:00", "Ride")]).get("i1")).toBe("ter-rolo");
    expect(parear(P.treinos, [], [at("i1", "2026-12-05T07:00:00", "VirtualRide")]).get("i1")).toBe("sab-bike");
  });
  it("T2: cada esporte no seu treino", () => {
    const r = parear(P.treinos, [], [at("c", "2026-12-05T09:00:00", "Run"), at("b", "2026-12-05T07:00:00", "Ride")]);
    expect(r.get("b")).toBe("sab-bike");
    expect(r.get("c")).toBe("sab-corrida");
  });
  it("dois do mesmo esporte no dia: ordem de início", () => {
    const r = parear(P.treinos, [], [at("tarde", "2026-12-06T17:00:00", "Run"), at("manha", "2026-12-06T06:00:00", "Run"), at("noite", "2026-12-06T21:00:00", "Run")]);
    expect(r.get("manha")).toBe("dom-corrida-a");
    expect(r.get("tarde")).toBe("dom-corrida-b");
    expect(r.has("noite")).toBe(false); // extra
  });
  it("esporte diferente ou fora do plano fica como extra", () => {
    const r = parear(P.treinos, [], [at("i1", "2026-12-01T06:00:00", "Ride"), at("i2", "2026-12-01T07:00:00", "Walk"), at("i3", "2026-12-03T07:00:00", "Run")]);
    expect(r.size).toBe(0);
    expect(esporteDoTipo("Walk")).toBe("outro");
    expect(esporteDoTipo("OpenWaterSwim")).toBe("natacao");
  });
  it("correção manual vence tudo", () => {
    const p2 = plano([
      { id: "a", data: "2026-12-01", titulo: "A", esporte: "corrida", atividade: "i2", passos: dist },
      { id: "b", data: "2026-12-02", titulo: "B", esporte: "corrida", passos: dist },
    ]);
    const r = parear(p2.treinos, [{ id: 10, external_id: "avoc-a" }],
      [at("i1", "2026-12-01T06:00:00", "Run", { paired_event_id: 10 }), at("i2", "2026-12-02T06:00:00", "Run")]);
    expect(r.get("i2")).toBe("a");
    expect(r.has("i1")).toBe(false);
  });
});

describe("aderência", () => {
  const corrida = P.treinos[0], rolo = P.treinos[1];
  it("por distância", () => {
    expect(planejado(corrida)).toEqual({ base: "distancia", valor: 6000 });
    expect(aderencia(corrida, { distancia: 6007, duracao: 2149 })).toEqual({ pct: 100, base: "distancia" });
    expect(aderencia(corrida, { distancia: 3000 })).toEqual({ pct: 50, base: "distancia" });
  });
  it("por tempo, somando repetições e descansos", () => {
    const t = treino({ esporte: "bike", ambiente: "rolo", passos: [
      { tipo: "aquecimento", duracao: { tempo: 600 } },
      { tipo: "repeticao", vezes: 3, passos: [{ tipo: "ativo", duracao: { tempo: 1200 } }, { tipo: "recuperacao", duracao: { tempo: 300 } }] },
      { tipo: "desaquecimento", duracao: { tempo: 600 } },
    ] });
    expect(planejado(t)).toEqual({ base: "tempo", valor: 5700 });
    expect(aderencia(t, { duracao: 4560 })).toEqual({ pct: 80, base: "tempo" });
    expect(aderencia(rolo, { duracao: 5400 })).toEqual({ pct: 150, base: "tempo" });
  });
  it("por carga quando há carga planejada; usa a aderência do intervals.icu se vier", () => {
    expect(aderencia(corrida, { distancia: 6000, carga: 45 }, 50)).toEqual({ pct: 90, base: "carga" });
    expect(aderencia(corrida, { distancia: 6000, carga: 45, compliance: 93.4 }, 50)).toEqual({ pct: 93, base: "carga" });
  });
  it("natação: descanso não conta; base distância", () => {
    const t = treino({ esporte: "natacao", passos: [
      { tipo: "repeticao", vezes: 8, passos: [{ tipo: "tiro", duracao: { distancia: 50 } }, { tipo: "descanso", duracao: { tempo: 20 } }] },
      { tipo: "descanso", duracao: { botaoLap: true } },
    ] });
    expect(aderencia(t, { distancia: 400 })).toEqual({ pct: 100, base: "distancia" });
  });
  it("misto ou botão lap sem carga: sem %", () => {
    const misto = treino({ esporte: "corrida", passos: [{ tipo: "aquecimento", duracao: { tempo: 600 } }, { tipo: "ativo", duracao: { distancia: 5000 } }] });
    const lap = treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { botaoLap: true } }] });
    expect(aderencia(misto, { distancia: 7000, duracao: 2400 })).toBeNull();
    expect(aderencia(lap, { distancia: 7000, duracao: 2400 })).toBeNull();
    expect(aderencia(misto, { carga: 60 }, 50)).toEqual({ pct: 120, base: "carga" });
  });
  it("faixas", () => {
    expect([49, 50, 79, 80, 100, 120, 121, 150, 151].map(faixaDaAderencia)).toEqual(
      ["laranja", "amarelo", "amarelo", "verde", "verde", "verde", "amarelo", "amarelo", "laranja"]);
  });
});

describe("feito.json: montagem e privacidade", () => {
  const bruta = {
    id: "i216891402", start_date_local: "2026-12-01T05:42:10", type: "Run", name: "Corrida em Cidade Tal", source: "GARMIN_CONNECT",
    moving_time: 2149, elapsed_time: 2150, distance: 6006.63, icu_training_load: 72, icu_intensity: 109.82452, average_heartrate: 183,
    average_cadence: 82.147, average_speed: 2.793, compliance: 99.49, paired_event_id: 162846213, timezone: "America/Recife",
    start_latlng: [-8.05, -34.9], map: { polyline: "abc" }, device_name: "fenix 5X", athlete_max_hr: 190, icu_weight: 80, external_id: "garmin-1",
    start_date: "2026-12-01T08:42:10Z", description: "nota pessoal", icu_resting_hr: 50, total_elevation_gain: 30, calories: 500,
  };
  const eventos = [{ id: 162846213, external_id: "avoc-seg-corrida", icu_training_load: null, name: "Rodagem" }];
  const wellness = [
    { id: "2026-11-30", ctl: 0, atl: 0, weight: 80, restingHR: 50, hrv: 60, sleepSecs: 25000, sportInfo: [{ type: "Ride", eftp: null }] },
    { id: "2026-12-01", ctl: 1.6940385, atl: 9.584791, weight: 80, sleepScore: 70, vo2max: 45, sportInfo: [{ type: "Ride", eftp: 212.4 }] },
  ];
  const f = montarFeito(P, eventos, [bruta, { ...bruta, id: "i2", type: "Walk", start_date_local: "2026-12-01T18:00:00", paired_event_id: null, compliance: null }], wellness, new Date("2026-12-01T12:00:00Z"));

  it("resume, pareia e calcula a aderência", () => {
    expect(f.atividades[0]).toEqual({ id: "i216891402", data: "2026-12-01", esporte: "corrida", treino: "seg-corrida", duracao: 2149, distancia: 6007,
      velocidade: 2.793, fc: 183, cadencia: 82, carga: 72, intensidade: 110, aderencia: 100, base: "distancia" });
    expect(f.atividades[1]).toMatchObject({ id: "i2", esporte: "outro" });
    expect(f.atividades[1].treino).toBeUndefined();
    expect(f.forma).toEqual([{ data: "2026-11-30", ctl: 0, atl: 0 }, { data: "2026-12-01", ctl: 1.7, atl: 9.6 }]);
    expect(f.eftpBike).toBe(212);
    expect(f.geradoEm).toBe("2026-12-01T12:00:00.000Z");
    expect(FeitoSchema.safeParse(f).success).toBe(true);
  });
  it("nenhum campo proibido sai", () => {
    const txt = JSON.stringify(f);
    for (const proibido of ["Cidade Tal", "05:42", "08:42", "latlng", "polyline", "fenix", "Recife", "weight", "restingHR", "resting", "hrv", "sleep",
      "vo2max", "name", "nota pessoal", "calories", "elevation", "device", "timezone", "source", "max_hr"]) {
      expect(txt, proibido).not.toContain(proibido);
    }
    const permitidos = new Set(Object.keys(AtividadeSchema.shape));
    for (const a of f.atividades) for (const k of Object.keys(a)) expect(permitidos.has(k), k).toBe(true);
    expect(Object.keys(f).sort()).toEqual(["atividades", "cargaPlanejada", "eftpBike", "forma", "geradoEm", "versao"]);
  });
  it("distância impossível (rolo lido como roda) é descartada, o resto fica", () => {
    const rolo = { id: "i9", start_date_local: "2026-12-02T19:00:00", type: "Ride", moving_time: 5399, distance: 763724, average_speed: 10.29, icu_weighted_avg_watts: 128, average_heartrate: 160, icu_training_load: 61 };
    const g = montarFeito(P, [], [rolo, { ...rolo, id: "i10", distance: 45000, average_speed: 8.3 }], [], new Date());
    expect(g.atividades[0]).toMatchObject({ id: "i9", duracao: 5399, potencia: 128, fc: 160, carga: 61, treino: "ter-rolo", aderencia: 150, base: "tempo" });
    expect("distancia" in g.atividades[0] || "velocidade" in g.atividades[0]).toBe(false);
    expect(g.atividades[1]).toMatchObject({ distancia: 45000, velocidade: 8.3 });
  });
  it("arquivo inválido ou ausente vira vazio", () => {
    expect(lerFeito({ lixo: 1 })).toEqual(FEITO_VAZIO);
    expect(lerFeito(null)).toEqual(FEITO_VAZIO);
  });
});
