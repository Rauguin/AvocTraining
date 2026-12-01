import "@fontsource/vt323/latin-400.css";
import "./estilo.css";
import { validarPlano, type Plano } from "./dados/esquema";
import { abrirArmazem, lerPrefs, Marcacoes } from "./estado/marcacoes";
import { dataCurta, hojeISO, inicioDaSemana, nomeDiaCurto } from "./semana/datas";
import { fazerSituacao, indexar, indexarFeito, type Contexto } from "./ui/contexto";
import { FEITO_VAZIO, lerFeito, type Feito } from "./feito/esquema";
import { telaForma } from "./ui/forma";
import { botaoSync } from "./ui/sync";
import { dispararEAguardar, ErroSync, lerToken } from "./sync/github";
import { h, svg } from "./ui/dom";
import { ICONE } from "./ui/icones";
import { telaSemana } from "./ui/semana";
import { telaTreino } from "./ui/treino";
import { telaHistorico } from "./ui/historico";
import { telaAjustes } from "./ui/ajustes";
import { alternarTema, aplicarTema, temaSalvo } from "./ui/tema";

const raiz = document.getElementById("app")!;

async function carregarPlano(): Promise<{ plano: Plano } | { erro: string; detalhes?: string[] }> {
  let json: unknown;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}plano.json`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    json = await r.json();
  } catch (e) {
    return { erro: "Não deu para carregar o plano de treinos. Abra o app com internet pelo menos uma vez.", detalhes: [String(e)] };
  }
  const v = validarPlano(json);
  if (!v.ok) return { erro: "O arquivo de treinos (data/plano.json) tem erros:", detalhes: v.erros };
  return { plano: v.plano };
}

/** O resumo do executado é opcional: sem ele (ou com ele inválido) o app funciona como na v1. */
async function carregarFeito(): Promise<Feito> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}feito.json`, { cache: "no-cache" });
    if (!r.ok) return FEITO_VAZIO;
    return lerFeito(await r.json());
  } catch { return FEITO_VAZIO; }
}

function telaErro(msg: string, detalhes?: string[]) {
  raiz.replaceChildren(h("main", { class: "tela" },
    h("div", { class: "alerta" }, h("p", {}, msg), detalhes?.length ? h("ul", {}, detalhes.map((d) => h("li", {}, h("code", {}, d)))) : null),
    h("button", { class: "botao", type: "button", onclick: () => location.reload() }, "Tentar de novo"),
  ));
}

/** Rodapé no estilo da linha de status do tmux: janelas numeradas e a data de hoje. */
function abas(rota: string, hoje: string) {
  const item = (href: string, n: number, nome: string, ativo: boolean) =>
    h("a", { href, class: "aba" + (ativo ? " ativa" : ""), "aria-current": ativo ? "page" : undefined },
      h("span", { class: "aba-n", "aria-hidden": "true" }, String(n)), nome);
  return h("nav", { class: "abas", "aria-label": "Navegação" },
    item("#/", 1, "semana", rota === "" || rota.startsWith("semana") || rota.startsWith("treino")),
    item("#/historico", 2, "histórico", rota === "historico"),
    item("#/forma", 3, "forma", rota === "forma"),
    item("#/ajustes", 4, "ajustes", rota === "ajustes"),
    h("span", { class: "abas-data" }, `${nomeDiaCurto(hoje)} ${dataCurta(hoje)}`),
  );
}

const semMovimento = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Escreve o comando letra a letra; se a tela for trocada no meio, para. */
function digitar(el: HTMLElement, texto: string) {
  let i = 0;
  const passo = () => {
    if (!el.isConnected) return;
    el.textContent = texto.slice(0, ++i);
    if (i < texto.length) window.setTimeout(passo, 14);
  };
  window.setTimeout(passo, 60);
}

