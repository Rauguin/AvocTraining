import { describe, expect, it } from "vitest";
import { planejarSync, paraEvento, PREFIXO } from "../src/intervals/sync";
import { treinoParaTextoIcu } from "../src/intervals/texto";
import { plano, treino } from "./util";

const passo = [{ tipo: "ativo", duracao: { tempo: 600 } }];
const p = plano([
  { id: "2026-11-28-corrida-passado", data: "2026-11-28", titulo: "Passado", esporte: "corrida", passos: passo },
  { id: "2026-12-01-corrida-hoje", data: "2026-12-01", titulo: "Hoje", esporte: "corrida", passos: passo },
  { id: "2026-12-02-bike-rolo", data: "2026-12-02", titulo: "Rolo", esporte: "bike", ambiente: "rolo", passos: passo },
  { id: "2026-12-03-natacao", data: "2026-12-03", titulo: "Nado", esporte: "natacao", passos: [{ tipo: "ativo", duracao: { distancia: 400 } }] },
  { id: "2026-12-04-corrida-exemplo", data: "2026-12-04", titulo: "Ex", esporte: "corrida", exemplo: true, passos: passo },
]);

describe("sincronização com intervals.icu", () => {
  it("converte treino em evento", () => {
    const e = paraEvento(p.treinos[2], 25);
    expect(e).toMatchObject({ category: "WORKOUT", type: "VirtualRide", indoor: true, start_date_local: "2026-12-02T00:00:00", external_id: PREFIXO + "2026-12-02-bike-rolo", description: "Main Set\n- Principal 10m" });
    expect(paraEvento(p.treinos[3], 25).type).toBe("Swim");
  });
  it("cria só de hoje em diante e ignora exemplos", () => {
    const r = planejarSync(p, [], "2026-12-01");
    expect(r.criar.map((e) => e.name)).toEqual(["Hoje", "Rolo", "Nado"]);
    expect(r.atualizar).toEqual([]);
    expect(r.apagar).toEqual([]);
  });
  it("atualiza os existentes, apaga os que saíram do plano e não toca no que não é nosso", () => {
    const r = planejarSync(p, [
      { id: 1, external_id: PREFIXO + "2026-12-01-corrida-hoje", start_date_local: "2026-12-01T00:00:00" },
      { id: 2, external_id: PREFIXO + "2026-12-05-corrida-removida", start_date_local: "2026-12-05T00:00:00" },
      { id: 3, external_id: null, start_date_local: "2026-12-05T00:00:00", name: "Treino criado à mão" },
      { id: 4, external_id: PREFIXO + "2026-11-20-velho", start_date_local: "2026-11-20T00:00:00" },
    ], "2026-12-01");
    expect(r.atualizar.map((a) => a.id)).toEqual([1]);
    expect(r.criar.map((e) => e.name)).toEqual(["Rolo", "Nado"]);
    expect(r.apagar.map((e) => e.id)).toEqual([2]);
  });
});

describe("não reenvia o que não mudou", () => {
  it("evento idêntico é pulado; mudança de texto é enviada", () => {
    const ev = paraEvento(p.treinos[1], 25);
    const igual = { id: 1, external_id: ev.external_id, start_date_local: ev.start_date_local, name: ev.name, type: ev.type, indoor: false, description: ev.description + "\n" };
    expect(planejarSync(p, [igual], "2026-12-01").atualizar).toEqual([]);
    expect(planejarSync(p, [{ ...igual, description: "- 5m" }], "2026-12-01").atualizar.map((a) => a.id)).toEqual([1]);
    expect(planejarSync(p, [{ ...igual, name: "Outro" }], "2026-12-01").atualizar.map((a) => a.id)).toEqual([1]);
  });
});

describe("texto de treino do intervals.icu", () => {
  it("corrida com aquecimento, repetição com ritmo absoluto e desaquecimento", () => {
    const t = treino({ esporte: "corrida", passos: [
      { tipo: "aquecimento", duracao: { distancia: 1000 }, alvo: { tipo: "livre" } },
      { tipo: "repeticao", vezes: 5, passos: [
        { tipo: "tiro", nome: "Forte", duracao: { distancia: 1000 }, alvo: { tipo: "ritmo", de: "4:30", ate: "4:15" } },
        { tipo: "recuperacao", nome: "Trote", duracao: { tempo: 90 } },
      ] },
      { tipo: "ativo", nome: "Ritmado", duracao: { distancia: 4000 }, alvo: { tipo: "fc", zona: 2, ateZona: 3 } },
      { tipo: "desaquecimento", duracao: { distancia: 1500 }, alvo: { tipo: "fc", de: 120, ate: 140 } },
    ] });
    expect(treinoParaTextoIcu(t)).toBe([
      "Warmup", "- Aquecimento 1km", "",
      "Main Set 5x", "- Forte 1km 4:30/km-4:15/km Pace", "- Trote 1m30s", "",
      "Main Set", "- Ritmado 4km Z2-Z3 HR", "",
      "Cooldown", "- Desaquecimento 1.5km 120-140bpm HR",
    ].join("\n"));
  });
  it("bike com watts, % FTP, zona, cadência e duração longa", () => {
    const t = treino({ esporte: "bike", ambiente: "rolo", passos: [
      { tipo: "aquecimento", duracao: { tempo: 600 }, alvo: { tipo: "potencia", zona: 2 } },
      { tipo: "ativo", duracao: { tempo: 5400 }, alvo: { tipo: "potencia", unidade: "watts", de: 200, ate: 220 } },
      { tipo: "ativo", duracao: { tempo: 3600 }, alvo: { tipo: "potencia", unidade: "ftp", de: 88, ate: 94 } },
      { tipo: "desaquecimento", duracao: { tempo: 330 }, alvo: { tipo: "cadencia", de: 85, ate: 95 } },
    ] });
    expect(treinoParaTextoIcu(t)).toBe("Warmup\n- Aquecimento 10m Z2\n\nMain Set\n- Principal 1h30m 200-220w\n- Principal 1h 88-94%\n\nCooldown\n- Desaquecimento 5m30s 85-95rpm");
  });
  it("natação: piscina, metros, descanso e botão lap; nome sem números", () => {
    const t = treino({ esporte: "natacao", piscina: 50, passos: [
      { tipo: "repeticao", vezes: 4, passos: [
        { tipo: "tiro", nome: "Crawl 100 forte", duracao: { distancia: 100 }, alvo: { tipo: "nado", estilo: "crawl" } },
        { tipo: "descanso", duracao: { tempo: 20 } },
      ] },
      { tipo: "descanso", duracao: { botaoLap: true } },
    ] });
    expect(treinoParaTextoIcu(t)).toBe("Pool length: 50m\n\nMain Set 4x\n- Crawl forte 100mtr\n- Descanso 20s\n\nMain Set\n- Descanso 1m press lap");
  });
});
