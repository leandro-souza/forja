// Catálogo de exercícios em máquinas e polias. A ordem dentro do grupo define a prioridade de escolha.
export interface Exercise { code: string; name: string; group: string; img: string; compound: boolean; /** carga sobre a coluna: 1 = tronco apoiado, 2 = moderada, 3 = alta */ spine: number; cue: string }

export const GROUP_LABELS: Record<string, string> = {
  "PEITO": "Peitoral",
  "COSTAS": "Costas",
  "OMBROS": "Ombros",
  "TRAPEZIO": "Trapézio",
  "BICEPS": "Bíceps",
  "TRICEPS": "Tríceps",
  "QUADRICEPS": "Quadríceps",
  "POSTERIORES": "Posteriores de coxa",
  "GLUTEOS": "Glúteos e quadril",
  "PANTURRILHAS": "Panturrilhas",
  "CORE": "Abdômen e core"
}

export const EXERCISES: Exercise[] = [
  {"code": "supino_reto_maquina", "name": "Supino reto na máquina articulada", "group": "PEITO", "img": "Leverage_Chest_Press", "compound": true, "spine": 1, "cue": "Ajuste o banco para as pegadas ficarem na linha do meio do peito. Escápulas juntas e para baixo, desça controlando até alongar o peitoral e empurre sem travar os cotovelos. Mantenha as costas e a cabeça apoiadas no encosto durante toda a série."},
  {"code": "supino_inclinado_maquina", "name": "Supino inclinado na máquina articulada", "group": "PEITO", "img": "Leverage_Incline_Chest_Press", "compound": true, "spine": 1, "cue": "Pegadas na linha da parte alta do peito. Cotovelos a cerca de 45° do tronco, desça em 3 segundos e suba sem tirar os ombros do encosto."},
  {"code": "peck_deck", "name": "Crucifixo na máquina (peck deck)", "group": "PEITO", "img": "Butterfly", "compound": false, "spine": 1, "cue": "Cotovelos levemente flexionados e na altura dos ombros. Feche até as mãos quase se tocarem, segure 1 segundo e volte devagar até sentir o peitoral alongar."},
  {"code": "crossover_baixa", "name": "Crossover na polia baixa", "group": "PEITO", "img": "Low_Cable_Crossover", "compound": false, "spine": 1, "cue": "Polias embaixo, um pé à frente e tronco firme. Suba as mãos em arco até a altura do rosto, apertando a parte alta do peito, e desça controlando."},
  {"code": "supino_declinado_maquina", "name": "Supino declinado na máquina", "group": "PEITO", "img": "Leverage_Decline_Chest_Press", "compound": true, "spine": 1, "cue": "Empurre para a frente e para baixo, pensando em aproximar os braços na linha inferior do peito. Mantenha as costas e a cabeça apoiadas no encosto durante toda a série."},
  {"code": "crossover_alta", "name": "Crossover na polia alta", "group": "PEITO", "img": "Cable_Crossover", "compound": false, "spine": 1, "cue": "Polias no alto, leve inclinação do tronco à frente sem arredondar a lombar. Desça as mãos em arco até cruzarem à frente do quadril e volte devagar."},
  {"code": "supino_vertical", "name": "Supino vertical sentado (chest press)", "group": "PEITO", "img": "Machine_Bench_Press", "compound": true, "spine": 1, "cue": "Banco regulado para as mãos ficarem na altura do peito. Empurre à frente sem desencostar os ombros e volte até os cotovelos passarem um pouco da linha do tronco."},
  {"code": "crucifixo_polia_banco", "name": "Crucifixo no banco com polias", "group": "PEITO", "img": "Flat_Bench_Cable_Flyes", "compound": false, "spine": 1, "cue": "Deitado no banco entre as polias baixas, abra os braços com cotovelos semiflexionados e feche em arco acima do peito."},
  {"code": "supino_inclinado_smith", "name": "Supino inclinado no Smith", "group": "PEITO", "img": "Smith_Machine_Incline_Bench_Press", "compound": true, "spine": 1, "cue": "Banco a 30°, barra descendo na parte alta do peito. Pés firmes no chão e lombar em posição neutra."},
  {"code": "puxada_aberta", "name": "Puxada alta com barra aberta", "group": "COSTAS", "img": "Wide-Grip_Lat_Pulldown", "compound": true, "spine": 1, "cue": "Coxas travadas no apoio, peito aberto. Puxe a barra até a parte alta do peito levando os cotovelos para baixo e para trás, sem balançar o tronco."},
  {"code": "remada_maquina_apoio", "name": "Remada na máquina com apoio no peito", "group": "COSTAS", "img": "Leverage_Iso_Row", "compound": true, "spine": 1, "cue": "Peito colado no apoio do começo ao fim: é isso que protege a lombar. Puxe os cotovelos para trás juntando as escápulas e volte até alongar as costas."},
  {"code": "puxada_triangulo", "name": "Puxada alta com triângulo", "group": "COSTAS", "img": "V-Bar_Pulldown", "compound": true, "spine": 1, "cue": "Pegada neutra, puxe o triângulo até o peito mantendo o tronco quase vertical. Controle a volta até estender os braços."},
  {"code": "pulldown", "name": "Pulldown com braços estendidos", "group": "COSTAS", "img": "Straight-Arm_Pulldown", "compound": false, "spine": 1, "cue": "Braços quase estendidos, leve inclinação à frente com abdômen contraído. Leve a barra até as coxas usando as dorsais, sem dobrar os cotovelos."},
  {"code": "puxada_articulada", "name": "Puxada articulada na máquina", "group": "COSTAS", "img": "Leverage_High_Row", "compound": true, "spine": 1, "cue": "Peito no apoio, puxe as alavancas de cima para baixo trazendo os cotovelos junto ao corpo."},
  {"code": "remada_cavalinho_apoio", "name": "Remada cavalinho com apoio no peito", "group": "COSTAS", "img": "Lying_T-Bar_Row", "compound": true, "spine": 1, "cue": "Use sempre a versão com apoio para o peito. Puxe a barra em direção ao abdômen e desça controlando, sem tirar o peito do apoio."},
  {"code": "puxada_supinada", "name": "Puxada alta com pegada supinada", "group": "COSTAS", "img": "Underhand_Cable_Pulldowns", "compound": true, "spine": 1, "cue": "Palmas voltadas para você, mãos na largura dos ombros. Puxe até o peito com os cotovelos colados ao corpo."},
  {"code": "remada_unilateral_polia", "name": "Remada unilateral sentado na polia", "group": "COSTAS", "img": "Seated_One-arm_Cable_Pulley_Rows", "compound": true, "spine": 1, "cue": "Um braço por vez, tronco ereto e parado. Puxe o cotovelo para trás rente ao corpo."},
  {"code": "remada_baixa", "name": "Remada baixa com triângulo", "group": "COSTAS", "img": "Seated_Cable_Rows", "compound": true, "spine": 2, "cue": "Coluna neutra e tronco parado: quem trabalha são os braços e as escápulas. Se a lombar reclamar, troque pela remada com apoio no peito."},
  {"code": "desenvolvimento_maquina", "name": "Desenvolvimento de ombros na máquina", "group": "OMBROS", "img": "Leverage_Shoulder_Press", "compound": true, "spine": 1, "cue": "Banco ajustado para as mãos partirem da altura das orelhas. Empurre para cima sem travar os cotovelos e sem desencostar a lombar do encosto."},
  {"code": "elevacao_lateral_polia", "name": "Elevação lateral na polia", "group": "OMBROS", "img": "Standing_Low-Pulley_Deltoid_Raise", "compound": false, "spine": 1, "cue": "Um braço por vez, cabo passando pela frente do corpo. Eleve até a linha do ombro com o cotovelo levemente flexionado e desça em 3 segundos."},
  {"code": "crucifixo_inverso", "name": "Crucifixo inverso na máquina", "group": "OMBROS", "img": "Reverse_Machine_Flyes", "compound": false, "spine": 1, "cue": "Peito no apoio, braços na altura dos ombros. Abra até a linha do tronco apertando a parte de trás dos ombros."},
  {"code": "face_pull", "name": "Face pull na polia com corda", "group": "OMBROS", "img": "Face_Pull", "compound": false, "spine": 1, "cue": "Polia na altura do rosto. Puxe a corda em direção à testa abrindo os cotovelos e girando os punhos para trás. Ótimo para a postura dos ombros."},
  {"code": "elevacao_lateral_maquina", "name": "Elevação lateral sentado", "group": "OMBROS", "img": "Cable_Seated_Lateral_Raise", "compound": false, "spine": 1, "cue": "Sentado, tronco ereto. Eleve os braços até a linha dos ombros, cotovelos liderando o movimento."},
  {"code": "elevacao_frontal_polia", "name": "Elevação frontal na polia", "group": "OMBROS", "img": "Front_Cable_Raise", "compound": false, "spine": 1, "cue": "De costas para a polia baixa, eleve o braço à frente até a altura dos olhos, sem jogar o tronco para trás."},
  {"code": "desenvolvimento_smith", "name": "Desenvolvimento sentado no Smith", "group": "OMBROS", "img": "Smith_Machine_Overhead_Shoulder_Press", "compound": true, "spine": 2, "cue": "Banco a 80–90° com encosto. Barra descendo à frente do rosto até a altura do queixo."},
  {"code": "encolhimento_maquina", "name": "Encolhimento na máquina", "group": "TRAPEZIO", "img": "Leverage_Shrug", "compound": false, "spine": 2, "cue": "Eleve os ombros em direção às orelhas, segure 1 segundo e desça devagar. Não gire os ombros e mantenha o abdômen firme."},
  {"code": "encolhimento_polia", "name": "Encolhimento na polia baixa", "group": "TRAPEZIO", "img": "Cable_Shrugs", "compound": false, "spine": 2, "cue": "Barra reta na polia baixa, braços estendidos. Suba os ombros na vertical e desça controlando."},
  {"code": "rosca_scott_maquina", "name": "Rosca Scott na máquina", "group": "BICEPS", "img": "Machine_Preacher_Curls", "compound": false, "spine": 1, "cue": "Braços totalmente apoiados. Suba contraindo o bíceps e desça em 3 segundos até quase estender os cotovelos."},
  {"code": "rosca_martelo_corda", "name": "Rosca martelo na polia com corda", "group": "BICEPS", "img": "Cable_Hammer_Curls_-_Rope_Attachment", "compound": false, "spine": 1, "cue": "Pegada neutra na corda, cotovelos colados ao tronco. Suba sem balançar o corpo."},
  {"code": "rosca_polia_barra", "name": "Rosca direta na polia com barra", "group": "BICEPS", "img": "Standing_Biceps_Cable_Curl", "compound": false, "spine": 1, "cue": "Cotovelos fixos ao lado do corpo, abdômen contraído. A polia mantém tensão constante: não descanse embaixo."},
  {"code": "rosca_maquina", "name": "Rosca bíceps na máquina", "group": "BICEPS", "img": "Machine_Bicep_Curl", "compound": false, "spine": 1, "cue": "Ajuste o banco para o cotovelo alinhar com o eixo da máquina. Movimento completo, sem tirar os braços do apoio."},
  {"code": "rosca_polia_alta", "name": "Rosca bíceps na polia alta", "group": "BICEPS", "img": "High_Cable_Curls", "compound": false, "spine": 1, "cue": "Entre as duas polias altas, braços abertos na linha dos ombros. Flexione levando as mãos em direção às orelhas."},
  {"code": "rosca_scott_polia", "name": "Rosca Scott na polia", "group": "BICEPS", "img": "Cable_Preacher_Curl", "compound": false, "spine": 1, "cue": "Banco Scott de frente para a polia baixa. Tensão contínua do início ao fim."},
  {"code": "triceps_corda", "name": "Tríceps na polia com corda", "group": "TRICEPS", "img": "Triceps_Pushdown_-_Rope_Attachment", "compound": false, "spine": 1, "cue": "Cotovelos colados ao tronco. Estenda os braços abrindo a corda no final e volte até os antebraços passarem da horizontal."},
  {"code": "triceps_frances_corda", "name": "Tríceps francês na polia com corda", "group": "TRICEPS", "img": "Cable_Rope_Overhead_Triceps_Extension", "compound": false, "spine": 1, "cue": "De costas para a polia, cotovelos apontados para a frente e próximos da cabeça. Estenda os braços sem arquear a lombar; um pé à frente ajuda."},
  {"code": "triceps_barra", "name": "Tríceps na polia com barra reta", "group": "TRICEPS", "img": "Triceps_Pushdown", "compound": false, "spine": 1, "cue": "Pegada pronada, ombros para baixo. Empurre a barra até estender totalmente os cotovelos."},
  {"code": "triceps_maquina", "name": "Tríceps na máquina", "group": "TRICEPS", "img": "Machine_Triceps_Extension", "compound": false, "spine": 1, "cue": "Braços apoiados, estenda os cotovelos por completo e volte devagar."},
  {"code": "paralelas_maquina", "name": "Paralelas na máquina", "group": "TRICEPS", "img": "Dip_Machine", "compound": true, "spine": 1, "cue": "Tronco ereto para enfatizar o tríceps, cotovelos apontando para trás. Empurre até estender os braços."},
  {"code": "triceps_testa_polia", "name": "Tríceps testa na polia", "group": "TRICEPS", "img": "Cable_Lying_Triceps_Extension", "compound": false, "spine": 1, "cue": "Deitado no banco, cotovelos apontados para o teto e parados. Só os antebraços se movem."},
  {"code": "triceps_barra_v", "name": "Tríceps na polia com barra V", "group": "TRICEPS", "img": "Triceps_Pushdown_-_V-Bar_Attachment", "compound": false, "spine": 1, "cue": "Mesma execução da barra reta, com punhos em posição mais confortável."},
  {"code": "extensora", "name": "Cadeira extensora", "group": "QUADRICEPS", "img": "Leg_Extensions", "compound": false, "spine": 1, "cue": "Encosto ajustado para o joelho alinhar com o eixo da máquina. Estenda até o fim, segure 1 segundo e desça em 3 segundos."},
  {"code": "leg_press_45", "name": "Leg press 45°", "group": "QUADRICEPS", "img": "Leg_Press", "compound": true, "spine": 2, "cue": "Pés na largura dos ombros. Desça só até onde o quadril continua colado no banco: se a lombar arredondar, o movimento foi longe demais. Não trave os joelhos em cima."},
  {"code": "hack", "name": "Agachamento hack na máquina", "group": "QUADRICEPS", "img": "Hack_Squat", "compound": true, "spine": 2, "cue": "Costas inteiras no encosto, abdômen contraído. Desça até as coxas ficarem paralelas à plataforma e suba empurrando pelo meio do pé."},
  {"code": "extensora_unilateral", "name": "Cadeira extensora unilateral", "group": "QUADRICEPS", "img": "Single-Leg_Leg_Extension", "compound": false, "spine": 1, "cue": "Uma perna por vez para corrigir diferenças entre os lados. Comece pela perna mais fraca."},
  {"code": "leg_press_fechado", "name": "Leg press 45° com pés fechados", "group": "QUADRICEPS", "img": "Narrow_Stance_Leg_Press", "compound": true, "spine": 2, "cue": "Pés próximos e mais baixos na plataforma para enfatizar o quadríceps. Mesma regra: quadril sempre colado no banco."},
  {"code": "agachamento_smith", "name": "Agachamento no Smith", "group": "QUADRICEPS", "img": "Smith_Machine_Squat", "compound": true, "spine": 3, "cue": "Carga direta sobre a coluna. Só entra no protocolo de quem não relata dor nas costas."},
  {"code": "mesa_flexora", "name": "Mesa flexora", "group": "POSTERIORES", "img": "Lying_Leg_Curls", "compound": false, "spine": 1, "cue": "Quadril colado no banco durante todo o movimento. Flexione até o apoio encostar perto dos glúteos e desça em 3 segundos."},
  {"code": "cadeira_flexora", "name": "Cadeira flexora", "group": "POSTERIORES", "img": "Seated_Leg_Curl", "compound": false, "spine": 1, "cue": "Trave bem as coxas. Flexione os joelhos por completo e controle a volta até quase estender."},
  {"code": "flexora_em_pe", "name": "Flexora em pé unilateral", "group": "POSTERIORES", "img": "Standing_Leg_Curl", "compound": false, "spine": 1, "cue": "Uma perna por vez, tronco apoiado. Suba o calcanhar em direção ao glúteo sem girar o quadril."},
  {"code": "abdutora", "name": "Cadeira abdutora", "group": "GLUTEOS", "img": "Thigh_Abductor", "compound": false, "spine": 1, "cue": "Tronco levemente inclinado à frente com a coluna reta. Abra as pernas ao máximo, segure 1 segundo e volte devagar."},
  {"code": "elevacao_pelvica", "name": "Elevação pélvica na máquina ou no Smith", "group": "GLUTEOS", "img": "Barbell_Hip_Thrust", "compound": true, "spine": 2, "cue": "Escápulas apoiadas no banco, queixo levemente recolhido. Suba o quadril contraindo os glúteos, sem hiperestender a lombar no topo."},
  {"code": "gluteo_polia", "name": "Extensão de quadril na polia", "group": "GLUTEOS", "img": "One-Legged_Cable_Kickback", "compound": false, "spine": 1, "cue": "Tornozeleira na polia baixa, tronco apoiado e firme. Leve a perna para trás apertando o glúteo, sem arquear a lombar."},
  {"code": "adutora", "name": "Cadeira adutora", "group": "GLUTEOS", "img": "Thigh_Adductor", "compound": false, "spine": 1, "cue": "Feche as pernas de forma controlada e volte devagar até sentir alongar a parte interna da coxa."},
  {"code": "panturrilha_sentado", "name": "Panturrilha sentado na máquina", "group": "PANTURRILHAS", "img": "Seated_Calf_Raise", "compound": false, "spine": 1, "cue": "Desça o calcanhar até alongar bem, pause 1 segundo embaixo e suba o máximo que conseguir."},
  {"code": "panturrilha_leg", "name": "Panturrilha no leg press", "group": "PANTURRILHAS", "img": "Calf_Press_On_The_Leg_Press_Machine", "compound": false, "spine": 1, "cue": "Só a ponta dos pés na plataforma, joelhos quase estendidos. Amplitude completa, sem quicar."},
  {"code": "panturrilha_em_pe", "name": "Panturrilha em pé na máquina", "group": "PANTURRILHAS", "img": "Standing_Calf_Raises", "compound": false, "spine": 2, "cue": "Joelhos estendidos, corpo alinhado. Suba na ponta dos pés e desça alongando."},
  {"code": "prancha", "name": "Prancha ventral", "group": "CORE", "img": "Plank", "compound": false, "spine": 1, "cue": "Cotovelos sob os ombros, corpo em linha reta, glúteos e abdômen contraídos. Pare quando o quadril começar a cair."},
  {"code": "dead_bug", "name": "Dead bug", "group": "CORE", "img": "Dead_Bug", "compound": false, "spine": 1, "cue": "Deitado de costas, lombar encostada no chão. Estenda braço e perna opostos sem deixar a lombar descolar."},
  {"code": "abdominal_maquina", "name": "Abdominal na máquina", "group": "CORE", "img": "Ab_Crunch_Machine", "compound": false, "spine": 1, "cue": "Enrole o tronco aproximando as costelas do quadril. O movimento é do abdômen, não dos braços."},
  {"code": "pallof", "name": "Pallof press na polia", "group": "CORE", "img": "Pallof_Press", "compound": false, "spine": 1, "cue": "De lado para a polia, empurre o pegador à frente do peito e resista à rotação do tronco. Excelente para estabilizar a coluna."},
  {"code": "abdominal_polia", "name": "Abdominal na polia com corda", "group": "CORE", "img": "Cable_Crunch", "compound": false, "spine": 1, "cue": "Ajoelhado, corda ao lado da cabeça. Flexione a coluna levando os cotovelos em direção aos joelhos."},
]

const BY_CODE = new Map(EXERCISES.map((e) => [e.code, e]))

export function exercise(code: string): Exercise {
  const e = BY_CODE.get(code)
  if (!e) throw new Error(`Exercício desconhecido: ${code}`)
  return e
}

export const knownExercise = (code: string) => BY_CODE.has(code)

export const ofGroup = (group: string) => EXERCISES.filter((e) => e.group === group)

export const groupLabel = (group: string) => GROUP_LABELS[group] ?? group
