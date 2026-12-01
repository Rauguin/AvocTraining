/**
 * Formato de feito.json: resumo do que foi executado, publicado ao lado de plano.json.
 * É público. Só entram os campos listados aqui: nada de GPS, nome da atividade,
 * hora de início, peso, sono, FC de repouso ou HRV.
 */
import { z } from "zod";

export const ESPORTES_FEITO = ["corrida", "natacao", "bike", "outro"] as const;
export const BASES = ["carga", "distancia", "tempo"] as const;

const num = z.number().finite();

export const AtividadeSchema = z.object({
  id: z.string(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  esporte: z.enum(ESPORTES_FEITO),
  /** treino do plano pareado com esta atividade; ausente = "extra" */
  treino: z.string().optional(),
  duracao: num.optional(),        // s em movimento
  distancia: num.optional(),      // m
  velocidade: num.optional(),     // m/s, média
  potencia: num.optional(),       // W, média ponderada
  fc: num.optional(),             // bpm, média
  cadencia: num.optional(),
  carga: num.optional(),          // carga de treino (stress score)
  intensidade: num.optional(),    // % do limiar
  /** % de aderência ao planejado e sobre o que foi medida */
  aderencia: num.optional(),
  base: z.enum(BASES).optional(),
}).strict();

export const FeitoSchema = z.object({
  versao: z.literal(1),
  /** ISO de quando o arquivo foi gerado; null = ainda sem dados */
  geradoEm: z.string().nullable(),
  atividades: z.array(AtividadeSchema),
  /** carga planejada por treino, quando o intervals.icu calcula uma */
  cargaPlanejada: z.record(z.string(), num),
  /** condição (ctl) e fadiga (atl) por dia */
  forma: z.array(z.object({ data: z.string(), ctl: num, atl: num }).strict()),
  eftpBike: num.nullable(),
}).strict();

export type Atividade = z.infer<typeof AtividadeSchema>;
export type Feito = z.infer<typeof FeitoSchema>;
export type EsporteFeito = Atividade["esporte"];
export type Base = (typeof BASES)[number];

export const FEITO_VAZIO: Feito = { versao: 1, geradoEm: null, atividades: [], cargaPlanejada: {}, forma: [], eftpBike: null };

export function lerFeito(json: unknown): Feito {
  const r = FeitoSchema.safeParse(json);
  return r.success ? r.data : FEITO_VAZIO;
}
