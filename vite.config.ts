import { defineConfig, type Plugin } from "vite";
import { existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";

/**
 * - Serve e publica data/plano.json como /plano.json (lido em tempo de execução,
 *   para o plano poder mudar sem recompilar a interface).
 * - Publica data/feito.json (resumo do executado) como /feito.json; vazio se o arquivo não existe.
 * - Gera sw.js com a lista de arquivos do build, para funcionar offline.
 */
const FEITO_VAZIO = JSON.stringify({ versao: 1, geradoEm: null, atividades: [], cargaPlanejada: {}, forma: [], eftpBike: null });
/** data/feito.json é gerado por `npm run feito` e fica fora do git; sem ele o app funciona como na v1. */
const lerFeito = () => (existsSync("data/feito.json") ? readFileSync("data/feito.json", "utf8") : FEITO_VAZIO);

/** Versão estável por commit: o build agendado não pode trocar o nome dos arquivos a cada 30 minutos. */
function versao(): string {
  try {
    return execSync("git log -1 --format=%cd-%h --date=format:%Y-%m-%d", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || "dev";
  } catch { return "dev"; }
}

function planoESw(): Plugin {
  return {
    name: "plano-e-sw",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        if (url.endsWith("/plano.json") || url.endsWith("/feito.json")) {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(url.endsWith("/plano.json") ? readFileSync("data/plano.json") : lerFeito());
        } else next();
      });
    },
    generateBundle(_opts, bundle) {
      const plano = readFileSync("data/plano.json", "utf8");
      this.emitFile({ type: "asset", fileName: "plano.json", source: plano });
      this.emitFile({ type: "asset", fileName: "feito.json", source: lerFeito() });
      const arquivos = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const publicos = ["manifest.webmanifest", "icone.svg", "apple-touch-icon.png", "icone-192.png", "icone-512.png"];
      const lista = ["./", ...[...arquivos, ...publicos].filter((f) => f !== "plano.json" && f !== "feito.json").map((f) => "./" + f)];
      const hash = createHash("sha256").update(JSON.stringify(lista)).update(plano).digest("hex").slice(0, 12);
      const sw = readFileSync("src/sw.js", "utf8")
        .replace("__VERSAO_SW__", hash)
        .replace("__ARQUIVOS__", JSON.stringify(lista));
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
    },
  };
}

export default defineConfig({
  base: "./",
  define: { __VERSAO__: JSON.stringify(`2.0.0 (${versao()})`) },
  plugins: [planoESw()],
  build: { target: "es2022", sourcemap: false },
});
