import { z } from "zod";

/** Estilos de nado aceitos (ordem igual ao enum swimStroke do FIT). */
export const ESTILOS = ["crawl", "costas", "peito", "borboleta", "educativo", "misto", "medley"] as const;
export const EQUIPAMENTOS = ["nadadeira", "prancha", "palmar", "flutuador", "snorkel"] as const;
export const ESPORTES = ["corrida", "natacao", "bike"] as const;

const ritmoRe = /^\d{1,2}:[0-5]\d$/;

const Duracao = z.union([
  z.object({ tempo: z.number().int().positive().max(24 * 3600) }).strict(),
  z.object({ distancia: z.number().positive().max(500_000) }).strict(),
  z.object({ botaoLap: z.literal(true) }).strict(),
]);

const Livre = z.object({ tipo: z.literal("livre") }).strict();
const Ritmo = z.object({
  tipo: z.literal("ritmo"),
  de: z.string().regex(ritmoRe, "ritmo no formato m:ss"),
  ate: z.string().regex(ritmoRe, "ritmo no formato m:ss"),
}).strict();
const Zona5 = z.number().int().min(1).max(5);
const Fc = z.union([
  z.object({ tipo: z.literal("fc"), zona: Zona5, ateZona: Zona5.optional() }).strict(),
  z.object({ tipo: z.literal("fc"), de: z.number().int().min(40).max(230), ate: z.number().int().min(40).max(230) }).strict(),
]);
const Potencia = z.union([
  z.object({ tipo: z.literal("potencia"), zona: z.number().int().min(1).max(7), ateZona: z.number().int().min(1).max(7).optional() }).strict(),
  z.object({ tipo: z.literal("potencia"), unidade: z.literal("watts"), de: z.number().int().min(1).max(2500), ate: z.number().int().min(1).max(2500) }).strict(),
  z.object({ tipo: z.literal("potencia"), unidade: z.literal("ftp"), de: z.number().int().min(1).max(300), ate: z.number().int().min(1).max(300) }).strict(),
]);
const Cadencia = z.object({ tipo: z.literal("cadencia"), de: z.number().int().min(20).max(200), ate: z.number().int().min(20).max(200) }).strict();
const Nado = z.object({ tipo: z.literal("nado"), estilo: z.enum(ESTILOS) }).strict();

const Alvo = z.union([Livre, Ritmo, Fc, Potencia, Cadencia, Nado]);

export const TIPOS_PASSO = ["aquecimento", "ativo", "tiro", "recuperacao", "descanso", "desaquecimento"] as const;

const PassoSimples = z.object({
  tipo: z.enum(TIPOS_PASSO),
  nome: z.string().min(1).max(60).optional(),
  duracao: Duracao,
  alvo: Alvo.optional(),
  equipamento: z.enum(EQUIPAMENTOS).optional(),
  nota: z.string().max(200).optional(),
}).strict();

const Repeticao = z.object({
  tipo: z.literal("repeticao"),
  vezes: z.number().int().min(2).max(99),
  passos: z.array(PassoSimples).min(1),
}).strict();

const Passo = z.union([Repeticao, PassoSimples]);

const dataRe = /^\d{4}-\d{2}-\d{2}$/;
const DataISO = z.string().regex(dataRe, "data no formato AAAA-MM-DD").refine((s) => {
  const [a, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}, "data inexistente");

const TreinoBase = {
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "id só com letras minúsculas, números e hífen"),
  data: DataISO,
  titulo: z.string().min(1).max(80),
  resumo: z.string().max(200).optional(),
  observacoes: z.string().max(1000).optional(),
  exemplo: z.boolean().optional(),
  /** correção manual do pareamento: id da atividade no intervals.icu */
  atividade: z.string().regex(/^i?\d+$/).optional(),
  combinado: z.object({ grupo: z.string().min(1), ordem: z.number().int().min(1).max(5) }).strict().optional(),
  passos: z.array(Passo).min(1),
};

const Corrida = z.object({ ...TreinoBase, esporte: z.literal("corrida") }).strict();
const Natacao = z.object({ ...TreinoBase, esporte: z.literal("natacao"), piscina: z.number().int().min(10).max(100).optional() }).strict();
const Bike = z.object({ ...TreinoBase, esporte: z.literal("bike"), ambiente: z.enum(["rua", "rolo"]) }).strict();

const Treino = z.discriminatedUnion("esporte", [Corrida, Natacao, Bike]);

const ALVOS_POR_ESPORTE: Record<(typeof ESPORTES)[number], string[]> = {
  corrida: ["livre", "ritmo", "fc"],
  natacao: ["livre", "nado"],
  bike: ["livre", "potencia", "fc", "cadencia"],
};

