/** Datas sempre como string AAAA-MM-DD; a aritmética usa UTC para não sofrer com fuso. */
/** Fuso fixo UTC-3 (sem horário de verão). Etc/GMT+3 é UTC-3 pela convenção POSIX. */
export const FUSO = "Etc/GMT+3";
export type InicioSemana = "segunda" | "domingo";

export function hojeISO(agora = new Date(), fuso = FUSO): string {
  // en-CA formata como AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

export function paraUTC(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}
export function deUTC(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}
export function somarDias(iso: string, dias: number): string {
  const dt = paraUTC(iso);
  dt.setUTCDate(dt.getUTCDate() + dias);
  return deUTC(dt);
}
/** 0 = domingo … 6 = sábado */
export function diaDaSemana(iso: string): number {
  return paraUTC(iso).getUTCDay();
}
export function inicioDaSemana(iso: string, inicio: InicioSemana = "segunda"): string {
  const dow = diaDaSemana(iso);
  const recuo = inicio === "segunda" ? (dow + 6) % 7 : dow;
  return somarDias(iso, -recuo);
}
export function diasDaSemana(inicioISO: string): string[] {
  return Array.from({ length: 7 }, (_, i) => somarDias(inicioISO, i));
}
export function diferencaEmDias(a: string, b: string): number {
  return Math.round((paraUTC(b).getTime() - paraUTC(a).getTime()) / 86_400_000);
}

export type Tempo = "passada" | "atual" | "futura";
export function situacaoDaSemana(inicioISO: string, hoje: string, inicio: InicioSemana): Tempo {
  const atual = inicioDaSemana(hoje, inicio);
  if (inicioISO === atual) return "atual";
  return inicioISO < atual ? "passada" : "futura";
}

const NOMES_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const NOMES_DIA_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const nomeDia = (iso: string) => NOMES_DIA[diaDaSemana(iso)];
export const nomeDiaCurto = (iso: string) => NOMES_DIA_CURTO[diaDaSemana(iso)];
export function dataCurta(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
}
export function intervaloSemana(inicioISO: string): string {
  const fim = somarDias(inicioISO, 6);
  const [a1, m1, d1] = inicioISO.split("-").map(Number);
  const [a2, m2, d2] = fim.split("-").map(Number);
  if (a1 !== a2) return `${d1} ${MESES[m1 - 1]} ${a1} – ${d2} ${MESES[m2 - 1]} ${a2}`;
  if (m1 !== m2) return `${d1} ${MESES[m1 - 1]} – ${d2} ${MESES[m2 - 1]} ${a2}`;
  return `${d1}–${d2} ${MESES[m2 - 1]} ${a2}`;
}
