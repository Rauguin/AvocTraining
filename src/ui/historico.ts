import { diasDaSemana, inicioDaSemana, intervaloSemana, somarDias } from "../semana/datas";
import type { Contexto } from "./contexto";
import { h } from "./dom";
import { barra } from "./comum";
import { treinosDaSemana } from "./semana";

function linhaSemana(ctx: Contexto, inicio: string, futura: boolean): HTMLElement {
  const ts = treinosDaSemana(ctx, inicio);
  const sits = ts.map((t) => ctx.situacao(t));
  const feitos = sits.filter((s) => s.feito).length;
  const pct = ts.length ? (feitos / ts.length) * 100 : 0;
  const extras = diasDaSemana(inicio).reduce((n, d) => n + ctx.extrasDoDia(d).length, 0);
  const mais = extras ? ` + ${extras} extra${extras > 1 ? "s" : ""}` : "";
  const comPct = sits.filter((s) => s.pct !== undefined);
  const media = comPct.length ? Math.round(comPct.reduce((a, s) => a + s.pct!, 0) / comPct.length) : null;
  return h("li", {},
    h("a", { class: "semana-linha", href: `#/semana/${inicio}` },
      h("span", { class: "semana-linha-topo" },
        h("span", { class: "semana-linha-data" }, intervaloSemana(inicio)),
        h("span", { class: "semana-linha-num" },
          !ts.length ? (extras ? `${extras} extra${extras > 1 ? "s" : ""}` : "sem treinos") : futura ? `${ts.length} treino${ts.length > 1 ? "s" : ""}` : `${feitos}/${ts.length} · ${Math.round(pct)}%${mais}`),
      ),
      !futura && ts.length ? barra(pct) : null,
      !futura && ts.length > feitos ? h("span", { class: "semana-linha-pend" }, `Pendente: ${ts.filter((_, i) => !sits[i].feito).map((t) => t.titulo).join(", ")}`) : null,
      !futura && media !== null ? h("span", { class: "semana-linha-pend" }, `Aderência média: ${media}% do planejado`) : null,
    ),
  );
}

export function telaHistorico(ctx: Contexto): HTMLElement {
  const hoje = ctx.hoje();
  const atual = inicioDaSemana(hoje, ctx.inicio());
  const semanas = [...new Set([
    ...ctx.plano.treinos.map((t) => inicioDaSemana(t.data, ctx.inicio())),
    ...ctx.todosExtras().map((a) => inicioDaSemana(a.data, ctx.inicio())),
  ])].sort();
  const passadas: string[] = [];
  const futuras = semanas.filter((s) => s > atual);
  if (semanas.length && semanas[0] < atual) {
    // todas as semanas desde a primeira do plano, inclusive as vazias
    for (let s = somarDias(atual, -7); s >= semanas[0]; s = somarDias(s, -7)) passadas.push(s);
  }
  const tsPassados = passadas.flatMap((s) => treinosDaSemana(ctx, s));
  const feitosPassados = tsPassados.filter((t) => ctx.situacao(t).feito).length;

  return h("main", { class: "tela" },
    h("header", { class: "cab-simples" }, h("h1", {}, "Histórico e previsão")),
    h("section", {},
      h("h2", {}, "Esta semana"),
      h("ul", { class: "semanas" }, linhaSemana(ctx, atual, false)),
    ),
    futuras.length ? h("section", {},
      h("h2", {}, "Próximas semanas"),
      h("ul", { class: "semanas" }, futuras.map((s) => linhaSemana(ctx, s, true)))) : null,
    h("section", {},
      h("h2", {}, "Semanas passadas"),
      passadas.length
        ? [h("p", { class: "nota" }, `${feitosPassados} de ${tsPassados.length} treinos feitos${tsPassados.length ? ` (${Math.round((feitosPassados / tsPassados.length) * 100)}%)` : ""}.`),
           h("ul", { class: "semanas" }, passadas.map((s) => linhaSemana(ctx, s, false)))]
        : h("p", { class: "nota" }, "Ainda não há semanas passadas no plano."),
    ),
  );
}
