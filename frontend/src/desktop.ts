// Forja como aplicativo de computador: instalado a partir do aplicativo do Claude para computador,
// ganha janela e ícone próprios. Fora dessa janela só existe o pedido de instalação.

const use = async (): Promise<any> => {
  const claude = (window as any).claude
  if (!claude?.use) return null
  const wait = new Promise<null>((resolve) => setTimeout(() => resolve(null), 20000))
  return Promise.race([claude.use('desktop'), wait])
}

// Arte original do ícone do Forja, no quadro de 512 (a mesma de brand/build.py, APP_ICON)
const ICON = { stem: [140, 115, 71, 283], top: [140, 115, 233, 67], mid: [140, 223, 175, 67], block: [256, 331, 117, 67], r: 12 } as const

/** Desenha o ícone do aplicativo. `inset` deixa a margem que o macOS espera em volta do quadro. */
export function drawIcon(size = 512, inset = 0): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const tile = size - inset * 2
  ctx.fillStyle = '#0f1b2d'
  ctx.beginPath()
  ctx.roundRect(inset, inset, tile, tile, tile * 0.2265)
  ctx.fill()
  ctx.translate(inset, inset)
  ctx.scale(tile / 512, tile / 512)
  const rect = (r: readonly number[], color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(r[0], r[1], r[2], r[3], ICON.r); ctx.fill() }
  rect(ICON.stem, '#ffb020')
  rect(ICON.top, '#ffb020')
  rect(ICON.mid, '#ffb020')
  rect(ICON.block, '#3dd6b0')
  return canvas.toDataURL('image/png')
}

/** Na janela do aplicativo instalado: aplica o ícone e um tamanho de janela próximo ao do celular. */
export async function setupDesktop() {
  try {
    const desktop = await use()
    if (!desktop?.app?.dock) return
    const platform = await desktop.os?.platform?.().catch(() => '')
    await desktop.app.dock.setIcon(drawIcon(512, platform === 'darwin' ? 50 : 0)).catch(() => {})
    // Sempre as mesmas opções: opções diferentes das atuais recriam a janela e recarregam a página
    await desktop.window?.setOptions({ width: 460, height: 900, minWidth: 360, minHeight: 600 }).catch(() => {})
  } catch { /* sem aplicativo de computador nesta visualização */ }
}

export type InstallState = 'available' | 'installed' | 'unavailable'

/** Diz se esta visualização pode instalar (ou abrir) o Forja como aplicativo de computador. */
export async function installState(): Promise<{ state: InstallState; canOpen: boolean }> {
  try {
    const desktop = await use()
    if (!desktop?.install || desktop.app?.dock) return { state: 'unavailable', canOpen: false }
    const state = await desktop.install.state()
    return { state, canOpen: state === 'installed' && typeof desktop.install.open === 'function' }
  } catch {
    return { state: 'unavailable', canOpen: false }
  }
}

/** Pede a instalação ou abre o aplicativo instalado. Precisa ser chamado direto de um toque. */
export async function installOrOpen(open: boolean): Promise<string> {
  const desktop = await use()
  if (!desktop?.install) return 'unavailable'
  return open ? desktop.install.open() : desktop.install.request()
}
