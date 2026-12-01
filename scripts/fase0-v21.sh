#!/usr/bin/env bash
# Fase 0 da v2.1 (temporário): mudança de data de um treino TESTE no intervals.icu, com a conta real.
set -euo pipefail
dia() { node -e 'const d=new Date(Date.now()-3*3600e3); d.setUTCDate(d.getUTCDate()+Number(process.argv[1])); console.log(d.toISOString().slice(0,10))' "$1"; }
plano() { node -e '
const fs=require("fs"); const p=JSON.parse(fs.readFileSync("data/plano.json","utf8"));
if (process.argv[1]) p.treinos.push({id:"teste-mudanca-de-data",data:process.argv[1],esporte:"corrida",titulo:"TESTE mudança de data",passos:[{tipo:"ativo",duracao:{tempo:600}}]});
fs.writeFileSync("/tmp/plano-teste.json", JSON.stringify(p));' "${1:-}"; }
D9=$(dia 9); D10=$(dia 10); D11=$(dia 11); D12=$(dia 12)
echo "### 1. cria o TESTE em D+10"; plano "$D10"; npx tsx scripts/sync-intervals.ts --plano /tmp/plano-teste.json
echo "### 2. passado -> futuro (hoje simulado D+11; TESTE de D+10 para D+12): esperado atualizar 1, criar 0"
plano "$D12"; SYNC_HOJE=$D11 npx tsx scripts/sync-intervals.ts --plano /tmp/plano-teste.json
echo "### 3. futuro -> passado (hoje simulado D+11; TESTE de D+12 para D+9): esperado atualizar 1, apagar 0"
plano "$D9"; SYNC_HOJE=$D11 npx tsx scripts/sync-intervals.ts --plano /tmp/plano-teste.json
echo "### 4. conferência com o hoje real: esperado 0, 0, 0 (um só evento, na data D+9)"
npx tsx scripts/sync-intervals.ts --plano /tmp/plano-teste.json --teste
echo "### 5. limpeza: sem o TESTE, esperado apagar 1"
plano; npx tsx scripts/sync-intervals.ts --plano /tmp/plano-teste.json
echo "### 6. conferência final: esperado 0, 0, 0"
npx tsx scripts/sync-intervals.ts --plano /tmp/plano-teste.json --teste
