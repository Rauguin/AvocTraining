import type { PassoSimples, Treino } from "../dados/esquema";
import { totaisDoTreino, textoTotais, formatarDistancia, formatarTempo, formatarVelocidade } from "../semana/resumo";
import type { Atividade } from "../feito/esquema";
import { seloSituacao } from "./feito";
import { nomeDia, dataCurta, inicioDaSemana } from "../semana/datas";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";
import { ICONE, NOME_ESPORTE } from "./icones";
import { caixaFeito, etiquetas, nomeCombinado, podeMarcar, seloEsporte } from "./comum";
import { EQUIPAMENTO, nomePasso, textoAlvo, textoDuracao } from "./textos";
import { blocoImportacao } from "./importacao";

function itemPasso(t: Treino, p: PassoSimples): HTMLElement {
  const alvo = textoAlvo(p.alvo);
  return h("li", { class: `passo passo-${p.tipo}` },
    h("span", { class: "passo-nome" }, nomePasso(p)),
    h("span", { class: "passo-dur" }, textoDuracao(p.duracao, t.esporte)),
    alvo || p.equipamento || p.nota
      ? h("span", { class: "passo-alvo" },
          [alvo, p.equipamento ? `com ${EQUIPAMENTO[p.equipamento]}` : "", p.nota ?? ""].filter(Boolean).join(" · "))
      : null,
  );
}

async function gerar(ctx: Contexto, t: Treino): Promise<File> {
  const { treinoParaFit, nomeArquivo } = await import("../fit/converter");
  const bytes = treinoParaFit(t, ctx.plano.config.piscinaPadrao);
  return new File([bytes as BlobPart], nomeArquivo(t), { type: "application/octet-stream" });
}

