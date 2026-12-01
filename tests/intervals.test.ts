import { describe, expect, it } from "vitest";
import { planejarSync, paraEvento, PREFIXO } from "../src/intervals/sync";
import { lerFit } from "../src/fit/ler";
import { plano } from "./util";

const passo = [{ tipo: "ativo", duracao: { tempo: 600 } }];
const p = plano([
  { id: "2026-11-28-corrida-passado", data: "2026-11-28", titulo: "Passado", esporte: "corrida", passos: passo },
  { id: "2026-12-01-corrida-hoje", data: "2026-12-01", titulo: "Hoje", esporte: "corrida", passos: passo },
  { id: "2026-12-02-bike-rolo", data: "2026-12-02", titulo: "Rolo", esporte: "bike", ambiente: "rolo", passos: passo },
  { id: "2026-12-03-natacao", data: "2026-12-03", titulo: "Nado", esporte: "natacao", passos: [{ tipo: "ativo", duracao: { distancia: 400 } }] },
  { id: "2026-12-04-corrida-exemplo", data: "2026-12-04", titulo: "Ex", esporte: "corrida", exemplo: true, passos: passo },
]);

describe("sincronização com intervals.icu", () => {
  it("converte treino em evento com FIT válido", () => {
    const e = paraEvento(p.treinos[2], 25);
    expect(e).toMatchObject({ category: "WORKOUT", type: "VirtualRide", indoor: true, start_date_local: "2026-12-02T00:00:00", external_id: PREFIXO + "2026-12-02-bike-rolo" });
    const f = lerFit(Uint8Array.from(atob(e.file_contents_base64), (c) => c.charCodeAt(0)));
    expect(f.integro).toBe(true);
    expect(paraEvento(p.treinos[3], 25).type).toBe("Swim");
  });
  it("arquivo é estável (mesmo treino, mesmo conteúdo)", () => {
    expect(paraEvento(p.treinos[1], 25).file_contents_base64).toBe(paraEvento(p.treinos[1], 25).file_contents_base64);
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
