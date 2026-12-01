/** Pedaços de interface do "feito": selo de %, linha de atividade extra, texto do resumo executado. */
import type { Atividade } from "../feito/esquema";
import type { Situacao } from "../feito/situacao";
import { formatarDistancia, formatarTempo, formatarVelocidade } from "../semana/resumo";
import { h, svg } from "./dom";
import { ICONE, ICONE_ESPORTE } from "./icones";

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

/** Título gerado pelo esporte: o nome que o Garmin dá à atividade nunca é publicado. */
export const TITULO_EXTRA: Record<Atividade["esporte"], string> = {
  corrida: "Corrida extra", natacao: "Natação extra", bike: "Bike extra", outro: "Outra atividade",
};

const ICONE_OUTRO = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>`;

export function seloEsporteFeito(esporte: Atividade["esporte"]): HTMLElement {
  const s = h("span", { class: `esporte esporte-${esporte}`, title: NOME[esporte] });
  s.append(svg(esporte === "outro" ? ICONE_OUTRO : ICONE_ESPORTE[esporte]));
  return s;
}

/** Atividade fora do plano, como linha de treino completa: [+] sempre feito, com tela própria. */
export function linhaExtra(a: Atividade): HTMLElement {
  return h("li", { class: "treino treino-extra" },
    h("span", { class: "check-extra", role: "img", "aria-label": "Feito, fora do plano" }, "[+]"),
    h("a", { class: "treino-link", href: `#/extra/${encodeURIComponent(a.id)}` },
      seloEsporteFeito(a.esporte),
      h("span", { class: "treino-texto" },
        h("span", { class: "treino-topo" }, h("span", { class: "treino-titulo" }, TITULO_EXTRA[a.esporte])),
        h("span", { class: "treino-sub" }, resumoAtividade(a) || "sem dados"),
        h("span", { class: "tags" }, h("span", { class: "tag" }, "extra")),
      ),
      h("span", { class: "seta" }, svg(ICONE.direita)),
    ),
  );
}

/** Tabela do executado; com `planejado`, mostra as duas colunas lado a lado. */
export function tabelaFeito(a: Atividade, planejado?: { duracao?: string; distancia?: string; carga?: string }): HTMLElement {
  const esp = a.esporte === "outro" ? "bike" : a.esporte;
  const linhas: [string, string, string][] = [];
  const linha = (rotulo: string, plan: string | undefined, feito: string) => { if (feito) linhas.push([rotulo, plan || "—", feito]); };
  linha("Duração", planejado?.duracao, a.duracao ? formatarTempo(a.duracao) : "");
  linha("Distância", planejado?.distancia, a.distancia ? formatarDistancia(a.distancia, esp) : "");
  if (a.potencia) linha("Potência média", "", `${a.potencia} W`);
  linha(a.esporte === "corrida" || a.esporte === "natacao" ? "Ritmo médio" : "Velocidade média", "", a.velocidade ? formatarVelocidade(a.velocidade, a.esporte) : "");
  linha("FC média", "", a.fc ? `${a.fc} bpm` : "");
  linha("Carga", planejado?.carga, a.carga !== undefined ? String(a.carga) : "");
  const duas = !!planejado;
  return h("table", { class: "feito-tabela" },
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, h("span", { class: "sr" }, "Medida")), duas ? h("th", { scope: "col" }, "planejado") : null, h("th", { scope: "col" }, "feito"))),
    h("tbody", {}, linhas.map(([r, p, f]) => h("tr", {}, h("th", { scope: "row" }, r), duas ? h("td", { class: "feito-plan" }, p) : null, h("td", { class: "feito-real" }, f)))),
  );
}

export { formatarVelocidade, NOME as NOME_ESPORTE_FEITO };
