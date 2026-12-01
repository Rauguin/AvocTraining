import type { Plano, Treino } from "../dados/esquema";
import type { Marcacoes, Armazem } from "../estado/marcacoes";
import type { InicioSemana } from "../semana/datas";
import type { Atividade, Feito } from "../feito/esquema";
import { situacaoDoTreino, type Situacao } from "../feito/situacao";

import type { Edicao } from "../edicao/aplicar";
import type { Pendente } from "../estado/pendente";

export type EstadoSync = { fase: "parado" | "sincronizando" | "erro"; msg?: string };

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
  /** resumo do executado (feito.json); vazio quando ainda não há sync */
  feito: Feito;
  /** atividade pareada com o treino, se houver */
  atividadeDe: (treinoId: string) => Atividade | undefined;
  /** atividades do dia sem treino no plano */
  extrasDoDia: (data: string) => Atividade[];
  atividadesDoDia: (data: string) => Atividade[];
  /** estado final do treino: marcação manual OU atividade pareada */
  situacao: (t: Treino) => Situacao;
  /** o plano como JSON bruto (publicado + edições pendentes), base das edições */
  planoJson: unknown;
  /** edições gravadas no repositório e ainda não publicadas no site */
  pendentes: Pendente[];
  pendenteDe: (treinoId: string) => Pendente | undefined;
  /** há token do GitHub guardado neste aparelho? (sem ele não há edição pelo app) */
  temToken: () => boolean;
  /** valida, grava no repositório e acompanha a publicação; lança ErroSync com mensagem pronta */
  gravarEdicao: (e: Edicao) => Promise<void>;
  descartarPendente: (treinoId: string) => void;
  todosExtras: () => Atividade[];
  sync: EstadoSync;
  sincronizar: () => Promise<void>;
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

export function indexarFeito(feito: Feito, porId: Map<string, Treino>) {
  const porTreino = new Map<string, Atividade>();
  const porData = new Map<string, Atividade[]>();
  for (const a of feito.atividades) {
    // treino que saiu do plano: a atividade volta a ser "extra"
    if (a.treino && porId.has(a.treino) && !porTreino.has(a.treino)) porTreino.set(a.treino, a);
    porData.set(a.data, [...(porData.get(a.data) ?? []), a]);
  }
  const atividadesDoDia = (d: string) => porData.get(d) ?? [];
  const ehExtra = (a: Atividade) => !a.treino || porTreino.get(a.treino) !== a;
  return {
    todosExtras: () => feito.atividades.filter(ehExtra),
    atividadeDe: (id: string) => porTreino.get(id),
    atividadesDoDia,
    extrasDoDia: (d: string) => atividadesDoDia(d).filter(ehExtra),
  };
}

export function fazerSituacao(ctx: Pick<Contexto, "atividadeDe" | "marcacoes" | "hoje">) {
  return (t: Treino) => situacaoDoTreino(t, ctx.atividadeDe(t.id), ctx.marcacoes.feito(t.id), ctx.hoje());
}
