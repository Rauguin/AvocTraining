import { describe, expect, it } from "vitest";
import { dispararEAguardar, ErroSync } from "../src/sync/github";
import { situacaoDoTreino } from "../src/feito/situacao";
import { registrarVo2, lerVo2, removerVo2 } from "../src/estado/vo2";
import { Marcacoes, type Armazem } from "../src/estado/marcacoes";
import { treino } from "./util";

const resp = (status: number, corpo: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo }) as Response;
function relogio() { let t = Date.parse("2026-12-01T12:00:00Z"); return { agora: () => t, esperar: async (ms: number) => { t += ms; } }; }
function armazem(): Armazem { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; }

describe("botão Sync com token", () => {
  it("dispara, espera a execução nova terminar e ignora as antigas", async () => {
    const r = relogio();
    const chamadas: string[] = [];
    let consultas = 0;
    const buscar = (async (url: string, init?: RequestInit) => {
      chamadas.push(`${init?.method ?? "GET"} ${url.split("/actions/")[1]}`);
      if (init?.method === "POST") { expect(JSON.parse(String(init.body))).toEqual({ ref: "main" }); return resp(204); }
      consultas++;
      const antiga = { created_at: "2026-12-01T11:30:00Z", status: "completed", conclusion: "success" };
      const nova = { created_at: "2026-12-01T12:00:03Z", status: consultas < 3 ? "in_progress" : "completed", conclusion: consultas < 3 ? null : "success" };
      return resp(200, { workflow_runs: consultas === 1 ? [antiga] : [nova, antiga] });
    }) as unknown as typeof fetch;
    await dispararEAguardar("tok", { buscar, ...r });
    expect(chamadas[0]).toBe("POST workflows/deploy.yml/dispatches");
    expect(consultas).toBe(3);
  });
  it("token recusado, falha da execução e demora viram mensagens claras", async () => {
    const r = relogio();
    await expect(dispararEAguardar("x", { buscar: (async () => resp(403)) as unknown as typeof fetch, ...r })).rejects.toThrow(/recusou o token/);
    const falha = (async (_u: string, i?: RequestInit) => i?.method === "POST" ? resp(204)
      : resp(200, { workflow_runs: [{ created_at: "2026-12-01T12:00:05Z", status: "completed", conclusion: "failure" }] })) as unknown as typeof fetch;
    await expect(dispararEAguardar("x", { buscar: falha, ...relogio() })).rejects.toThrow(ErroSync);
    const nunca = (async (_u: string, i?: RequestInit) => i?.method === "POST" ? resp(204) : resp(200, { workflow_runs: [] })) as unknown as typeof fetch;
    await expect(dispararEAguardar("x", { buscar: nunca, ...relogio(), limiteMs: 20_000 })).rejects.toThrow(/demorando/);
  });
});

describe("situação do treino: manual OU pareado", () => {
  const t = treino({ esporte: "corrida", data: "2026-12-01", passos: [{ tipo: "ativo", duracao: { distancia: 6000 } }] });
  const at = { id: "i1", data: "2026-12-01", esporte: "corrida" as const, treino: "t" };
  it("pareado vale como feito, com a faixa da aderência", () => {
    expect(situacaoDoTreino(t, { ...at, aderencia: 100 }, false, "2026-12-02")).toEqual({ feito: true, origem: "garmin", pct: 100, faixa: "verde" });
    expect(situacaoDoTreino(t, { ...at, aderencia: 60 }, true, "2026-12-02")).toMatchObject({ origem: "garmin", faixa: "amarelo" });
    expect(situacaoDoTreino(t, at, false, "2026-12-02")).toMatchObject({ feito: true, faixa: "verde" });
  });
  it("manual continua valendo sem atividade", () => {
    expect(situacaoDoTreino(t, undefined, true, "2026-12-05")).toEqual({ feito: true, origem: "manual", faixa: "verde" });
  });
  it("vermelho só quando o dia passou sem nada", () => {
    expect(situacaoDoTreino(t, undefined, false, "2026-12-02")).toEqual({ feito: false, origem: null, faixa: "vermelho" });
    expect(situacaoDoTreino(t, undefined, false, "2026-12-01")).toEqual({ feito: false, origem: null });
  });
});

describe("VO2max manual", () => {
  it("guarda histórico por esporte, substitui na mesma data e vai no backup", () => {
    const a = armazem();
    registrarVo2(a, "corrida", "2026-12-01", 44);
    registrarVo2(a, "corrida", "2026-11-01", 42);
    registrarVo2(a, "corrida", "2026-12-01", 45);
    registrarVo2(a, "bike", "2026-12-01", 48);
    expect(lerVo2(a).corrida).toEqual([{ data: "2026-11-01", valor: 42 }, { data: "2026-12-01", valor: 45 }]);
    const backup = new Marcacoes(a).exportar();
    const b = armazem();
    registrarVo2(b, "corrida", "2026-12-01", 50);
    new Marcacoes(b).importar(backup);
    expect(lerVo2(b).corrida).toEqual([{ data: "2026-11-01", valor: 42 }, { data: "2026-12-01", valor: 50 }]);
    expect(lerVo2(b).bike).toEqual([{ data: "2026-12-01", valor: 48 }]);
    expect(removerVo2(b, "bike", "2026-12-01").bike).toEqual([]);
  });
  it("o token do GitHub não entra no backup", () => {
    const a = armazem();
    a.setItem("treinos:github-token:v1", "github_pat_SEGREDO");
    expect(new Marcacoes(a).exportar()).not.toContain("SEGREDO");
  });
});

import { deveSincronizar, IDADE_MAXIMA_MS, ESPERA_ENTRE_TENTATIVAS_MS } from "../src/sync/auto";

describe("sync ao abrir", () => {
  const agora = Date.parse("2026-12-04T12:00:00Z");
  const base = { temToken: true, online: true, geradoEm: new Date(agora - IDADE_MAXIMA_MS - 1000).toISOString(), ultimaTentativa: null, agora };
  it("dispara com token, online e dados com mais de 30 minutos (ou sem dados)", () => {
    expect(deveSincronizar(base)).toBe(true);
    expect(deveSincronizar({ ...base, geradoEm: null })).toBe(true);
  });
  it("não dispara sem token, offline, com dados recentes ou logo depois de outra tentativa", () => {
    expect(deveSincronizar({ ...base, temToken: false })).toBe(false);
    expect(deveSincronizar({ ...base, online: false })).toBe(false);
    expect(deveSincronizar({ ...base, geradoEm: new Date(agora - 5 * 60_000).toISOString() })).toBe(false);
    expect(deveSincronizar({ ...base, ultimaTentativa: agora - ESPERA_ENTRE_TENTATIVAS_MS + 1000 })).toBe(false);
    expect(deveSincronizar({ ...base, ultimaTentativa: agora - ESPERA_ENTRE_TENTATIVAS_MS - 1000 })).toBe(true);
  });
});
