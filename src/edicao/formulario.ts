/** Apoio da tela de edição: leitura dos campos digitados e o resumo do que muda. Lógica pura. */
import type { Esporte, Treino } from "../dados/esquema";
import { dataCurta, nomeDiaCurto } from "../semana/datas";
import { formatarDistancia } from "../semana/resumo";
import { NOME_PADRAO } from "../fit/nomes";

/** "20" → 1200 s; "20:30" → 1230 s; "1:30:00" → 5400 s. Devolve null se não der para ler. */
export function lerTempo(txt: string): number | null {
  const t = txt.trim();
  if (!/^\d{1,3}(:[0-5]?\d){0,2}$/.test(t)) return null;
  const p = t.split(":").map(Number);
  const seg = p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
  return seg > 0 ? seg : null;
}
/** Segundos → "min:seg" (os minutos podem passar de 59: 5400 s → "90:00"). */
export function escreverTempo(seg: number): string {
  return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`;
}
/** Distância digitada → metros. Corrida e bike em km ("5,5"), natação em metros ("400"). */
export function lerDistancia(txt: string, esporte: Esporte): number | null {
  const t = txt.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t);
  const m = esporte === "natacao" ? v : Math.round(v * 1000);
  return m > 0 && Number.isFinite(m) ? m : null;
}
export function escreverDistancia(metros: number, esporte: Esporte): string {
  return esporte === "natacao" ? String(metros) : String(+(metros / 1000).toFixed(3)).replace(".", ",");
}
export const unidadeDistancia = (esporte: Esporte) => (esporte === "natacao" ? "m" : "km");

const dia = (iso: string) => `${nomeDiaCurto(iso)} ${dataCurta(iso)}`;
const tempoLegivel = (seg: number) => (seg % 60 ? `${escreverTempo(seg)} min` : `${seg / 60} min`);

/** Lista legível do que muda entre o treino original e o editado: "data: qui 3 dez → sex 4 dez". */
export function resumoDasMudancas(antes: Treino, depois: Treino): string[] {
  const r: string[] = [];
  if (antes.data !== depois.data) r.push(`data: ${dia(antes.data)} → ${dia(depois.data)}`);
  if (antes.titulo !== depois.titulo) r.push(`título: ${antes.titulo} → ${depois.titulo}`);
  if ((antes.resumo ?? "") !== (depois.resumo ?? "")) r.push(depois.resumo ? `resumo: ${depois.resumo}` : "resumo: apagado");
  const dur = (d: Treino["passos"][number] extends infer P ? P extends { duracao: infer D } ? D : never : never) =>
    "tempo" in d ? tempoLegivel(d.tempo) : "distancia" in d ? formatarDistancia(d.distancia, antes.esporte) : "até o lap";
  antes.passos.forEach((p, i) => {
    const q = depois.passos[i];
    if (!q) return;
    if (p.tipo === "repeticao" && q.tipo === "repeticao") {
      if (p.vezes !== q.vezes) r.push(`passo ${i + 1}: ${p.vezes}× → ${q.vezes}×`);
      p.passos.forEach((pp, j) => {
        const qq = q.passos[j];
        if (qq && JSON.stringify(pp.duracao) !== JSON.stringify(qq.duracao)) r.push(`passo ${i + 1}.${j + 1} (${pp.nome ?? NOME_PADRAO[pp.tipo]}): ${dur(pp.duracao)} → ${dur(qq.duracao)}`);
      });
    } else if (p.tipo !== "repeticao" && q.tipo !== "repeticao" && JSON.stringify(p.duracao) !== JSON.stringify(q.duracao)) {
      r.push(`passo ${i + 1} (${p.nome ?? NOME_PADRAO[p.tipo]}): ${dur(p.duracao)} → ${dur(q.duracao)}`);
    }
  });
  return r;
}

/** As durações mudaram e o título ficou igual? (o título costuma citar a distância: "Rodagem 6 km") */
export function tituloPodeEstarVelho(antes: Treino, depois: Treino): boolean {
  return antes.titulo === depois.titulo && JSON.stringify(antes.passos) !== JSON.stringify(depois.passos);
}
