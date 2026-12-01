/**
 * Edições já gravadas no repositório e ainda não publicadas no site (o deploy leva 1 a 2 minutos).
 * O app mostra o plano publicado com as pendentes por cima; quando o plano publicado já contém
 * a mudança, a pendente some sozinha.
 */
import type { Armazem } from "./marcacoes";
import { aplicarEdicao, edicaoJaAplicada, type Edicao } from "../edicao/aplicar";
import { validarPlano, type Plano } from "../dados/esquema";

const CHAVE = "treinos:pendentes:v1";

export interface Pendente {
  edicao: Edicao;
  criadaEm: string;
  /** commit que levou a edição ao repositório */
  commit?: string;
  /** o deploy falhou: a mudança está no repositório, mas não foi publicada */
  erro?: string;
}

export function lerPendentes(a: Armazem): Pendente[] {
  try {
    const l = JSON.parse(a.getItem(CHAVE) ?? "[]");
    return Array.isArray(l) ? l.filter((p) => p && typeof p.edicao?.id === "string") : [];
  } catch { return []; }
}
function gravar(a: Armazem, l: Pendente[]) {
  try { a.setItem(CHAVE, JSON.stringify(l)); } catch { /* ignora */ }
}
export function adicionarPendente(a: Armazem, p: Pendente) { gravar(a, [...lerPendentes(a), p]); }
export function marcarErro(a: Armazem, commit: string, erro: string) {
  gravar(a, lerPendentes(a).map((p) => (p.commit === commit ? { ...p, erro } : p)));
}
export function descartarPendentes(a: Armazem, treinoId: string) {
  gravar(a, lerPendentes(a).filter((p) => p.edicao.id !== treinoId));
}

/**
 * Tira as pendentes que o plano publicado já contém e aplica as restantes por cima dele.
 * Pendente que não se aplica mais (treino saiu do plano, por exemplo) também é descartada.
 */
export function sobrepor(a: Armazem, publicadoJson: unknown, publicado: Plano): { plano: Plano; pendentes: Pendente[] } {
  const restantes: Pendente[] = [];
  let json = publicadoJson, plano = publicado;
  for (const p of lerPendentes(a)) {
    if (edicaoJaAplicada(json, p.edicao)) continue;
    const r = aplicarEdicao(json, p.edicao);
    if (!r.ok) continue;
    restantes.push(p);
    json = r.json;
    plano = r.plano;
  }
  gravar(a, restantes);
  return { plano: restantes.length ? (validarPlano(json) as { ok: true; plano: Plano }).plano : plano, pendentes: restantes };
}
