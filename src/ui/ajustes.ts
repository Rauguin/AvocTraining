import { lerPrefs, salvarPrefs } from "../estado/marcacoes";
import type { Contexto } from "./contexto";
import { h } from "./dom";

export function telaAjustes(ctx: Contexto): HTMLElement {
  const status = h("p", { class: "status", role: "status" });
  const ok = (m: string) => { status.className = "status"; status.textContent = m; };
  const erro = (m: string) => { status.className = "status erro"; status.textContent = m; };

  const exportar = async () => {
    const hoje = ctx.hoje();
    const arquivo = new File([ctx.marcacoes.exportar()], `treinos-backup-${hoje}.json`, { type: "application/json" });
    try {
      if (navigator.canShare?.({ files: [arquivo] })) { await navigator.share({ files: [arquivo] }); ok("Backup gerado."); return; }
    } catch (e) { if ((e as DOMException)?.name === "AbortError") return; }
    const url = URL.createObjectURL(arquivo);
    const a = h("a", { href: url, download: arquivo.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    ok("Backup baixado.");
  };

  const entrada = h("input", { type: "file", accept: "application/json,.json", class: "sr" }) as HTMLInputElement;
  entrada.addEventListener("change", async () => {
    const f = entrada.files?.[0];
    if (!f) return;
    try {
      const n = ctx.marcacoes.importar(await f.text());
      ok(n ? `${n} marcaç${n > 1 ? "ões" : "ão"} restaurada${n > 1 ? "s" : ""}.` : "Nada novo no backup: tudo já estava marcado.");
      ctx.redesenhar();
    } catch (e) { erro((e as Error).message); }
    entrada.value = "";
  });

  const prefs = lerPrefs(ctx.armazem);
  const sel = h("select", { id: "inicio-semana" },
    h("option", { value: "", selected: !prefs.inicioDaSemana }, `Padrão do plano (${ctx.plano.config.inicioDaSemana})`),
    h("option", { value: "segunda", selected: prefs.inicioDaSemana === "segunda" }, "Segunda-feira"),
    h("option", { value: "domingo", selected: prefs.inicioDaSemana === "domingo" }, "Domingo"),
  ) as HTMLSelectElement;
  sel.addEventListener("change", () => {
    const { inicioDaSemana: _antes, ...resto } = lerPrefs(ctx.armazem);
    salvarPrefs(ctx.armazem, sel.value ? { ...resto, inicioDaSemana: sel.value as "segunda" | "domingo" } : resto);
    ctx.aviso("Início da semana atualizado.");
  });

  const instalado = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  const total = ctx.plano.treinos.length;
  const feitos = Object.keys(ctx.marcacoes.todos()).filter((id) => ctx.porId.has(id)).length;

  return h("main", { class: "tela" },
    h("header", { class: "cab-simples" }, h("h1", {}, "Ajustes")),
    !ctx.persistente ? h("p", { class: "alerta" }, "O armazenamento do navegador está indisponível (modo privado?). As marcações valem só até fechar a página.") : null,
    h("section", { class: "cartao" },
      h("h2", {}, "Backup das marcações"),
      h("p", { class: "nota" }, `As marcações ficam só neste aparelho (${feitos} de ${total} treinos marcados). O Safari pode apagar dados de sites pouco usados; faça backup de vez em quando.`),
      h("div", { class: "botoes" },
        h("button", { class: "botao", type: "button", onclick: exportar }, "Exportar backup"),
        h("label", { class: "botao" }, "Importar backup", entrada),
      ),
      status,
    ),
    h("section", { class: "cartao" },
      h("h2", {}, h("label", { for: "inicio-semana" }, "Início da semana")),
      sel,
    ),
    h("section", { class: "cartao" },
      h("h2", {}, "Instalar na tela de início"),
      instalado
        ? h("p", { class: "nota" }, "O app já está instalado. Ele abre mesmo sem internet.")
        : h("ol", { class: "nota" },
            h("li", {}, "Abra esta página no Safari."),
            h("li", {}, "Toque em Compartilhar (quadrado com seta)."),
            h("li", {}, "Escolha “Adicionar à Tela de Início”.")),
    ),
    h("section", { class: "cartao" },
      h("h2", {}, "Sobre"),
      h("p", { class: "nota" },
        `Plano com ${total} treino${total === 1 ? "" : "s"}. Relógio: Fênix 5X. Piscina padrão: ${ctx.plano.config.piscinaPadrao} m. `,
        `Rota de importação: ${ctx.plano.config.rotaImportacao ?? "ainda não confirmada"}.`),
      h("p", { class: "nota" }, `Versão do app: ${__VERSAO__}`),
    ),
  );
}
