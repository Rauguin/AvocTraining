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

/**
 * O token do GitHub guardado no aparelho pode escrever no repositório, então a página só carrega
 * código e estilo dos próprios arquivos e só fala com o próprio site e com a API do GitHub.
 */
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'",
  "connect-src 'self' https://api.github.com", "manifest-src 'self'", "worker-src 'self'",
  "object-src 'none'", "base-uri 'self'", "form-action 'none'",
].join("; ");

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
    // CSP só no build: no `npm run dev` o Vite precisa de script embutido e websocket.
    transformIndexHtml(html, ctx) {
      if (ctx.server) return html;
      return html.replace("<meta charset=\"UTF-8\" />", `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
    generateBundle(_opts, bundle) {
      const plano = readFileSync("data/plano.json", "utf8");
      this.emitFile({ type: "asset", fileName: "plano.json", source: plano });
      this.emitFile({ type: "asset", fileName: "feito.json", source: lerFeito() });
      const arquivos = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const publicos = ["inicial.css", "tema-inicial.js", "manifest.webmanifest", "icone.svg", "apple-touch-icon.png", "icone-192.png", "icone-512.png"];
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
  define: { __VERSAO__: JSON.stringify(`${JSON.parse(readFileSync("package.json", "utf8")).version} (${versao()})`) },
  plugins: [planoESw()],
  build: { target: "es2022", sourcemap: false },
});
