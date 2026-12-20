/**
 * Colour grades made in code: look-up tables (`.3dl`, a colour in for every colour out) written as text from a
 * function of a colour, and handed to the picture as files of their own. A grade is usually a file a colourist made
 * (`MapPictureLook.grade: 'grades/film.3dl'` in the game's `textures/`); here the picture's `resolve` is taught where
 * these are, so the same field takes them
 */
import type { GameClientApi } from '@v12-engine/client'
import { pictureOf } from '../common/drawn'

type Rgb = [number, number, number]

/** How many steps of each colour the tables have: 17 is what colourists' tools write */
const SIZE = 17

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const luma = ([r, g, b]: Rgb) => r * 0.2126 + g * 0.7152 + b * 0.0722
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** More apart from the middle grey, by `amount` (1 as it is) */
const contrast = (v: number, amount: number) => clamp(0.5 + (v - 0.5) * amount)
/** An S curve: darks darker, lights lighter, by `amount` (0 as it is) */
const curve = (v: number, amount: number) => clamp(v + (v - v * v) * (v - 0.5) * amount * 4)

/** The grades, by name: what each does to a colour */
export const GRADES: Record<string, (color: Rgb) => Rgb> = {
	// the blockbuster's: shadows to teal, skin and highlights to orange
	'Teal and orange': (color) => {
		const y = luma(color)
		const toned = mix([0.1, 0.32, 0.38], [1, 0.72, 0.45], y)
		return mix(color, toned, 0.35).map((v) => curve(v, 0.6)) as Rgb
	},
	// silver kept in the print: less colour, harder light
	'Bleach bypass': (color) => {
		const y = luma(color)
		return mix(color, [y, y, y], 0.6).map((v) => curve(contrast(v, 1.15), 0.9)) as Rgb
	},
	// slide film in the wrong chemicals: greens and yellows pushed, blue shadows
	'Cross process': ([r, g, b]) => [curve(r, 1.1), clamp(g * 1.05 + 0.03), clamp(b * 0.75 + 0.12)],
	// a warm old print, faded blacks
	'Warm film': ([r, g, b]) => [clamp(r * 0.92 + 0.08), clamp(g * 0.86 + 0.06), clamp(b * 0.7 + 0.05)],
	// cold and blue, as films shoot night by day
	Moonlight: (color) => {
		const y = luma(color)
		return [clamp(y * 0.55), clamp(y * 0.75 + 0.02), clamp(y * 1.05 + 0.06)]
	},
	// as the colour came out of an early colour film: two strips, red and cyan
	'Two strip': ([r, g, b]) => {
		const cyan = (g + b) / 2
		return [clamp(r), clamp(cyan * 0.9 + r * 0.1), clamp(cyan)]
	}
}

/** A grade as the text of a `.3dl` file: the steps on the first line, then a colour out for each in, red slowest, blue fastest */
export function threeDl(grade: (color: Rgb) => Rgb): string {
	const top = 4095
	const steps = Array.from({ length: SIZE }, (_, i) => Math.round((i / (SIZE - 1)) * 1023))
	const lines = [steps.join(' ')]
	for (let r = 0; r < SIZE; r++)
		for (let g = 0; g < SIZE; g++)
			for (let b = 0; b < SIZE; b++) {
				const out = grade([r / (SIZE - 1), g / (SIZE - 1), b / (SIZE - 1)])
				lines.push(out.map((v) => Math.round(clamp(v) * top)).join(' '))
			}
	// the table is read as a share of its brightest value: one more of full white past its end (read, and left
	// out of the table) so that a grade that darkens is not brightened back
	lines.push(`${top} ${top} ${top}`)
	return lines.join('\n')
}

/**
 * Teaches the picture where the grades are: `grades/<name>.3dl` resolved to a file made in the page (a blob, read as
 * a `.3dl`). Gives back what forgets them again
 */
export function teachGrades(client: GameClientApi): () => void {
	const picture = pictureOf(client)
	const before = picture.resolve
	const urls = new Map<string, string>()
	for (const [name, grade] of Object.entries(GRADES))
		urls.set(gradePath(name), URL.createObjectURL(new Blob([threeDl(grade)], { type: 'text/plain' })))
	picture.resolve = (path) => urls.get(path) ?? before(path)
	return () => {
		picture.resolve = before
		for (const url of urls.values()) URL.revokeObjectURL(url)
	}
}

/** The path a grade is known by */
export const gradePath = (name: string): string => `grades/${name.toLowerCase().replace(/ /g, '-')}.3dl`
