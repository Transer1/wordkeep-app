// Runs Mozilla's Bergamot translation engine. Each message: {id, chain: [{key, files}], texts, cache}.
'use strict';
const KEEP = 4; // directions held in memory at once
const models = new Map();

async function bytes(url, cacheName) {
  const r = (await (await caches.open(cacheName)).match(url)) || (await fetch(url));
  if (!r.ok) throw new Error('missing model');
  const data = new Uint8Array(await r.arrayBuffer());
  if (data[0] !== 0x1f || data[1] !== 0x8b) return data; // the server already unpacked it
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

let engine;
const start = () => (engine ??= (async () => {
  const r = await fetch('bergamot-translator.wasm');
  if (!r.ok) throw new Error('missing engine');
  const wasmBinary = await r.arrayBuffer();
  return new Promise((ok, no) => {
    self.Module = { wasmBinary, print() {}, printErr() {}, onAbort: () => no(new Error('engine stopped')), onRuntimeInitialized: () => ok({ m: self.Module, service: new self.Module.BlockingService({ cacheSize: 0 }) }) };
    importScripts('bergamot-translator.js');
  });
})());

const CONFIG = `beam-size: 1
normalize: 1.0
word-penalty: 0
max-length-break: 128
mini-batch-words: 1024
workspace: 24
max-length-factor: 2.0
skip-cost: true
cpu-threads: 0
quiet: true
quiet-translation: true
gemm-precision: int8shiftAlphaAll
alignment: soft
`;

async function model({ key, files }, cacheName, inUse) {
  const { m } = await start();
  if (models.has(key)) { const x = models.get(key); models.delete(key); models.set(key, x); return x; }
  for (const old of [...models.keys()]) if (models.size >= KEEP && !inUse.includes(old)) { models.get(old).delete(); models.delete(old); }
  const memory = async (url, align) => { const b = await bytes(url, cacheName); const a = new m.AlignedMemory(b.byteLength, align); a.getByteArrayView().set(b); return a; };
  const weights = await memory(files[0], 256), shortlist = await memory(files[1], 64), vocab = await memory(files[2], 64);
  const vocabs = new m.AlignedMemoryList();
  vocabs.push_back(vocab);
  const [from, to] = key.split('-');
  const made = new m.TranslationModel(from, to, CONFIG, weights, shortlist, vocabs, null);
  models.set(key, made);
  return made;
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const { m, service } = await start();
      const chain = [];
      for (const step of data.chain) chain.push(await model(step, data.cache, data.chain.map((s) => s.key)));
      const input = new m.VectorString(), options = new m.VectorResponseOptions();
      for (const t of data.texts) { input.push_back(t); options.push_back({ qualityScores: false, alignment: false, html: false }); }
      let out;
      try {
        out = chain.length === 1 ? service.translate(chain[0], input, options) : service.translateViaPivoting(chain[0], chain[1], input, options);
        const result = data.texts.map((_, i) => out.get(i).getTranslatedText());
        self.postMessage({ id: data.id, result, memory: m.HEAP8.length });
      } finally { input.delete(); options.delete(); out?.delete(); }
    } catch (e) { self.postMessage({ id: data.id, error: String(e?.message || e) }); }
  });
};
