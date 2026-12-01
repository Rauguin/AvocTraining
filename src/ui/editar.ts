/** Tela de edição de um treino: data, título, resumo, duração de cada passo e número de repetições. */
import type { PassoSimples } from "../dados/esquema";
import { aplicarEdicao, type Edicao, type EdicaoPasso } from "../edicao/aplicar";
import { escreverDistancia, escreverTempo, lerDistancia, lerTempo, resumoDasMudancas, tituloPodeEstarVelho, unidadeDistancia } from "../edicao/formulario";
import { textoTotais, totaisDoTreino } from "../semana/resumo";
import { ErroSync } from "../sync/github";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";
import { ICONE } from "./icones";
import { nomePasso } from "./textos";

interface Campo { caminho: EdicaoPasso["caminho"]; tipo: "tempo" | "distancia" | "vezes"; entrada: HTMLInputElement; original: number; erro: HTMLElement }

export function telaEditar(ctx: Contexto, id: string): HTMLElement {
  const t = ctx.porId.get(id);
  const voltar = h("a", { class: "voltar", href: t ? `#/treino/${encodeURIComponent(id)}` : "#/" }, svg(ICONE.voltar), t ? "Treino" : "Semana");
  if (!t) return h("main", { class: "tela" }, voltar, h("div", { class: "vazio" }, h("p", {}, "Treino não encontrado.")));

  const feito = ctx.situacao(t).feito;
  const travas = { feito: (x: string) => { const tr = ctx.porId.get(x); return !!tr && ctx.situacao(tr).feito; } };
  const temToken = ctx.temToken();
  const pendente = ctx.pendenteDe(t.id);
  const campos: Campo[] = [];
  const n = (i: number) => `ed-${i}`;

  const data = h("input", { id: "ed-data", type: "date", value: t.data, disabled: feito }) as HTMLInputElement;
  const titulo = h("input", { id: "ed-titulo", type: "text", value: t.titulo, maxlength: 80, autocomplete: "off" }) as HTMLInputElement;
  const resumo = h("input", { id: "ed-resumo", type: "text", value: t.resumo ?? "", maxlength: 200, autocomplete: "off" }) as HTMLInputElement;

  function campoPasso(p: PassoSimples, caminho: EdicaoPasso["caminho"]): HTMLElement {
    const rotulo = `${caminho.map((i) => i + 1).join(".")} ${nomePasso(p)}`;
    const d = p.duracao;
    if ("botaoLap" in d) return h("li", { class: "ed-passo" }, h("span", { class: "ed-rotulo" }, rotulo), h("span", { class: "nota" }, "até apertar lap"));
    const tipo = "tempo" in d ? "tempo" : "distancia";
    const original = "tempo" in d ? d.tempo : d.distancia;
    const idc = n(campos.length);
    const entrada = h("input", {
      id: idc, type: "text", inputmode: tipo === "tempo" ? "numeric" : "decimal", autocomplete: "off", disabled: feito,
      value: tipo === "tempo" ? escreverTempo(original) : escreverDistancia(original, t!.esporte), "aria-describedby": `${idc}-erro`,
    }) as HTMLInputElement;
    const erro = h("span", { class: "ed-erro", id: `${idc}-erro`, role: "alert" });
    campos.push({ caminho, tipo, entrada, original, erro });
    return h("li", { class: "ed-passo" },
      h("label", { class: "ed-rotulo", for: idc }, rotulo),
      h("span", { class: "ed-campo" }, entrada, h("span", { class: "ed-un" }, tipo === "tempo" ? "min:seg" : unidadeDistancia(t!.esporte))),
      erro);
  }

  const passos = h("ol", { class: "ed-passos" },
    t.passos.map((p, i) => {
      if (p.tipo !== "repeticao") return campoPasso(p, [i]);
      const idc = n(campos.length);
      const entrada = h("input", { id: idc, type: "number", inputmode: "numeric", min: 2, max: 99, step: 1, value: p.vezes, disabled: feito, "aria-describedby": `${idc}-erro` }) as HTMLInputElement;
      const erro = h("span", { class: "ed-erro", id: `${idc}-erro`, role: "alert" });
      campos.push({ caminho: [i], tipo: "vezes", entrada, original: p.vezes, erro });
      return h("li", { class: "ed-repeticao" },
        h("div", { class: "ed-passo" }, h("label", { class: "ed-rotulo", for: idc }, `${i + 1} Repetições`), h("span", { class: "ed-campo" }, entrada, h("span", { class: "ed-un" }, "vezes")), erro),
        h("ol", { class: "ed-passos" }, p.passos.map((q, j) => campoPasso(q, [i, j]))));
    }));

  const total = h("p", { class: "ed-total", "aria-live": "polite" });
  const mudancas = h("div", { class: "ed-mudancas", "aria-live": "polite" });
  const erroGeral = h("p", { class: "status erro", role: "alert" });
  const status = h("p", { class: "status", role: "status" });
  const gravar = h("button", { class: "botao primario", type: "button" }, "gravar") as HTMLButtonElement;

  /** Lê o formulário. Devolve a edição (só com o que mudou) ou marca os campos inválidos. */
  function ler(): Edicao | null {
    let valido = true;
    const e: Edicao = { id: t!.id };
    if (data.value !== t!.data) e.data = data.value;
    if (titulo.value.trim() !== t!.titulo) e.titulo = titulo.value;
    if (resumo.value.trim() !== (t!.resumo ?? "")) e.resumo = resumo.value;
    const ps: EdicaoPasso[] = [];
    for (const c of campos) {
      c.erro.textContent = "";
      c.entrada.removeAttribute("aria-invalid");
      const v = c.tipo === "tempo" ? lerTempo(c.entrada.value) : c.tipo === "distancia" ? lerDistancia(c.entrada.value, t!.esporte)
        : /^\d+$/.test(c.entrada.value.trim()) ? Number(c.entrada.value) : null;
      if (v === null) {
        valido = false;
        c.entrada.setAttribute("aria-invalid", "true");
        c.erro.textContent = c.tipo === "tempo" ? "Use minutos ou min:seg, como 20 ou 20:30." : c.tipo === "distancia" ? `Digite a distância em ${unidadeDistancia(t!.esporte)}.` : "Digite um número de 2 a 99.";
      } else if (v !== c.original) ps.push({ caminho: c.caminho, [c.tipo]: v });
    }
    if (ps.length) e.passos = ps;
    return valido ? e : null;
  }

  let ultima: Edicao | null = null;
  function atualizar() {
    erroGeral.textContent = "";
    mudancas.replaceChildren();
    ultima = null;
    const e = ler();
    const vazio = e && Object.keys(e).length === 1;
    gravar.disabled = true;
    if (!e) { total.textContent = ""; return; }
    const r = aplicarEdicao(ctx.planoJson, e, travas);
    if (!r.ok) {
      // erro de um passo vai ao lado do campo; o resto, no fim
      const gerais: string[] = [];
      for (const msg of r.erros) {
        const m = msg.match(/^passo (\d+)(?:\.(\d+))?: (.*)$/);
        const c = m && campos.find((x) => x.caminho[0] === Number(m[1]) - 1 && (m[2] === undefined ? x.caminho.length === 1 : x.caminho[1] === Number(m[2]) - 1));
        if (c) { c.erro.textContent = m![3]; c.entrada.setAttribute("aria-invalid", "true"); } else gerais.push(msg);
      }
      erroGeral.textContent = gerais.join(" ");
      total.textContent = "";
      return;
    }
    const novo = r.plano.treinos.find((x) => x.id === t!.id)!;
    total.textContent = `Total: ${textoTotais(totaisDoTreino(novo), novo.esporte) || "duração livre"}`;
    if (vazio) return;
    const lista = resumoDasMudancas(t!, novo);
    const junto = r.movidosJunto.map((x) => ctx.porId.get(x)?.titulo).filter(Boolean);
    mudancas.append(...[
      h("h2", {}, "O que muda"),
      h("ul", { class: "ed-lista" }, lista.map((l) => h("li", {}, l))),
      junto.length ? h("p", { class: "nota" }, `É um treino combinado: “${junto.join("”, “")}” muda de data junto.`) : null,
      tituloPodeEstarVelho(t!, novo) ? h("p", { class: "ed-aviso" }, "As durações mudaram e o título continua igual. Confira se ele ainda descreve o treino.") : null,
    ].filter(Boolean) as HTMLElement[]);
    ultima = e;
    gravar.disabled = !temToken;
  }

  for (const el of [data, titulo, resumo, ...campos.map((c) => c.entrada)]) el.addEventListener("input", atualizar);
  gravar.addEventListener("click", async () => {
    if (!ultima) return;
    gravar.disabled = true;
    status.className = "status"; status.textContent = "gravando no GitHub…";
    try {
      await ctx.gravarEdicao(ultima);
      ctx.aviso("Gravado. Chega ao site e ao relógio em 1 a 2 minutos.");
      location.hash = `#/treino/${encodeURIComponent(t.id)}`;
    } catch (e) {
      if (!(e instanceof ErroSync)) console.error(e);
      status.className = "status erro";
      status.textContent = e instanceof ErroSync ? e.message : "Não deu para gravar. Tente de novo.";
      gravar.disabled = false;
    }
  });
  atualizar();

  return h("main", { class: "tela tela-editar" },
    voltar,
    h("header", { class: "cab-simples" }, h("h1", {}, "Editar treino")),
    !temToken ? h("div", { class: "alerta" },
      h("p", {}, "Para gravar pelo app falta um token do GitHub com permissão de escrita no plano. Veja como criar em ", h("a", { href: "#/ajustes" }, "ajustes › edição pelo app"), ". Sem token, peça a mudança ao Claude.")) : null,
    pendente && !pendente.erro ? h("p", { class: "pendente" }, "Há uma edição deste treino aguardando publicação. Uma nova edição parte dela.") : null,
    feito ? h("p", { class: "nota" }, "Treino já feito é histórico: a data e os passos ficam travados. Dá para corrigir o título e o resumo.") : null,
    h("div", { class: "ed-linha" }, h("label", { class: "ed-rotulo", for: "ed-data" }, "Data"), data),
    h("div", { class: "ed-linha" }, h("label", { class: "ed-rotulo", for: "ed-titulo" }, "Título"), titulo),
    h("div", { class: "ed-linha" }, h("label", { class: "ed-rotulo", for: "ed-resumo" }, "Resumo"), resumo),
    h("h2", {}, "Passos"),
    passos,
    total,
    h("p", { class: "nota" }, "Alvos, esporte, rua × rolo e a lista de passos continuam mudando só em conversa com o Claude."),
    erroGeral,
    mudancas,
    h("div", { class: "botoes" }, gravar, h("a", { class: "botao", href: `#/treino/${encodeURIComponent(t.id)}` }, "cancelar")),
    status,
  );
}
