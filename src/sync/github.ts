/**
 * Disparo opcional do deploy pelo botão Sync, para não esperar o agendamento de 30 minutos.
 * e gravação do plano editado no app (data/plano.json, pela Contents API).
 * Usa um token do GitHub de escopo mínimo (fine-grained, só este repositório: "Actions: write" para o
 * sync e "Contents: write" para a edição), guardado só neste aparelho e fora do backup.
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

const REPO_API = `https://api.github.com/repos/${REPO}`;
const ARQUIVO_PLANO = "data/plano.json";
type Opcoes = { buscar?: Buscar; esperar?: (ms: number) => Promise<void>; agora?: () => number; limiteMs?: number };

/** UTF-8 ↔ base64 (o plano tem acentos; btoa/atob sozinhos só entendem Latin-1). */
export function paraBase64(texto: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(texto)) bin += String.fromCharCode(b);
  return btoa(bin);
}
export function deBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Mensagens em português para as recusas do GitHub ao ler ou gravar o plano. */
function erroDeConteudo(status: number): ErroSync {
  if (status === 401) return new ErroSync("O token do GitHub venceu ou foi apagado. Gere outro e cole em Ajustes.");
  if (status === 403 || status === 404) return new ErroSync("O token não tem permissão para gravar o plano. No GitHub, edite o token e dê a ele “Contents: Read and write” neste repositório.");
  return new ErroSync(`O GitHub não aceitou o pedido (HTTP ${status}).`);
}
async function pedir(buscar: Buscar, url: string, init: RequestInit): Promise<Response> {
  try { return await buscar(url, init); } catch { throw new ErroSync("Sem conexão: não deu para falar com o GitHub."); }
}

/** Lê data/plano.json direto do repositório (a cópia fresca, não a do site). */
export async function lerPlano(token: string, buscar: Buscar = fetch): Promise<{ texto: string; sha: string }> {
  const r = await pedir(buscar, `${REPO_API}/contents/${ARQUIVO_PLANO}?ref=main`, { headers: cab(token), cache: "no-store" });
  if (!r.ok) throw erroDeConteudo(r.status);
  const j = await r.json();
  return { texto: deBase64(j.content), sha: j.sha };
}

export class Conflito extends Error {}

/** Grava o plano com um commit na main. Devolve o sha do commit. `sha` é a versão lida: se o arquivo mudou no meio, dá Conflito. */
export async function gravarPlano(token: string, texto: string, sha: string, mensagem: string, buscar: Buscar = fetch): Promise<string> {
  const r = await pedir(buscar, `${REPO_API}/contents/${ARQUIVO_PLANO}`, {
    method: "PUT", headers: { ...cab(token), "Content-Type": "application/json" },
    body: JSON.stringify({ message: mensagem, content: paraBase64(texto), sha, branch: "main" }),
  });
  if (r.status === 409 || r.status === 422) throw new Conflito();
  if (!r.ok) throw erroDeConteudo(r.status);
  return (await r.json()).commit.sha;
}

/**
 * Lê o plano fresco, aplica `mudar` e grava. Se outra gravação entrar no meio (sha desatualizado),
 * lê de novo, reaplica e tenta mais uma vez.
 */
export async function editarPlano(token: string, mudar: (texto: string) => { texto: string; mensagem: string }, buscar: Buscar = fetch): Promise<string> {
  for (let tentativa = 0; ; tentativa++) {
    const atual = await lerPlano(token, buscar);
    const novo = mudar(atual.texto);
    try {
      return await gravarPlano(token, novo.texto, atual.sha, novo.mensagem, buscar);
    } catch (e) {
      if (!(e instanceof Conflito) || tentativa >= 1) {
        throw e instanceof Conflito ? new ErroSync("O plano mudou no GitHub enquanto você editava. Toque em sync e tente de novo.") : e;
      }
    }
  }
}

/** Espera terminar a execução do deploy nascida do commit dado (push). */
export async function aguardarCommit(token: string, commit: string, opcoes: Opcoes = {}): Promise<void> {
  const buscar = opcoes.buscar ?? fetch;
  const esperar = opcoes.esperar ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const agora = opcoes.agora ?? Date.now;
  const limite = agora() + (opcoes.limiteMs ?? 8 * 60_000);
  while (agora() < limite) {
    await esperar(5000);
    let l: Response;
    try { l = await buscar(`${API}/runs?head_sha=${commit}&per_page=5`, { headers: cab(token) }); } catch { continue; }
    if (!l.ok) continue;
    const runs: { status: string; conclusion: string | null; path?: string }[] = (await l.json()).workflow_runs ?? [];
    const run = runs.find((x) => !x.path || x.path.endsWith(WORKFLOW));
    if (!run || run.status !== "completed") continue;
    if (run.conclusion !== "success") throw new ErroSync("A publicação rodou no GitHub, mas terminou com erro.");
    return;
  }
  throw new ErroSync("A publicação está demorando mais que o normal.");
}

/** Dispara o workflow e espera a execução terminar. Devolve quando o site novo está no ar. */
export async function dispararEAguardar(token: string, opcoes: Opcoes = {}): Promise<void> {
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
