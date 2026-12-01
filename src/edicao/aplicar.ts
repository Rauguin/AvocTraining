/**
 * Edição de um treino pelo app. Lógica pura: recebe o plano (o JSON como está no arquivo),
 * aplica a edição numa cópia e valida com o mesmo esquema do `npm run validar`.
 * Trabalha sobre o JSON bruto, e não sobre o plano já lido pelo Zod, para gravar de volta
 * só o que mudou, sem preencher campos padrão nem trocar a ordem das chaves.
 */
import { validarPlano, type Plano } from "../dados/esquema";

/** Posição de um passo: [i] na lista do treino, ou [i, j] dentro de uma repetição. */
export type Caminho = [number] | [number, number];
export interface EdicaoPasso { caminho: Caminho; tempo?: number; distancia?: number; vezes?: number }
export interface Edicao {
  id: string;
  data?: string;
  titulo?: string;
  resumo?: string;
  passos?: EdicaoPasso[];
  /** liga uma atividade executada (id do intervals.icu) a este treino */
  atividade?: string;
}

export interface ContextoEdicao {
  /** treino já feito (atividade pareada ou marcação manual): data e passos ficam travados */
  feito: (id: string) => boolean;
}

type Json = Record<string, unknown>;
export type ResultadoEdicao =
  | { ok: true; json: Json; plano: Plano; /** ids dos treinos cuja data mudou junto (T2) */ movidosJunto: string[] }
  | { ok: false; erros: string[] };

const SEM_TRAVAS: ContextoEdicao = { feito: () => false };

export function aplicarEdicao(planoJson: unknown, e: Edicao, ctx: ContextoEdicao = SEM_TRAVAS): ResultadoEdicao {
  const json = structuredClone(planoJson) as Json;
  const treinos = Array.isArray(json?.treinos) ? (json.treinos as Json[]) : null;
  if (!treinos) return { ok: false, erros: ["O plano não tem a lista de treinos."] };
  const t = treinos.find((x) => x.id === e.id);
  if (!t) return { ok: false, erros: [`O treino "${e.id}" não está mais no plano.`] };

  const erros: string[] = [];
  const movidosJunto: string[] = [];
  const mudaData = e.data !== undefined && e.data !== t.data;
  const mudaPassos = !!e.passos?.length;

  if (ctx.feito(e.id) && (mudaData || mudaPassos)) {
    erros.push("Treino já feito é histórico: a data e os passos ficam travados. Só o título e o resumo podem mudar.");
  }
  if (e.atividade !== undefined && ctx.feito(e.id)) erros.push("Este treino já está feito; não dá para ligar outra atividade a ele.");
  if (erros.length) return { ok: false, erros };

  if (mudaData) {
    const grupo = (t.combinado as { grupo?: string } | undefined)?.grupo;
    const parceiros = grupo ? treinos.filter((x) => x !== t && (x.combinado as { grupo?: string } | undefined)?.grupo === grupo) : [];
    const travado = parceiros.find((p) => ctx.feito(p.id as string));
    if (travado) return { ok: false, erros: [`Este treino é parte de um combinado e "${travado.titulo}" já foi feito: a data não pode mudar.`] };
    t.data = e.data;
    for (const p of parceiros) { p.data = e.data; movidosJunto.push(p.id as string); }
  }
  if (e.titulo !== undefined) t.titulo = e.titulo.trim();
  if (e.resumo !== undefined) {
    if (e.resumo.trim()) t.resumo = e.resumo.trim();
    else delete t.resumo;
  }
  if (e.atividade !== undefined) t.atividade = e.atividade;

  for (const ep of e.passos ?? []) {
    const nome = `passo ${ep.caminho.map((i) => i + 1).join(".")}`;
    const lista = t.passos as Json[];
    let p: Json | undefined = lista?.[ep.caminho[0]];
    if (p && ep.caminho.length === 2) p = p.tipo === "repeticao" ? (p.passos as Json[])?.[ep.caminho[1]] : undefined;
    if (!p) { erros.push(`${nome}: não existe mais neste treino.`); continue; }
    if (ep.vezes !== undefined) {
      if (p.tipo !== "repeticao") erros.push(`${nome}: não é um bloco de repetições.`);
      else p.vezes = ep.vezes;
      continue;
    }
    const d = p.duracao as Json | undefined;
    // o tipo da duração não muda: tempo continua tempo, distância continua distância
    if (ep.tempo !== undefined) {
      if (!d || !("tempo" in d)) erros.push(`${nome}: não é um passo por tempo.`);
      else d.tempo = ep.tempo;
    } else if (ep.distancia !== undefined) {
      if (!d || !("distancia" in d)) erros.push(`${nome}: não é um passo por distância.`);
      else d.distancia = ep.distancia;
    }
  }
  if (erros.length) return { ok: false, erros };
  if (t.id !== e.id) return { ok: false, erros: ["O id do treino não pode mudar."] };

  const v = validarPlano(json);
  if (!v.ok) return { ok: false, erros: v.erros.map(traduzirErro) };
  return { ok: true, json, plano: v.plano, movidosJunto };
}

/** Tira o caminho técnico ("treinos.2.passos.1.duracao: ...") e deixa a mensagem legível. */
function traduzirErro(e: string): string {
  const m = e.match(/^treinos\.\d+\.passos\.(\d+)(?:\.passos\.(\d+))?[^:]*: (.*)$/);
  if (m) return `passo ${Number(m[1]) + 1}${m[2] !== undefined ? "." + (Number(m[2]) + 1) : ""}: ${m[3]}`;
  return e.replace(/^treinos\.\d+\.(\w+)[^:]*: /, "$1: ");
}

/** A edição já está contida neste plano? (aplicar não muda nada) */
export function edicaoJaAplicada(planoJson: unknown, e: Edicao): boolean {
  const r = aplicarEdicao(planoJson, e);
  return r.ok && JSON.stringify(r.json) === JSON.stringify(planoJson);
}

/** Texto curto do que a edição muda, para a mensagem do commit. */
export function mensagemDoCommit(e: Edicao): string {
  return e.atividade !== undefined && !e.data && !e.passos?.length && e.titulo === undefined
    ? `Ligar atividade ${e.atividade} ao treino ${e.id} pelo app`
    : `Editar treino ${e.id} pelo app`;
}
