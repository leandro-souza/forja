// Tabela de alimentos e opções de refeição. Valores aproximados por 100 g de alimento pronto (base: tabela TACO).
export interface Food { code: string; name: string; kcal: number; p: number; c: number; f: number; unit: string; unitG: number; section: string }
/** Papéis: P = fonte de proteína, C = fonte de carboidrato, F = fonte de gordura, X = porção fixa */
export interface MealItem { food: string; grams: number; role: 'P' | 'C' | 'F' | 'X' }
export interface MealOption { name: string; items: MealItem[] }

export const FOODS: Food[] = [
  {"code": "cuscuz", "name": "Cuscuz de milho", "kcal": 113.0, "p": 2.2, "c": 25.3, "f": 0.7, "unit": "fatia média", "unitG": 130.0, "section": "Mercearia"},
  {"code": "tapioca", "name": "Tapioca (goma hidratada)", "kcal": 240.0, "p": 0.0, "c": 59.0, "f": 0.0, "unit": "colher de sopa", "unitG": 20.0, "section": "Mercearia"},
  {"code": "arroz", "name": "Arroz branco cozido", "kcal": 128.0, "p": 2.5, "c": 28.1, "f": 0.2, "unit": "colher de servir", "unitG": 45.0, "section": "Mercearia"},
  {"code": "feijao", "name": "Feijão carioca cozido", "kcal": 76.0, "p": 4.8, "c": 13.6, "f": 0.5, "unit": "concha média", "unitG": 100.0, "section": "Mercearia"},
  {"code": "feijao_corda", "name": "Feijão de corda cozido", "kcal": 78.0, "p": 5.1, "c": 13.5, "f": 0.6, "unit": "concha média", "unitG": 100.0, "section": "Mercearia"},
  {"code": "macaxeira", "name": "Macaxeira cozida", "kcal": 125.0, "p": 0.6, "c": 30.1, "f": 0.3, "unit": "pedaço médio", "unitG": 100.0, "section": "Feira"},
  {"code": "inhame", "name": "Inhame cozido", "kcal": 116.0, "p": 1.5, "c": 27.0, "f": 0.1, "unit": "rodela grossa", "unitG": 60.0, "section": "Feira"},
  {"code": "batata_doce", "name": "Batata-doce cozida", "kcal": 77.0, "p": 0.6, "c": 18.4, "f": 0.1, "unit": "unidade pequena", "unitG": 120.0, "section": "Feira"},
  {"code": "banana_terra", "name": "Banana-da-terra cozida", "kcal": 128.0, "p": 1.4, "c": 33.7, "f": 0.2, "unit": "unidade", "unitG": 150.0, "section": "Feira"},
  {"code": "pao", "name": "Pão francês", "kcal": 300.0, "p": 8.0, "c": 58.6, "f": 3.1, "unit": "unidade", "unitG": 50.0, "section": "Padaria"},
  {"code": "aveia", "name": "Aveia em flocos", "kcal": 394.0, "p": 13.9, "c": 66.6, "f": 8.5, "unit": "colher de sopa", "unitG": 15.0, "section": "Mercearia"},
  {"code": "banana", "name": "Banana-prata", "kcal": 98.0, "p": 1.3, "c": 26.0, "f": 0.1, "unit": "unidade", "unitG": 90.0, "section": "Feira"},
  {"code": "mamao", "name": "Mamão", "kcal": 45.0, "p": 0.8, "c": 11.6, "f": 0.1, "unit": "fatia", "unitG": 150.0, "section": "Feira"},
  {"code": "manga", "name": "Manga", "kcal": 64.0, "p": 0.5, "c": 16.0, "f": 0.2, "unit": "unidade pequena", "unitG": 200.0, "section": "Feira"},
  {"code": "goiaba", "name": "Goiaba", "kcal": 54.0, "p": 1.1, "c": 13.0, "f": 0.4, "unit": "unidade", "unitG": 150.0, "section": "Feira"},
  {"code": "abacaxi", "name": "Abacaxi", "kcal": 48.0, "p": 0.9, "c": 12.3, "f": 0.1, "unit": "fatia", "unitG": 100.0, "section": "Feira"},
  {"code": "laranja", "name": "Laranja", "kcal": 46.0, "p": 1.0, "c": 11.5, "f": 0.1, "unit": "unidade", "unitG": 150.0, "section": "Feira"},
  {"code": "melancia", "name": "Melancia", "kcal": 33.0, "p": 0.9, "c": 8.1, "f": 0.0, "unit": "fatia", "unitG": 200.0, "section": "Feira"},
  {"code": "ovo", "name": "Ovo de galinha", "kcal": 146.0, "p": 13.3, "c": 0.6, "f": 9.5, "unit": "unidade", "unitG": 50.0, "section": "Açougue e ovos"},
  {"code": "frango", "name": "Peito de frango grelhado ou desfiado", "kcal": 159.0, "p": 32.0, "c": 0.0, "f": 2.5, "unit": "filé médio", "unitG": 120.0, "section": "Açougue e ovos"},
  {"code": "carne_sol", "name": "Carne de sol magra dessalgada", "kcal": 210.0, "p": 33.0, "c": 0.0, "f": 8.0, "unit": "pedaço médio", "unitG": 100.0, "section": "Açougue e ovos"},
  {"code": "patinho", "name": "Carne bovina magra (patinho ou coxão mole)", "kcal": 219.0, "p": 35.9, "c": 0.0, "f": 7.3, "unit": "bife médio", "unitG": 100.0, "section": "Açougue e ovos"},
  {"code": "tilapia", "name": "Filé de tilápia grelhado", "kcal": 128.0, "p": 26.0, "c": 0.0, "f": 2.7, "unit": "filé", "unitG": 120.0, "section": "Açougue e ovos"},
  {"code": "atum", "name": "Atum em água (lata)", "kcal": 110.0, "p": 25.0, "c": 0.0, "f": 1.0, "unit": "lata drenada", "unitG": 120.0, "section": "Mercearia"},
  {"code": "whey", "name": "Whey protein isolado zero lactose", "kcal": 370.0, "p": 87.0, "c": 3.0, "f": 1.0, "unit": "dosador", "unitG": 30.0, "section": "Suplementos"},
  {"code": "leite", "name": "Leite zero lactose semidesnatado", "kcal": 43.0, "p": 3.2, "c": 4.8, "f": 1.2, "unit": "copo", "unitG": 200.0, "section": "Laticínios zero lactose"},
  {"code": "iogurte", "name": "Iogurte natural zero lactose", "kcal": 55.0, "p": 4.0, "c": 6.0, "f": 2.0, "unit": "pote", "unitG": 170.0, "section": "Laticínios zero lactose"},
  {"code": "pasta_amendoim", "name": "Pasta de amendoim integral", "kcal": 590.0, "p": 25.0, "c": 20.0, "f": 50.0, "unit": "colher de sopa", "unitG": 15.0, "section": "Mercearia"},
  {"code": "castanha", "name": "Castanha de caju", "kcal": 570.0, "p": 18.5, "c": 29.1, "f": 46.3, "unit": "punhado", "unitG": 25.0, "section": "Mercearia"},
  {"code": "azeite", "name": "Azeite de oliva", "kcal": 884.0, "p": 0.0, "c": 0.0, "f": 100.0, "unit": "colher de sopa", "unitG": 10.0, "section": "Mercearia"},
  {"code": "abacate", "name": "Abacate", "kcal": 96.0, "p": 1.2, "c": 6.0, "f": 8.4, "unit": "colher de sopa", "unitG": 30.0, "section": "Feira"},
  {"code": "mel", "name": "Mel", "kcal": 309.0, "p": 0.0, "c": 84.0, "f": 0.0, "unit": "colher de sopa", "unitG": 20.0, "section": "Mercearia"},
  {"code": "rapadura", "name": "Rapadura", "kcal": 352.0, "p": 1.0, "c": 90.8, "f": 0.1, "unit": "pedaço pequeno", "unitG": 20.0, "section": "Mercearia"},
  {"code": "salada", "name": "Salada crua (alface, tomate, pepino, cebola)", "kcal": 18.0, "p": 1.0, "c": 3.5, "f": 0.2, "unit": "prato de sobremesa", "unitG": 100.0, "section": "Feira"},
  {"code": "legumes", "name": "Legumes cozidos (abóbora, quiabo, maxixe, chuchu, cenoura)", "kcal": 35.0, "p": 1.2, "c": 7.5, "f": 0.3, "unit": "colher de servir", "unitG": 50.0, "section": "Feira"},
]

