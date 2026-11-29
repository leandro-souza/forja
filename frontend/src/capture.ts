// Foto escolhida em outra tela (por exemplo, no Início) aguardando o diário alimentar abrir.
let pending: File | null = null

export const setPendingPhoto = (file: File) => { pending = file }

export const takePendingPhoto = () => {
  const f = pending
  pending = null
  return f
}

/** Reduz a foto no próprio aparelho antes de enviar: menos dados móveis e resposta mais rápida. */
export async function shrink(file: Blob, maxSide: number, quality: number): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Não foi possível ler a imagem. Tente outra foto.'))
      el.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}
