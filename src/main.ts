import "@fontsource/vt323/latin-400.css";
import "./estilo.css";
import { validarPlano, type Plano } from "./dados/esquema";
import { abrirArmazem, lerPrefs, Marcacoes } from "./estado/marcacoes";
import { dataCurta, hojeISO, inicioDaSemana, nomeDiaCurto } from "./semana/datas";
import { fazerSituacao, indexar, indexarFeito, type Contexto } from "./ui/contexto";
import { FEITO_VAZIO, lerFeito, type Feito } from "./feito/esquema";
import { telaForma } from "./ui/forma";
import { botaoSync } from "./ui/sync";
import { aguardarCommit, dispararEAguardar, editarPlano, ErroSync, lerToken } from "./sync/github";
import { deveSincronizar, lerUltimaTentativa, marcarTentativa } from "./sync/auto";
import { telaExtra } from "./ui/extra";
import { telaEditar } from "./ui/editar";
import { aplicarEdicao, mensagemDoCommit, type Edicao } from "./edicao/aplicar";
import { serializarPlano } from "./dados/formato";
import { adicionarPendente, descartarPendentes, marcarErro, sobrepor } from "./estado/pendente";
import { h, svg } from "./ui/dom";
import { ICONE } from "./ui/icones";
import { telaSemana } from "./ui/semana";
import { telaTreino } from "./ui/treino";
import { telaHistorico } from "./ui/historico";
import { telaAjustes } from "./ui/ajustes";
import { alternarTema, aplicarTema, temaSalvo } from "./ui/tema";

const raiz = document.getElementById("app")!;

