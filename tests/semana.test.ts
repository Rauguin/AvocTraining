import { describe, expect, it } from "vitest";
import { hojeISO, inicioDaSemana, diasDaSemana, somarDias, situacaoDaSemana, intervaloSemana } from "../src/semana/datas";
import { totaisDoTreino, textoTotais, totaisPorEsporte } from "../src/semana/resumo";
import { treino } from "./util";

describe("datas", () => {
  it("hoje no fuso UTC-3", () => {
    expect(hojeISO(new Date("2026-12-01T02:30:00Z"))).toBe("2026-11-30");
    expect(hojeISO(new Date("2026-12-01T03:30:00Z"))).toBe("2026-12-01");
  });
  it("semana começa na segunda", () => {
    expect(inicioDaSemana("2026-11-30")).toBe("2026-11-30"); // segunda
    expect(inicioDaSemana("2026-12-06")).toBe("2026-11-30"); // domingo
    expect(inicioDaSemana("2026-12-07")).toBe("2026-12-07");
  });
  it("semana começando no domingo", () => {
    expect(inicioDaSemana("2026-12-05", "domingo")).toBe("2026-11-29");
    expect(inicioDaSemana("2026-11-29", "domingo")).toBe("2026-11-29");
  });
  it("virada de mês", () => {
    expect(diasDaSemana(inicioDaSemana("2026-12-02"))).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
    expect(intervaloSemana("2026-11-30")).toBe("30 nov – 6 dez 2026");
  });
  it("virada de ano", () => {
    expect(inicioDaSemana("2027-01-01")).toBe("2026-12-28");
    expect(diasDaSemana("2026-12-28").at(-1)).toBe("2027-01-03");
    expect(intervaloSemana("2026-12-28")).toBe("28 dez 2026 – 3 jan 2027");
  });
  it("ano bissexto", () => {
    expect(somarDias("2028-02-28", 1)).toBe("2028-02-29");
    expect(somarDias("2027-02-28", 1)).toBe("2027-03-01");
  });
  it("situação da semana", () => {
    expect(situacaoDaSemana("2026-11-30", "2026-12-03", "segunda")).toBe("atual");
    expect(situacaoDaSemana("2026-11-23", "2026-12-03", "segunda")).toBe("passada");
    expect(situacaoDaSemana("2026-12-07", "2026-12-03", "segunda")).toBe("futura");
  });
});

describe("totais", () => {
  it("corrida com ritmo converte distância em tempo", () => {
    const t = treino({ esporte: "corrida", passos: [
      { tipo: "aquecimento", duracao: { tempo: 600 } },
      { tipo: "repeticao", vezes: 5, passos: [
        { tipo: "tiro", duracao: { distancia: 1000 }, alvo: { tipo: "ritmo", de: "5:00", ate: "5:00" } },
        { tipo: "recuperacao", duracao: { tempo: 60 } },
      ] },
    ] });
    expect(totaisDoTreino(t)).toEqual({ segundos: 600 + 5 * 300 + 5 * 60, metros: 5000, temAberto: false });
  });
  it("natação soma metros e marca botão lap", () => {
    const t = treino({ esporte: "natacao", passos: [
      { tipo: "repeticao", vezes: 8, passos: [{ tipo: "tiro", duracao: { distancia: 50 } }, { tipo: "descanso", duracao: { tempo: 20 } }] },
      { tipo: "descanso", duracao: { botaoLap: true } },
    ] });
    const tot = totaisDoTreino(t);
    expect(tot.metros).toBe(400);
    expect(tot.temAberto).toBe(false); // botão lap em descanso não torna a duração incerta
    expect(textoTotais(tot, "natacao")).toBe("400 m");
  });
  it("resumo por esporte", () => {
    const a = treino({ esporte: "bike", ambiente: "rua", passos: [{ tipo: "ativo", duracao: { tempo: 3600 } }] });
    const b = treino({ esporte: "bike", ambiente: "rolo", passos: [{ tipo: "ativo", duracao: { tempo: 5400 } }] });
    const m = totaisPorEsporte([a, b]);
    expect(m.get("bike")).toMatchObject({ segundos: 9000, qtd: 2 });
    expect(textoTotais(m.get("bike")!, "bike")).toBe("2 h 30");
  });
});
