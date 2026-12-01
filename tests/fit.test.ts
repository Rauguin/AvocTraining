import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validarPlano, type Treino } from "../src/dados/esquema";
import { passosFit, treinoParaFit, nomeArquivo, ritmoParaMmS } from "../src/fit/converter";
import { lerFit } from "../src/fit/ler";
import { treino } from "./util";

function idaEVolta(t: Treino, piscina = 25) {
  const f = lerFit(treinoParaFit(t, piscina));
  expect(f.isFIT).toBe(true);
  expect(f.integro).toBe(true);
  expect(f.errors).toEqual([]);
  const wk = f.messages.workoutMesgs![0];
  const passos = f.messages.workoutStepMesgs as Record<string, unknown>[];
  expect(wk.numValidSteps).toBe(passos.length);
  expect(f.messages.fileIdMesgs![0].type).toBe("workout");
  return { wk, passos };
}

/** Compara cada passo esperado com o relido (apenas os campos esperados). */
function conferir(t: Treino) {
  const { wk, passos } = idaEVolta(t);
  const esperado = passosFit(t);
  expect(passos).toHaveLength(esperado.length);
  esperado.forEach((e, i) => expect(passos[i]).toMatchObject(e));
  return { wk, passos };
}

describe("ida e volta de data/plano.json", () => {
  const r = validarPlano(JSON.parse(readFileSync("data/plano.json", "utf8")));
  it("plano é válido", () => expect(r.ok ? [] : r.erros).toEqual([]));
  if (r.ok) for (const t of r.plano.treinos) it(t.id, () => conferir(t));
});

describe("casos gerais", () => {
  it("só tempo", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { tempo: 1800 } }] }));
    expect(passos[0]).toMatchObject({ durationType: "time", durationValue: 1_800_000, targetType: "open", intensity: "active" });
  });
  it("só distância", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { distancia: 5000 } }] }));
    expect(passos[0]).toMatchObject({ durationType: "distance", durationValue: 500_000 });
  });
  it("botão lap", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [{ tipo: "aquecimento", duracao: { botaoLap: true } }] }));
    expect(passos[0]).toMatchObject({ durationType: "open", intensity: "warmup" });
  });
  it("repetição aponta para o primeiro passo repetido", () => {
    const { passos, wk } = conferir(treino({ esporte: "corrida", passos: [
      { tipo: "aquecimento", duracao: { tempo: 600 } },
      { tipo: "repeticao", vezes: 6, passos: [
        { tipo: "tiro", duracao: { distancia: 400 } },
        { tipo: "recuperacao", duracao: { tempo: 90 } },
      ] },
      { tipo: "desaquecimento", duracao: { tempo: 300 } },
    ] }));
    expect(wk.numValidSteps).toBe(5);
    expect(passos[3]).toMatchObject({ messageIndex: 3, durationType: "repeatUntilStepsCmplt", durationValue: 1, targetValue: 6 });
    expect(passos[4]).toMatchObject({ intensity: "cooldown" });
  });
  it("nome com acentos e mais de 15 caracteres", () => {
    const t = treino({ esporte: "corrida", titulo: "Regenerativo leve pós-prova ção", passos: [{ tipo: "ativo", duracao: { tempo: 600 } }] });
    const { wk } = conferir(t);
    expect(wk.wktName).toBe("Regenerativo leve pós-prova ção");
    expect(nomeArquivo(t)).toBe("2026-12-01-corrida-regenerativo-leve-pos-prova-cao.fit");
  });
});

describe("corrida", () => {
  it("ritmo em faixa: low é o mais lento", () => {
    const { wk, passos } = conferir(treino({ esporte: "corrida", passos: [
      { tipo: "tiro", duracao: { distancia: 1000 }, alvo: { tipo: "ritmo", de: "4:30", ate: "4:15" } },
    ] }));
    expect(wk).toMatchObject({ sport: "running", subSport: "generic" });
    expect(ritmoParaMmS("4:30")).toBe(3704);
    expect(passos[0]).toMatchObject({ targetType: "speed", targetValue: 0, customTargetValueLow: 3704, customTargetValueHigh: 3922 });
  });
  it("ritmo com de/ate invertidos dá a mesma faixa", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [
      { tipo: "tiro", duracao: { distancia: 1000 }, alvo: { tipo: "ritmo", de: "4:15", ate: "4:30" } },
    ] }));
    expect(passos[0]).toMatchObject({ customTargetValueLow: 3704, customTargetValueHigh: 3922 });
  });
  it("FC por zona", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { tempo: 2400 }, alvo: { tipo: "fc", zona: 2 } }] }));
    expect(passos[0]).toMatchObject({ targetType: "heartRate", targetValue: 2 });
  });
  it("faixa de zonas de FC: FIT não tem, vai livre com a faixa nas notas", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { distancia: 4000 }, alvo: { tipo: "fc", zona: 2, ateZona: 3 } }] }));
    expect(passos[0]).toMatchObject({ targetType: "open", notes: "FC Z2-Z3" });
  });
  it("FC em bpm (+100)", () => {
    const { passos } = conferir(treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { tempo: 2400 }, alvo: { tipo: "fc", de: 125, ate: 145 } }] }));
    expect(passos[0]).toMatchObject({ targetType: "heartRate", targetValue: 0, customTargetValueLow: 225, customTargetValueHigh: 245 });
  });
});

