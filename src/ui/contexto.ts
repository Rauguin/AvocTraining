import type { Plano, Treino } from "../dados/esquema";
import type { Marcacoes, Armazem } from "../estado/marcacoes";
import type { InicioSemana } from "../semana/datas";

export interface Contexto {
  plano: Plano;
  marcacoes: Marcacoes;
  armazem: Armazem;
  persistente: boolean;
  hoje: () => string;
  inicio: () => InicioSemana;
  porId: Map<string, Treino>;
  /** treinos de uma data, com partes de combinado em ordem */
  doDia: (data: string) => Treino[];
  redesenhar: () => void;
  aviso: (msg: string) => void;
}

export function indexar(plano: Plano) {
  const porId = new Map(plano.treinos.map((t) => [t.id, t]));
  const porData = new Map<string, Treino[]>();
  for (const t of plano.treinos) {
    const l = porData.get(t.data) ?? [];
    l.push(t);
    porData.set(t.data, l);
  }
  for (const l of porData.values()) {
    // combinados juntos e em ordem; mantém a ordem do arquivo para o resto
    const pos = new Map(l.map((t, i) => [t, i]));
    const chave = (t: Treino) => {
      if (!t.combinado) return [pos.get(t)!, 0];
      const primeiro = l.findIndex((x) => x.combinado?.grupo === t.combinado!.grupo);
      return [primeiro, t.combinado.ordem];
    };
    l.sort((a, b) => { const [a1, a2] = chave(a), [b1, b2] = chave(b); return a1 - b1 || a2 - b2; });
  }
  return { porId, doDia: (d: string) => porData.get(d) ?? [] };
}
