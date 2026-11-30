import type { PassoSimples } from "../dados/esquema";

/** Nome exibido no relógio quando o passo não tem nome próprio. */
export const NOME_PADRAO: Record<PassoSimples["tipo"], string> = {
  aquecimento: "Aquecimento", ativo: "Principal", tiro: "Tiro", recuperacao: "Recuperação", descanso: "Descanso", desaquecimento: "Desaquecimento",
};
