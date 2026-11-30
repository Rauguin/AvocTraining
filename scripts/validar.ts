import { readFileSync } from "node:fs";
import { validarPlano } from "../src/dados/esquema";
import { treinoParaFit } from "../src/fit/converter";
import { lerFit } from "../src/fit/ler";

const caminho = process.argv[2] ?? "data/plano.json";
const r = validarPlano(JSON.parse(readFileSync(caminho, "utf8")));
if (!r.ok) {
  console.error(`✗ ${caminho} inválido:`);
  for (const e of r.erros) console.error("  - " + e);
  process.exit(1);
}
let falhas = 0;
for (const t of r.plano.treinos) {
  const f = lerFit(treinoParaFit(t, r.plano.config.piscinaPadrao));
  if (!f.isFIT || !f.integro || f.errors.length) { falhas++; console.error(`✗ FIT inválido: ${t.id}`); }
}
if (falhas) process.exit(1);
console.log(`✓ ${caminho}: ${r.plano.treinos.length} treinos válidos, todos geram FIT íntegro.`);
