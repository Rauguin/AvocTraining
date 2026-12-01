/**
 * Envia os treinos de hoje em diante para o calendário do intervals.icu.
 *   INTERVALS_API_KEY=... npm run sync            (aplica)
 *   INTERVALS_API_KEY=... npm run sync -- --teste (só mostra o que faria)
 * A chave nunca fica no repositório: no GitHub ela é o segredo INTERVALS_API_KEY.
 */
import { readFileSync } from "node:fs";
import { validarPlano } from "../src/dados/esquema";
import { hojeISO, somarDias } from "../src/semana/datas";
import { planejarSync, type EventoIcu } from "../src/intervals/sync";

const BASE = "https://intervals.icu/api/v1/athlete/0";
const chave = process.env.INTERVALS_API_KEY;
const teste = process.argv.includes("--teste");
if (!chave) {
  console.log("INTERVALS_API_KEY não definida: sincronização com o intervals.icu pulada.");
  process.exit(0);
}
const auth = "Basic " + Buffer.from(`API_KEY:${chave}`).toString("base64");

async function api(metodo: string, caminho: string, corpo?: unknown) {
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers: { Authorization: auth, "Content-Type": "application/json", Accept: "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`${metodo} ${caminho}: HTTP ${r.status} ${txt.slice(0, 300)}`);
  return txt ? JSON.parse(txt) : null;
}

const iPlano = process.argv.indexOf("--plano");
const arquivoPlano = iPlano > 0 ? process.argv[iPlano + 1] : "data/plano.json";
const v = validarPlano(JSON.parse(readFileSync(arquivoPlano, "utf8")));
if (!v.ok) { console.error(v.erros.join("\n")); process.exit(1); }
const plano = v.plano;
// SYNC_HOJE só existe para testes com a conta real (simula outro "hoje")
const hoje = process.env.SYNC_HOJE ?? hojeISO();
const ultima = plano.treinos.reduce((m, t) => (t.data > m ? t.data : m), hoje);
const existentes: EventoIcu[] = await api("GET", `/events?oldest=${somarDias(hoje, -120)}&newest=${somarDias(ultima, 400)}&category=WORKOUT`);
const p = planejarSync(plano, existentes, hoje);

console.log(`intervals.icu: criar ${p.criar.length}, atualizar ${p.atualizar.length}, apagar ${p.apagar.length}${teste ? " (teste, nada enviado)" : ""}`);
for (const e of p.criar) console.log(`  + ${e.start_date_local.slice(0, 10)} ${e.type} ${e.name}`);
for (const { evento: e } of p.atualizar) console.log(`  ~ ${e.start_date_local.slice(0, 10)} ${e.type} ${e.name}`);
for (const e of p.apagar) console.log(`  - ${e.start_date_local.slice(0, 10)} ${e.name}`);
if (teste) process.exit(0);

/** Resumo de como o intervals.icu leu a estrutura do treino (para conferir no log). */
function resumoEstrutura(e: { name?: string; type?: string; workout_doc?: { steps?: unknown[] } }) {
  const passos = e.workout_doc?.steps;
  if (!passos?.length) return `  ? ${e.type} ${e.name}: SEM ESTRUTURA lida pelo intervals.icu`;
  const fmt = (x: Record<string, unknown>): string => {
    const partes = Object.entries(x)
      .filter(([k]) => !["steps", "text"].includes(k))
      .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`);
    const filhos = Array.isArray(x.steps) ? ` [${(x.steps as Record<string, unknown>[]).map(fmt).join(" | ")}]` : "";
    return partes.join(" ") + filhos;
  };
  return `  ✓ ${e.type} ${e.name}: ${passos.length} passos\n` + passos.map((x) => "      " + fmt(x as Record<string, unknown>)).join("\n");
}

const erros: string[] = [];
const retornos: Record<string, unknown>[] = [];
if (p.criar.length) {
  const criados = await api("POST", "/events/bulk", p.criar);
  retornos.push(...(criados ?? []));
  for (const e of criados ?? []) if (e.push_errors?.length) erros.push(`${e.name}: ${JSON.stringify(e.push_errors)}`);
}
for (const { id, evento } of p.atualizar) {
  const e = await api("PUT", `/events/${id}`, evento);
  retornos.push(e);
  if (e?.push_errors?.length) erros.push(`${e.name}: ${JSON.stringify(e.push_errors)}`);
}
if (p.apagar.length) await api("PUT", "/events/bulk-delete", p.apagar.map((e) => ({ id: e.id })));
if (process.argv.includes("--detalhar")) for (const e of retornos) console.log(resumoEstrutura(e as never));
if (erros.length) { console.error("Avisos do intervals.icu:\n" + erros.join("\n")); }
console.log("Sincronização concluída.");
