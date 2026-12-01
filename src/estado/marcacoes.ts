/** Marcações de "feito" guardadas no aparelho (localStorage), com backup em JSON. */
import { juntarVo2, lerVo2 } from "./vo2";

const CHAVE = "treinos:feitos:v1";
const CHAVE_PREFS = "treinos:prefs:v1";

export interface Prefs { inicioDaSemana?: "segunda" | "domingo"; tema?: "escuro" | "claro" }
export type Feitos = Record<string, string>; // id → ISO de quando marcou

export interface Armazem { getItem(k: string): string | null; setItem(k: string, v: string): void }

function memoria(): Armazem {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

/** Testa o localStorage de verdade (Safari em modo privado pode lançar erro). */
export function abrirArmazem(): { armazem: Armazem; persistente: boolean } {
  try {
    const ls = window.localStorage;
    const k = "__teste__";
    ls.setItem(k, "1");
    ls.removeItem(k);
    return { armazem: ls, persistente: true };
  } catch {
    return { armazem: memoria(), persistente: false };
  }
}

export class Marcacoes {
  private feitos: Feitos;
  constructor(private armazem: Armazem) {
    this.feitos = Marcacoes.ler(armazem.getItem(CHAVE));
  }
  private static ler(txt: string | null): Feitos {
    if (!txt) return {};
    try {
      const o = JSON.parse(txt);
      if (o && typeof o === "object" && !Array.isArray(o)) {
        const r: Feitos = {};
        for (const [k, v] of Object.entries(o)) if (typeof v === "string") r[k] = v;
        return r;
      }
    } catch { /* ignora dado corrompido */ }
    return {};
  }
  private salvar() {
    try { this.armazem.setItem(CHAVE, JSON.stringify(this.feitos)); } catch { /* cota cheia: segue em memória */ }
  }
  feito(id: string) { return id in this.feitos; }
  quando(id: string): string | undefined { return this.feitos[id]; }
  alternar(id: string, agora = new Date()): boolean {
    if (this.feito(id)) delete this.feitos[id];
    else this.feitos[id] = agora.toISOString();
    this.salvar();
    return this.feito(id);
  }
  todos(): Feitos { return { ...this.feitos }; }

  exportar(agora = new Date()): string {
    return JSON.stringify({ app: "treinos-garmin", versao: 1, exportadoEm: agora.toISOString(), feitos: this.feitos, prefs: lerPrefs(this.armazem), vo2: lerVo2(this.armazem) }, null, 2);
  }
  /** Importa um backup, juntando com o que já existe. Devolve quantas marcações novas entraram. */
  importar(txt: string): number {
    let o: unknown;
    try { o = JSON.parse(txt); } catch { throw new Error("O arquivo não é um JSON válido."); }
    if (!o || typeof o !== "object" || (o as { app?: unknown }).app !== "treinos-garmin")
      throw new Error("Este arquivo não é um backup deste app.");
    const feitos = Marcacoes.ler(JSON.stringify((o as { feitos?: unknown }).feitos ?? {}));
    let novos = 0;
    for (const [k, v] of Object.entries(feitos)) if (!(k in this.feitos)) { this.feitos[k] = v; novos++; }
    this.salvar();
    const prefs = (o as { prefs?: Prefs }).prefs;
    if (prefs && typeof prefs === "object") salvarPrefs(this.armazem, { ...lerPrefs(this.armazem), ...prefs });
    juntarVo2(this.armazem, (o as { vo2?: unknown }).vo2);
    return novos;
  }
}

export function lerPrefs(a: Armazem): Prefs {
  try {
    const o = JSON.parse(a.getItem(CHAVE_PREFS) ?? "{}");
    const p: Prefs = {};
    if (o.inicioDaSemana === "segunda" || o.inicioDaSemana === "domingo") p.inicioDaSemana = o.inicioDaSemana;
    if (o.tema === "escuro" || o.tema === "claro") p.tema = o.tema;
    return p;
  } catch { return {}; }
}
export function salvarPrefs(a: Armazem, p: Prefs) {
  try { a.setItem(CHAVE_PREFS, JSON.stringify(p)); } catch { /* ignora */ }
}
