// Reconhecimento de refeições por foto ou texto, usando o próprio Claude da conta de quem abre o aplicativo.
import { FoodItem, makeItem } from './core/diary'
import { category, findFood, foodCatalog } from './core/nutrition'

export class VisionError extends Error {}

let sample: any = null
let photoOk = false
let checked: Promise<{ aiEnabled: boolean; photo: boolean; provider: string | null; model: string | null }> | null = null

/** Diz se a IA está disponível nesta visualização e se aceita fotos. */
export function visionStatus() {
  if (!checked) {
    checked = (async () => {
      const claude = (window as any).claude
      if (!claude?.use) return { aiEnabled: false, photo: false, provider: null, model: null }
      const wait = new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000))
      sample = await Promise.race([claude.use('sample'), wait])
      if (!sample) { checked = null; return { aiEnabled: false, photo: false, provider: null, model: null } }
      try { photoOk = !!(await sample.limits())?.images } catch { photoOk = false }
      return { aiEnabled: true, photo: photoOk, provider: 'claude', model: null }
    })()
  }
  return checked
}

function prompt(hasImage: boolean, text: string | null | undefined, plannedMeal: string | null): string {
  let s = 'Você é um nutricionista esportivo brasileiro que estima o conteúdo de refeições. '
  s += hasImage
    ? 'Analise a foto e identifique cada alimento, bebida ou produto embalado visível. '
    : 'A partir da descrição abaixo, identifique cada alimento e bebida consumidos. '
  s += 'Regras:\n'
  s += '1. Estime a quantidade de cada item em gramas (ou mililitros para líquidos). Na foto, use como escala o prato (cerca de 26 cm), talheres, copos (americano 190 ml, comum 250 ml) e a mão. Considere a parte comestível, já pronta para consumo.\n'
  s += '2. Em embalagens fechadas, leia marca, produto e peso ou volume do rótulo e use a tabela nutricional típica do produto.\n'
  s += '3. Separe os componentes de pratos compostos (arroz, feijão, carne, salada) em itens distintos. Inclua óleo, manteiga ou molho quando forem evidentes.\n'
  s += '4. Para cada item informe os valores por 100 g (ou 100 ml): kcal, proteína, carboidrato e gordura, com base na tabela TACO quando possível.\n'
  s += '5. Se o item corresponder a um alimento da lista de códigos abaixo, preencha "codigo" com o código exato; caso contrário use null.\n'
  s += '6. "categoria" deve ser uma de: PROTEINA, CARBOIDRATO, GORDURA, FRUTA, VEGETAL, LATICINIO, BEBIDA, OUTRO.\n'
  s += '7. "confianca" vai de 0 a 1 e reflete a certeza sobre a identificação e a quantidade.\n'
  s += '8. Não invente itens que não aparecem. Se a imagem não mostrar comida, devolva a lista vazia.\n\n'
  s += 'Códigos conhecidos:\n'
  for (const f of foodCatalog()) s += `- ${f.code}: ${f.name}\n`
  if (plannedMeal) s += `\nContexto: o cardápio previa para esta refeição: ${plannedMeal}. Use apenas para desempatar itens parecidos; registre o que realmente aparece.\n`
  if (text && text.trim()) s += `${hasImage ? '\nObservação do usuário: ' : '\nDescrição do usuário: '}${text.trim()}\n`
  s += '\nResponda somente com JSON válido, sem texto antes ou depois, neste formato:\n'
  s += '{"descricao":"resumo curto da refeição","itens":[{"nome":"Arroz branco cozido","codigo":"arroz","quantidade":150,"unidade":"g","kcal_100":128,"proteina_100":2.5,"carboidrato_100":28.1,"gordura_100":0.2,"categoria":"CARBOIDRATO","confianca":0.8}]}'
  return s
}

const num = (v: unknown, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback }

