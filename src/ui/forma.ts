/** Aba "forma": mostradores de condição, fadiga, forma, carga e VO2max, e o gráfico dos últimos 90 dias. */
import { diasDaSemana, inicioDaSemana, dataCurta, somarDias } from "../semana/datas";
import { lerVo2, type RegistroVo2 } from "../estado/vo2";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";

const fmt = (v: number, casas = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Arco em blocos: `aceso` de `total` segmentos, de 180° a 0°. Decorativo; o valor vai em texto. */
function arco(fracao: number, total = 14): Element {
  const aceso = Math.round(Math.max(0, Math.min(1, fracao)) * total);
  const R = 46, r = 34, cx = 50, cy = 50, vao = 0.035;
  let blocos = "";
  for (let i = 0; i < total; i++) {
    const a0 = Math.PI - (i / total) * Math.PI - vao, a1 = Math.PI - ((i + 1) / total) * Math.PI + vao;
    const p = (raio: number, a: number) => `${(cx + raio * Math.cos(a)).toFixed(2)} ${(cy - raio * Math.sin(a)).toFixed(2)}`;
    blocos += `<path class="${i < aceso ? "arco-on" : "arco-off"}" d="M${p(R, a0)} A${R} ${R} 0 0 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 0 0 ${p(r, a0)}Z"/>`;
  }
  return svg(`<svg class="arco" viewBox="0 0 100 54" aria-hidden="true">${blocos}</svg>`);
}

function mostrador(rotulo: string, valor: string, legenda: string, fracao: number | null, unidade = ""): HTMLElement {
  return h("li", { class: "mostrador" },
    fracao === null ? null : arco(fracao),
    h("span", { class: "mostrador-valor" + (fracao === null ? " sem-arco" : "") }, valor, unidade ? h("span", { class: "mostrador-un" }, unidade) : null),
    h("span", { class: "mostrador-rotulo" }, rotulo),
    h("span", { class: "mostrador-legenda" }, legenda),
  );
}

/** Faixas clássicas do saldo de forma (condição − fadiga). */
export function textoForma(tsb: number): string {
  if (tsb > 5) return "descansado";
  if (tsb >= -10) return "neutro";
  if (tsb >= -30) return "carga produtiva";
  return "fadiga alta";
}

interface Ponto { data: string; ctl: number; atl: number }

/** Gráfico de linhas com eixo único (condição e fadiga) e o saldo de forma num painel próprio. */
function grafico(pontos: Ponto[]): HTMLElement {
  const W = 340, H1 = 150, H2 = 80, ME = 30, MD = 62, MT = 8, MB = 18;
  const n = pontos.length;
  const x = (i: number) => ME + (n === 1 ? 0 : (i / (n - 1)) * (W - ME - MD));
  const teto = (v: number) => { const p = v <= 10 ? 5 : v <= 40 ? 10 : v <= 100 ? 20 : 50; return Math.max(p, Math.ceil(v / p) * p); };
  const max1 = teto(Math.max(...pontos.flatMap((p) => [p.ctl, p.atl]), 1));
  const y1 = (v: number) => MT + (1 - v / max1) * (H1 - MT - MB);
  const forma = pontos.map((p) => p.ctl - p.atl);
  const lim = teto(Math.max(...forma.map(Math.abs), 1));
  const y2 = (v: number) => MT + (1 - (v + lim) / (2 * lim)) * (H2 - MT - MB);
  const linha = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y.toFixed(1)}`).join("");
  const ult = pontos[n - 1];
  // rótulos diretos no fim das linhas; se colarem, afasta
  let yc = y1(ult.ctl), ya = y1(ult.atl);
  if (Math.abs(yc - ya) < 12) { const m = (yc + ya) / 2; if (yc <= ya) { yc = m - 6; ya = m + 6; } else { yc = m + 6; ya = m - 6; } }
  const grade1 = [0, max1 / 2, max1].map((v) => `<line class="g-grade" x1="${ME}" x2="${W - MD}" y1="${y1(v)}" y2="${y1(v)}"/><text class="g-eixo" x="${ME - 5}" y="${y1(v) + 3}" text-anchor="end">${fmt(v)}</text>`).join("");
  const grade2 = [-lim, 0, lim].map((v) => `<line class="${v === 0 ? "g-zero" : "g-grade"}" x1="${ME}" x2="${W - MD}" y1="${y2(v)}" y2="${y2(v)}"/><text class="g-eixo" x="${ME - 5}" y="${y2(v) + 3}" text-anchor="end">${v > 0 ? "+" : ""}${fmt(v)}</text>`).join("");
  const datas = `<text class="g-eixo" x="${ME}" y="${H1 - 4}">${dataCurta(pontos[0].data)}</text><text class="g-eixo" x="${W - MD}" y="${H1 - 4}" text-anchor="end">${dataCurta(ult.data)}</text>`;

  const g1 = svg(`<svg class="grafico" viewBox="0 0 ${W} ${H1}" role="img" aria-label="Condição e fadiga por dia. Último dia: condição ${fmt(ult.ctl, 1)}, fadiga ${fmt(ult.atl, 1)}.">
    ${grade1}${datas}
    <path class="g-fadiga" d="${linha(pontos.map((p) => y1(p.atl)))}"/>
    <path class="g-condicao" d="${linha(pontos.map((p) => y1(p.ctl)))}"/>
    <text class="g-rotulo" x="${W - MD + 6}" y="${yc + 4}">condição</text>
    <text class="g-rotulo" x="${W - MD + 6}" y="${ya + 4}">fadiga</text>
    <line class="g-mira" x1="0" x2="0" y1="${MT}" y2="${H1 - MB}" visibility="hidden"/>
    <circle class="g-ponto g-ponto-condicao" r="4" visibility="hidden"/><circle class="g-ponto g-ponto-fadiga" r="4" visibility="hidden"/>
  </svg>`);
  const g2 = svg(`<svg class="grafico" viewBox="0 0 ${W} ${H2}" role="img" aria-label="Forma (condição menos fadiga) por dia. Último dia: ${fmt(ult.ctl - ult.atl, 1)}.">
    ${grade2}
    <path class="g-forma" d="${linha(forma.map(y2))}"/>
    <text class="g-rotulo" x="${W - MD + 6}" y="${y2(forma[n - 1]) + 4}">forma</text>
    <line class="g-mira" x1="0" x2="0" y1="${MT}" y2="${H2 - MB}" visibility="hidden"/>
    <circle class="g-ponto g-ponto-forma" r="4" visibility="hidden"/>
  </svg>`);

  const leitura = h("p", { class: "grafico-leitura", "aria-live": "off" });
  const mostrar = (i: number | null) => {
    const vis = i === null ? "hidden" : "visible";
    for (const el of [...g1.querySelectorAll(".g-mira, .g-ponto"), ...g2.querySelectorAll(".g-mira, .g-ponto")]) el.setAttribute("visibility", vis);
    const p = pontos[i ?? n - 1], f = p.ctl - p.atl;
    leitura.replaceChildren(
      h("span", { class: "leitura-data" }, dataCurta(p.data)),
      h("span", { class: "leitura-item" }, h("span", { class: "chave chave-condicao", "aria-hidden": "true" }), `condição ${fmt(p.ctl, 1)}`),
      h("span", { class: "leitura-item" }, h("span", { class: "chave chave-fadiga", "aria-hidden": "true" }), `fadiga ${fmt(p.atl, 1)}`),
      h("span", { class: "leitura-item" }, h("span", { class: "chave chave-forma", "aria-hidden": "true" }), `forma ${f > 0 ? "+" : ""}${fmt(f, 1)}`),
    );
    if (i === null) return;
    const px = String(x(i));
    for (const m of [g1.querySelector(".g-mira")!, g2.querySelector(".g-mira")!]) { m.setAttribute("x1", px); m.setAttribute("x2", px); }
    const por = (sel: string, raiz: Element, y: number) => { const c = raiz.querySelector(sel)!; c.setAttribute("cx", px); c.setAttribute("cy", String(y)); };
    por(".g-ponto-condicao", g1, y1(p.ctl)); por(".g-ponto-fadiga", g1, y1(p.atl)); por(".g-ponto-forma", g2, y2(f));
  };
  mostrar(null);
  const caixa = h("div", { class: "grafico-caixa" });
  caixa.append(g1, g2);
  const apontar = (e: PointerEvent) => {
    const r = caixa.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((vx - ME) / (W - ME - MD)) * (n - 1))));
    mostrar(i);
  };
  caixa.addEventListener("pointermove", apontar);
  caixa.addEventListener("pointerdown", apontar);
  // com o dedo, a leitura fica no ponto tocado; com o mouse, volta ao último dia ao sair
  caixa.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") mostrar(null); });

  const tabela = h("details", { class: "importar tabela-forma" },
    h("summary", {}, "Ver em tabela"),
    h("table", { class: "feito-tabela" },
      h("thead", {}, h("tr", {}, ["dia", "condição", "fadiga", "forma"].map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, [...pontos].reverse().map((p) => h("tr", {},
        h("th", { scope: "row" }, dataCurta(p.data)), h("td", {}, fmt(p.ctl, 1)), h("td", {}, fmt(p.atl, 1)), h("td", {}, fmt(p.ctl - p.atl, 1)))))));
  return h("div", {}, leitura, caixa, tabela);
}

function blocoVo2(rotulo: string, hist: RegistroVo2[]): HTMLElement {
  const ult = hist.at(-1), ant = hist.at(-2);
  const dif = ult && ant ? ult.valor - ant.valor : null;
  return mostrador(rotulo,
    ult ? fmt(ult.valor, Number.isInteger(ult.valor) ? 0 : 1) : "—",
    ult ? `${dataCurta(ult.data)}${dif !== null ? ` · ${dif > 0 ? "+" : ""}${fmt(dif, 1)} desde ${dataCurta(ant!.data)}` : ""}` : "digite em ajustes",
    ult ? (ult.valor - 20) / 50 : 0);
}

export function telaForma(ctx: Contexto): HTMLElement {
  const f = ctx.feito;
  const hoje = ctx.hoje();
  const ult = f.forma.at(-1);
  const pico = Math.max(60, ...f.forma.flatMap((p) => [p.ctl, p.atl])) * 1.1;

  const semana = diasDaSemana(inicioDaSemana(hoje, ctx.inicio()));
  const cargaFeita = semana.flatMap((d) => ctx.atividadesDoDia(d)).reduce((s, a) => s + (a.carga ?? 0), 0);
  const cargaPlan = semana.flatMap((d) => ctx.doDia(d)).reduce((s, t) => s + (f.cargaPlanejada[t.id] ?? 0), 0);
  const ultimo = [...f.atividades].reverse().find((a) => a.carga !== undefined);
  const vo2 = lerVo2(ctx.armazem);

  const semDados = !f.geradoEm;
  const pontos = f.forma.filter((p) => p.data >= somarDias(hoje, -90));

  return h("main", { class: "tela" },
    h("header", { class: "cab-simples" }, h("h1", {}, "Forma")),
    semDados ? h("p", { class: "nota" }, "Ainda sem dados do Garmin. Eles chegam sozinhos pelo intervals.icu, a cada 30 minutos, depois da primeira atividade.") : null,
    h("h2", {}, "Hoje"),
    h("ul", { class: "mostradores" },
      mostrador("condição", ult ? fmt(ult.ctl, 1) : "—", "carga média de 6 semanas (CTL)", ult ? ult.ctl / pico : 0),
      mostrador("fadiga", ult ? fmt(ult.atl, 1) : "—", "carga média de 7 dias (ATL)", ult ? ult.atl / pico : 0),
      mostrador("forma", ult ? `${ult.ctl - ult.atl > 0 ? "+" : ""}${fmt(ult.ctl - ult.atl, 1)}` : "—", ult ? textoForma(ult.ctl - ult.atl) : "condição − fadiga", ult ? (ult.ctl - ult.atl + 40) / 65 : 0),
    ),
    h("h2", {}, "Carga"),
    h("ul", { class: "mostradores" },
      mostrador("carga da semana", fmt(cargaFeita), cargaPlan ? `de ${fmt(cargaPlan)} planejada` : "sem carga planejada (treinos livres)", cargaPlan ? cargaFeita / cargaPlan : cargaFeita / 300),
      mostrador("último treino", ultimo ? fmt(ultimo.carga!) : "—", ultimo ? `stress score · ${dataCurta(ultimo.data)}` : "stress score", ultimo ? ultimo.carga! / 150 : 0),
      mostrador("eFTP bike", f.eftpBike ? fmt(f.eftpBike) : "—", f.eftpBike ? "estimado pelo intervals.icu" : "aparece depois de pedalar com potência", null, f.eftpBike ? "W" : ""),
    ),
    h("h2", {}, "VO2max"),
    h("ul", { class: "mostradores" }, blocoVo2("corrida", vo2.corrida), blocoVo2("bike", vo2.bike)),
    h("p", { class: "nota" }, "Digitado à mão, do relógio: ", h("a", { href: "#/ajustes" }, "ajustes › VO2max"), "."),
    h("h2", {}, "Últimos 90 dias"),
    pontos.length >= 2 ? grafico(pontos) : h("p", { class: "nota" }, "O gráfico aparece com pelo menos dois dias de dados."),
  );
}
