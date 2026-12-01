import { describe, expect, it } from "vitest";
import { Marcacoes, lerPrefs, type Armazem } from "../src/estado/marcacoes";

function armazem(): Armazem & { dados: Map<string, string> } {
  const dados = new Map<string, string>();
  return { dados, getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => void dados.set(k, v) };
}

describe("tema", () => {
  it("escuro é o padrão, e a escolha fica gravada sem apagar as outras preferências", async () => {
    const { temaSalvo } = await import("../src/ui/tema");
    const { salvarPrefs } = await import("../src/estado/marcacoes");
    const a = armazem();
    expect(temaSalvo(a)).toBe("escuro");
    salvarPrefs(a, { inicioDaSemana: "domingo", tema: "claro" });
    expect(temaSalvo(a)).toBe("claro");
    expect(lerPrefs(a).inicioDaSemana).toBe("domingo");
  });
  it("valor inválido cai no escuro", async () => {
    const { temaSalvo } = await import("../src/ui/tema");
    const a = armazem();
    a.setItem("treinos:prefs:v1", JSON.stringify({ tema: "roxo" }));
    expect(temaSalvo(a)).toBe("escuro");
  });
});

describe("marcações", () => {
  it("marca, persiste e desmarca", () => {
    const a = armazem();
    const m = new Marcacoes(a);
    expect(m.alternar("x")).toBe(true);
    expect(new Marcacoes(a).feito("x")).toBe(true); // "reabrir a página"
    expect(m.alternar("x")).toBe(false);
    expect(new Marcacoes(a).feito("x")).toBe(false);
  });
  it("ignora dado corrompido", () => {
    const a = armazem();
    a.setItem("treinos:feitos:v1", "{lixo");
    expect(new Marcacoes(a).todos()).toEqual({});
  });
  it("exporta e importa backup, juntando", () => {
    const a = armazem(); const m = new Marcacoes(a);
    m.alternar("a"); m.alternar("b");
    const backup = m.exportar();
    const b = armazem(); const n = new Marcacoes(b);
    n.alternar("c");
    expect(n.importar(backup)).toBe(2);
    expect(Object.keys(n.todos()).sort()).toEqual(["a", "b", "c"]);
    expect(n.importar(backup)).toBe(0);
  });
  it("recusa arquivo que não é backup", () => {
    const m = new Marcacoes(armazem());
    expect(() => m.importar("[]")).toThrow(/não é um backup/);
    expect(() => m.importar("oi")).toThrow(/JSON válido/);
  });
  it("prefs vêm no backup", () => {
    const a = armazem();
    a.setItem("treinos:prefs:v1", JSON.stringify({ inicioDaSemana: "domingo" }));
    const b = armazem();
    new Marcacoes(b).importar(new Marcacoes(a).exportar());
    expect(lerPrefs(b)).toEqual({ inicioDaSemana: "domingo" });
  });
});
