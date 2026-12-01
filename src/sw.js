/* Service worker: casca do app em cache (offline); plano.json e feito.json com rede primeiro. */
const VERSAO = "__VERSAO_SW__";
const CACHE = "treinos-" + VERSAO;
const ARQUIVOS = __ARQUIVOS__;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll([...ARQUIVOS, "./plano.json", "./feito.json"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("treinos-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function redePrimeiro(req, chave) {
  const cache = await caches.open(CACHE);
  try {
    const r = await fetch(req, { cache: "no-cache" });
    if (r.ok) cache.put(chave, r.clone());
    return r;
  } catch {
    const c = await cache.match(chave);
    if (c) return c;
    throw new Error("offline e sem cache");
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const escopo = new URL(self.registration.scope);
  const rel = "./" + url.pathname.slice(escopo.pathname.length);

  if (rel === "./plano.json" || rel === "./feito.json") return e.respondWith(redePrimeiro(req, rel));
  if (req.mode === "navigate") return e.respondWith(redePrimeiro(req, "./"));
  e.respondWith(caches.match(rel).then((c) => c || fetch(req)));
});
