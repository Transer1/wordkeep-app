// Keeps the app itself for offline use. The translation models are kept separately, by engine.js.
const VERSION = '313ea7858449', FILES = ["./","app.js","data/LICENSE-WordNet.txt","data/ambiguous_de.txt","data/ambiguous_es.txt","data/common_de.txt","data/common_en.txt","data/common_es.txt","data/forms_de.txt","data/forms_es.txt","data/kinds_de.txt","data/kinds_en.txt","data/kinds_es.txt","data/lexicon_de_es.txt","data/lexicon_en_de.txt","data/lexicon_es_de.txt","data/lower_de.txt","data/meanings_en.txt","data/meanings_es.txt","data/verbs_de.txt","data/verbs_es.txt","engine/LICENSE-MPL-2.0.txt","engine/bergamot-translator.js","engine/bergamot-translator.wasm","engine/worker.js","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","manifest.webmanifest","style.css"];
const CACHE = `wordkeep-app-${VERSION}`;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('wordkeep-app-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/models/')) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await c.match('./'))) || fetch(e.request)));
});
