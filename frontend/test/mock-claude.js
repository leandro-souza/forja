// Simula as capacidades do Claude (db, sample, downloads) para o teste local.
(() => {
  const KEY = '__mockdb'
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}')
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s))
  const delay = (v) => new Promise((r) => setTimeout(() => r(v), 15))
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => (v === undefined ? undefined : Object.freeze(JSON.parse(JSON.stringify(v)))), metadata: { fromCache: false } })
  window.__calls = { writes: 0, sample: [], downloads: [] }
  const db = Object.freeze({
    doc: (path) => ({
      get: () => delay(snap(path.split('/').pop(), load()[path])),
      set: (v) => { if (window.__failWrites) return Promise.reject({ code: 'unavailable' }); const s = load(); s[path] = JSON.parse(JSON.stringify(v)); save(s); window.__calls.writes++; return delay() },
      delete: () => { const s = load(); delete s[path]; save(s); window.__calls.writes++; return delay() },
    }),
    collection: (name) => ({ get: () => { const s = load(); return delay({ docs: Object.keys(s).filter((k) => k.startsWith(name + '/')).map((k) => snap(k.split('/')[1], s[k])), metadata: { fromCache: false } }) } }),
  })
  const answer = { descricao: 'Prato com arroz, feijão, frango grelhado e suco', itens: [
    { nome: 'Arroz branco cozido', codigo: 'arroz', quantidade: 180, unidade: 'g', kcal_100: 128, proteina_100: 2.5, carboidrato_100: 28.1, gordura_100: 0.2, categoria: 'CARBOIDRATO', confianca: 0.85 },
    { nome: 'Peito de frango grelhado', codigo: 'frango', quantidade: 140, unidade: 'g', kcal_100: 159, proteina_100: 32, carboidrato_100: 0, gordura_100: 2.5, categoria: 'PROTEINA', confianca: 0.9 },
    { nome: 'Suco de laranja natural', codigo: null, quantidade: 250, unidade: 'ml', kcal_100: 45, proteina_100: 0.7, carboidrato_100: 10.4, gordura_100: 0.2, categoria: 'BEBIDA', confianca: 0.7 },
    { nome: 'Farofa', codigo: null, quantidade: 30, unidade: 'g', kcal_100: 400, proteina_100: 2, carboidrato_100: 70, gordura_100: 12, categoria: 'CARBOIDRATO', confianca: 0.35 }] }
  const iso = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const healthAnswer = () => ({ dias: [
    { data: iso(0), sono: { inicio: '22:35', fim: '06:05', total_min: 428, na_cama_min: 450, profundo_min: 74, rem_min: 96, leve_min: 258, acordado_min: 22, pontuacao: 81 }, fc_repouso: 56, vfc_ms: 63, spo2: 97, freq_respiratoria: 14.5, passos: 3120, kcal_ativas: 210, min_exercicio: null, vo2max: 41.2 },
    { data: iso(1), sono: { inicio: '23:40', fim: '05:50', total_min: 352, na_cama_min: 370, profundo_min: null, rem_min: null, leve_min: null, acordado_min: 18, pontuacao: null }, fc_repouso: 59, vfc_ms: 55, spo2: null, freq_respiratoria: null, passos: 9480, kcal_ativas: 640, min_exercicio: 75, vo2max: null },
    { data: '2999-01-01', sono: null, fc_repouso: 50 }], observacao: 'A terceira tela mostra médias da semana e não foi registrada como um dia.' })
  const sample = Object.assign(async () => ({ text: '', truncated: false }), {
    limits: async () => ({ images: true }),
    json: async (input, opts) => { window.__calls.sample.push({ chars: input.length, images: (opts?.images || []).map((b) => ({ size: b.size, type: b.type })), tier: opts?.modelTier }); await delay(); if (window.__sampleError) throw { code: window.__sampleError, message: 'x' }; return input.includes('"dias"') ? (window.__healthAnswer || healthAnswer()) : answer },
  })
  const downloads = Object.freeze({ save: async ({ filename, data }) => { window.__calls.downloads.push({ filename, data }); return {} } })
  const caps = { db, sample, downloads }
  if (!window.__noClaude) window.claude = Object.freeze({ use: (n) => delay(window.__nullCaps ? null : caps[n] ?? null) })
})()
