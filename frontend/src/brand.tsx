// Marca do Forja: um F forjado de uma barra só e o bloco verde, a carga que entra por último.
// A geometria vem de brand/build.py; ao mudar o desenho lá, copie o caminho para cá.
export const F_PATH = 'M0 16A16 16 0 0 1 16 0L224 0A16 16 0 0 1 240 16L240 56A16 16 0 0 1 224 72L80 72A8 8 0 0 0 72 80L72 100A8 8 0 0 0 80 108L176 108A16 16 0 0 1 192 124L192 164A16 16 0 0 1 176 180L80 180A8 8 0 0 0 72 188L72 272A16 16 0 0 1 56 288L16 288A16 16 0 0 1 0 272Z'
export const BLOCK = { x: 108, y: 216, width: 132, height: 72, rx: 16 }
const RATIO = 240 / 288

/** Símbolo sem fundo. `mono` desenha tudo na cor do texto ao redor. */
export function Mark({ size = 24, mono = false, pulse = false, className = '' }: { size?: number; mono?: boolean; pulse?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 240 288" width={size * RATIO} height={size} className={className} aria-hidden="true" focusable="false">
      <path d={F_PATH} fill={mono ? 'currentColor' : 'var(--color-amber)'} />
      <rect {...BLOCK} fill={mono ? 'currentColor' : 'var(--color-mint)'} className={pulse ? 'brand-pulse' : undefined} />
    </svg>
  )
}

/** Símbolo com o nome, para cabeçalhos. O nome é lido uma vez só pelos leitores de tela. */
export function Lockup({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: size * 0.36 }} role="img" aria-label="Forja">
      <Mark size={size} />
      <span aria-hidden="true" className="font-display font-bold leading-none text-chalk" style={{ fontSize: size * 1.12, letterSpacing: '0.01em' }}>Forja</span>
    </span>
  )
}
