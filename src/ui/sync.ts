/** Botão Sync da linha de comando e o texto "dados de HH:MM". */
import { FUSO } from "../semana/datas";
import type { Contexto } from "./contexto";
import { h, svg } from "./dom";
import { ICONE } from "./icones";

/** "14:30" se for de hoje, "30 nov 14:30" se for de outro dia (fuso do app). */
export function horaDosDados(iso: string | null, agora = new Date()): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dia = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  if (dia(d) === dia(agora)) return hora;
  const data = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "numeric", month: "short" }).format(d).replace(".", "").replace(" de ", " ");
  return `${data} ${hora}`;
}

export function botaoSync(ctx: Contexto): HTMLElement {
  const { fase, msg } = ctx.sync;
  const hora = horaDosDados(ctx.feito.geradoEm);
  const texto = fase === "sincronizando" ? (msg ?? "sincronizando…") : fase === "erro" ? "erro no sync" : hora ? `dados de ${hora}` : "sync";
  const b = h("button", {
    class: `botao-sync sync-${fase}`, type: "button", disabled: fase === "sincronizando",
    "aria-label": fase === "sincronizando" ? "Sincronizando" : "Sincronizar agora",
    onclick: () => void ctx.sincronizar(),
  }, svg(ICONE.sync), h("span", { role: "status", "aria-live": "polite" }, texto));
  return b;
}
