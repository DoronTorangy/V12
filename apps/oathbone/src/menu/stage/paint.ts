/**
 * The pictures of the menus' own things, painted on canvases: old wood with words carved into it and what is left of their
 * gilding, stone with words cut in it, iron, parchment. A picture is one sheet with a part for each kind of face of its shape
 * (`mesh.ts`): the face with the words on top, a strip of the stuff's side under it, a strip of iron under that
 */
import { dice } from './motion'
import type { Patch } from './mesh'

/** The typefaces of the menus: the game's own, read from the client's files */
export const CARVED = '700 %spx Alegreya, serif'
export const WRITTEN = '500 %spx Alegreya, serif'
const font = (face: string, size: number) => face.replace('%s', String(Math.round(size)))

/** The menus' typefaces loaded, so that a canvas draws in them and not in what stands in for them */
export async function fontsReady(): Promise<void> {
	if (typeof document === 'undefined' || !document.fonts) return
	await Promise.all([document.fonts.load(font(CARVED, 64)), document.fonts.load(font(WRITTEN, 48))]).catch(() => {})
}

type Paint = CanvasRenderingContext2D

/** A sheet: a canvas of a width and a height, and what draws on it */
export function sheet(width: number, height: number): { canvas: HTMLCanvasElement; g: Paint } {
	const canvas = document.createElement('canvas')
	canvas.width = width
	canvas.height = height
	return { canvas, g: canvas.getContext('2d')! }
}

/** The part of a sheet a rectangle of it is, a little inside its edge so that its neighbours do not show at a distance */
export const patchOf = (canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number, inset = 3): Patch => ({
	u: (x + inset) / canvas.width,
	v: (y + inset) / canvas.height,
	w: (w - inset * 2) / canvas.width,
	h: (h - inset * 2) / canvas.height
})

// ---- the stuff things are made of

export interface WoodLook {
	/** Its colour in the light and in the grain, as CSS says them */
	light: string
	dark: string
	/** How many planks it is made of, one over the other */
	planks?: number
	seed?: number
}

export const OAK: WoodLook = { light: '#8a5d38', dark: '#4a2c17' }
export const DRIFTWOOD: WoodLook = { light: '#9a8d7c', dark: '#544a40' }
export const PINE: WoodLook = { light: '#b08650', dark: '#6b4522' }
/** Boards gone black in the smoke of a hall, their grain hardly seen: what is painted on them is read from across it */
export const CHARRED: WoodLook = { light: '#33271f', dark: '#1d1511' }
export const DARKWOOD: WoodLook = { light: '#5e4a52', dark: '#2c2030' }

/** Old wood over a rectangle: planks with their grain along them, knots, the dark between two planks, wear at the edges */
export function wood(g: Paint, x: number, y: number, w: number, h: number, look: WoodLook): void {
	const random = dice(look.seed ?? 3)
	const planks = look.planks ?? 1
	g.save()
	g.beginPath()
	g.rect(x, y, w, h)
	g.clip()
	for (let plank = 0; plank < planks; plank++) {
		const [top, high] = [y + (h * plank) / planks, h / planks]
		const shade = g.createLinearGradient(0, top, 0, top + high)
		shade.addColorStop(0, look.light)
		shade.addColorStop(0.5, mixCss(look.light, look.dark, 0.25 + random() * 0.2))
		shade.addColorStop(1, mixCss(look.light, look.dark, 0.6))
		g.fillStyle = shade
		g.fillRect(x, top, w, high)
		// the grain: long lines that wander a little, darker and lighter
		const lines = Math.round(high / 3.2)
		for (let i = 0; i < lines; i++) {
			const at = top + random() * high
			const sway = 2 + random() * 5
			g.beginPath()
			g.moveTo(x, at)
			for (let px = 0; px <= w; px += w / 8) g.lineTo(x + px, at + Math.sin(px / (60 + random() * 80) + random() * 6) * sway)
			g.strokeStyle = random() < 0.62 ? withAlpha(look.dark, 0.1 + random() * 0.3) : withAlpha('#ffe9c4', 0.04 + random() * 0.1)
			g.lineWidth = 0.6 + random() * 2.2
			g.stroke()
		}
		// a knot or two, the grain going round them
		for (let knot = 0; knot < 1 + Math.floor(random() * 2); knot++) {
			const [kx, ky, kr] = [x + random() * w, top + high * (0.25 + random() * 0.5), high * (0.07 + random() * 0.07)]
			for (let ring = 4; ring >= 1; ring--) {
				g.beginPath()
				g.ellipse(kx, ky, kr * ring * 1.5, kr * ring * 0.62, 0, 0, Math.PI * 2)
				g.strokeStyle = withAlpha(look.dark, 0.34 - ring * 0.05)
				g.lineWidth = 1.6
				g.stroke()
			}
			g.beginPath()
			g.ellipse(kx, ky, kr, kr * 0.6, 0, 0, Math.PI * 2)
			g.fillStyle = withAlpha(look.dark, 0.85)
			g.fill()
		}
		// the gap to the plank under it, and the light on this one's upper edge
		g.fillStyle = 'rgba(12,6,3,0.75)'
		g.fillRect(x, top + high - 3, w, 3)
		g.fillStyle = 'rgba(255,236,200,0.16)'
		g.fillRect(x, top, w, 2.5)
		// a crack from an end
		if (random() < 0.8) {
			const from = random() < 0.5 ? x : x + w
			const cy = top + high * (0.2 + random() * 0.6)
			g.beginPath()
			g.moveTo(from, cy)
			g.lineTo(from + (from === x ? 1 : -1) * w * (0.08 + random() * 0.16), cy + (random() - 0.5) * 8)
			g.strokeStyle = 'rgba(10,5,2,0.6)'
			g.lineWidth = 1.5
			g.stroke()
		}
	}
	weather(g, x, y, w, h, random)
	g.restore()
}

