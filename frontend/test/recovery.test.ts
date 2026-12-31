import { alerts, baseline, HealthDay, mergeDay, overview, readiness, regularity, sleepDebt, sleepMinutes, sleepPlan, sleepScore } from '../src/core/recovery'
let fails = 0
const ok = (name: string, cond: boolean, extra: unknown = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name, extra); if (!cond) fails++ }
const add = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const D = '2026-12-31'
ok('minutos pelo total', sleepMinutes({ minutes: 430 }) === 430)
ok('minutos por deitar e acordar cruzando a meia-noite', sleepMinutes({ start: '22:30', end: '06:00', awakeMin: 20 }) === 430)
ok('minutos pelas fases', sleepMinutes({ deepMin: 80, remMin: 100, lightMin: 250 }) === 430)
ok('sem dados não inventa', sleepMinutes({}) === null && sleepMinutes(null) === null)
const full = sleepScore({ minutes: 480, inBedMin: 510, deepMin: 90, remMin: 110 }, 480, 15)!
ok('noite completa pontua alto', full.score >= 95 && full.parts.length === 4, full.score)
const short = sleepScore({ minutes: 330 }, 480, null)!
ok('noite de 5h30 pontua baixo', short.score < 45 && short.parts.length === 1, short.score)
ok('7h de 8h fica em 75 na duração', sleepScore({ minutes: 420 }, 480, null)!.score === 75)
const plan = sleepPlan('07:00', 480)
ok('plano para treino às 7h', plan.wake === '05:45' && plan.bed === '21:30' && plan.caffeine === '13:30' && plan.screens === '20:30' && plan.lastMeal === '19:00', JSON.stringify(plan))
ok('plano com hora de acordar informada', sleepPlan('18:30', 450, '06:30').bed === '22:45')
// histórico estável de 20 dias e hoje ruim
const hist: HealthDay[] = []
for (let i = 20; i >= 1; i--) hist.push({ id: i, date: add(D, -i), sleep: { start: '22:00', end: '06:00', minutes: 455, inBedMin: 480, deepMin: 85, remMin: 100 }, rhr: 56 + (i % 3), hrv: 62 + (i % 5), steps: 9000, activeKcal: 620, spo2: 97 })
ok('linha de base da frequência', baseline(hist, 'rhr', D) === 57, baseline(hist, 'rhr', D))
ok('linha de base exige 5 medições', baseline(hist.slice(-3), 'rhr', D) === null)
ok('regularidade estável', regularity(hist, add(D, -1)) === 0)
const good = readiness([...hist, { id: 0, date: D, sleep: { start: '22:00', end: '06:05', minutes: 470, inBedMin: 485, deepMin: 90, remMin: 105 }, rhr: 55, hrv: 68, energy: 5, soreness: 2, stress: 1 }], D, 480)!
ok('dia bom: prontidão alta', good.band === 'ALTA' && good.parts.length === 5, good.score)
const bad = readiness([...hist, { id: 0, date: D, sleep: { start: '01:30', end: '06:00', minutes: 250, inBedMin: 270 }, rhr: 66, hrv: 44, energy: 2, soreness: 4, stress: 4 }], D, 480)!
ok('noite curta, coração alto e VFC baixa: prontidão baixa', bad.band === 'BAIXA', bad.score)
const onlyFeel = readiness([{ id: 0, date: D, energy: 4, soreness: 2, stress: 2 }], D, 480)!
ok('só check-in ainda dá uma leitura', onlyFeel.parts.length === 1 && onlyFeel.score === 75, onlyFeel.score)
ok('sem registro do dia não há prontidão', readiness(hist, D, 480) === null)
// alertas
const tired = [...hist.slice(0, -3), ...[3, 2, 1].map((i) => ({ id: 100 + i, date: add(D, -i), sleep: { minutes: 320 }, rhr: 66, hrv: 45, spo2: 97 })), { id: 0, date: D, sleep: { minutes: 330 }, rhr: 67, hrv: 44, spo2: 96 }]
const al = alerts(tired, D, 480)
ok('alerta de 3 noites curtas, frequência alta e VFC baixa', al.length === 3 && al.every((a) => a.tone === 'warn'), al.map((a) => a.text.slice(0, 30)))
ok('histórico saudável não gera alerta', alerts(hist, add(D, -1), 480).length === 0)
ok('oxigenação baixa pede avaliação', alerts([{ id: 1, date: add(D, -1), spo2: 90 }, { id: 0, date: D, spo2: 91 }], D, 480).some((a) => a.tone === 'alert' && a.text.includes('avaliação médica')))
ok('dívida de sono da semana', sleepDebt(tired, D, 480) === (480 - 330) + 3 * (480 - 320) + 3 * (480 - 455), sleepDebt(tired, D, 480))
// junção de dados
const m1 = mergeDay(null, { date: D, rhr: 58, hrv: 61.4, spo2: 97.26, steps: 8123.7, sleep: { start: '22:10', end: '6:05', deepMin: 80, remMin: 95, awakeMin: 25 } }, 'foto')
ok('junção cria o dia com os campos válidos', m1.id === 20261231 && m1.rhr === 58 && m1.hrv === 61 && m1.spo2 === 97.3 && m1.steps === 8124 && m1.sleep!.end === '06:05' && sleepMinutes(m1.sleep) === 450, JSON.stringify(m1))
const m2 = mergeDay(m1, { date: D, rhr: 900, hrv: null, energy: 4, sleep: { minutes: 0 } }, 'manual')
ok('junção ignora valores absurdos e vazios e mantém o que havia', m2.rhr === 58 && m2.hrv === 61 && m2.energy === 4 && sleepMinutes(m2.sleep) === 450 && m2.sources!.join() === 'foto,manual')
const ov = overview({ days: [...hist, { id: 0, date: D, sleep: { start: '22:00', end: '06:00', minutes: 455 }, rhr: 56, hrv: 63, activeKcal: 700, energy: 4, soreness: 2, stress: 2 }], date: D, goalMin: 480, trainingStart: '07:00', bmr: 1780, maintenance: 2760 })
ok('visão geral: série de 30 dias, última noite, médias e gasto medido', ov.series.length === 30 && ov.lastNight?.date === D && ov.avg7.nights === 7 && ov.avg7.rhr != null && ov.energy?.measured === Math.round((1780 + ov.avg7.activeKcal!) / 0.9 / 10) * 10 && ov.readiness != null, JSON.stringify({ r: ov.readiness?.score, e: ov.energy, a: ov.avg7 }))
const empty = overview({ days: [], date: D, goalMin: 480, trainingStart: '07:00' })
ok('visão geral vazia não quebra', empty.readiness === null && empty.lastNight === null && empty.alerts.length === 0 && empty.series.every((s) => s.sleepMin == null))
console.log(fails ? `${fails} FALHAS` : 'TUDO CERTO')
process.exit(fails ? 1 : 0)
