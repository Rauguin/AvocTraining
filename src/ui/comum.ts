import type { Treino } from "../dados/esquema";
import { totaisDoTreino, textoTotais } from "../semana/resumo";
import { situacaoDaSemana, inicioDaSemana } from "../semana/datas";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";
import { ICONE, ICONE_ESPORTE, NOME_ESPORTE } from "./icones";

export function podeMarcar(ctx: Contexto, t: Treino): boolean {
  return situacaoDaSemana(inicioDaSemana(t.data, ctx.inicio()), ctx.hoje(), ctx.inicio()) !== "futura";
}

export function caixaFeito(ctx: Contexto, t: Treino): HTMLButtonElement {
  const feito = ctx.marcacoes.feito(t.id);
  const pode = podeMarcar(ctx, t);
  const b = h("button", {
    class: "check" + (feito ? " feito" : ""),
    type: "button",
    role: "checkbox",
    "aria-checked": feito ? "true" : "false",
    "aria-label": `${feito ? "Desmarcar" : "Marcar"} ${t.titulo} como feito`,
    disabled: !pode,
    "data-treino": t.id,
    title: pode ? undefined : "Semana futura: só leitura",
    onclick: (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
      ctx.marcacoes.alternar(t.id);
      if ("vibrate" in navigator) try { navigator.vibrate(10); } catch { /* ignora */ }
      ctx.redesenhar();
      // o redesenho troca o DOM: o piscar vai na caixa nova deste treino
      for (const el of document.querySelectorAll(".check")) {
        if (el.getAttribute("data-treino") === t.id) el.classList.add("pulso");
      }
    },
  });
  b.append(svg(ICONE.check));
  return b;
}

export function seloEsporte(t: Treino): HTMLElement {
  const s = h("span", { class: `esporte esporte-${t.esporte}`, title: NOME_ESPORTE[t.esporte] });
  s.append(svg(ICONE_ESPORTE[t.esporte]));
  return s;
}

export function etiquetas(t: Treino): HTMLElement[] {
  const r: HTMLElement[] = [];
  if (t.esporte === "bike") r.push(h("span", { class: "tag" }, t.ambiente === "rua" ? "Rua" : "Rolo"));
  if (t.esporte === "natacao" && t.piscina && t.piscina !== 25) r.push(h("span", { class: "tag" }, `Piscina ${t.piscina} m`));
  if (t.exemplo) r.push(h("span", { class: "tag tag-exemplo" }, "exemplo"));
  return r;
}

export function linhaTreino(ctx: Contexto, t: Treino): HTMLElement {
  const total = textoTotais(totaisDoTreino(t), t.esporte);
  const feito = ctx.marcacoes.feito(t.id);
  return h("li", { class: "treino" + (feito ? " treino-feito" : "") },
    caixaFeito(ctx, t),
    h("a", { class: "treino-link", href: `#/treino/${encodeURIComponent(t.id)}` },
      seloEsporte(t),
      h("span", { class: "treino-texto" },
        h("span", { class: "treino-titulo" }, t.titulo),
        h("span", { class: "treino-sub" },
          [t.resumo, total].filter(Boolean).join(" · "),
        ),
        etiquetas(t).length ? h("span", { class: "tags" }, etiquetas(t)) : null,
      ),
      h("span", { class: "seta" }, svg(ICONE.direita)),
    ),
  );
}

export function barra(pct: number): HTMLElement {
  const b = h("div", { class: "barra", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(pct) });
  const p = h("div", { class: "barra-cheia" });
  p.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  b.append(p);
  return b;
}

/** Um bloco por treino da semana, aceso quando feito. */
export function segmentos(feitos: boolean[]): HTMLElement {
  const n = feitos.filter(Boolean).length;
  let aceso = 0;
  return h("div", { class: "segmentos", role: "img", "aria-label": `${n} de ${feitos.length} treinos feitos` },
    feitos.map((f) => {
      const s = h("span", { class: "seg" + (f ? " seg-feito" : "") });
      if (f) s.style.setProperty("--s", String(aceso++));
      return s;
    }));
}

/** Agrupa a lista do dia: treino solto ou bloco combinado (T2). */
export function blocosDoDia(treinos: Treino[]): (Treino | Treino[])[] {
  const r: (Treino | Treino[])[] = [];
  const vistos = new Set<string>();
  for (const t of treinos) {
    if (!t.combinado) { r.push(t); continue; }
    if (vistos.has(t.combinado.grupo)) continue;
    vistos.add(t.combinado.grupo);
    r.push(treinos.filter((x) => x.combinado?.grupo === t.combinado!.grupo));
  }
  return r;
}

export function nomeCombinado(partes: Treino[]): string {
  const nomes = partes.map((p) => NOME_ESPORTE[p.esporte].toLowerCase());
  const t2 = partes.length === 2 && partes[0].esporte === "bike" && partes[1].esporte === "corrida";
  return (t2 ? "T2 · " : "Combinado · ") + nomes.join(" + ");
}