/** Weather on a thing: its edges worn pale and chipped, its middle stained, specks all over */
function weather(g: Paint, x: number, y: number, w: number, h: number, random: () => number): void {
	const edge = Math.min(w, h) * 0.2
	for (const [gx0, gy0, gx1, gy1] of [
		[x, y, x, y + edge],
		[x, y + h, x, y + h - edge],
		[x, y, x + edge, y],
		[x + w, y, x + w - edge, y]
	]) {
		const dark = g.createLinearGradient(gx0, gy0, gx1, gy1)
		dark.addColorStop(0, 'rgba(8,4,2,0.5)')
		dark.addColorStop(1, 'rgba(8,4,2,0)')
		g.fillStyle = dark
		g.fillRect(x, y, w, h)
	}
	for (let i = 0; i < (w * h) / 420; i++) {
		g.fillStyle = random() < 0.5 ? `rgba(255,240,214,${0.03 + random() * 0.06})` : `rgba(0,0,0,${0.05 + random() * 0.1})`
		const size = 1 + random() * 2.4
		g.fillRect(x + random() * w, y + random() * h, size, size)
	}
}

/** Iron over a rectangle: dark, beaten, rust in it */
export function iron(g: Paint, x: number, y: number, w: number, h: number, seed = 5): void {
	const random = dice(seed)
	const shade = g.createLinearGradient(0, y, 0, y + h)
	shade.addColorStop(0, '#5b5a5e')
	shade.addColorStop(0.5, '#34343a')
	shade.addColorStop(1, '#1c1c22')
	g.fillStyle = shade
	g.fillRect(x, y, w, h)
	for (let i = 0; i < (w * h) / 90; i++) {
		g.fillStyle = random() < 0.3 ? `rgba(150,82,40,${0.15 + random() * 0.3})` : `rgba(0,0,0,${0.1 + random() * 0.2})`
		g.fillRect(x + random() * w, y + random() * h, 1 + random() * 3, 1 + random() * 3)
	}
}

export interface StoneLook {
	light: string
	dark: string
	/** Moss or lichen on it, as CSS says a colour; none when left out */
	growth?: string
	seed?: number
}

export const GREYSTONE: StoneLook = { light: '#8f8c88', dark: '#4c4a4b', growth: '#5f7a3c' }
export const MOONSTONE: StoneLook = { light: '#7d7c9a', dark: '#3a3852', growth: '#6a5c9c' }
export const SLATE: StoneLook = { light: '#6c7480', dark: '#333a44' }

/** Stone over a rectangle: mottled, pitted, cracked, something growing in its lower corners */
export function stone(g: Paint, x: number, y: number, w: number, h: number, look: StoneLook): void {
	const random = dice(look.seed ?? 11)
	g.save()
	g.beginPath()
	g.rect(x, y, w, h)
	g.clip()
	const shade = g.createLinearGradient(x, y, x + w * 0.3, y + h)
	shade.addColorStop(0, look.light)
	shade.addColorStop(1, mixCss(look.light, look.dark, 0.7))
	g.fillStyle = shade
	g.fillRect(x, y, w, h)
	for (let i = 0; i < (w * h) / 900; i++) {
		const [bx, by, br] = [x + random() * w, y + random() * h, 8 + random() * Math.min(w, h) * 0.2]
		const blot = g.createRadialGradient(bx, by, 0, bx, by, br)
		blot.addColorStop(0, random() < 0.5 ? withAlpha(look.dark, 0.3) : withAlpha('#ffffff', 0.1))
		blot.addColorStop(1, 'rgba(0,0,0,0)')
		g.fillStyle = blot
		g.fillRect(bx - br, by - br, br * 2, br * 2)
	}
	for (let i = 0; i < 5; i++) {
		let [cx, cy] = [x + random() * w, y + random() * h]
		g.beginPath()
		g.moveTo(cx, cy)
		for (let step = 0; step < 6; step++) {
			cx += (random() - 0.5) * w * 0.12
			cy += random() * h * 0.08
			g.lineTo(cx, cy)
		}
		g.strokeStyle = 'rgba(10,10,14,0.5)'
		g.lineWidth = 1 + random() * 1.5
		g.stroke()
	}
	if (look.growth)
		for (let i = 0; i < 40; i++) {
			const [mx, my, mr] = [x + random() * w, y + h - random() * random() * h * 0.6, 6 + random() * 26]
			const moss = g.createRadialGradient(mx, my, 0, mx, my, mr)
			moss.addColorStop(0, withAlpha(look.growth, 0.5))
			moss.addColorStop(1, withAlpha(look.growth, 0))
			g.fillStyle = moss
			g.fillRect(mx - mr, my - mr, mr * 2, mr * 2)
		}
	weather(g, x, y, w, h, random)
	g.restore()
}

