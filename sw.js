const CACHE = 'csqg-v3';
const FILES = ["./", "index.html", "manifest.webmanifest", "css/styles.css", "css/extra.css", "vendor/xlsx.full.min.js", "vendor/qrcode.min.js", "vendor/chart.umd.js", "js/core.js", "js/ui.js", "js/views/painel.js", "js/views/alunos.js", "js/views/academico.js", "js/views/financas.js", "js/views/calendario.js", "js/views/organigrama.js", "js/views/relatorios.js", "js/views/admin.js", "js/app.js", "js/ext/regras.js", "js/ext/importar.js", "js/ext/gestao.js", "js/ext/cartao.js", "js/ext/painel-plus.js", "js/ext/sync.js", "js/ext/analise.js", "js/ext/dados.js", "js/ext/promocao.js", "js/ext/ux.js", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) caches.open(CACHE).then((c) => c.put(e.request, r.clone())); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