async function iniciar() {
  const [r, feitoInicial] = await Promise.all([carregarPlano(), carregarFeito()]);
  if ("erro" in r) return telaErro(r.erro, r.detalhes);
  const { armazem, persistente } = abrirArmazem();
  const marcacoes = new Marcacoes(armazem);

  const toast = h("div", { class: "toast", role: "status", "aria-live": "polite" });
  let timerToast: number | undefined;

  const ctx = {
    marcacoes, armazem, persistente,
    hoje: () => hojeISO(),
    inicio: () => lerPrefs(armazem).inicioDaSemana ?? ctx.plano.config.inicioDaSemana,
    sync: { fase: "parado" },
    sincronizar,
    redesenhar: () => desenhar(true),
    aviso: (m) => {
      toast.textContent = m;
      toast.classList.add("visivel");
      clearTimeout(timerToast);
      timerToast = window.setTimeout(() => toast.classList.remove("visivel"), 2500);
    },
  } as Contexto;
  ctx.situacao = fazerSituacao(ctx);

  /** Troca o plano e o feito em uso (na abertura e a cada sync). */
  function usar(plano: Plano, feito: Feito) {
    Object.assign(ctx, { plano, feito }, indexar(plano));
    Object.assign(ctx, indexarFeito(feito, ctx.porId));
  }
  usar(r.plano, feitoInicial);

  /**
   * Botão Sync. Sempre recarrega plano.json e feito.json. Com token do GitHub guardado em Ajustes,
   * antes dispara a atualização e espera o site novo; sem token, os dados chegam sozinhos a cada 30 minutos.
   */
  async function sincronizar() {
    if (ctx.sync.fase === "sincronizando") return;
    const estado = (fase: Contexto["sync"]["fase"], msg?: string) => { ctx.sync = { fase, msg }; desenhar(true); };
    const token = lerToken(armazem);
    try {
      if (token) {
        estado("sincronizando", "atualizando no github…");
        await dispararEAguardar(token);
      } else estado("sincronizando");
      const [novo, feito] = await Promise.all([carregarPlano(), carregarFeito()]);
      if ("erro" in novo) throw new ErroSync("Sem conexão: não deu para recarregar os dados.");
      usar(novo.plano, feito);
      estado("parado");
      ctx.aviso(navigator.onLine === false ? "Sem conexão: mostrando os últimos dados salvos."
        : token ? "Sincronizado com o Garmin." : feito.geradoEm
        ? "Dados recarregados. Eles atualizam sozinhos a cada 30 minutos."
        : "Plano recarregado. Os dados do Garmin ainda não foram publicados.");
    } catch (e) {
      estado("erro");
      ctx.aviso(e instanceof ErroSync ? e.message : "Não deu para sincronizar. Confira a conexão e tente de novo.");
    }
  }

  aplicarTema(temaSalvo(armazem));

  /** Linha de comando no topo: mostra onde você está e leva o botão de tema. */
  function linhaDeComando(comando: string, animar: boolean) {
    const cmd = h("span", { class: "term-cmd" }, animar ? "" : comando);
    if (animar) digitar(cmd, comando);
    const escuro = temaSalvo(armazem) === "escuro";
    return h("div", { class: "term" },
      h("div", { class: "term-linha", "aria-hidden": "true" },
        h("span", { class: "term-prompt" }, "avoc:~$ "), cmd, h("span", { class: "term-cursor" })),
      botaoSync(ctx),
      h("button", {
        class: "botao-tema", type: "button",
        "aria-label": escuro ? "Mudar para o tema dia" : "Mudar para o tema noite",
        onclick: () => { alternarTema(armazem); desenhar(true); },
      }, svg(escuro ? ICONE.sol : ICONE.lua), escuro ? "dia" : "noite"),
    );
  }

  let ultimaRota = "";
  function desenhar(manterRolagem = false) {
    const rota = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    const [nome, arg] = rota.split("/");
    let tela: HTMLElement;
    if (nome === "treino" && arg) tela = telaTreino(ctx, arg);
    else if (nome === "historico") tela = telaHistorico(ctx);
    else if (nome === "ajustes") tela = telaAjustes(ctx);
    else if (nome === "forma") tela = telaForma(ctx);
    else if (nome === "semana" && /^\d{4}-\d{2}-\d{2}$/.test(arg ?? "")) tela = telaSemana(ctx, arg);
    else tela = telaSemana(ctx);

    const mesmaTela = manterRolagem && rota === ultimaRota;
    const animar = !mesmaTela && !semMovimento();
    const comando = nome === "treino" && arg ? `cat ${arg.replace(/^\d{4}-\d{2}-\d{2}-/, "")}`
      : nome === "historico" ? "historico"
      : nome === "ajustes" ? "ajustes"
      : nome === "forma" ? "forma"
      : `semana ${inicioDaSemana(nome === "semana" && arg ? arg : ctx.hoje(), ctx.inicio())}`;
    tela.prepend(linhaDeComando(comando, animar));
    if (animar) {
      // as linhas da tela "imprimem" em sequência (ver .entrada no CSS)
      tela.classList.add("entrada");
      const linhas = tela.querySelectorAll<HTMLElement>(
        ":scope > :not(.term):not(.dias):not(.passos):not(.mostradores), .dias > .dia, .tela-treino > .passos > li, .semanas > li, .mostradores > li");
      linhas.forEach((el, i) => { el.classList.add("imprime"); el.style.setProperty("--i", String(Math.min(i, 14))); });
    }

    const y = window.scrollY;
    // preserva o estado aberto do bloco "Como importar" ao redesenhar
    const abertos = [...raiz.querySelectorAll("details[open]")].map((d) => d.className);
    raiz.replaceChildren(tela, abas(nome ?? "", ctx.hoje()), toast);
    if (mesmaTela) {
      raiz.querySelectorAll("details").forEach((d) => { if (abertos.includes(d.className)) d.open = true; });
      window.scrollTo(0, y);
    } else {
      window.scrollTo(0, 0);
      if (!nome) document.querySelector(".dia-hoje")?.scrollIntoView({ block: "center" });
    }
    ultimaRota = rota;
    const h1 = tela.querySelector("h1")?.textContent;
    document.title = h1 ? `${h1} · Treinos` : "Treinos";
  }

  window.addEventListener("hashchange", () => desenhar());
  // virada do dia com o app aberto ou voltando do segundo plano
  let dia = ctx.hoje();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && ctx.hoje() !== dia) { dia = ctx.hoje(); desenhar(true); }
  });
  desenhar();
}

iniciar();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((e) => console.warn("SW", e));
  });
}
