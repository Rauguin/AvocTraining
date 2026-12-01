import { ritmoEmSegundos, type Esporte, type PassoSimples, type Treino } from "../dados/esquema";

export interface Totais {
  /** segundos com duração conhecida (tempo, ou distância convertida por alvo de ritmo) */
  segundos: number;
  /** metros com distância conhecida (distância, ou tempo convertido por alvo de ritmo) */
  metros: number;
  /** há passos de botão lap (duração desconhecida) */
  temAberto: boolean;
}

function achatar(t: Treino): PassoSimples[] {
  const r: PassoSimples[] = [];
  for (const p of t.passos) {
    if (p.tipo === "repeticao") for (let i = 0; i < p.vezes; i++) r.push(...p.passos);
    else r.push(p);
  }
  return r;
}

/** Ritmo médio do alvo (s/km), se houver. */
function ritmoMedio(p: PassoSimples): number | null {
  if (p.alvo?.tipo !== "ritmo") return null;
  return (ritmoEmSegundos(p.alvo.de) + ritmoEmSegundos(p.alvo.ate)) / 2;
}

/** Totais estimados de um treino. Só converte tempo↔distância na corrida, quando o passo tem alvo de ritmo. */
export function totaisDoTreino(t: Treino): Totais {
  const tot: Totais = { segundos: 0, metros: 0, temAberto: false };
  for (const p of achatar(t)) {
    const d = p.duracao;
    const ritmo = t.esporte === "corrida" ? ritmoMedio(p) : null;
    if ("tempo" in d) {
      tot.segundos += d.tempo;
      if (ritmo) tot.metros += (d.tempo / ritmo) * 1000;
    } else if ("distancia" in d) {
      // descanso na natação não soma distância (não existe), demais somam
      tot.metros += d.distancia;
      if (ritmo) tot.segundos += (d.distancia / 1000) * ritmo;
    } else if (p.tipo !== "descanso") tot.temAberto = true;
  }
  return tot;
}

export function formatarTempo(seg: number): string {
  const min = Math.round(seg / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}
export function formatarDistancia(m: number, esporte: Esporte): string {
  if (esporte === "natacao") return `${Math.round(m).toLocaleString("pt-BR")} m`;
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

/** Texto curto: "≈ 50 min · 8 km". */
export function textoTotais(tot: Totais, esporte: Esporte): string {
  const partes: string[] = [];
  // na natação a distância é o que importa; o tempo conhecido seria só o dos descansos
  const mostrarTempo = tot.segundos > 0 && !(esporte === "natacao" && tot.metros > 0);
  if (mostrarTempo) partes.push(formatarTempo(tot.segundos));
  if (tot.metros > 0) partes.push(formatarDistancia(tot.metros, esporte));
  if (!partes.length) return tot.temAberto ? "duração livre" : "";
  return (tot.temAberto ? "≈ " : "") + partes.join(" · ") + (tot.temAberto ? " +" : "");
}

/** Resumo por esporte de um conjunto de treinos (R11). */
export function totaisPorEsporte(treinos: Treino[]): Map<Esporte, Totais & { qtd: number }> {
  const m = new Map<Esporte, Totais & { qtd: number }>();
  for (const t of treinos) {
    const tt = totaisDoTreino(t);
    const acc = m.get(t.esporte) ?? { segundos: 0, metros: 0, temAberto: false, qtd: 0 };
    acc.segundos += tt.segundos; acc.metros += tt.metros; acc.temAberto ||= tt.temAberto; acc.qtd++;
    m.set(t.esporte, acc);
  }
  return m;
}

/** Ritmo a partir da velocidade média (m/s): "5:58 /km" na corrida, "1:52 /100 m" na natação, km/h na bike. */
export function formatarVelocidade(ms: number, esporte: Esporte | "outro"): string {
  if (!(ms > 0)) return "";
  if (esporte === "bike" || esporte === "outro") return `${(ms * 3.6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km/h`;
  const base = esporte === "natacao" ? 100 : 1000;
  const seg = Math.round(base / ms);
  return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")} ${esporte === "natacao" ? "/100 m" : "/km"}`;
}