/** Converte a resposta do modelo em itens do diário, preferindo os valores do catálogo quando o código é conhecido. */
export function parseAnswer(root: any): { description: string; items: FoodItem[] } {
  const items: FoodItem[] = []
  for (const n of Array.isArray(root?.itens) ? root.itens : []) {
    const qty = num(n?.quantidade)
    const name = typeof n?.nome === 'string' ? n.nome.trim() : ''
    if (qty <= 0 || !name) continue
    const known = findFood(typeof n.codigo === 'string' ? n.codigo : null)
    const confidence = Math.max(0, Math.min(1, n.confianca == null ? 0.5 : num(n.confianca, 0.5)))
    const unit = String(n.unidade || '').toLowerCase() === 'ml' ? 'ml' : 'g'
    if (known) items.push(makeItem(known.code, known.name, qty, unit, known.kcal, known.p, known.c, known.f, category(known.code), confidence, confidence >= 0.5))
    else items.push(makeItem(null, name.slice(0, 80), qty, unit, num(n.kcal_100), num(n.proteina_100), num(n.carboidrato_100), num(n.gordura_100), String(n.categoria || '').toUpperCase(), confidence, confidence >= 0.5))
  }
  return { description: typeof root?.descricao === 'string' ? root.descricao.slice(0, 300) : '', items }
}