export const PRE: MealOption[] = [
  {"name": "Tapioca com ovos e banana", "items": [{"food": "tapioca", "grams": 80.0, "role": "C"}, {"food": "ovo", "grams": 100.0, "role": "P"}, {"food": "banana", "grams": 90.0, "role": "X"}, {"food": "mel", "grams": 10.0, "role": "X"}]},
  {"name": "Cuscuz com ovos e mamão", "items": [{"food": "cuscuz", "grams": 200.0, "role": "C"}, {"food": "ovo", "grams": 100.0, "role": "P"}, {"food": "mamao", "grams": 150.0, "role": "X"}]},
  {"name": "Pão com ovos e rapadura", "items": [{"food": "pao", "grams": 100.0, "role": "C"}, {"food": "ovo", "grams": 100.0, "role": "P"}, {"food": "banana", "grams": 90.0, "role": "X"}, {"food": "rapadura", "grams": 20.0, "role": "X"}]},
]

export const POS: MealOption[] = [
  {"name": "Vitamina de banana com whey e aveia", "items": [{"food": "whey", "grams": 35.0, "role": "P"}, {"food": "leite", "grams": 300.0, "role": "X"}, {"food": "banana", "grams": 180.0, "role": "C"}, {"food": "aveia", "grams": 40.0, "role": "C"}, {"food": "pasta_amendoim", "grams": 15.0, "role": "F"}]},
  {"name": "Cuscuz com frango desfiado e laranja", "items": [{"food": "cuscuz", "grams": 260.0, "role": "C"}, {"food": "frango", "grams": 120.0, "role": "P"}, {"food": "laranja", "grams": 300.0, "role": "X"}, {"food": "azeite", "grams": 5.0, "role": "F"}]},
  {"name": "Macaxeira com carne de sol e mamão", "items": [{"food": "macaxeira", "grams": 250.0, "role": "C"}, {"food": "carne_sol", "grams": 110.0, "role": "P"}, {"food": "mamao", "grams": 150.0, "role": "X"}]},
  {"name": "Whey com tapioca e manga", "items": [{"food": "whey", "grams": 35.0, "role": "P"}, {"food": "tapioca", "grams": 100.0, "role": "C"}, {"food": "manga", "grams": 200.0, "role": "X"}, {"food": "castanha", "grams": 20.0, "role": "F"}]},
]

