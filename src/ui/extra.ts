/** Tela de uma atividade feita fora do plano ("extra"), com a opção de ligá-la a um treino planejado. */
import { dataCurta, diferencaEmDias, inicioDaSemana, nomeDia } from "../semana/datas";
import { ErroSync } from "../sync/github";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";
import { ICONE } from "./icones";
import { NOME_ESPORTE_FEITO, seloEsporteFeito, tabelaFeito, TITULO_EXTRA } from "./feito";

/** Treinos que esta atividade pode ser: mesmo esporte, ainda não feitos, a até 3 dias de distância. */
export function candidatos(ctx: Contexto, a: { esporte: string; data: string }) {
  return ctx.plano.treinos
    .filter((t) => t.esporte === a.esporte && !ctx.situacao(t).feito && Math.abs(diferencaEmDias(t.data, a.data)) <= 3)
    .sort((x, y) => Math.abs(diferencaEmDias(x.data, a.data)) - Math.abs(diferencaEmDias(y.data, a.data)) || x.data.localeCompare(y.data));
}

export function telaExtra(ctx: Contexto, id: string): HTMLElement {
  const a = ctx.todosExtras().find((x) => x.id === id);
  if (!a) {
    // a atividade pode ter acabado de ser ligada a um treino: leva para ele
    const pareada = ctx.feito.atividades.find((x) => x.id === id && x.treino && ctx.porId.has(x.treino));
    return h("main", { class: "tela" },
      h("a", { class: "voltar", href: "#/" }, svg(ICONE.voltar), "Semana"),
      h("div", { class: "vazio" }, pareada
        ? h("p", {}, "Esta atividade agora é o treino ", h("a", { href: `#/treino/${encodeURIComponent(pareada.treino!)}` }, ctx.porId.get(pareada.treino!)!.titulo), ".")
        : h("p", {}, "Atividade não encontrada. Toque em sync para recarregar.")));
  }
  const status = h("p", { class: "status", role: "status" });
  const lista = a.esporte === "outro" ? [] : candidatos(ctx, a);
  const ligar = (treinoId: string, titulo: string) => async (ev: Event) => {
    const botao = ev.currentTarget as HTMLButtonElement;
    botao.disabled = true;
    status.className = "status"; status.textContent = "gravando no GitHub…";
    try {
      await ctx.gravarEdicao({ id: treinoId, atividade: a.id });
      ctx.aviso(`Ligado a “${titulo}”. Aparece como feito depois da publicação.`);
      location.hash = `#/treino/${encodeURIComponent(treinoId)}`;
    } catch (e) {
      botao.disabled = false;
      if (!(e instanceof ErroSync)) console.error(e);
      status.className = "status erro";
      status.textContent = e instanceof ErroSync ? e.message : "Não deu para gravar. Tente de novo.";
    }
  };

  return h("main", { class: "tela tela-treino" },
    h("a", { class: "voltar", href: `#/semana/${inicioDaSemana(a.data, ctx.inicio())}` }, svg(ICONE.voltar), "Semana"),
    h("header", { class: `cab-treino esporte-${a.esporte}` },
      seloEsporteFeito(a.esporte),
      h("div", {},
        h("p", { class: "cab-treino-data" }, `${NOME_ESPORTE_FEITO[a.esporte]} · ${nomeDia(a.data)}, ${dataCurta(a.data)}`),
        h("h1", {}, TITULO_EXTRA[a.esporte]),
        h("p", { class: "cab-treino-resumo" }, "Atividade registrada pelo Garmin, fora do plano."),
        h("div", { class: "tags" }, h("span", { class: "tag" }, "extra")),
      ),
    ),
    h("section", { class: "feito-bloco" }, h("h2", {}, "Feito"), tabelaFeito(a)),
    a.esporte === "outro" ? null : h("section", {},
      h("h2", {}, "Esta atividade é o treino…"),
      !lista.length
        ? h("p", { class: "nota" }, "Não há treino planejado deste esporte, ainda não feito, a até 3 dias desta atividade.")
        : !ctx.temToken()
          ? h("p", { class: "nota" }, "Para ligar a atividade a um treino pelo app, guarde um token do GitHub em ", h("a", { href: "#/ajustes" }, "ajustes › edição pelo app"), ". Sem token, peça ao Claude.")
          : [h("p", { class: "nota" }, "Se você fez um treino do plano em outro dia, ligue os dois: o treino passa a contar como feito, com o % do planejado."),
             h("ul", { class: "lista-ligar" }, lista.map((t) => h("li", {},
               h("button", { class: "botao", type: "button", onclick: ligar(t.id, t.titulo) }, `${nomeDia(t.data)}, ${dataCurta(t.data)} · ${t.titulo}`)))),
             status],
    ),
  );
}
