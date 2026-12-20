import { drawWaveRingWith, WAVE_COLOR } from './waveLane'

/** A colour of CSS's hex (`#d9a441`) as three parts from 0 to 1 */
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)

/**
 * The waves lane's ring on the editor's map (`waveLane.ts`): a circle where the waves come out, bright for one
 * selected. Said once, by what fetches the lane for the editor and the view (`index.ts`, `campaign-editor.ts`)
 */
drawWaveRingWith((_item, at, entry) => {
	const middle = { x: entry.x, y: at.heightAt(entry.x, entry.z) + 0.4, z: entry.z }
	at.lines.circle(middle, at.selected ? 2.5 : 2, at.selected ? [1, 1, 1] : rgb(WAVE_COLOR), { width: at.selected ? 4 : 2 })
})
