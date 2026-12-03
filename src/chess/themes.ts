import { classicPieces } from './classicPieces.ts'

/** Board colour presets. All are original colour pairs; materials add procedural textures on top. */
export const boardThemes = {
  atelier: { label: 'Atelier', light: '#ecdcbc', dark: '#a47a55' },
  walnut: { label: 'Walnut', light: '#e9caa0', dark: '#8a5935' },
  tournament: { label: 'Tournament', light: '#eeeed2', dark: '#769656' },
  slate: { label: 'Slate', light: '#dee3e6', dark: '#8ca2ad' },
  ivory: { label: 'Ivory', light: '#f1ece2', dark: '#7d8896' },
  midnight: { label: 'Midnight', light: '#c9d3e6', dark: '#4b5d82' },
  rose: { label: 'Rosewood', light: '#f2dcd6', dark: '#b06a66' },
  sage: { label: 'Sage', light: '#e3e8d3', dark: '#86a07b' },
  sand: { label: 'Sand', light: '#f2e4c6', dark: '#c39b62' },
  graphite: { label: 'Graphite', light: '#d4d4d4', dark: '#5f5f5f' },
  lavender: { label: 'Lavender', light: '#e9e1f4', dark: '#8f7cb8' },
  coral: { label: 'Coral', light: '#f6e1cf', dark: '#cf7d5c' },
  glacier: { label: 'Glacier', light: '#eaf3f7', dark: '#93b5cc' },
  forest: { label: 'Forest', light: '#d9dfc3', dark: '#4f6c47' },
  mahogany: { label: 'Mahogany', light: '#e6c8a8', dark: '#77402b' },
  obsidian: { label: 'Obsidian', light: '#6b645c', dark: '#2c2824' },
  contrast: { label: 'High contrast', light: '#ffffff', dark: '#3d5a99' },
} as const
export type BoardThemeId = keyof typeof boardThemes
export const boardTheme = (id: string) => boardThemes[id as BoardThemeId] ?? boardThemes.atelier

export const pieceSets: Record<string, { label: string; style: string }> = {
  classic: { label: 'Classic', style: 'Standard' }, merida: { label: 'Merida', style: 'Tournament' }, chessnut: { label: 'Chessnut', style: 'Modern' },
  spatial: { label: 'Spatial', style: '3D' }, fantasy: { label: 'Fantasy', style: 'Ornate' }, celtic: { label: 'Celtic', style: 'Engraved' },
  papercut: { label: 'Papercut', style: 'Cut paper' }, rhosgfx: { label: 'Rhos', style: 'Minimal' }, 'kiwen-suwi': { label: 'Kiwen Suwi', style: 'Playful' },
}

/** Image source for a piece id like `wN`. Classic is bundled; other sets load on first use (licenses: public/pieces/NOTICE.txt). */
export const pieceSrc = (set: string, id: string) => set === 'classic' || !pieceSets[set] ? classicPieces[id] : import.meta.env.BASE_URL + 'pieces/' + set + '/' + id + '.svg'
