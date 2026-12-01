import { describe, expect, it } from "vitest";
import { aplicarEdicao, edicaoJaAplicada, type Edicao } from "../src/edicao/aplicar";
import { serializarPlano } from "../src/dados/formato";
import { adicionarPendente, lerPendentes, sobrepor, marcarErro, descartarPendentes } from "../src/estado/pendente";
import { paraBase64, deBase64, lerPlano, editarPlano, aguardarCommit, ErroSync } from "../src/sync/github";
import { validarPlano } from "../src/dados/esquema";
import type { Armazem } from "../src/estado/marcacoes";

const json = () => ({
  versao: 1,
  config: { inicioDaSemana: "segunda", piscinaPadrao: 25, relogio: "fenix-5x" },
  treinos: [
    { id: "2026-12-03-corrida-4km", data: "2026-12-03", esporte: "corrida", titulo: "4 km ritmado", resumo: "1 km trote, 4 km, 1 km trote", passos: [
      { tipo: "aquecimento", duracao: { distancia: 1000 } },
      { tipo: "ativo", nome: "Ritmado", duracao: { distancia: 4000 }, nota: "PSE" },
      { tipo: "desaquecimento", duracao: { botaoLap: true } },
    ] },
    { id: "2026-12-04-bike-3x20", data: "2026-12-04", esporte: "bike", ambiente: "rolo", titulo: "3 x 20", passos: [
      { tipo: "repeticao", vezes: 3, passos: [{ tipo: "ativo", duracao: { tempo: 1200 } }, { tipo: "recuperacao", duracao: { tempo: 300 } }] },
    ] },
    { id: "2026-12-05-bike-t2", data: "2026-12-05", esporte: "bike", ambiente: "rua", combinado: { grupo: "t2", ordem: 1 }, titulo: "T2 bike", passos: [{ tipo: "ativo", duracao: { tempo: 5400 } }] },
    { id: "2026-12-05-corrida-t2", data: "2026-12-05", esporte: "corrida", combinado: { grupo: "t2", ordem: 2 }, titulo: "T2 corrida", passos: [{ tipo: "ativo", duracao: { distancia: 4000 } }] },
    { id: "2026-12-08-natacao", data: "2026-12-08", esporte: "natacao", titulo: "Nado ção", passos: [{ tipo: "ativo", duracao: { distancia: 400 } }] },
  ],
});
const ids = (j: { treinos: { id: string }[] }) => j.treinos.map((t) => t.id);
const ok = (r: ReturnType<typeof aplicarEdicao>) => { if (!r.ok) throw new Error(r.erros.join("; ")); return r; };
const treino = (r: ReturnType<typeof ok>, id: string) => (r.json.treinos as Record<string, any>[]).find((t) => t.id === id)!;