export const ALMOCO: MealOption[] = [
  {"name": "Arroz, feijão e frango grelhado", "items": [{"food": "arroz", "grams": 200.0, "role": "C"}, {"food": "feijao", "grams": 150.0, "role": "X"}, {"food": "frango", "grams": 170.0, "role": "P"}, {"food": "salada", "grams": 100.0, "role": "X"}, {"food": "legumes", "grams": 100.0, "role": "X"}, {"food": "azeite", "grams": 10.0, "role": "F"}, {"food": "abacaxi", "grams": 100.0, "role": "X"}]},
  {"name": "Baião de dois com carne de sol", "items": [{"food": "arroz", "grams": 180.0, "role": "C"}, {"food": "feijao_corda", "grams": 150.0, "role": "X"}, {"food": "carne_sol", "grams": 150.0, "role": "P"}, {"food": "macaxeira", "grams": 100.0, "role": "C"}, {"food": "salada", "grams": 100.0, "role": "X"}, {"food": "melancia", "grams": 200.0, "role": "X"}]},
  {"name": "Arroz, feijão e tilápia", "items": [{"food": "arroz", "grams": 200.0, "role": "C"}, {"food": "feijao", "grams": 150.0, "role": "X"}, {"food": "tilapia", "grams": 200.0, "role": "P"}, {"food": "legumes", "grams": 150.0, "role": "X"}, {"food": "azeite", "grams": 10.0, "role": "F"}, {"food": "laranja", "grams": 150.0, "role": "X"}]},
  {"name": "Arroz, feijão de corda e carne magra", "items": [{"food": "arroz", "grams": 200.0, "role": "C"}, {"food": "feijao_corda", "grams": 150.0, "role": "X"}, {"food": "patinho", "grams": 150.0, "role": "P"}, {"food": "salada", "grams": 100.0, "role": "X"}, {"food": "legumes", "grams": 100.0, "role": "X"}, {"food": "azeite", "grams": 5.0, "role": "F"}, {"food": "goiaba", "grams": 150.0, "role": "X"}]},
]

