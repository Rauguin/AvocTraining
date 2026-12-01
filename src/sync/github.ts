/**
 * Disparo opcional do deploy pelo botão Sync, para não esperar o agendamento de 30 minutos.
 * Usa um token do GitHub de escopo mínimo (fine-grained, só este repositório, "Actions: write"),
 * guardado só neste aparelho e fora do backup.
 */
import type { Armazem } from "../estado/marcacoes";

export const REPO = "Rauguin/AvocTraining";
export const WORKFLOW = "deploy.yml";
const CHAVE_TOKEN = "treinos:github-token:v1";
const API = `https://api.github.com/repos/${REPO}/actions`;

export function lerToken(a: Armazem): string | null {
  try { return a.getItem(CHAVE_TOKEN) || null; } catch { return null; }
}
export function gravarToken(a: Armazem, token: string) {
  try { a.setItem(CHAVE_TOKEN, token.trim()); } catch { /* ignora */ }
}

type Buscar = typeof fetch;
const cab = (token: string) => ({ Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" });

export class ErroSync extends Error {}

/** Dispara o workflow e espera a execução terminar. Devolve quando o site novo está no ar. */
export async function dispararEAguardar(token: string, opcoes: { buscar?: Buscar; esperar?: (ms: number) => Promise<void>; agora?: () => number; limiteMs?: number } = {}): Promise<void> {
  const buscar = opcoes.buscar ?? fetch;
  const esperar = opcoes.esperar ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const agora = opcoes.agora ?? Date.now;
  const inicio = agora();

  const r = await buscar(`${API}/workflows/${WORKFLOW}/dispatches`, { method: "POST", headers: { ...cab(token), "Content-Type": "application/json" }, body: JSON.stringify({ ref: "main" }) });
  if (r.status === 401 || r.status === 403 || r.status === 404) throw new ErroSync("O GitHub recusou o token. Confira em Ajustes se ele vale para este repositório, com permissão Actions: escrita.");
  if (!r.ok) throw new ErroSync(`O GitHub não aceitou o pedido (HTTP ${r.status}).`);

  const limite = inicio + (opcoes.limiteMs ?? 6 * 60_000);
  while (agora() < limite) {
    await esperar(5000);
    const l = await buscar(`${API}/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=5`, { headers: cab(token) });
    if (!l.ok) continue;
    const runs: { created_at: string; status: string; conclusion: string | null }[] = (await l.json()).workflow_runs ?? [];
    // a execução que nasceu deste pedido (com folga para a diferença de relógio)
    const run = runs.find((x) => Date.parse(x.created_at) >= inicio - 30_000);
    if (!run || run.status !== "completed") continue;
    if (run.conclusion !== "success") throw new ErroSync("A atualização rodou no GitHub, mas terminou com erro.");
    return;
  }
  throw new ErroSync("A atualização está demorando mais que o normal. Tente de novo em alguns minutos.");
}
