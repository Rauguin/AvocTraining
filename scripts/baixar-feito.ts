/**
 * Baixa do intervals.icu o resumo do que foi executado e grava data/feito.json
 * (fora do git; o build publica ao lado de plano.json).
 *   INTERVALS_API_KEY=... npm run feito
 * Sem chave não grava nada (o build publica um feito.json vazio).
 * Se a API falhar, reaproveita o feito.json já publicado (FEITO_PUBLICADO_URL), para o site não perder os dados.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { validarPlano } from "../src/dados/esquema";
import { hojeISO, somarDias } from "../src/semana/datas";
import { montarFeito } from "../src/feito/montar";
import { FeitoSchema } from "../src/feito/esquema";

const BASE = "https://intervals.icu/api/v1/athlete/0";
const SAIDA = "data/feito.json";
const chave = process.env.INTERVALS_API_KEY;
if (!chave) {
  console.log("INTERVALS_API_KEY não definida: feito.json não foi gerado.");
  process.exit(0);
}
const auth = "Basic " + Buffer.from(`API_KEY:${chave}`).toString("base64");
async function get(caminho: string) {
  const r = await fetch(BASE + caminho, { headers: { Authorization: auth, Accept: "application/json" } });
  if (!r.ok) throw new Error(`GET ${caminho.split("?")[0]}: HTTP ${r.status}`);
  return r.json();
}

const v = validarPlano(JSON.parse(readFileSync("data/plano.json", "utf8")));
if (!v.ok) { console.error(v.erros.join("\n")); process.exit(1); }
const plano = v.plano;
const hoje = hojeISO();
// do primeiro treino do plano até hoje (e pelo menos 90 dias, para o gráfico de forma)
const primeiro = plano.treinos.reduce((m, t) => (t.data < m ? t.data : m), hoje);
const oldest = primeiro < somarDias(hoje, -90) ? primeiro : somarDias(hoje, -90);

try {
  const [eventos, atividades, wellness] = await Promise.all([
    get(`/events?oldest=${oldest}&newest=${hoje}&category=WORKOUT`),
    get(`/activities?oldest=${oldest}&newest=${hoje}`),
    get(`/wellness?oldest=${oldest}&newest=${hoje}`),
  ]);
  const feito = FeitoSchema.parse(montarFeito(plano, eventos, atividades, wellness, new Date()));
  writeFileSync(SAIDA, JSON.stringify(feito) + "\n");
  const pareadas = feito.atividades.filter((a) => a.treino).length;
  console.log(`feito.json: ${feito.atividades.length} atividades (${pareadas} pareadas com o plano), ${feito.forma.length} dias de forma.`);
} catch (e) {
  console.error("Falha ao ler o intervals.icu:", (e as Error).message);
  const url = process.env.FEITO_PUBLICADO_URL;
  if (!url) process.exit(0);
  try {
    const r = await fetch(url);
    const anterior = FeitoSchema.parse(await r.json());
    writeFileSync(SAIDA, JSON.stringify(anterior) + "\n");
    console.log(`Reaproveitado o feito.json publicado (dados de ${anterior.geradoEm}).`);
  } catch {
    console.log("Sem feito.json anterior: o site sai sem dados executados desta vez.");
  }
}
