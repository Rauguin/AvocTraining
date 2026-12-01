import { Encoder, Profile, type Mesg } from "@garmin/fitsdk";
import { ritmoEmSegundos, type Alvo, type PassoSimples, type Treino, type Estilo, type Equipamento } from "../dados/esquema";

import { NOME_PADRAO } from "./nomes";
export { NOME_PADRAO };

const M = Profile.MesgNum;

export const ESTILO_FIT: Record<Estilo, number> = {
  crawl: 0, costas: 1, peito: 2, borboleta: 3, educativo: 4, misto: 5, medley: 6,
};
export const EQUIPAMENTO_FIT: Record<Equipamento, string> = {
  nadadeira: "swimFins", prancha: "swimKickboard", palmar: "swimPaddles", flutuador: "swimPullBuoy", snorkel: "swimSnorkel",
};
const INTENSIDADE: Record<PassoSimples["tipo"], string> = {
  aquecimento: "warmup", ativo: "active", tiro: "active", recuperacao: "recovery", descanso: "rest", desaquecimento: "cooldown",
};

/** Ritmo em min/km → velocidade em mm/s (unidade crua do FIT). */
export const ritmoParaMmS = (r: string) => Math.round(1_000_000 / ritmoEmSegundos(r));

type CamposPasso = Record<string, unknown>;

function camposAlvo(alvo: Alvo | undefined): CamposPasso {
  if (!alvo || alvo.tipo === "livre") return { targetType: "open" };
  switch (alvo.tipo) {
    case "ritmo": {
      const a = ritmoParaMmS(alvo.de), b = ritmoParaMmS(alvo.ate);
      // low = mais lento, high = mais rápido
      return { targetType: "speed", targetValue: 0, customTargetValueLow: Math.min(a, b), customTargetValueHigh: Math.max(a, b) };
    }
    case "fc":
      if ("zona" in alvo) {
        if (alvo.ateZona && alvo.ateZona !== alvo.zona) return { targetType: "open" }; // FIT não tem faixa de zonas
        return { targetType: "heartRate", targetValue: alvo.zona };
      }
      return { targetType: "heartRate", targetValue: 0, customTargetValueLow: alvo.de + 100, customTargetValueHigh: alvo.ate + 100 };
    case "potencia":
      if ("zona" in alvo) {
        if (alvo.ateZona && alvo.ateZona !== alvo.zona) return { targetType: "open" };
        return { targetType: "power", targetValue: alvo.zona };
      }
      if (alvo.unidade === "watts")
        return { targetType: "power", targetValue: 0, customTargetValueLow: alvo.de + 1000, customTargetValueHigh: alvo.ate + 1000 };
      return { targetType: "power", targetValue: 0, customTargetValueLow: alvo.de, customTargetValueHigh: alvo.ate };
    case "cadencia":
      return { targetType: "cadence", targetValue: 0, customTargetValueLow: alvo.de, customTargetValueHigh: alvo.ate };
    case "nado":
      return { targetType: "swimStroke", targetValue: ESTILO_FIT[alvo.estilo] };
  }
}

function camposDuracao(p: PassoSimples): CamposPasso {
  const d = p.duracao;
  if ("tempo" in d) return { durationType: "time", durationValue: d.tempo * 1000 };
  if ("distancia" in d) return { durationType: "distance", durationValue: Math.round(d.distancia * 100) };
  return { durationType: "open" };
}

/** Lista de mensagens workout_step na ordem do arquivo (útil para testes e para o encoder). */
export function passosFit(treino: Treino): CamposPasso[] {
  const saida: CamposPasso[] = [];
  const simples = (p: PassoSimples): CamposPasso => {
    const c: CamposPasso = {
      messageIndex: saida.length,
      wktStepName: p.nome ?? NOME_PADRAO[p.tipo],
      ...camposDuracao(p),
      ...camposAlvo(p.alvo),
      intensity: INTENSIDADE[p.tipo],
    };
    if (p.equipamento) c.equipment = EQUIPAMENTO_FIT[p.equipamento];
    const faixa = p.alvo && "ateZona" in p.alvo && p.alvo.ateZona && p.alvo.ateZona !== p.alvo.zona
      ? `${p.alvo.tipo === "fc" ? "FC" : "Potência"} Z${p.alvo.zona}-Z${p.alvo.ateZona}` : "";
    const notas = [faixa, p.nota].filter(Boolean).join(" · ");
    if (notas) c.notes = notas;
    return c;
  };
  for (const p of treino.passos) {
    if (p.tipo === "repeticao") {
      const inicio = saida.length;
      for (const q of p.passos) saida.push(simples(q));
      saida.push({ messageIndex: saida.length, durationType: "repeatUntilStepsCmplt", durationValue: inicio, targetValue: p.vezes });
    } else {
      saida.push(simples(p));
    }
  }
  return saida;
}

export function cabecalhoWorkout(treino: Treino, piscinaPadrao: number): CamposPasso {
  const base = { wktName: treino.titulo };
  switch (treino.esporte) {
    case "corrida":
      return { ...base, sport: "running", subSport: "generic" };
    case "bike":
      return { ...base, sport: "cycling", subSport: treino.ambiente === "rolo" ? "indoorCycling" : "road" };
    case "natacao":
      return { ...base, sport: "swimming", subSport: "lapSwimming", poolLength: treino.piscina ?? piscinaPadrao, poolLengthUnit: "metric" };
  }
}

/** Gera o arquivo .FIT (tipo workout) de um treino. */
export function treinoParaFit(treino: Treino, piscinaPadrao = 25, agora = new Date()): Uint8Array {
  const passos = passosFit(treino);
  const enc = new Encoder();
  const msg = (n: number, m: CamposPasso) => enc.onMesg(n, m as Mesg);
  msg(M.FILE_ID, { type: "workout", manufacturer: "development", product: 0, timeCreated: agora, serialNumber: 1234 });
  msg(M.WORKOUT, { ...cabecalhoWorkout(treino, piscinaPadrao), numValidSteps: passos.length });
  for (const p of passos) msg(M.WORKOUT_STEP, p);
  return enc.close();
}

/** Nome de arquivo seguro: data + título sem acentos. */
export function nomeArquivo(treino: Treino): string {
  const slug = treino.titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${treino.data}-${treino.esporte}-${slug || "treino"}.fit`;
}