function toBlob(base64: string, type: string): Blob {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

export async function analyzeMeal(imageBase64: string | null | undefined, mediaType: string | null | undefined, text: string | null | undefined, plannedMeal: string | null) {
  const hasImage = !!imageBase64
  if (!hasImage && !(text && text.trim())) throw new VisionError('Envie uma foto ou descreva o que comeu.')
  const status = await visionStatus()
  if (!status.aiEnabled || !sample) throw new VisionError('O reconhecimento por IA não está disponível nesta visualização. Registre os itens pela busca ou use "Comi o planejado".')
  if (hasImage && !status.photo) throw new VisionError('Esta visualização não aceita fotos para a IA. Descreva a refeição por texto ou adicione os itens pela busca.')
  let answer: any
  try {
    answer = await sample.json(prompt(hasImage, text, plannedMeal), { ...(hasImage ? { images: [toBlob(imageBase64!, mediaType || 'image/jpeg')] } : {}), modelTier: 'default', cache: false })
  } catch (e: any) {
    const code = e?.code
    if (code === 'not_granted') throw new VisionError('O uso da IA não foi autorizado. Toque de novo e aceite o pedido, ou registre os itens manualmente.')
    if (code === 'rate_limited') throw new VisionError('O limite de uso do Claude foi atingido por agora. Aguarde alguns minutos e tente de novo, ou registre manualmente.')
    if (code === 'invalid_json') throw new VisionError('A IA não devolveu uma resposta utilizável. Tente outra foto, mais de cima e com boa luz.')
    throw new VisionError('Não foi possível falar com a IA agora. Tente de novo ou registre manualmente.')
  }
  return parseAnswer(answer)
}

// ---------- Dados de sono e saúde lidos de capturas de tela ou de texto ----------

function healthPrompt(hasImages: boolean, text: string | null | undefined, today: string): string {
  const weekday = new Date(`${today}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long' })
  let s = 'Você extrai dados de sono e de saúde de aplicativos como o Saúde do iPhone e de relógios (Apple Watch, Garmin, Xiaomi, Amazfit, Huawei, Samsung, Fitbit, Oura, Whoop). '
  s += hasImages ? 'Leia as capturas de tela enviadas. ' : 'Leia o texto abaixo. '
  s += `Hoje é ${weekday}, ${today}. Regras:\n`
  s += '1. Agrupe os valores por dia. Use a data mostrada na tela ("Hoje", "Ontem", dia da semana ou data); se não houver data, considere hoje.\n'
  s += '2. O sono pertence ao dia em que a pessoa ACORDOU (a noite de 30 para 31 entra no dia 31).\n'
  s += '3. Copie apenas o que está escrito. Nunca estime nem invente: o que não aparece fica null.\n'
  s += '4. Converta durações para minutos (7 h 32 min = 452) e horários para HH:MM em 24 horas.\n'
  s += '5. "Núcleo", "Essencial" ou "Leve" é sono leve. "Tempo na cama" é diferente de "tempo dormindo".\n'
  s += '6. Frequência cardíaca: use a de REPOUSO; ignore a média do dia e a de treino. VFC (HRV) em milissegundos.\n'
  s += '7. Se uma tela mostrar médias de uma semana ou de um mês, não as registre como se fossem de um dia; descreva em "observacao".\n'
  if (text && text.trim()) s += `\n${hasImages ? 'Observação do usuário' : 'Texto'}:\n${text.trim().slice(0, 6000)}\n`
  s += '\nResponda somente com JSON válido, neste formato (um objeto por dia, campos ausentes como null):\n'
  s += '{"dias":[{"data":"AAAA-MM-DD","sono":{"inicio":"22:40","fim":"06:10","total_min":430,"na_cama_min":450,"profundo_min":70,"rem_min":95,"leve_min":265,"acordado_min":20,"pontuacao":82},"fc_repouso":56,"vfc_ms":61,"spo2":97,"freq_respiratoria":14.5,"passos":8450,"kcal_ativas":610,"min_exercicio":72,"vo2max":41.2}],"observacao":"texto curto ou vazio"}'
  return s
}

const fieldOrNull = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** Converte a resposta do modelo em dias de dados, descartando datas inválidas ou futuras. */
export function parseHealthAnswer(root: any, today: string) {
  const days = []
  for (const d of Array.isArray(root?.dias) ? root.dias : []) {
    const date = typeof d?.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.data) ? d.data : today
    if (date > today) continue
    const sn = d?.sono && typeof d.sono === 'object' ? d.sono : null
    const sleep = sn ? {
      start: typeof sn.inicio === 'string' ? sn.inicio : null, end: typeof sn.fim === 'string' ? sn.fim : null, minutes: fieldOrNull(sn.total_min), inBedMin: fieldOrNull(sn.na_cama_min),
      deepMin: fieldOrNull(sn.profundo_min), remMin: fieldOrNull(sn.rem_min), lightMin: fieldOrNull(sn.leve_min), awakeMin: fieldOrNull(sn.acordado_min), score: fieldOrNull(sn.pontuacao),
    } : null
    const day = { date, sleep, rhr: fieldOrNull(d.fc_repouso), hrv: fieldOrNull(d.vfc_ms), spo2: fieldOrNull(d.spo2), respRate: fieldOrNull(d.freq_respiratoria), steps: fieldOrNull(d.passos), activeKcal: fieldOrNull(d.kcal_ativas), exerciseMin: fieldOrNull(d.min_exercicio), vo2max: fieldOrNull(d.vo2max) }
    const hasSleep = !!sleep && Object.values(sleep).some((v) => v != null)
    if (hasSleep || Object.entries(day).some(([k, v]) => k !== 'date' && k !== 'sleep' && v != null)) days.push({ ...day, sleep: hasSleep ? sleep : null })
  }
  return { days, note: typeof root?.observacao === 'string' ? root.observacao.slice(0, 300) : '' }
}

export async function analyzeHealth(images: { data: string; mediaType?: string }[], text: string | null | undefined, today: string) {
  const hasImages = images.length > 0
  if (!hasImages && !(text && text.trim())) throw new VisionError('Envie pelo menos uma captura de tela ou cole o texto com os dados.')
  const status = await visionStatus()
  if (!status.aiEnabled || !sample) throw new VisionError('A leitura por IA não está disponível nesta visualização. Use o registro manual.')
  if (hasImages && !status.photo) throw new VisionError('Esta visualização não aceita imagens para a IA. Cole os dados como texto ou use o registro manual.')
  let answer: any
  try {
    answer = await sample.json(healthPrompt(hasImages, text, today), { ...(hasImages ? { images: images.slice(0, 4).map((i) => toBlob(i.data, i.mediaType || 'image/jpeg')) } : {}), modelTier: 'default', cache: false })
  } catch (e: any) {
    const code = e?.code
    if (code === 'not_granted') throw new VisionError('O uso da IA não foi autorizado. Toque de novo e aceite o pedido, ou use o registro manual.')
    if (code === 'rate_limited') throw new VisionError('O limite de uso do Claude foi atingido por agora. Aguarde alguns minutos e tente de novo, ou use o registro manual.')
    if (code === 'invalid_json') throw new VisionError('A IA não devolveu uma resposta utilizável. Tente capturas mais nítidas, uma tela por imagem.')
    throw new VisionError('Não foi possível falar com a IA agora. Tente de novo ou use o registro manual.')
  }
  return parseHealthAnswer(answer, today)
}