async function carregarPlano(): Promise<{ plano: Plano; json: unknown } | { erro: string; detalhes?: string[] }> {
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
  return { plano: v.plano, json };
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
    item("#/", 1, "semana", rota === "" || ["semana", "treino", "extra", "editar"].includes(rota)),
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
    sincronizar: () => sincronizar(),
    redesenhar: () => desenhar(true),
    aviso: (m) => {
      toast.textContent = m;
      toast.classList.add("visivel");
      clearTimeout(timerToast);
      timerToast = window.setTimeout(() => toast.classList.remove("visivel"), 2500);
    },
  } as Contexto;
  ctx.situacao = fazerSituacao(ctx);

  /** Troca o plano e o feito em uso (na abertura, a cada sync e a cada edição). */
  let publicado = { json: r.json, plano: r.plano };
  function usar(pub: { json: unknown; plano: Plano }, feito: Feito) {
    publicado = pub;
    // edições gravadas e ainda não publicadas ficam por cima do plano do site
    const s = sobrepor(armazem, pub.json, pub.plano);
    let json = pub.json;
    for (const p of s.pendentes) { const a = aplicarEdicao(json, p.edicao); if (a.ok) json = a.json; }
    Object.assign(ctx, { plano: s.plano, planoJson: json, pendentes: s.pendentes, feito }, indexar(s.plano));
    Object.assign(ctx, indexarFeito(feito, ctx.porId));
  }
  ctx.pendenteDe = (id) => ctx.pendentes.find((p) => p.edicao.id === id);
  ctx.temToken = () => !!lerToken(armazem);
  ctx.descartarPendente = (id) => { descartarPendentes(armazem, id); usar(publicado, ctx.feito); desenhar(true); };
  usar(publicado, feitoInicial);

  async function recarregar(): Promise<Feito> {
    const [novo, feito] = await Promise.all([carregarPlano(), carregarFeito()]);
    if ("erro" in novo) throw new ErroSync("Sem conexão: não deu para recarregar os dados.");
    usar(novo, feito);
    return feito;
  }

  /**
   * Grava uma edição: valida aqui, lê o plano fresco no GitHub, aplica nele, valida de novo e faz o commit.
   * O commit dispara o deploy, que publica o site e manda o treino ao intervals.icu; o app acompanha em segundo plano.
   */
  ctx.gravarEdicao = async (e: Edicao) => {
    const token = lerToken(armazem);
    if (!token) throw new ErroSync("Falta o token do GitHub. Guarde um em Ajustes › edição pelo app.");
    const travas = { feito: (id: string) => { const t = ctx.porId.get(id); return !!t && ctx.situacao(t).feito; } };
    const local = aplicarEdicao(ctx.planoJson, e, travas);
    if (!local.ok) throw new ErroSync(local.erros.join(" "));
    // como no `npm run validar`: o treino editado tem de gerar um arquivo de treino válido
    try {
      const { treinoParaFit } = await import("./fit/converter");
      treinoParaFit(local.plano.treinos.find((t) => t.id === e.id)!, local.plano.config.piscinaPadrao);
    } catch { throw new ErroSync("O treino editado não gera um arquivo de treino válido. Avise o Claude."); }
    const commit = await editarPlano(token, (texto) => {
      const fresco = aplicarEdicao(JSON.parse(texto), e, travas);
      if (!fresco.ok) throw new ErroSync(fresco.erros.join(" "));
      const novo = serializarPlano(fresco.json);
      if (novo === texto) throw new ErroSync("Nada mudou: o plano no GitHub já está assim. Toque em sync.");
      return { texto: novo, mensagem: mensagemDoCommit(e) };
    });
    adicionarPendente(armazem, { edicao: e, criadaEm: new Date().toISOString(), commit });
    usar(publicado, ctx.feito);
    desenhar(true);
    void aguardarCommit(token, commit).then(async () => {
      await recarregar();
      desenhar(true);
      ctx.aviso("Publicado: a edição já está no site e foi enviada ao intervals.icu.");
    }).catch((erro) => {
      marcarErro(armazem, commit, erro instanceof ErroSync ? erro.message : "falha ao acompanhar a publicação");
      usar(publicado, ctx.feito);
      desenhar(true);
      ctx.aviso("A edição foi gravada, mas a publicação não foi confirmada. Toque em sync daqui a pouco.");
    });
  };

  /**
   * Botão Sync. Sempre recarrega plano.json e feito.json. Com token do GitHub guardado em Ajustes,
   * antes dispara a atualização e espera o site novo; sem token, os dados chegam sozinhos pelo agendamento.
   */
  async function sincronizar(automatico = false) {
    if (ctx.sync.fase === "sincronizando") return;
    const estado = (fase: Contexto["sync"]["fase"], msg?: string) => { ctx.sync = { fase, msg }; redesenharSemAtrapalhar(); };
    const avisar = (m: string) => { if (!automatico) ctx.aviso(m); };
    const token = lerToken(armazem);
    try {
      if (token) {
        estado("sincronizando", "atualizando no github…");
        await dispararEAguardar(token);
      } else estado("sincronizando");
      const feito = await recarregar();
      estado("parado");
      avisar(navigator.onLine === false ? "Sem conexão: mostrando os últimos dados salvos."
        : token ? "Sincronizado com o Garmin." : feito.geradoEm
        ? "Recarregado o que já foi publicado. Sem token neste aparelho, o sync não busca dados novos: eles chegam sozinhos, em geral em até 1 hora."
        : "Plano recarregado. Os dados do Garmin ainda não foram publicados.");
    } catch (e) {
      estado("erro");
      avisar(e instanceof ErroSync ? e.message : "Não deu para sincronizar. Confira a conexão e tente de novo.");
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
    else if (nome === "extra" && arg) tela = telaExtra(ctx, arg);
    else if (nome === "editar" && arg) tela = telaEditar(ctx, arg);
    else if (nome === "semana" && /^\d{4}-\d{2}-\d{2}$/.test(arg ?? "")) tela = telaSemana(ctx, arg);
    else tela = telaSemana(ctx);

    const mesmaTela = manterRolagem && rota === ultimaRota;
    const animar = !mesmaTela && !semMovimento();
    const comando = nome === "treino" && arg ? `cat ${arg.replace(/^\d{4}-\d{2}-\d{2}-/, "")}`
      : nome === "historico" ? "historico"
      : nome === "ajustes" ? "ajustes"
      : nome === "forma" ? "forma"
      : nome === "extra" && arg ? `cat extra-${(ctx.feito.atividades.find((a) => a.id === arg)?.esporte ?? "atividade")}`
      : nome === "editar" && arg ? `vi ${arg.replace(/^\d{4}-\d{2}-\d{2}-/, "")}`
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

  /** Redesenha por causa do sync, mas não por cima de quem está digitando (o redesenho apagaria o campo). */
  function redesenharSemAtrapalhar() {
    const foco = document.activeElement;
    const digitando = foco instanceof HTMLInputElement || foco instanceof HTMLSelectElement || foco instanceof HTMLTextAreaElement;
    const editando = location.hash.startsWith("#/editar/");
    if (!digitando && !editando) desenhar(true);
  }

  /** Com token neste aparelho e dados com mais de 30 minutos, busca os dados novos sem esperar o toque. */
  function sincronizarSeVelho() {
    const agora = Date.now();
    if (!deveSincronizar({ temToken: ctx.temToken(), online: navigator.onLine !== false, geradoEm: ctx.feito.geradoEm, ultimaTentativa: lerUltimaTentativa(armazem), agora })) return;
    marcarTentativa(armazem, agora);
    void sincronizar(true);
  }

  window.addEventListener("hashchange", () => desenhar());
  // virada do dia com o app aberto ou voltando do segundo plano
  let dia = ctx.hoje();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && ctx.hoje() !== dia) { dia = ctx.hoje(); desenhar(true); }
    if (document.visibilityState === "visible") sincronizarSeVelho();
  });
  desenhar();
  sincronizarSeVelho();
}

iniciar();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((e) => console.warn("SW", e));
  });
}
