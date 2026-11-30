import "./estilo.css";
import { validarPlano, type Plano } from "./dados/esquema";
import { abrirArmazem, lerPrefs, Marcacoes } from "./estado/marcacoes";
import { hojeISO } from "./semana/datas";
import { indexar, type Contexto } from "./ui/contexto";
import { h, svg } from "./ui/dom";
import { ICONE } from "./ui/icones";
import { telaSemana } from "./ui/semana";
import { telaTreino } from "./ui/treino";
import { telaHistorico } from "./ui/historico";
import { telaAjustes } from "./ui/ajustes";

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

function telaErro(msg: string, detalhes?: string[]) {
  raiz.replaceChildren(h("main", { class: "tela" },
    h("div", { class: "alerta" }, h("p", {}, msg), detalhes?.length ? h("ul", {}, detalhes.map((d) => h("li", {}, h("code", {}, d)))) : null),
    h("button", { class: "botao", type: "button", onclick: () => location.reload() }, "Tentar de novo"),
  ));
}

function abas(rota: string) {
  const item = (href: string, nome: string, icone: string, ativo: boolean) =>
    h("a", { href, class: "aba" + (ativo ? " ativa" : ""), "aria-current": ativo ? "page" : undefined }, svg(icone), h("span", {}, nome));
  return h("nav", { class: "abas", "aria-label": "Navegação" },
    item("#/", "Semana", ICONE.semana, rota === "" || rota.startsWith("semana") || rota.startsWith("treino")),
    item("#/historico", "Histórico", ICONE.historico, rota === "historico"),
    item("#/ajustes", "Ajustes", ICONE.ajustes, rota === "ajustes"),
  );
}

async function iniciar() {
  const r = await carregarPlano();
  if ("erro" in r) return telaErro(r.erro, r.detalhes);
  const plano = r.plano;
  const { armazem, persistente } = abrirArmazem();
  const marcacoes = new Marcacoes(armazem);
  const { porId, doDia } = indexar(plano);

  const toast = h("div", { class: "toast", role: "status", "aria-live": "polite" });
  let timerToast: number | undefined;

  const ctx: Contexto = {
    plano, marcacoes, armazem, persistente, porId, doDia,
    hoje: () => hojeISO(),
    inicio: () => lerPrefs(armazem).inicioDaSemana ?? plano.config.inicioDaSemana,
    redesenhar: () => desenhar(true),
    aviso: (m) => {
      toast.textContent = m;
      toast.classList.add("visivel");
      clearTimeout(timerToast);
      timerToast = window.setTimeout(() => toast.classList.remove("visivel"), 2500);
    },
  };

  let ultimaRota = "";
  function desenhar(manterRolagem = false) {
    const rota = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    const [nome, arg] = rota.split("/");
    let tela: HTMLElement;
    if (nome === "treino" && arg) tela = telaTreino(ctx, arg);
    else if (nome === "historico") tela = telaHistorico(ctx);
    else if (nome === "ajustes") tela = telaAjustes(ctx);
    else if (nome === "semana" && /^\d{4}-\d{2}-\d{2}$/.test(arg ?? "")) tela = telaSemana(ctx, arg);
    else tela = telaSemana(ctx);

    const y = window.scrollY;
    // preserva o estado aberto do bloco "Como importar" ao redesenhar
    const abertos = [...raiz.querySelectorAll("details[open]")].map((d) => d.className);
    raiz.replaceChildren(tela, abas(nome ?? ""), toast);
    if (manterRolagem && rota === ultimaRota) {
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
