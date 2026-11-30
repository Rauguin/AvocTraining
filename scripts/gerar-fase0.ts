/**
 * Fase 0: gera arquivos .fit de teste para provar a rota de importação no Fênix 5X.
 * Saída em fase0/. Rodar com: npm run fase0
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { validarPlano } from "../src/dados/esquema";
import { treinoParaFit, nomeArquivo } from "../src/fit/converter";
import { lerFit } from "../src/fit/ler";

const d = "2026-12-01";
const treinos = [
  { id: "f0-corrida", data: d, esporte: "corrida", titulo: "F0 Corrida 5x1km", passos: [
    { tipo: "aquecimento", duracao: { tempo: 600 }, alvo: { tipo: "livre" } },
    { tipo: "repeticao", vezes: 5, passos: [
      { tipo: "tiro", nome: "Forte", duracao: { distancia: 1000 }, alvo: { tipo: "ritmo", de: "4:30", ate: "4:15" } },
      { tipo: "recuperacao", nome: "Trote", duracao: { tempo: 120 }, alvo: { tipo: "fc", zona: 2 } },
    ] },
    { tipo: "desaquecimento", duracao: { tempo: 600 }, alvo: { tipo: "fc", de: 120, ate: 140 } },
  ] },
  { id: "f0-natacao", data: d, esporte: "natacao", piscina: 25, titulo: "F0 Natacao 8x50", passos: [
    { tipo: "aquecimento", duracao: { distancia: 200 }, alvo: { tipo: "livre" } },
    { tipo: "repeticao", vezes: 8, passos: [
      { tipo: "tiro", nome: "Crawl forte", duracao: { distancia: 50 }, alvo: { tipo: "nado", estilo: "crawl" } },
      { tipo: "descanso", duracao: { tempo: 20 } },
    ] },
    { tipo: "tiro", nome: "Pernada", duracao: { distancia: 100 }, alvo: { tipo: "nado", estilo: "educativo" }, equipamento: "prancha" },
    { tipo: "descanso", duracao: { botaoLap: true } },
    { tipo: "desaquecimento", duracao: { distancia: 100 }, alvo: { tipo: "nado", estilo: "costas" } },
  ] },
  { id: "f0-bike-rua", data: d, esporte: "bike", ambiente: "rua", titulo: "F0 Bike rua", passos: [
    { tipo: "aquecimento", duracao: { tempo: 600 }, alvo: { tipo: "potencia", zona: 2 } },
    { tipo: "repeticao", vezes: 3, passos: [
      { tipo: "tiro", duracao: { tempo: 300 }, alvo: { tipo: "potencia", unidade: "watts", de: 250, ate: 270 } },
      { tipo: "recuperacao", duracao: { tempo: 180 }, alvo: { tipo: "potencia", unidade: "ftp", de: 50, ate: 60 } },
    ] },
    { tipo: "ativo", nome: "Giro alto", duracao: { tempo: 300 }, alvo: { tipo: "cadencia", de: 95, ate: 105 } },
    { tipo: "desaquecimento", duracao: { tempo: 600 }, alvo: { tipo: "fc", zona: 2 } },
  ] },
  // extras para as conferências da Fase 0
  { id: "f0-bike-rolo", data: d, esporte: "bike", ambiente: "rolo", titulo: "F0 Bike rolo", passos: [
    { tipo: "aquecimento", duracao: { tempo: 300 }, alvo: { tipo: "livre" } },
    { tipo: "tiro", duracao: { tempo: 600 }, alvo: { tipo: "potencia", unidade: "watts", de: 200, ate: 220 } },
    { tipo: "desaquecimento", duracao: { tempo: 300 }, alvo: { tipo: "livre" } },
  ] },
  { id: "f0-natacao-50m", data: d, esporte: "natacao", piscina: 50, titulo: "F0 Piscina 50m", passos: [
    { tipo: "ativo", duracao: { distancia: 200 }, alvo: { tipo: "nado", estilo: "crawl" } },
  ] },
  { id: "f0-nome-longo", data: d, esporte: "corrida", titulo: "Regenerativo leve pós-prova com acentuação", passos: [
    { tipo: "ativo", duracao: { tempo: 1200 }, alvo: { tipo: "fc", zona: 1 } },
  ] },
];

const r = validarPlano({ versao: 1, config: {}, treinos });
if (!r.ok) { console.error(r.erros.join("\n")); process.exit(1); }
mkdirSync("fase0", { recursive: true });
for (const t of r.plano.treinos) {
  const bytes = treinoParaFit(t, 25);
  const f = lerFit(bytes);
  if (!f.isFIT || !f.integro || f.errors.length) throw new Error(`arquivo inválido: ${t.id}`);
  const nome = nomeArquivo(t).replace(/^\d{4}-\d{2}-\d{2}-/, "");
  writeFileSync(`fase0/${nome}`, bytes);
  console.log(`fase0/${nome}  (${bytes.length} bytes, ${f.messages.workoutStepMesgs!.length} passos)`);
}
