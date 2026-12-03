import { Chess } from 'chess.js'
import { useState } from 'react'
import { Board } from '../../chess/Board.tsx'
import type { BoardMove } from '../../chess/Board.tsx'
import { playSound, soundEvents, soundForMove } from '../../chess/sound.ts'
import { thunder } from '../../chess/thunder.ts'
import { boardThemes, pieceSets, pieceSrc } from '../../chess/themes.ts'
import { materials, siteThemes, soundPacks, wallpapers } from '../../core/prefs.ts'
import type { Prefs } from '../../core/prefs.ts'
import { setPrefs, usePrefs } from '../../data/store.ts'
import { contrast } from '../../core/color.ts'
import { Segmented, Toggle } from '../../ui/kit.tsx'
import './customize.css'

const themeNames: Record<typeof siteThemes[number], string> = { obsidian: 'Obsidian', walnut: 'Walnut', ivory: 'Ivory', midnight: 'Midnight' }
const wallpaperNames: Record<typeof wallpapers[number], string> = { atelier: 'Chessboard floor', constellation: 'Knight’s constellation', plain: 'Plain' }
// Body text colour of each theme (mirrors tokens.css), to warn when a custom background makes text hard to read.
const themeText: Record<typeof siteThemes[number], string> = { obsidian: '#f0e8d9', walnut: '#f6ead6', ivory: '#201a12', midnight: '#e6edf7' }
const backgrounds = [['#0b0a09', 'Ebony'], ['#14100c', 'Walnut'], ['#0c1410', 'Club green'], ['#0a0f1a', 'Night'], ['#1a0f12', 'Burgundy'], ['#f3eee4', 'Ivory']] as const
const packNames: Record<typeof soundPacks[number], string> = { classic: 'Classic wood', tournament: 'Tournament', soft: 'Soft felt', marble: 'Marble', digital: 'Digital', retro: 'Retro', silent: 'Silent' }
const presets: { name: string; look: Partial<Prefs['look']> }[] = [
  { name: 'Atelier', look: { theme: 'obsidian', board: 'atelier', material: 'flat', pieces: 'classic', wallpaper: 'atelier' } },
  { name: 'Library', look: { theme: 'walnut', board: 'walnut', material: 'wood', pieces: 'merida', wallpaper: 'atelier' } },
  { name: 'Club', look: { theme: 'obsidian', board: 'tournament', material: 'flat', pieces: 'classic', wallpaper: 'plain' } },
  { name: 'Marble hall', look: { theme: 'ivory', board: 'ivory', material: 'marble', pieces: 'chessnut', wallpaper: 'plain' } },
  { name: 'Night sky', look: { theme: 'midnight', board: 'midnight', material: 'flat', pieces: 'spatial', wallpaper: 'constellation' } },
]

const setLook = (patch: Partial<Prefs['look']>) => setPrefs((p) => ({ ...p, look: { ...p.look, ...patch } }))
const setSound = (patch: Partial<Prefs['sound']>) => setPrefs((p) => ({ ...p, sound: { ...p.sound, ...patch } }))

