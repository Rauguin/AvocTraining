import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

/**
 * - Serve e publica data/plano.json como /plano.json (lido em tempo de execução,
 *   para o plano poder mudar sem recompilar a interface).
 * - Gera sw.js com a lista de arquivos do build, para funcionar offline.
 */
function planoESw(): Plugin {
  return {
    name: "plano-e-sw",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0].endsWith("/plano.json")) {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(readFileSync("data/plano.json"));
        } else next();
      });
    },
    generateBundle(_opts, bundle) {
      const plano = readFileSync("data/plano.json", "utf8");
      this.emitFile({ type: "asset", fileName: "plano.json", source: plano });
      const arquivos = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const publicos = ["manifest.webmanifest", "icone.svg", "apple-touch-icon.png", "icone-192.png", "icone-512.png"];
      const lista = ["./", ...[...arquivos, ...publicos].filter((f) => f !== "plano.json").map((f) => "./" + f)];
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
  define: { __VERSAO__: JSON.stringify(new Date().toISOString().slice(0, 16).replace("T", " ")) },
  plugins: [planoESw()],
  build: { target: "es2022", sourcemap: false },
});
