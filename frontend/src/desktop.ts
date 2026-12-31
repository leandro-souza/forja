// Forja como aplicativo de computador: instalado a partir do aplicativo do Claude para computador,
// ganha janela e ícone próprios. Fora dessa janela só existe o pedido de instalação.
import { BLOCK, F_PATH } from './brand'

const use = async (): Promise<any> => {
  const claude = (window as any).claude
  if (!claude?.use) return null
  const wait = new Promise<null>((resolve) => setTimeout(() => resolve(null), 20000))
  return Promise.race([claude.use('desktop'), wait])
}

/** Desenha o ícone do aplicativo. `inset` deixa a margem que o macOS espera em volta do quadro. */
export function drawIcon(size = 512, inset = 0): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const tile = size - inset * 2
  const bg = ctx.createLinearGradient(0, inset, 0, inset + tile)
  bg.addColorStop(0, '#1d3050')
  bg.addColorStop(1, '#0f1b2d')
  ctx.fillStyle = bg
  ctx.beginPath()
  ctx.roundRect(inset, inset, tile, tile, tile * 0.2265)
  ctx.fill()
  // Símbolo: 240 x 288 unidades, com a mesma proporção do ícone da marca (288 de 512)
  const scale = (tile * 288) / 512 / 288
  ctx.translate(inset + (tile - 240 * scale) / 2, inset + (tile - 288 * scale) / 2)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#ffb020'
  ctx.fill(new Path2D(F_PATH))
  ctx.fillStyle = '#3dd6b0'
  ctx.beginPath()
  ctx.roundRect(BLOCK.x, BLOCK.y, BLOCK.width, BLOCK.height, BLOCK.rx)
  ctx.fill()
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
