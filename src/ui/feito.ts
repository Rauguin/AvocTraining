/** Pedaços de interface do "feito": selo de %, linha de atividade extra, texto do resumo executado. */
import type { Atividade } from "../feito/esquema";
import type { Situacao } from "../feito/situacao";
import { formatarDistancia, formatarTempo, formatarVelocidade } from "../semana/resumo";
import { h } from "./dom";

const NOME: Record<Atividade["esporte"], string> = { corrida: "corrida", natacao: "natação", bike: "bike", outro: "outra atividade" };
const TEXTO_FAIXA = { verde: "dentro do planejado", amarelo: "fora do planejado", laranja: "bem fora do planejado", vermelho: "não feito" } as const;

/** Selo ao lado do título: número sempre junto da cor. */
export function seloSituacao(s: Situacao): HTMLElement | null {
  if (s.faixa === "vermelho") return h("span", { class: "pct pct-vermelho" }, "não feito");
  if (!s.feito) return null;
  if (s.pct !== undefined) {
    return h("span", { class: `pct pct-${s.faixa}`, title: TEXTO_FAIXA[s.faixa!] }, `${s.pct}%`, h("span", { class: "sr" }, ` do planejado, ${TEXTO_FAIXA[s.faixa!]}`));
  }
  return s.origem === "garmin" ? h("span", { class: "pct pct-verde" }, "garmin") : null;
}

export function resumoAtividade(a: Atividade): string {
  const esp = a.esporte === "outro" ? "bike" : a.esporte;
  return [
    a.distancia ? formatarDistancia(a.distancia, esp) : "",
    a.duracao ? formatarTempo(a.duracao) : "",
    a.carga !== undefined ? `carga ${a.carga}` : "",
  ].filter(Boolean).join(" · ");
}

export function linhaExtra(a: Atividade): HTMLElement {
  return h("li", { class: `extra esporte-${a.esporte}` },
    h("span", { class: "extra-rotulo" }, "+ extra"),
    h("span", { class: "extra-texto" }, `${NOME[a.esporte]} · ${resumoAtividade(a) || "sem dados"}`));
}

export { formatarVelocidade, NOME as NOME_ESPORTE_FEITO };
