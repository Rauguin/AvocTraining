import { diasDaSemana, inicioDaSemana, intervaloSemana, situacaoDaSemana, somarDias, nomeDiaCurto, dataCurta } from "../semana/datas";
import { totaisPorEsporte, textoTotais } from "../semana/resumo";
import type { Treino } from "../dados/esquema";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";
import { ICONE, ICONE_ESPORTE, NOME_ESPORTE } from "./icones";
import { blocosDoDia, linhaTreino, nomeCombinado, segmentos } from "./comum";

export function treinosDaSemana(ctx: Contexto, inicio: string): Treino[] {
  return diasDaSemana(inicio).flatMap((d) => ctx.doDia(d));
}

export function telaSemana(ctx: Contexto, dataRef?: string): HTMLElement {
  const hoje = ctx.hoje();
  const inicio = inicioDaSemana(dataRef ?? hoje, ctx.inicio());
  const situacao = situacaoDaSemana(inicio, hoje, ctx.inicio());
  const treinos = treinosDaSemana(ctx, inicio);
  const feitos = treinos.filter((t) => ctx.marcacoes.feito(t.id)).length;

  const rotulo = situacao === "atual" ? "Esta semana" : situacao === "passada" ? "Semana passada" : "Previsão";
  const anterior = somarDias(inicio, -7), proxima = somarDias(inicio, 7);

  const cab = h("header", { class: "cab-semana" },
    h("div", { class: "nav-semana" },
      h("a", { class: "botao-icone", href: `#/semana/${anterior}`, "aria-label": "Semana anterior" }, svg(ICONE.esquerda)),
      h("div", { class: "titulo-semana" },
        h("span", { class: "rotulo-semana rotulo-" + situacao }, rotulo),
        h("h1", {}, intervaloSemana(inicio)),
      ),
      h("a", { class: "botao-icone", href: `#/semana/${proxima}`, "aria-label": "Próxima semana" }, svg(ICONE.direita)),
    ),
    treinos.length
      ? h("div", { class: "progresso" },
          h("div", { class: "progresso-texto" },
            h("strong", {}, `${feitos} de ${treinos.length}`), situacao === "futura" ? " planejados" : " feitos",
            situacao !== "atual" ? h("a", { class: "link-hoje", href: "#/" }, "Hoje") : null,
          ),
          segmentos(treinos.map((t) => ctx.marcacoes.feito(t.id))),
        )
      : situacao !== "atual" ? h("div", { class: "progresso" }, h("div", { class: "progresso-texto" }, h("a", { class: "link-hoje", href: "#/" }, "Voltar para hoje"))) : null,
  );

  const resumo = totaisPorEsporte(treinos);
  const chips = resumo.size
    ? h("ul", { class: "resumo-esportes", "aria-label": "Resumo por esporte" },
        [...resumo].map(([esp, tot]) => h("li", { class: `chip esporte-${esp}` },
          svg(ICONE_ESPORTE[esp]),
          h("span", {}, h("span", { class: "sr" }, NOME_ESPORTE[esp] + ": "), textoTotais(tot, esp) || `${tot.qtd}×`),
        )))
    : null;

  const aviso = situacao === "futura" && treinos.length
    ? h("p", { class: "nota" }, "Semana futura: dá para ver e baixar os treinos, mas só marcar quando ela chegar.")
    : null;

  const vazio = !treinos.length
    ? h("div", { class: "vazio" },
        h("p", {}, ctx.plano.treinos.length ? "Nenhum treino planejado nesta semana." : "O plano ainda não tem treinos."),
        ctx.plano.treinos.length ? null : h("p", { class: "nota" }, "Os treinos são montados em conversa com o Claude e gravados em data/plano.json."),
      )
    : null;

  const dias = h("ol", { class: "dias" },
    diasDaSemana(inicio).map((d) => {
      const lista = ctx.doDia(d);
      const ehHoje = d === hoje;
      return h("li", { class: "dia" + (ehHoje ? " dia-hoje" : "") + (lista.length ? "" : " dia-descanso"), id: `dia-${d}` },
        h("div", { class: "dia-cab" },
          h("span", { class: "dia-nome" }, nomeDiaCurto(d)),
          h("span", { class: "dia-data" }, dataCurta(d)),
          ehHoje ? h("span", { class: "tag tag-hoje" }, "hoje") : null,
        ),
        lista.length
          ? h("ul", { class: "lista-treinos" },
              blocosDoDia(lista).map((b) => Array.isArray(b)
                ? h("li", { class: "combinado" },
                    h("div", { class: "combinado-cab" }, nomeCombinado(b)),
                    h("ol", { class: "lista-treinos" }, b.map((t) => linhaTreino(ctx, t))))
                : linhaTreino(ctx, b)))
          : h("p", { class: "descanso" }, "Descanso"),
      );
    }),
  );

  return h("main", { class: "tela" }, cab, chips, aviso, vazio, treinos.length ? dias : null);
}