describe("aplicarEdicao", () => {
  it("muda data, título, resumo, durações e repetições, sem tocar no id nem no resto", () => {
    const antes = json();
    const r = ok(aplicarEdicao(antes, { id: "2026-12-03-corrida-4km", data: "2026-12-04", titulo: " 5 km ritmado ", resumo: "",
      passos: [{ caminho: [1], distancia: 5000 }] }));
    const t = treino(r, "2026-12-03-corrida-4km");
    expect(t).toMatchObject({ id: "2026-12-03-corrida-4km", data: "2026-12-04", titulo: "5 km ritmado" });
    expect("resumo" in t).toBe(false);
    expect(t.passos[1]).toEqual({ tipo: "ativo", nome: "Ritmado", duracao: { distancia: 5000 }, nota: "PSE" });
    expect(ids(r.json as any)).toEqual(ids(antes));
    expect(antes.treinos[0].data).toBe("2026-12-03"); // o original não é alterado
    const b = ok(aplicarEdicao(antes, { id: "2026-12-04-bike-3x20", passos: [{ caminho: [0], vezes: 4 }, { caminho: [0, 0], tempo: 900 }] }));
    expect(treino(b, "2026-12-04-bike-3x20").passos[0]).toMatchObject({ vezes: 4, passos: [{ duracao: { tempo: 900 } }, { duracao: { tempo: 300 } }] });
    expect(r.plano.treinos).toHaveLength(5);
  });
  it("o tipo da duração não muda, e passo até o lap não se edita", () => {
    const e = (passos: Edicao["passos"]) => aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", passos });
    expect(e([{ caminho: [1], tempo: 600 }])).toMatchObject({ ok: false, erros: ["passo 2: não é um passo por tempo."] });
    expect(e([{ caminho: [2], distancia: 1000 }])).toMatchObject({ ok: false, erros: ["passo 3: não é um passo por distância."] });
    expect(e([{ caminho: [1], vezes: 3 }])).toMatchObject({ ok: false });
    expect(e([{ caminho: [9], distancia: 1000 }])).toMatchObject({ ok: false });
  });
  it("treino feito: data e passos travados, título e resumo liberados", () => {
    const ctx = { feito: (id: string) => id === "2026-12-03-corrida-4km" };
    expect(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", data: "2026-12-04" }, ctx)).toMatchObject({ ok: false });
    expect(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", passos: [{ caminho: [1], distancia: 5000 }] }, ctx)).toMatchObject({ ok: false });
    expect(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", atividade: "i123" }, ctx)).toMatchObject({ ok: false });
    expect(ok(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", titulo: "Novo", data: "2026-12-03" }, ctx)).json).toBeTruthy();
  });
  it("T2: mudar a data move o par junto; par já feito trava", () => {
    const r = ok(aplicarEdicao(json(), { id: "2026-12-05-corrida-t2", data: "2026-12-06" }));
    expect(treino(r, "2026-12-05-bike-t2").data).toBe("2026-12-06");
    expect(r.movidosJunto).toEqual(["2026-12-05-bike-t2"]);
    expect(ids(r.json as any)).toEqual(ids(json()));
    expect(aplicarEdicao(json(), { id: "2026-12-05-corrida-t2", data: "2026-12-06" }, { feito: (id) => id === "2026-12-05-bike-t2" })).toMatchObject({ ok: false });
  });
  it("natação fora da piscina e valores inválidos são recusados pelo esquema", () => {
    const r = aplicarEdicao(json(), { id: "2026-12-08-natacao", passos: [{ caminho: [0], distancia: 410 }] });
    expect(r).toMatchObject({ ok: false, erros: ["passo 1: 410 m não é múltiplo da piscina de 25 m"] });
    expect(aplicarEdicao(json(), { id: "2026-12-04-bike-3x20", passos: [{ caminho: [0], vezes: 1 }] })).toMatchObject({ ok: false });
    expect(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", data: "2026-02-30" })).toMatchObject({ ok: false });
    expect(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", titulo: "  " })).toMatchObject({ ok: false });
    expect(aplicarEdicao(json(), { id: "nao-existe", titulo: "x" })).toMatchObject({ ok: false });
  });
  it("liga uma atividade ao treino", () => {
    const r = ok(aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", atividade: "i216891402" }));
    expect(treino(r, "2026-12-03-corrida-4km").atividade).toBe("i216891402");
  });
});

function armazem(): Armazem { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; }

describe("edições pendentes", () => {
  const publicado = () => { const j = json(); const v = validarPlano(j); if (!v.ok) throw new Error(); return { j, plano: v.plano }; };
  it("ficam por cima do plano publicado e somem quando ele já contém a mudança", () => {
    const a = armazem();
    const e: Edicao = { id: "2026-12-03-corrida-4km", data: "2026-12-06", passos: [{ caminho: [1], distancia: 5000 }] };
    adicionarPendente(a, { edicao: e, criadaEm: "2026-12-02T10:00:00Z", commit: "abc" });
    const { j, plano } = publicado();
    const s1 = sobrepor(a, j, plano);
    expect(s1.pendentes).toHaveLength(1);
    expect(s1.plano.treinos[0].data).toBe("2026-12-06");
    expect(plano.treinos[0].data).toBe("2026-12-03");
    // site publicou a mudança
    const novo = ok(aplicarEdicao(j, e));
    expect(edicaoJaAplicada(novo.json, e)).toBe(true);
    const s2 = sobrepor(a, novo.json, novo.plano);
    expect(s2.pendentes).toEqual([]);
    expect(lerPendentes(a)).toEqual([]);
  });
  it("erro de deploy fica marcado e pode ser descartado; pendente órfã some", () => {
    const a = armazem();
    adicionarPendente(a, { edicao: { id: "2026-12-03-corrida-4km", titulo: "X" }, criadaEm: "", commit: "abc" });
    adicionarPendente(a, { edicao: { id: "saiu-do-plano", titulo: "Y" }, criadaEm: "", commit: "def" });
    marcarErro(a, "abc", "falhou");
    const { j, plano } = publicado();
    const s = sobrepor(a, j, plano);
    expect(s.pendentes.map((p) => [p.edicao.id, p.erro])).toEqual([["2026-12-03-corrida-4km", "falhou"]]);
    descartarPendentes(a, "2026-12-03-corrida-4km");
    expect(sobrepor(a, j, plano).plano.treinos[0].titulo).toBe("4 km ritmado");
  });
});

const resp = (status: number, corpo: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo }) as Response;

describe("gravação pela API do GitHub", () => {
  it("base64 com acentos, ida e volta", () => {
    const txt = serializarPlano(json());
    expect(txt).toContain("ção");
    expect(deBase64(paraBase64(txt))).toBe(txt);
    expect(paraBase64("ção")).toBe("w6fDo28=");
    expect(deBase64("w6fD\nbzM=".replace("bzM=", "o28="))).toBe("ção"); // o GitHub quebra o base64 em linhas
  });
  it("lê, aplica e grava; em conflito de sha lê de novo e tenta uma vez", async () => {
    const chamadas: string[] = [];
    let versao = 1, puts = 0;
    const buscar = (async (url: string, init?: RequestInit) => {
      const m = init?.method ?? "GET";
      chamadas.push(m);
      if (m === "GET") return resp(200, { content: paraBase64(serializarPlano(json())), sha: `sha${versao}` });
      const corpo = JSON.parse(String(init!.body));
      puts++;
      if (puts === 1) { versao = 2; return resp(409); }
      expect(corpo).toMatchObject({ sha: "sha2", branch: "main", message: "Editar treino x pelo app" });
      expect(deBase64(corpo.content)).toContain("5 km");
      expect(url).toContain("/contents/data/plano.json");
      return resp(200, { commit: { sha: "c0ffee" } });
    }) as unknown as typeof fetch;
    const commit = await editarPlano("tok", (t) => ({ texto: t.replace("4 km ritmado", "5 km ritmado"), mensagem: "Editar treino x pelo app" }), buscar);
    expect(commit).toBe("c0ffee");
    expect(chamadas).toEqual(["GET", "PUT", "GET", "PUT"]);
    const sempre = (async (_u: string, i?: RequestInit) => (i?.method === "PUT" ? resp(409) : resp(200, { content: paraBase64("{}"), sha: "s" }))) as unknown as typeof fetch;
    await expect(editarPlano("tok", (t) => ({ texto: t, mensagem: "m" }), sempre)).rejects.toThrow(/mudou no GitHub/);
  });
  it("mensagens para token vencido, sem permissão e sem rede", async () => {
    const com = (s: number) => (async () => resp(s)) as unknown as typeof fetch;
    await expect(lerPlano("t", com(401))).rejects.toThrow(/venceu/);
    await expect(lerPlano("t", com(403))).rejects.toThrow(/Contents: Read and write/);
    await expect(lerPlano("t", (async () => { throw new TypeError("rede"); }) as unknown as typeof fetch)).rejects.toThrow(/Sem conexão/);
    const put403 = (async (_u: string, i?: RequestInit) => (i?.method === "PUT" ? resp(403) : resp(200, { content: paraBase64("{}"), sha: "s" }))) as unknown as typeof fetch;
    await expect(editarPlano("t", (t) => ({ texto: t, mensagem: "m" }), put403)).rejects.toThrow(ErroSync);
  });
  it("acompanha a execução nascida do commit", async () => {
    let t = 0, n = 0;
    const relogio = { agora: () => t, esperar: async (ms: number) => { t += ms; } };
    const buscar = (async (url: string) => {
      expect(url).toContain("head_sha=c0ffee");
      n++;
      return resp(200, { workflow_runs: n < 2 ? [] : [{ path: ".github/workflows/deploy.yml", status: n < 3 ? "queued" : "completed", conclusion: n < 3 ? null : "success" }] });
    }) as unknown as typeof fetch;
    await aguardarCommit("tok", "c0ffee", { buscar, ...relogio });
    expect(n).toBe(3);
    const falha = (async () => resp(200, { workflow_runs: [{ path: ".github/workflows/deploy.yml", status: "completed", conclusion: "failure" }] })) as unknown as typeof fetch;
    await expect(aguardarCommit("tok", "x", { buscar: falha, ...relogio })).rejects.toThrow(/terminou com erro/);
  });
});

import { lerTempo, escreverTempo, lerDistancia, escreverDistancia, resumoDasMudancas, tituloPodeEstarVelho } from "../src/edicao/formulario";

describe("formulário de edição", () => {
  it("lê e escreve tempo e distância", () => {
    expect([lerTempo("20"), lerTempo("20:30"), lerTempo("1:30:00"), lerTempo("90:00"), lerTempo("0"), lerTempo("abc"), lerTempo("5:75")]).toEqual([1200, 1230, 5400, 5400, null, null, null]);
    expect([escreverTempo(1200), escreverTempo(5400), escreverTempo(95)]).toEqual(["20:00", "90:00", "1:35"]);
    expect([lerDistancia("5,5", "corrida"), lerDistancia("40", "bike"), lerDistancia("400", "natacao"), lerDistancia("", "corrida"), lerDistancia("0", "corrida")]).toEqual([5500, 40000, 400, null, null]);
    expect([escreverDistancia(5500, "corrida"), escreverDistancia(6000, "corrida"), escreverDistancia(400, "natacao")]).toEqual(["5,5", "6", "400"]);
  });
  it("resume o que muda e avisa do título", () => {
    const antes = validarPlano(json());
    const r = aplicarEdicao(json(), { id: "2026-12-03-corrida-4km", data: "2026-12-04", passos: [{ caminho: [1], distancia: 5000 }] });
    const b = aplicarEdicao(json(), { id: "2026-12-04-bike-3x20", titulo: "4 x 15", passos: [{ caminho: [0], vezes: 4 }, { caminho: [0, 0], tempo: 900 }] });
    if (!antes.ok || !r.ok || !b.ok) throw new Error();
    expect(resumoDasMudancas(antes.plano.treinos[0], r.plano.treinos[0])).toEqual(["data: qui 3 dez → sex 4 dez", "passo 2 (Ritmado): 4 km → 5 km"]);
    expect(tituloPodeEstarVelho(antes.plano.treinos[0], r.plano.treinos[0])).toBe(true);
    expect(resumoDasMudancas(antes.plano.treinos[1], b.plano.treinos[1])).toEqual(["título: 3 x 20 → 4 x 15", "passo 1: 3× → 4×", "passo 1.1 (Principal): 20 min → 15 min"]);
    expect(tituloPodeEstarVelho(antes.plano.treinos[1], b.plano.treinos[1])).toBe(false);
  });
});
