/**
 * Converte um treino no texto de treino do intervals.icu (campo "description").
 * Usado no lugar do .fit para manter alvos absolutos (ritmo, watts, bpm) e passos livres sem alvo.
 * Sintaxe: https://forum.intervals.icu/t/workout-builder-syntax-quick-guide/123701
 */
import type { Alvo, PassoSimples, Treino } from "../dados/esquema";
import { NOME_PADRAO } from "../fit/nomes";

export function textoDuracaoIcu(seg: number): string {
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  return (h ? `${h}h` : "") + (m ? `${m}m` : "") + (s ? `${s}s` : "") || "0s";
}

export function textoDistanciaIcu(metros: number, esporte: Treino["esporte"]): string {
  if (esporte === "natacao" || metros < 1000) return `${metros}mtr`;
  return `${+(metros / 1000).toFixed(3)}km`;
}

export function textoAlvoIcu(a: Alvo | undefined): string {
  if (!a) return "";
  switch (a.tipo) {
    case "livre":
    case "nado": // o intervals.icu ainda não tem estilo de nado; o nome do passo leva a informação
      return "";
    case "ritmo":
      return `${a.de}/km-${a.ate}/km Pace`;
    case "fc":
      if ("zona" in a) return a.ateZona && a.ateZona !== a.zona ? `Z${a.zona}-Z${a.ateZona} HR` : `Z${a.zona} HR`;
      return `${a.de}-${a.ate}bpm HR`;
    case "potencia":
      if ("zona" in a) return a.ateZona && a.ateZona !== a.zona ? `Z${a.zona}-Z${a.ateZona}` : `Z${a.zona}`;
      return a.unidade === "watts" ? `${a.de}-${a.ate}w` : `${a.de}-${a.ate}%`;
    case "cadencia":
      return `${a.de}-${a.ate}rpm`;
  }
}

/** Texto antes da duração vira a dica do passo; números ali confundiriam o leitor do intervals.icu. */
function dica(p: PassoSimples): string {
  const nome = (p.nome ?? NOME_PADRAO[p.tipo]).replace(/[0-9%:/'"-]/g, " ").replace(/\s+/g, " ").trim();
  return nome;
}

function linha(t: Treino, p: PassoSimples): string {
  const d = p.duracao;
  const dur = "tempo" in d ? textoDuracaoIcu(d.tempo) : "distancia" in d ? textoDistanciaIcu(d.distancia, t.esporte) : "1m";
  // botão lap: o intervals.icu exige uma duração nominal; "press lap" faz o passo só terminar no lap
  const lap = "botaoLap" in d ? "press lap" : "";
  return ["-", dica(p), dur, textoAlvoIcu(p.alvo), lap].filter(Boolean).join(" ");
}

const SECAO: Partial<Record<PassoSimples["tipo"], string>> = { aquecimento: "Warmup", desaquecimento: "Cooldown" };

export function treinoParaTextoIcu(t: Treino, piscinaPadrao = 25): string {
  const blocos: string[][] = [];
  let atual: string[] | null = null;
  let secaoAtual = "";
  for (const p of t.passos) {
    if (p.tipo === "repeticao") {
      blocos.push([`Main Set ${p.vezes}x`, ...p.passos.map((q) => linha(t, q))]);
      atual = null; secaoAtual = "";
      continue;
    }
    const secao = SECAO[p.tipo] ?? "Main Set";
    if (!atual || secao !== secaoAtual) {
      atual = [secao];
      blocos.push(atual);
      secaoAtual = secao;
    }
    atual.push(linha(t, p));
  }
  const cab = t.esporte === "natacao" ? `Pool length: ${t.piscina ?? piscinaPadrao}m\n\n` : "";
  return cab + blocos.map((b) => b.join("\n")).join("\n\n");
}