describe("natação", () => {
  const nat = (extra: Record<string, unknown>, passos: unknown[]) => treino({ esporte: "natacao", ...extra, passos });
  it("piscina de 25 m (padrão)", () => {
    const { wk } = conferir(nat({}, [{ tipo: "ativo", duracao: { distancia: 400 } }]));
    expect(wk).toMatchObject({ sport: "swimming", subSport: "lapSwimming", poolLength: 25, poolLengthUnit: "metric" });
  });
  it("piscina de 50 m", () => {
    const { wk } = conferir(nat({ piscina: 50 }, [{ tipo: "ativo", duracao: { distancia: 400 } }]));
    expect(wk.poolLength).toBe(50);
  });
  it("estilo, descanso por tempo e por botão lap, equipamento", () => {
    const { passos } = conferir(nat({}, [
      { tipo: "tiro", duracao: { distancia: 100 }, alvo: { tipo: "nado", estilo: "costas" } },
      { tipo: "descanso", duracao: { tempo: 30 } },
      { tipo: "tiro", duracao: { distancia: 200 }, alvo: { tipo: "nado", estilo: "medley" }, equipamento: "nadadeira" },
      { tipo: "descanso", duracao: { botaoLap: true } },
      { tipo: "ativo", duracao: { distancia: 100 }, alvo: { tipo: "nado", estilo: "misto" }, equipamento: "flutuador" },
    ]));
    expect(passos[0]).toMatchObject({ targetType: "swimStroke", targetValue: 1, durationValue: 10_000 });
    expect(passos[1]).toMatchObject({ intensity: "rest", durationType: "time", durationValue: 30_000 });
    expect(passos[2]).toMatchObject({ targetValue: 6, equipment: "swimFins" });
    expect(passos[3]).toMatchObject({ intensity: "rest", durationType: "open" });
    expect(passos[4]).toMatchObject({ targetValue: 5, equipment: "swimPullBuoy" });
  });
  it("recusa distância que não é múltipla da piscina", () => {
    expect(() => nat({}, [{ tipo: "ativo", duracao: { distancia: 60 } }])).toThrow(/múltiplo da piscina/);
    expect(() => nat({ piscina: 50 }, [{ tipo: "ativo", duracao: { distancia: 75 } }])).toThrow(/múltiplo da piscina de 50/);
  });
});

describe("bike", () => {
  const bike = (ambiente: string, alvo: unknown) => treino({ esporte: "bike", ambiente, passos: [{ tipo: "ativo", duracao: { tempo: 600 }, alvo }] });
  it("rua → road, rolo → indoorCycling", () => {
    expect(conferir(bike("rua", { tipo: "livre" })).wk).toMatchObject({ sport: "cycling", subSport: "road" });
    expect(conferir(bike("rolo", { tipo: "livre" })).wk).toMatchObject({ sport: "cycling", subSport: "indoorCycling" });
  });
  it("potência por zona", () => {
    expect(conferir(bike("rua", { tipo: "potencia", zona: 4 })).passos[0]).toMatchObject({ targetType: "power", targetValue: 4 });
  });
  it("potência em watts (+1000)", () => {
    expect(conferir(bike("rua", { tipo: "potencia", unidade: "watts", de: 300, ate: 325 })).passos[0])
      .toMatchObject({ targetType: "power", targetValue: 0, customTargetValueLow: 1300, customTargetValueHigh: 1325 });
  });
  it("potência em % do FTP", () => {
    expect(conferir(bike("rolo", { tipo: "potencia", unidade: "ftp", de: 88, ate: 94 })).passos[0])
      .toMatchObject({ targetType: "power", targetValue: 0, customTargetValueLow: 88, customTargetValueHigh: 94 });
  });
  it("cadência", () => {
    expect(conferir(bike("rolo", { tipo: "cadencia", de: 90, ate: 100 })).passos[0])
      .toMatchObject({ targetType: "cadence", targetValue: 0, customTargetValueLow: 90, customTargetValueHigh: 100 });
  });
  it("FC", () => {
    expect(conferir(bike("rua", { tipo: "fc", zona: 3 })).passos[0]).toMatchObject({ targetType: "heartRate", targetValue: 3 });
  });
});
