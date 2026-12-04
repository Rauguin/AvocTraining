import { lerPrefs, salvarPrefs } from "../estado/marcacoes";
import type { Contexto } from "./contexto";
import { h } from "./dom";
import { lerVo2, registrarVo2, removerVo2, type EsporteVo2 } from "../estado/vo2";
import { gravarToken, lerToken, REPO } from "../sync/github";
import { dataCurta } from "../semana/datas";
import { horaDosDados } from "./sync";

function cartaoVo2(ctx: Contexto): HTMLElement {
  const status = h("p", { class: "status", role: "status" });
  const esporte = h("select", { id: "vo2-esporte", "aria-label": "Esporte" },
    h("option", { value: "corrida" }, "Corrida"), h("option", { value: "bike" }, "Bike")) as HTMLSelectElement;
  const valor = h("input", { id: "vo2-valor", type: "number", inputmode: "decimal", min: 10, max: 100, step: "0.1", placeholder: "ex.: 45", "aria-label": "VO2max" }) as HTMLInputElement;
  const data = h("input", { id: "vo2-data", type: "date", value: ctx.hoje(), max: ctx.hoje(), "aria-label": "Data da medição" }) as HTMLInputElement;
  const salvar = () => {
    const v = Number(valor.value.replace(",", "."));
    if (!(v >= 10 && v <= 100)) { status.className = "status erro"; status.textContent = "Digite um VO2max entre 10 e 100."; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value)) { status.className = "status erro"; status.textContent = "Escolha a data da medição."; return; }
    registrarVo2(ctx.armazem, esporte.value as EsporteVo2, data.value, v);
    ctx.aviso("VO2max registrado.");
    ctx.redesenhar();
  };
  const vo2 = lerVo2(ctx.armazem);
  const historico = (["corrida", "bike"] as const).flatMap((esp) => vo2[esp].map((r) => ({ esp, ...r })))
    .sort((a, b) => b.data.localeCompare(a.data));
  return h("section", { class: "cartao" },
    h("h2", {}, "VO2max"),
    h("p", { class: "nota" }, "O valor que o relógio mostra, digitado à mão. Fica neste aparelho e entra no backup."),
    h("div", { class: "campos" }, esporte, valor, data),
    h("div", { class: "botoes" }, h("button", { class: "botao", type: "button", onclick: salvar }, "Registrar")),
    status,
    historico.length ? h("ul", { class: "lista-vo2" }, historico.map((r) => h("li", {},
      h("span", {}, `${dataCurta(r.data)} ${r.data.slice(0, 4)} · ${r.esp} · `, h("strong", {}, String(r.valor).replace(".", ","))),
      h("button", { class: "link-botao", type: "button", "aria-label": `Apagar VO2max de ${r.esp} de ${dataCurta(r.data)}`,
        onclick: () => { removerVo2(ctx.armazem, r.esp, r.data); ctx.redesenhar(); } }, "apagar")))) : null,
  );
}

function cartaoSync(ctx: Contexto): HTMLElement {
  const tem = !!lerToken(ctx.armazem);
  const campo = h("input", { id: "gh-token", type: "password", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "github_pat_…", "aria-label": "Token do GitHub" }) as HTMLInputElement;
  const hora = horaDosDados(ctx.feito.geradoEm);
  return h("section", { class: "cartao" },
    h("h2", {}, "Sync e edição pelo app"),
    h("p", { class: "nota" }, hora ? `Dados de ${hora}. ` : "Ainda sem dados executados. ",
      "As atividades vêm do Garmin pelo intervals.icu e só são buscadas na hora com o token abaixo, guardado em cada aparelho: com ele, o app atualiza sozinho ao abrir. Sem token, o botão sync só recarrega o que já foi publicado, e a atualização automática do GitHub é irregular (pode levar horas)."),
    h("details", { class: "importar", id: "token" },
      h("summary", {}, tem ? "Sync imediato e edição pelo app: token guardado" : "Sync imediato e edição pelo app (opcional)"),
      h("p", { class: "nota" }, "Com um token seu do GitHub guardado neste aparelho, o app busca os dados novos sozinho ao abrir, quando eles têm mais de 30 minutos, e o botão sync dispara a atualização na hora (1 a 2 minutos) e o botão editar grava mudanças de data e de duração direto no plano, que seguem para o relógio."),
      h("ol", { class: "nota" },
        h("li", {}, "No GitHub: Settings › Developer settings › Fine-grained tokens › Generate new token."),
        h("li", {}, "Expiration: 90 dias. Quando vencer, gere outro e cole aqui."),
        h("li", {}, `Repository access: Only select repositories › ${REPO}.`),
        h("li", {}, "Permissions › Repository › Actions: Read and write (para o sync)."),
        h("li", {}, "Permissions › Repository › Contents: Read and write (para editar treinos). Nada mais."),
        h("li", {}, "Cole o token abaixo.")),
      h("p", { class: "nota" }, "Já tem um token só com Actions? Edite-o no GitHub e acrescente Contents: não precisa colar de novo. O token fica só neste aparelho e não entra no backup. Com ele, quem tiver este aparelho desbloqueado pode alterar o plano."),
      h("div", { class: "campos" }, campo),
      h("div", { class: "botoes" },
        h("button", { class: "botao", type: "button", onclick: () => {
          if (!campo.value.trim()) return ctx.aviso("Cole o token primeiro.");
          gravarToken(ctx.armazem, campo.value); ctx.aviso("Token guardado neste aparelho."); ctx.redesenhar();
        } }, tem ? "Trocar token" : "Guardar token"),
        tem ? h("button", { class: "botao", type: "button", onclick: () => { gravarToken(ctx.armazem, ""); ctx.aviso("Token apagado."); ctx.redesenhar(); } }, "Apagar token") : null),
    ),
  );
}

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
      h("h2", {}, "Backup"),
      h("p", { class: "nota" }, `As marcações ficam só neste aparelho (${feitos} de ${total} treinos marcados). O backup leva também o VO2max. O Safari pode apagar dados de sites pouco usados; faça backup de vez em quando.`),
      h("div", { class: "botoes" },
        h("button", { class: "botao", type: "button", onclick: exportar }, "Exportar backup"),
        h("label", { class: "botao" }, "Importar backup", entrada),
      ),
      status,
    ),
    cartaoSync(ctx),
    cartaoVo2(ctx),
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
