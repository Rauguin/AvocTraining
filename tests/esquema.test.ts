import { describe, expect, it } from "vitest";
import { validarPlano } from "../src/dados/esquema";
import { plano, treino } from "./util";

const passo = [{ tipo: "ativo", duracao: { tempo: 600 } }];

describe("esquema", () => {
  it("bike exige ambiente", () => {
    expect(() => treino({ esporte: "bike", passos: passo })).toThrow();
  });
  it("recusa esporte fora do escopo", () => {
    expect(() => treino({ esporte: "musculacao", passos: passo })).toThrow();
  });
  it("recusa treino sem passos", () => {
    expect(() => treino({ esporte: "corrida", passos: [] })).toThrow();
  });
  it("recusa alvo de outro esporte", () => {
    expect(() => treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { tempo: 60 }, alvo: { tipo: "potencia", zona: 3 } }] })).toThrow(/não é permitido/);
    expect(() => treino({ esporte: "natacao", passos: [{ tipo: "ativo", duracao: { distancia: 100 }, alvo: { tipo: "ritmo", de: "1:40", ate: "1:30" } }] })).toThrow(/não é permitido/);
  });
  it("recusa repetição aninhada", () => {
    expect(() => treino({ esporte: "corrida", passos: [{ tipo: "repeticao", vezes: 2, passos: [{ tipo: "repeticao", vezes: 2, passos: passo }] }] })).toThrow();
  });
  it("recusa id repetido", () => {
    expect(() => plano([
      { id: "a", data: "2026-12-01", titulo: "x", esporte: "corrida", passos: passo },
      { id: "a", data: "2026-12-02", titulo: "y", esporte: "corrida", passos: passo },
    ])).toThrow(/id repetido/);
  });
  it("recusa data inexistente", () => {
    expect(() => treino({ data: "2026-02-30", esporte: "corrida", passos: passo })).toThrow(/data inexistente/);
  });
  it("combinado precisa de duas partes no mesmo dia", () => {
    expect(() => plano([{ id: "a", data: "2026-12-05", titulo: "x", esporte: "corrida", combinado: { grupo: "g", ordem: 1 }, passos: passo }])).toThrow(/só uma parte/);
    expect(() => plano([
      { id: "a", data: "2026-12-05", titulo: "x", esporte: "bike", ambiente: "rua", combinado: { grupo: "g", ordem: 1 }, passos: passo },
      { id: "b", data: "2026-12-06", titulo: "y", esporte: "corrida", combinado: { grupo: "g", ordem: 2 }, passos: passo },
    ])).toThrow(/mesmo dia/);
  });
  it("equipamento só na natação", () => {
    expect(() => treino({ esporte: "corrida", passos: [{ tipo: "ativo", duracao: { tempo: 60 }, equipamento: "prancha" }] })).toThrow(/equipamento/);
  });
  it("plano vazio é válido", () => {
    expect(validarPlano({ versao: 1, config: {}, treinos: [] }).ok).toBe(true);
  });
});
