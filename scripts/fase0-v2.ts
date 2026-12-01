/**
 * Fase 0 da v2: confere, com a conta real, o que a API do intervals.icu devolve.
 * Só imprime. O log do GitHub Actions é público, então nada de nome de atividade,
 * hora de início, GPS, peso, sono ou HRV: só os campos que o app vai publicar.
 *   INTERVALS_API_KEY=... npx tsx scripts/fase0-v2.ts
 */
import { hojeISO, somarDias } from "../src/semana/datas";

const BASE = "https://intervals.icu/api/v1/athlete/0";
const chave = process.env.INTERVALS_API_KEY;
if (!chave) { console.log("INTERVALS_API_KEY não definida."); process.exit(0); }
const auth = "Basic " + Buffer.from(`API_KEY:${chave}`).toString("base64");
async function get(caminho: string) {
  const r = await fetch(BASE + caminho, { headers: { Authorization: auth, Accept: "application/json" } });
  if (!r.ok) throw new Error(`GET ${caminho}: HTTP ${r.status}`);
  return r.json();
}
const hoje = hojeISO();
const tem = (v: unknown) => (v === null || v === undefined ? "ausente" : "definido");

const atleta = await get("");
console.log("== atleta: limiares cadastrados (só se existem, sem valores)");
for (const s of atleta.sportSettings ?? []) {
  console.log(`  ${(s.types ?? []).join("/")}: ftp=${tem(s.ftp)} lthr=${tem(s.lthr)} max_hr=${tem(s.max_hr)} threshold_pace=${tem(s.threshold_pace)} hr_zones=${tem(s.hr_zones)} power_zones=${tem(s.power_zones)}`);
}

const CAMPOS = ["type", "source", "moving_time", "elapsed_time", "distance", "icu_training_load", "icu_intensity", "average_heartrate",
  "icu_weighted_avg_watts", "icu_average_watts", "average_cadence", "average_speed", "pace", "compliance", "paired_event_id",
  "trainer", "pool_length", "lengths", "hr_load", "pace_load", "power_load", "trimp", "icu_rpe", "session_rpe"];
const ativs: Record<string, unknown>[] = await get(`/activities?oldest=${somarDias(hoje, -45)}&newest=${hoje}`);
console.log(`\n== atividades dos últimos 45 dias: ${ativs.length}`);
for (const a of ativs) {
  const data = String(a.start_date_local ?? "").slice(0, 10);
  const partes = CAMPOS.filter((c) => a[c] !== null && a[c] !== undefined).map((c) => `${c}=${a[c]}`);
  console.log(`  ${data} id=${a.id} ${partes.join(" ")}`);
}
const presenca: Record<string, number> = {};
for (const a of ativs) for (const c of CAMPOS) if (a[c] !== null && a[c] !== undefined) presenca[c] = (presenca[c] ?? 0) + 1;
console.log("  presença dos campos:", JSON.stringify(presenca));

const evs: Record<string, unknown>[] = await get(`/events?oldest=${somarDias(hoje, -14)}&newest=${somarDias(hoje, 14)}&category=WORKOUT`);
console.log(`\n== eventos (treinos planejados) de -14 a +14 dias: ${evs.length}`);
for (const e of evs) {
  console.log(`  ${String(e.start_date_local).slice(0, 10)} id=${e.id} ext=${e.external_id} type=${e.type} load=${e.icu_training_load} moving_time=${e.moving_time} distance=${e.distance} intensity=${e.icu_intensity}`);
}

const well: Record<string, unknown>[] = await get(`/wellness?oldest=${somarDias(hoje, -10)}&newest=${hoje}`);
console.log(`\n== wellness dos últimos 10 dias: ${well.length}`);
for (const w of well) {
  console.log(`  ${w.id} ctl=${w.ctl} atl=${w.atl} rampRate=${w.rampRate} ctlLoad=${w.ctlLoad} atlLoad=${w.atlLoad} sportInfo=${JSON.stringify(w.sportInfo)} vo2max=${tem(w.vo2max)}`);
}