function baixar(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const a = h("a", { href: url, download: arquivo.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function botoesGarmin(ctx: Contexto, t: Treino): HTMLElement {
  const status = h("p", { class: "status", role: "status" });
  const executar = (modo: "baixar" | "compartilhar") => async () => {
    status.textContent = "";
    status.className = "status";
    try {
      const f = await gerar(ctx, t);
      if (modo === "compartilhar") {
        try {
          await navigator.share({ files: [f], title: t.titulo });
        } catch (e) {
          if ((e as DOMException)?.name === "AbortError") return; // usuário cancelou
          throw e;
        }
      } else {
        baixar(f);
        status.textContent = `Arquivo ${f.name} gerado.`;
      }
    } catch (e) {
      console.error(e);
      status.className = "status erro";
      status.textContent = "Não deu para gerar o arquivo. Tente de novo; se continuar, avise o Claude com o nome deste treino.";
    }
  };
  let podeCompartilhar = false;
  try {
    podeCompartilhar = typeof navigator.canShare === "function"
      && navigator.canShare({ files: [new File([new Uint8Array(1)], "x.fit", { type: "application/octet-stream" })] });
  } catch { /* ignora */ }

  return h("section", { class: "garmin" },
    h("div", { class: "botoes" },
      h("button", { class: "botao primario", type: "button", onclick: executar("baixar") }, svg(ICONE.baixar), "Baixar para Garmin"),
      podeCompartilhar ? h("button", { class: "botao", type: "button", onclick: executar("compartilhar") }, svg(ICONE.compartilhar), "Compartilhar") : null,
    ),
    status,
    blocoImportacao(ctx),
  );
}

const BASE_TEXTO = { carga: "carga de treino", distancia: "distância", tempo: "duração" } as const;

/** Planejado × feito, lado a lado. Só o resumo: sem análise por passo. */
function blocoFeito(ctx: Contexto, t: Treino, a: Atividade): HTMLElement {
  const plan = totaisDoTreino(t);
  const cargaPlan = ctx.feito.cargaPlanejada[t.id];
  const linhas: [string, string, string][] = [];
  const linha = (rotulo: string, planejado: string, feito: string) => { if (feito) linhas.push([rotulo, planejado || "—", feito]); };
  linha("Duração", plan.segundos ? formatarTempo(plan.segundos) : "", a.duracao ? formatarTempo(a.duracao) : "");
  linha("Distância", plan.metros ? formatarDistancia(plan.metros, t.esporte) : "", a.distancia ? formatarDistancia(a.distancia, t.esporte) : "");
  if (t.esporte === "bike" && a.potencia) linha("Potência média", "", `${a.potencia} W`);
  linha(t.esporte === "bike" ? "Velocidade média" : "Ritmo médio", "", a.velocidade ? formatarVelocidade(a.velocidade, t.esporte) : "");
  linha("FC média", "", a.fc ? `${a.fc} bpm` : "");
  linha("Carga", cargaPlan ? String(cargaPlan) : "", a.carga !== undefined ? String(a.carga) : "");
  const sit = ctx.situacao(t);
  return h("section", { class: "feito-bloco" },
    h("h2", {}, "Feito"),
    h("table", { class: "feito-tabela" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, h("span", { class: "sr" }, "Medida")), h("th", { scope: "col" }, "planejado"), h("th", { scope: "col" }, "feito"))),
      h("tbody", {}, linhas.map(([r, p, f]) => h("tr", {}, h("th", { scope: "row" }, r), h("td", { class: "feito-plan" }, p), h("td", { class: "feito-real" }, f)))),
    ),
    a.aderencia !== undefined
      ? h("p", { class: "feito-aderencia" }, "Aderência: ", seloSituacao(sit), h("span", { class: "nota" }, ` medida pela ${BASE_TEXTO[a.base ?? "tempo"]}`))
      : h("p", { class: "nota" }, "Sem % de aderência: o plano deste treino mistura tempo e distância ou tem passo até o botão lap."),
  );
}

export function telaTreino(ctx: Contexto, id: string): HTMLElement {
  const t = ctx.porId.get(id);
  if (!t) {
    return h("main", { class: "tela" },
      h("a", { class: "voltar", href: "#/" }, svg(ICONE.voltar), "Semana"),
      h("div", { class: "vazio" }, h("p", {}, "Treino não encontrado. Ele pode ter saído do plano.")));
  }
  const tot = textoTotais(totaisDoTreino(t), t.esporte);
  const sit = ctx.situacao(t);
  const feito = sit.feito;
  const atividade = ctx.atividadeDe(t.id);
  const quando = ctx.marcacoes.quando(t.id);
  const parceiros = t.combinado ? ctx.doDia(t.data).filter((x) => x.combinado?.grupo === t.combinado!.grupo) : [];

  const passos = h("ol", { class: "passos" },
    t.passos.map((p) => p.tipo === "repeticao"
      ? h("li", { class: "repeticao" },
          h("div", { class: "repeticao-cab" }, svg(ICONE.repetir), `${p.vezes}×`),
          h("ol", { class: "passos" }, p.passos.map((q) => itemPasso(t, q))))
      : itemPasso(t, p)),
  );

  const semana = inicioDaSemana(t.data, ctx.inicio());
  return h("main", { class: "tela tela-treino" },
    h("a", { class: "voltar", href: `#/semana/${semana}` }, svg(ICONE.voltar), "Semana"),
    h("header", { class: `cab-treino esporte-${t.esporte}` },
      seloEsporte(t),
      h("div", {},
        h("p", { class: "cab-treino-data" }, `${NOME_ESPORTE[t.esporte]} · ${nomeDia(t.data)}, ${dataCurta(t.data)}`),
        h("h1", {}, t.titulo),
        t.resumo ? h("p", { class: "cab-treino-resumo" }, t.resumo) : null,
        h("div", { class: "tags" }, etiquetas(t), tot ? h("span", { class: "tag" }, tot) : null),
      ),
    ),
    h("label", { class: "marcar-grande" + (feito ? " feito" : "") },
      caixaFeito(ctx, t),
      h("span", {}, sit.origem === "garmin" ? "Feito · registrado pelo Garmin" : podeMarcar(ctx, t)
        ? (feito ? `Feito${quando ? " em " + new Date(quando).toLocaleDateString("pt-BR") : ""}` : "Marcar como feito")
        : "Semana futura: só leitura"),
    ),
    parceiros.length > 1
      ? h("nav", { class: "parceiros", "aria-label": "Partes do treino combinado" },
          h("p", { class: "nota" }, nomeCombinado(parceiros) + ". Cada parte tem arquivo próprio:"),
          h("ol", {}, parceiros.map((p) => h("li", {},
            p.id === t.id
              ? h("span", { class: "parceiro-atual" }, `${p.combinado!.ordem}. ${p.titulo}`)
              : h("a", { href: `#/treino/${encodeURIComponent(p.id)}` }, `${p.combinado!.ordem}. ${p.titulo}`)))))
      : null,
    atividade ? blocoFeito(ctx, t, atividade) : null,
    h("h2", {}, "Passos"),
    passos,
    t.observacoes ? h("section", { class: "obs" }, h("h2", {}, "Observações"), h("p", {}, t.observacoes)) : null,
    botoesGarmin(ctx, t),
  );
}
