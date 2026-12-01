import type { Contexto } from "./contexto";
import { h } from "./dom";

const ROTAS = {
  A: { titulo: "Garmin Connect no Safari", passos: [
    "Baixe o arquivo (fica em Arquivos › Downloads).",
    "No Safari, abra connect.garmin.com e entre na conta.",
    "Treino e planejamento › Treinos › Importar, e escolha o arquivo .fit.",
    "Salve, toque em “Enviar para o dispositivo” e sincronize o Fênix 5X pelo app.",
  ] },
  B: { titulo: "App Garmin Connect", passos: [
    "Toque em Compartilhar e escolha o Garmin Connect.",
    "Salve o treino e envie para o Fênix 5X.",
  ] },
  C: { titulo: "Cabo USB", passos: [
    "Baixe o arquivo e passe para o computador (AirDrop, iCloud ou e-mail).",
    "Ligue o Fênix 5X no computador pelo cabo.",
    "Copie o .fit para a pasta GARMIN/NewFiles do relógio.",
    "Desconecte: o treino aparece em Treinos no relógio.",
  ] },
  D: { titulo: "automático pelo intervals.icu", passos: [
    "Não precisa baixar nada: a cada atualização do plano, os treinos de hoje em diante vão para o intervals.icu.",
    "O intervals.icu manda ao Garmin Connect os treinos dos próximos 7 dias, mais ou menos.",
    "Abra o app Garmin Connect para sincronizar o Fênix 5X; o treino aparece no calendário e em Meus treinos.",
    "Se faltar algum, o botão Baixar acima gera o arquivo para importar por cabo USB.",
  ] },
} as const;

export function blocoImportacao(ctx: Contexto): HTMLElement {
  const rota = ctx.plano.config.rotaImportacao;
  const lista = (k: keyof typeof ROTAS) => h("ol", {}, ROTAS[k].passos.map((p) => h("li", {}, p)));
  if (rota) {
    return h("details", { class: "importar", open: true },
      h("summary", {}, `Como importar: ${ROTAS[rota].titulo}`),
      lista(rota),
      h("p", { class: "nota" }, "No Fênix 5X: escolha o esporte, segure o botão UP (menu) › Treinamento › Meus treinos."),
    );
  }
  return h("details", { class: "importar" },
    h("summary", {}, "Como importar"),
    h("p", { class: "nota" }, "A rota ainda não foi confirmada no seu aparelho. Teste nesta ordem e conte ao Claude qual funcionou:"),
    (["A", "B", "C"] as const).map((k) => h("section", {}, h("h3", {}, `${k}. ${ROTAS[k].titulo}`), lista(k))),
    h("p", { class: "nota" }, "No Fênix 5X: escolha o esporte, segure o botão UP (menu) › Treinamento › Meus treinos."),
  );
}