/** Parchment over a rectangle: pale, stained at its edges, a fold across it */
export function parchment(g: Paint, x: number, y: number, w: number, h: number, seed = 17): void {
	const random = dice(seed)
	g.save()
	g.beginPath()
	g.rect(x, y, w, h)
	g.clip()
	const shade = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.1, x + w / 2, y + h / 2, Math.max(w, h) * 0.7)
	shade.addColorStop(0, '#e9d7ad')
	shade.addColorStop(0.7, '#d2b985')
	shade.addColorStop(1, '#8f6f44')
	g.fillStyle = shade
	g.fillRect(x, y, w, h)
	for (let i = 0; i < 26; i++) {
		const [bx, by, br] = [x + random() * w, y + random() * h, 10 + random() * 60]
		const blot = g.createRadialGradient(bx, by, 0, bx, by, br)
		blot.addColorStop(0, `rgba(110,74,36,${0.05 + random() * 0.12})`)
		blot.addColorStop(1, 'rgba(110,74,36,0)')
		g.fillStyle = blot
		g.fillRect(bx - br, by - br, br * 2, br * 2)
	}
	g.strokeStyle = 'rgba(90,60,30,0.25)'
	g.lineWidth = 2
	g.beginPath()
	g.moveTo(x + w * 0.5, y)
	g.lineTo(x + w * 0.5 + 4, y + h)
	g.stroke()
	g.restore()
}

// ---- words

export interface WordsLook {
	/** The letters' height in pixels */
	size: number
	/** Wider apart, in pixels */
	spacing?: number
	/** The typeface (`CARVED`, `WRITTEN`) */
	face?: string
	/** `left`, `center` (when left out) or `right` of where they are put */
	align?: CanvasTextAlign
	/** Not wider than this: pressed together to fit */
	fit?: number
}

function lettering(g: Paint, look: WordsLook): void {
	g.font = font(look.face ?? CARVED, look.size)
	g.textAlign = look.align ?? 'center'
	g.textBaseline = 'middle'
	;(g as Paint & { letterSpacing?: string }).letterSpacing = `${look.spacing ?? 0}px`
}

/**
 * Words carved into what is under them and gilded long ago: the cut dark, its lower edge catching the light, gold in it
 * that the weather has left in patches
 */
export function carve(g: Paint, words: string, x: number, y: number, look: WordsLook, gold = 0.85, seed = 23): void {
	g.save()
	lettering(g, look)
	g.lineJoin = 'round'
	const depth = Math.max(2, look.size * 0.07)
	const groove = Math.max(2, look.size * 0.085)
	// the cut's lower edge, where the light falls into it; then the cut itself, wide and dark; then its floor, a little less dark
	g.lineWidth = groove
	g.strokeStyle = 'rgba(255,226,176,0.6)'
	g.strokeText(words, x + depth * 0.35, y + depth, look.fit)
	g.strokeStyle = 'rgba(10,5,2,0.97)'
	g.fillStyle = 'rgba(10,5,2,0.97)'
	g.strokeText(words, x, y, look.fit)
	g.fillText(words, x, y, look.fit)
	g.fillStyle = 'rgba(58,34,16,0.55)'
	g.fillText(words, x, y + depth * 0.5, look.fit)
	if (gold > 0) {
		// the gilding: on a sheet of its own, so that what is worn off it shows the cut and not the wood
		const { canvas, g: leaf } = sheet(g.canvas.width, g.canvas.height)
		lettering(leaf, look)
		const sheen = leaf.createLinearGradient(0, y - look.size * 0.5, 0, y + look.size * 0.5)
		sheen.addColorStop(0, '#fff0c2')
		sheen.addColorStop(0.45, '#e9b95a')
		sheen.addColorStop(1, '#9c6a26')
		leaf.fillStyle = sheen
		leaf.fillText(words, x, y + depth * 0.35, look.fit)
		const random = dice(seed)
		leaf.globalCompositeOperation = 'destination-out'
		const wide = look.fit ?? leaf.measureText(words).width
		const left = (look.align ?? 'center') === 'center' ? x - wide / 2 : look.align === 'right' ? x - wide : x
		for (let i = 0; i < (wide * look.size) / 26; i++) {
			leaf.fillStyle = `rgba(0,0,0,${0.35 + random() * 0.65})`
			const worn = 1 + random() * look.size * 0.07
			leaf.fillRect(left + random() * wide, y - look.size * 0.6 + random() * look.size * 1.2, worn * (1 + random() * 3), worn)
		}
		g.globalAlpha = gold
		g.drawImage(canvas, 0, 0)
	}
	g.restore()
}

