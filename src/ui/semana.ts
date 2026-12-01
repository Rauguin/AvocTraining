import { diasDaSemana, inicioDaSemana, intervaloSemana, situacaoDaSemana, somarDias, nomeDiaCurto, dataCurta } from "../semana/datas";
import { totaisPorEsporte, textoTotais, type Totais } from "../semana/resumo";
import type { Esporte } from "../dados/esquema";
import { linhaExtra } from "./feito";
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
  const situacoes = treinos.map((t) => ctx.situacao(t));
  const feitos = situacoes.filter((s) => s.feito).length;

  const nExtras = diasDaSemana(inicio).reduce((n, d) => n + ctx.extrasDoDia(d).length, 0);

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
            nExtras ? h("span", { class: "mais-extras" }, ` + ${nExtras} extra${nExtras > 1 ? "s" : ""}`) : null,
            situacao !== "atual" ? h("a", { class: "link-hoje", href: "#/" }, "Hoje") : null,
          ),
          segmentos(situacoes),
        )
      : nExtras || situacao !== "atual" ? h("div", { class: "progresso" }, h("div", { class: "progresso-texto" },
          nExtras ? h("span", { class: "mais-extras" }, `${nExtras} extra${nExtras > 1 ? "s" : ""}, sem treino planejado`) : null,
          situacao !== "atual" ? h("a", { class: "link-hoje", href: "#/" }, "Voltar para hoje") : null)) : null,
  );

  // volume por esporte: feito × planejado (o feito soma todas as atividades da semana, pareadas ou extras)
  const resumo = totaisPorEsporte(treinos);
  const executado = new Map<Esporte, Totais>();
  for (const a of diasDaSemana(inicio).flatMap((d) => ctx.atividadesDoDia(d))) {
    if (a.esporte === "outro") continue;
    const acc = executado.get(a.esporte) ?? { segundos: 0, metros: 0, temAberto: false };
    acc.segundos += a.duracao ?? 0; acc.metros += a.distancia ?? 0;
    executado.set(a.esporte, acc);
  }
  const esportes = [...new Set<Esporte>([...resumo.keys(), ...executado.keys()])];
  const chips = esportes.length
    ? h("ul", { class: "resumo-esportes", "aria-label": executado.size ? "Volume por esporte: feito de planejado" : "Resumo por esporte" },
        esportes.map((esp) => {
          const plan = resumo.get(esp), ex = executado.get(esp);
          const txtPlan = plan ? textoTotais(plan, esp) || `${plan.qtd}×` : "";
          const txtEx = ex ? textoTotais(ex, esp) : "";
          return h("li", { class: `chip esporte-${esp}` },
            svg(ICONE_ESPORTE[esp]),
            h("span", { class: "chip-texto" }, h("span", { class: "sr" }, NOME_ESPORTE[esp] + ": "),
              executado.size
                ? [h("strong", {}, txtEx || "0"), h("span", { class: "chip-plan" }, txtPlan ? ` de ${txtPlan}` : " extra")]
                : txtPlan),
          );
        }))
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
      const extras = ctx.extrasDoDia(d);
      const ehHoje = d === hoje;
      return h("li", { class: "dia" + (ehHoje ? " dia-hoje" : "") + (lista.length || extras.length ? "" : " dia-descanso"), id: `dia-${d}` },
        h("div", { class: "dia-cab" },
          h("span", { class: "dia-nome" }, nomeDiaCurto(d)),
          h("span", { class: "dia-data" }, dataCurta(d)),
          ehHoje ? h("span", { class: "tag tag-hoje" }, "hoje") : null,
        ),
        lista.length || extras.length
          ? h("ul", { class: "lista-treinos" },
              blocosDoDia(lista).map((b) => Array.isArray(b)
                ? h("li", { class: "combinado" },
                    h("div", { class: "combinado-cab" }, nomeCombinado(b)),
                    h("ol", { class: "lista-treinos" }, b.map((t) => linhaTreino(ctx, t))))
                : linhaTreino(ctx, b)),
              extras.map(linhaExtra))
          : h("p", { class: "descanso" }, "Descanso"),
      );
    }),
  );

  const temExtras = diasDaSemana(inicio).some((d) => ctx.extrasDoDia(d).length);
  return h("main", { class: "tela" }, cab, chips, aviso, temExtras ? null : vazio, treinos.length || temExtras ? dias : null);
}