/** Every look-and-sound choice, with a live board to move pieces on and hear the sounds. Used in onboarding, Settings and Quick Customize. */
export function Customize({ sections = ['presets', 'board', 'site', 'sound', 'accessibility'] }: { sections?: ('presets' | 'board' | 'site' | 'sound' | 'accessibility')[] }) {
  const prefs = usePrefs()
  const { look, sound } = prefs
  const [fen, setFen] = useState(new Chess().fen())
  const [last, setLast] = useState<[string, string] | null>(null)
  function move(m: BoardMove) {
    const chess = new Chess(fen)
    const played = chess.move(m)
    playSound(soundForMove(played), sound)
    setLast([played.from, played.to])
    setFen(chess.isGameOver() ? new Chess().fen() : chess.fen())
  }
  return <div className="customize">
    <div className="customize-board">
      <Board fen={fen} movable="both" onMove={move} lastMove={last} label="Preview board. Move pieces to try the look and sounds." />
      <p className="faint" style={{ fontSize: '0.85rem', marginTop: 10 }}>Move pieces for either side to preview the look and sounds.</p>
    </div>
    <div className="customize-controls">
      {sections.includes('presets') && <section><h3>Presets</h3>
        <div className="chips">{presets.map((preset) => <button key={preset.name} className="chip" onClick={() => setLook(preset.look)}>{preset.name}</button>)}</div>
      </section>}
      {sections.includes('board') && <section><h3>Board</h3>
        <div className="swatches" role="radiogroup" aria-label="Board colours">
          {Object.entries(boardThemes).map(([id, theme]) => <button key={id} role="radio" aria-checked={look.board === id} className="swatch" onClick={() => setLook({ board: id })} data-tip={theme.label}>
            <span style={{ background: 'linear-gradient(135deg, ' + theme.light + ' 50%, ' + theme.dark + ' 50%)' }} /><small>{theme.label}</small>
          </button>)}
        </div>
        <div className="field"><span>Material</span><Segmented label="Board material" value={look.material} onChange={(material) => setLook({ material })}
          options={materials.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} /></div>
        <div className="field"><span>Pieces</span>
          <div className="piece-sets" role="radiogroup" aria-label="Piece set">
            {Object.entries(pieceSets).map(([id, set]) => <button key={id} role="radio" aria-checked={look.pieces === id} className="piece-set" onClick={() => setLook({ pieces: id as Prefs['look']['pieces'] })}>
              <img src={pieceSrc(id, 'wN')} alt="" width="36" height="36" /><img src={pieceSrc(id, 'bQ')} alt="" width="36" height="36" /><small>{set.label}</small>
            </button>)}
          </div>
        </div>
        <Toggle label="Coordinates" checked={look.coordinates} onChange={(coordinates) => setLook({ coordinates })} />
        <Toggle label="Legal-move dots" checked={look.legalDots} onChange={(legalDots) => setLook({ legalDots })} />
      </section>}
      {sections.includes('site') && <section><h3>Site</h3>
        <div className="field"><span>Theme</span><Segmented label="Site theme" value={look.theme} onChange={(theme) => setLook({ theme })} options={siteThemes.map((value) => ({ value, label: themeNames[value] }))} /></div>
        <div className="field"><span>Background</span><Segmented label="Background" value={look.wallpaper} onChange={(wallpaper) => setLook({ wallpaper })} options={wallpapers.map((value) => ({ value, label: wallpaperNames[value] }))} /></div>
        <div className="field"><span>Background colour</span>
          <div className="bg-picker" role="group" aria-label="Background colour">
            <button type="button" className="bg-swatch theme-default" aria-pressed={!look.background} onClick={() => setLook({ background: '' })} data-tip="Follow the theme"><span /><small>Theme</small></button>
            {backgrounds.map(([color, name]) => <button key={color} type="button" className="bg-swatch" aria-pressed={look.background === color} onClick={() => setLook({ background: color })} data-tip={name}>
              <span style={{ background: color }} /><small>{name}</small></button>)}
            <label className={'bg-swatch custom' + (look.background && !backgrounds.some(([color]) => color === look.background) ? ' on' : '')} data-tip="Pick any colour"><span style={{ background: look.background || 'conic-gradient(#e8b25c, #b05c5c, #5c7fb0, #5cb08a, #e8b25c)' }}>
              <input type="color" value={look.background || '#0b0a09'} onChange={(event) => setLook({ background: event.target.value })} aria-label="Custom background colour" /></span><small>Custom</small></label>
          </div>
          {look.background && contrast(look.background, themeText[look.theme]) < 4.5 && <small className="warn-text" role="status">Text may be hard to read on this colour with the {themeNames[look.theme]} theme ({contrast(look.background, themeText[look.theme]).toFixed(1)}:1, below 4.5:1). Try a {['ivory'].includes(look.theme) ? 'lighter' : 'darker'} colour or another theme.</small>}
        </div>
        <div className="field"><span>Animations</span><Segmented label="Animations" value={look.animation} onChange={(animation) => setLook({ animation })} options={[{ value: 'system', label: 'Follow system' }, { value: 'full', label: 'Full' }, { value: 'reduced', label: 'Reduced' }, { value: 'off', label: 'Off' }]} />
          <small className="faint">“Follow system” respects your device’s reduced-motion setting; “Full” shows animations anyway.</small></div>
        <Toggle label="Page transitions" hint="A short checkerboard sweep when you change page." checked={look.pageTransition} onChange={(pageTransition) => setLook({ pageTransition })} />
        <div className="field"><span>Brilliant move moment</span><Segmented label="Brilliant move moment" value={look.celebration} onChange={(celebration) => setLook({ celebration })}
          options={[{ value: 'cinematic', label: 'Cinematic' }, { value: 'calm', label: 'Calm' }, { value: 'off', label: 'Off' }]} />
          <small className="faint">Calm is a soft glow with no flash or shake. Reduced motion always uses Calm.</small></div>
      </section>}
      {sections.includes('sound') && <section><h3>Sound</h3>
        <div className="field"><span>Sound pack</span>
          <select className="input" value={sound.pack} onChange={(event) => { setSound({ pack: event.target.value as Prefs['sound']['pack'] }); playSound('move', { ...sound, pack: event.target.value as Prefs['sound']['pack'] }) }}>
            {soundPacks.map((pack) => <option key={pack} value={pack}>{packNames[pack]}</option>)}
          </select></div>
        <label className="field"><span>Volume <span className="num">{Math.round(sound.volume * 100)}%</span></span>
          <input type="range" min={0} max={1} step={0.05} value={sound.volume} onChange={(event) => setSound({ volume: Number(event.target.value) })} onPointerUp={() => playSound('capture', sound)} /></label>
        <label className="field"><span>Brilliant thunder <span className="num">{Math.round(sound.celebration * 100)}%</span></span>
          <input type="range" min={0} max={1} step={0.05} value={sound.celebration} onChange={(event) => setSound({ celebration: Number(event.target.value) })} onPointerUp={() => thunder(sound.volume * sound.celebration)} /></label>
        <Toggle label="Lesson and puzzle sounds" checked={sound.lessons} onChange={(lessons) => setSound({ lessons })} />
        <details><summary>Individual sounds</summary>
          <div className="chips" style={{ marginTop: 8 }}>{soundEvents.map((event) => {
            const on = !sound.muted.includes(event)
            return <button key={event} className="chip" aria-pressed={on} onClick={() => { setSound({ muted: on ? [...sound.muted, event] : sound.muted.filter((item) => item !== event) }); if (!on) playSound(event, { ...sound, muted: [] }) }}>{event}</button>
          })}</div>
        </details>
      </section>}
      {sections.includes('accessibility') && <section><h3>Comfort and access</h3>
        <div className="field"><span>Text size</span><Segmented label="Text size" value={look.textSize} onChange={(textSize) => setLook({ textSize })} options={[{ value: 1, label: 'Normal' }, { value: 1.1, label: 'Large' }, { value: 1.2, label: 'Larger' }]} /></div>
        <Toggle label="Colour-blind friendly marks" hint="Blue and orange instead of green and red, with ✓ and ✗ symbols." checked={look.colorblind} onChange={(colorblind) => setLook({ colorblind })} />
        <Toggle label="Performance mode" hint="Turns off background effects for slower devices." checked={look.performance} onChange={(performance) => setLook({ performance })} />
      </section>}
    </div>
  </div>
}