/** Words written in ink */
export function write(g: Paint, words: string, x: number, y: number, look: WordsLook, ink = '#2e1c0e'): void {
	g.save()
	lettering(g, { face: WRITTEN, ...look })
	g.fillStyle = ink
	g.fillText(words, x, y, look.fit)
	g.restore()
}

/** Words in pale gold with a dark edge: painted on, or the gilding of letters cut into a stone that is not this picture's */
export function gild(g: Paint, words: string, x: number, y: number, look: WordsLook): void {
	g.save()
	lettering(g, look)
	g.lineJoin = 'round'
	g.lineWidth = Math.max(3, look.size * 0.16)
	g.strokeStyle = 'rgba(20,11,5,0.96)'
	g.strokeText(words, x, y, look.fit)
	const sheen = g.createLinearGradient(0, y - look.size * 0.7, 0, y + look.size * 0.2)
	sheen.addColorStop(0, '#fff3cc')
	sheen.addColorStop(0.55, '#f1cd76')
	sheen.addColorStop(1, '#c08e3a')
	g.fillStyle = sheen
	g.fillText(words, x, y, look.fit)
	g.restore()
}

/**
 * Words standing out of what is under them, gilded: each letter's upper edge lit, a dark cut under it, its face gold. A
 * name, read from across a square
 */
export function raise(g: Paint, words: string, x: number, y: number, look: WordsLook): void {
	g.save()
	lettering(g, look)
	g.lineJoin = 'round'
	const depth = Math.max(2, look.size * 0.075)
	// the shade it throws on the board, and the cut round its foot
	g.lineWidth = depth * 1.5
	g.strokeStyle = 'rgba(12,6,2,0.9)'
	g.fillStyle = 'rgba(12,6,2,0.9)'
	g.strokeText(words, x + depth * 0.5, y + depth * 1.1, look.fit)
	g.fillText(words, x + depth * 0.5, y + depth * 1.1, look.fit)
	// its side, then its lit upper edge, then its face over both
	g.fillStyle = '#7a4a16'
	g.fillText(words, x, y + depth * 0.55, look.fit)
	g.fillStyle = '#fffbe6'
	g.fillText(words, x, y - depth * 0.42, look.fit)
	const sheen = g.createLinearGradient(0, y - look.size * 0.5, 0, y + look.size * 0.45)
	sheen.addColorStop(0, '#ffeeb0')
	sheen.addColorStop(0.5, '#f6c85c')
	sheen.addColorStop(1, '#cf9432')
	g.fillStyle = sheen
	g.fillText(words, x, y, look.fit)
	g.restore()
}

/** A nail's head, or a rivet's */
export function nail(g: Paint, x: number, y: number, radius: number): void {
	const head = g.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius)
	head.addColorStop(0, '#8d8c90')
	head.addColorStop(0.6, '#3a393e')
	head.addColorStop(1, '#151518')
	g.beginPath()
	g.arc(x, y, radius, 0, Math.PI * 2)
	g.fillStyle = head
	g.fill()
	// the rust that ran from it
	const run = g.createLinearGradient(0, y, 0, y + radius * 5)
	run.addColorStop(0, 'rgba(96,48,20,0.4)')
	run.addColorStop(1, 'rgba(96,48,20,0)')
	g.fillStyle = run
	g.fillRect(x - radius * 0.6, y + radius * 0.6, radius * 1.2, radius * 5)
}

// ---- colours as CSS says them

const parse = (css: string): [number, number, number] => [parseInt(css.slice(1, 3), 16), parseInt(css.slice(3, 5), 16), parseInt(css.slice(5, 7), 16)]
export const withAlpha = (css: string, alpha: number): string => {
	const [r, g, b] = parse(css)
	return `rgba(${r},${g},${b},${alpha})`
}
export const mixCss = (a: string, b: string, t: number): string => {
	const [x, y] = [parse(a), parse(b)]
	return `rgb(${x.map((each, i) => Math.round(each + (y[i] - each) * t)).join(',')})`
}