export const PlanoSchema = z.object({
  versao: z.literal(1),
  config: z.object({
    inicioDaSemana: z.enum(["segunda", "domingo"]).default("segunda"),
    piscinaPadrao: z.number().int().min(10).max(100).default(25),
    relogio: z.string().default("fenix-5x"),
    /** Rota de importação confirmada na Fase 0 (A, B, C ou D). Ausente = ainda não confirmada. */
    rotaImportacao: z.enum(["A", "B", "C", "D"]).optional(),
  }).strict(),
  treinos: z.array(Treino),
}).strict().superRefine((plano, ctx) => {
  const ids = new Set<string>();
  const grupos = new Map<string, { data: string; ordens: Set<number> }>();
  plano.treinos.forEach((t, i) => {
    const caminho = ["treinos", i];
    if (ids.has(t.id)) ctx.addIssue({ code: "custom", path: [...caminho, "id"], message: `id repetido: ${t.id}` });
    ids.add(t.id);

    if (t.combinado) {
      const g = grupos.get(t.combinado.grupo) ?? { data: t.data, ordens: new Set() };
      if (g.data !== t.data) ctx.addIssue({ code: "custom", path: [...caminho, "combinado"], message: `treinos do grupo ${t.combinado.grupo} precisam ser do mesmo dia` });
      if (g.ordens.has(t.combinado.ordem)) ctx.addIssue({ code: "custom", path: [...caminho, "combinado", "ordem"], message: `ordem repetida no grupo ${t.combinado.grupo}` });
      g.ordens.add(t.combinado.ordem);
      grupos.set(t.combinado.grupo, g);
    }

    const piscina = t.esporte === "natacao" ? (t.piscina ?? plano.config.piscinaPadrao) : 0;
    const permitidos = ALVOS_POR_ESPORTE[t.esporte];
    const checar = (p: z.infer<typeof PassoSimples>, path: (string | number)[]) => {
      if (p.alvo && !permitidos.includes(p.alvo.tipo))
        ctx.addIssue({ code: "custom", path: [...path, "alvo"], message: `alvo "${p.alvo.tipo}" não é permitido em ${t.esporte}` });
      if (p.equipamento && t.esporte !== "natacao")
        ctx.addIssue({ code: "custom", path: [...path, "equipamento"], message: "equipamento só existe na natação" });
      if (t.esporte === "natacao" && "distancia" in p.duracao && p.duracao.distancia % piscina !== 0)
        ctx.addIssue({ code: "custom", path: [...path, "duracao"], message: `${p.duracao.distancia} m não é múltiplo da piscina de ${piscina} m` });
      if (p.alvo && "ateZona" in p.alvo && p.alvo.ateZona !== undefined && p.alvo.ateZona < p.alvo.zona)
        ctx.addIssue({ code: "custom", path: [...path, "alvo"], message: "faixa de zonas com 'zona' maior que 'ateZona'" });
      if (p.alvo && "de" in p.alvo && p.alvo.tipo !== "ritmo" && p.alvo.de > p.alvo.ate)
        ctx.addIssue({ code: "custom", path: [...path, "alvo"], message: "faixa com 'de' maior que 'ate'" });
    };
    t.passos.forEach((p, j) => {
      if (p.tipo === "repeticao") p.passos.forEach((q, k) => checar(q, [...caminho, "passos", j, "passos", k]));
      else checar(p, [...caminho, "passos", j]);
    });
  });
  for (const [grupo, g] of grupos) {
    if (g.ordens.size < 2) ctx.addIssue({ code: "custom", path: ["treinos"], message: `grupo combinado ${grupo} tem só uma parte` });
  }
});

export type Plano = z.infer<typeof PlanoSchema>;
export type Treino = z.infer<typeof Treino>;
export type Passo = z.infer<typeof Passo>;
export type PassoSimples = z.infer<typeof PassoSimples>;
export type Repeticao = z.infer<typeof Repeticao>;
export type Alvo = z.infer<typeof Alvo>;
export type Duracao = z.infer<typeof Duracao>;
export type Esporte = Treino["esporte"];
export type Estilo = (typeof ESTILOS)[number];
export type Equipamento = (typeof EQUIPAMENTOS)[number];

export type ResultadoValidacao = { ok: true; plano: Plano } | { ok: false; erros: string[] };

export function validarPlano(json: unknown): ResultadoValidacao {
  const r = PlanoSchema.safeParse(json);
  if (r.success) return { ok: true, plano: r.data };
  return { ok: false, erros: r.error.issues.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`) };
}

/** Converte "4:30" em segundos por km. */
export function ritmoEmSegundos(r: string): number {
  const [m, s] = r.split(":").map(Number);
  return m * 60 + s;
}
