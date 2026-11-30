export const ACCENTS: [string, string][] = [['Grass', '#5FBF3A'], ['Gold', '#E0A526'], ['Diamond', '#2FC7D8'], ['Redstone', '#E5483D'], ['Amethyst', '#A064F0'], ['Ember', '#F07A22']]

/** "#5FBF3A" -> the accent colour variables the buttons and highlights use (base, lighter, darker, readable ink). */
export function applyAccent(hex: string) {
  const ok = ACCENTS.some(([, h]) => h.toLowerCase() === hex.toLowerCase())
  const n = parseInt((ok ? hex : ACCENTS[0][1]).replace('#', ''), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const mix = (c: number, k: number) => Math.round(c + (255 - c) * k)
  const dim = (c: number, k: number) => Math.round(c * k)
  const root = document.documentElement.style
  root.setProperty('--accent', `${r} ${g} ${b}`)
  root.setProperty('--accent-hi', `${mix(r, .22)} ${mix(g, .22)} ${mix(b, .22)}`)
  root.setProperty('--accent-lo', `${dim(r, .58)} ${dim(g, .58)} ${dim(b, .58)}`)
  root.setProperty('--accent-ink', luma > 150 ? '14 20 8' : '255 255 255')
}

