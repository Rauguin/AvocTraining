import type { Alvo, Duracao, Equipamento, PassoSimples, Treino } from "../dados/esquema";
import { formatarDistancia } from "../semana/resumo";
import { NOME_PADRAO } from "../fit/nomes";

const ESTILO: Record<string, string> = {
  crawl: "crawl", costas: "costas", peito: "peito", borboleta: "borboleta", educativo: "educativo", misto: "misto", medley: "medley",
};
export const EQUIPAMENTO: Record<Equipamento, string> = {
  nadadeira: "nadadeira", prancha: "prancha", palmar: "palmar", flutuador: "flutuador", snorkel: "snorkel",
};

export function textoDuracao(d: Duracao, esporte: Treino["esporte"]): string {
  if ("tempo" in d) {
    const m = Math.floor(d.tempo / 60), s = d.tempo % 60;
    if (m === 0) return `${s} s`;
    return s ? `${m}:${String(s).padStart(2, "0")} min` : `${m} min`;
  }
  if ("distancia" in d) return formatarDistancia(d.distancia, esporte);
  return "até apertar lap";
}

export function textoAlvo(a: Alvo | undefined): string {
  if (!a || a.tipo === "livre") return "";
  switch (a.tipo) {
    case "ritmo": return `${a.de}–${a.ate} /km`;
    case "fc": return "zona" in a ? `FC zona ${a.zona}` : `FC ${a.de}–${a.ate} bpm`;
    case "potencia":
      if ("zona" in a) return `potência zona ${a.zona}`;
      return a.unidade === "watts" ? `${a.de}–${a.ate} W` : `${a.de}–${a.ate}% FTP`;
    case "cadencia": return `${a.de}–${a.ate} rpm`;
    case "nado": return ESTILO[a.estilo];
  }
}

export const nomePasso = (p: PassoSimples) => p.nome ?? NOME_PADRAO[p.tipo];
