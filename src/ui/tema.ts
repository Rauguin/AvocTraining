/** Tema da interface: "escuro" (terminal verde sobre preto, padrão) ou "claro". */
import { lerPrefs, salvarPrefs, type Armazem } from "../estado/marcacoes";

export type Tema = "escuro" | "claro";

/** Cor da barra do navegador em cada tema (igual ao --fundo do CSS). */
export const COR_FUNDO: Record<Tema, string> = { escuro: "#000000", claro: "#e9f2e9" };

export function temaSalvo(a: Armazem): Tema {
  return lerPrefs(a).tema ?? "escuro";
}

export function aplicarTema(t: Tema, doc: Document = document) {
  doc.documentElement.dataset.tema = t;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", COR_FUNDO[t]);
}

/** Troca o tema, grava a preferência e devolve o novo. */
export function alternarTema(a: Armazem): Tema {
  const novo: Tema = temaSalvo(a) === "escuro" ? "claro" : "escuro";
  salvarPrefs(a, { ...lerPrefs(a), tema: novo });
  aplicarTema(novo);
  return novo;
}