export const LANCHE: MealOption[] = [
  {"name": "Pão com atum e abacate", "items": [{"food": "pao", "grams": 100.0, "role": "C"}, {"food": "atum", "grams": 120.0, "role": "P"}, {"food": "abacate", "grams": 60.0, "role": "F"}, {"food": "goiaba", "grams": 150.0, "role": "X"}]},
  {"name": "Iogurte com aveia, banana e castanha", "items": [{"food": "iogurte", "grams": 340.0, "role": "X"}, {"food": "whey", "grams": 20.0, "role": "P"}, {"food": "aveia", "grams": 40.0, "role": "C"}, {"food": "banana", "grams": 90.0, "role": "C"}, {"food": "castanha", "grams": 25.0, "role": "F"}]},
  {"name": "Tapioca com frango e manga", "items": [{"food": "tapioca", "grams": 80.0, "role": "C"}, {"food": "frango", "grams": 100.0, "role": "P"}, {"food": "manga", "grams": 200.0, "role": "X"}, {"food": "castanha", "grams": 15.0, "role": "F"}]},
  {"name": "Cuscuz com ovos e mamão", "items": [{"food": "cuscuz", "grams": 200.0, "role": "C"}, {"food": "ovo", "grams": 150.0, "role": "P"}, {"food": "mamao", "grams": 150.0, "role": "X"}]},
]

export const JANTAR: MealOption[] = [
  {"name": "Inhame com frango e legumes", "items": [{"food": "inhame", "grams": 300.0, "role": "C"}, {"food": "frango", "grams": 170.0, "role": "P"}, {"food": "legumes", "grams": 150.0, "role": "X"}, {"food": "azeite", "grams": 10.0, "role": "F"}]},
  {"name": "Batata-doce com tilápia e salada", "items": [{"food": "batata_doce", "grams": 300.0, "role": "C"}, {"food": "tilapia", "grams": 200.0, "role": "P"}, {"food": "salada", "grams": 100.0, "role": "X"}, {"food": "azeite", "grams": 10.0, "role": "F"}]},
  {"name": "Cuscuz com carne de sol e abóbora", "items": [{"food": "cuscuz", "grams": 260.0, "role": "C"}, {"food": "carne_sol", "grams": 140.0, "role": "P"}, {"food": "legumes", "grams": 150.0, "role": "X"}]},
  {"name": "Banana-da-terra com ovos e frango", "items": [{"food": "banana_terra", "grams": 200.0, "role": "C"}, {"food": "ovo", "grams": 100.0, "role": "P"}, {"food": "frango", "grams": 100.0, "role": "P"}, {"food": "salada", "grams": 100.0, "role": "X"}]},
  {"name": "Macaxeira com carne magra e salada", "items": [{"food": "macaxeira", "grams": 250.0, "role": "C"}, {"food": "patinho", "grams": 150.0, "role": "P"}, {"food": "salada", "grams": 100.0, "role": "X"}, {"food": "azeite", "grams": 5.0, "role": "F"}]},
]

export const CEIA: MealOption[] = [
  {"name": "Iogurte com aveia e pasta de amendoim", "items": [{"food": "iogurte", "grams": 170.0, "role": "X"}, {"food": "aveia", "grams": 30.0, "role": "C"}, {"food": "pasta_amendoim", "grams": 20.0, "role": "F"}]},
  {"name": "Ovos mexidos com pão", "items": [{"food": "ovo", "grams": 100.0, "role": "P"}, {"food": "pao", "grams": 50.0, "role": "C"}, {"food": "abacate", "grams": 45.0, "role": "F"}]},
  {"name": "Leite com aveia, banana e castanha", "items": [{"food": "leite", "grams": 300.0, "role": "X"}, {"food": "aveia", "grams": 30.0, "role": "C"}, {"food": "banana", "grams": 90.0, "role": "X"}, {"food": "castanha", "grams": 20.0, "role": "F"}]},
]
