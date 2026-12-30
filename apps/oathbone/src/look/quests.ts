/**
 * The quests, as a thing of the world and no list of the interface: a scroll held before the camera. Paper between two
 * wooden rollers, its ends curled over them, its sides torn, stained; what the mission asks is written on it in ink by a
 * hand (letters that do not stand in line, ink that runs thin until the pen is dipped again), struck through when it is done
 * and blotted when it has failed. The wheel and a drag run the paper over its rollers: it is one long strip, and what is
 * seen of it is the part between them.
 *
 * It is opened and rolled up with the quest key and the Quests button (the client's own: they show and hide the part
 * `objectives`, which is what this scroll follows), over the game as it goes. Rolled up it lies small at the left of the
 * view, and wears a red seal while something is written on it that has not been read.
 *
 * Two parts of the HUD go with it (`questParts`): the client's own list is left out (`objectives`, never shown), and one
 * that nobody sees says the same words to whoever reads the screen by ear.
 */
import type { GameFramePhase, HudClient, HudWidgetDef, KitCopy, KitPicture, KitRgb, KitShapeSet, LiteRendererFactory } from '@v12-engine/client'
import { Mesh, type Patch } from '../menu/stage/mesh'
import { dice } from '../menu/stage/motion'
import { DARKWOOD, fontsReady, sheet, wood } from '../menu/stage/paint'

type Objective = ReturnType<HudClient['ui']['objectives']>[number]
type Triple = [number, number, number]
type Paint = CanvasRenderingContext2D

/** The game the scroll is read in: its HUD's client, there while a game is on (the part that nobody sees brings it) */
const desk: { client?: HudClient; covers: Box[] } = { covers: [] }

/** Left, top, right, bottom, in pixels of the view */
type Box = [number, number, number, number]

/** A layer over the view with holes in it, for its `clip-path`: nothing where there is nothing to leave free */
const without = (holes: readonly Box[]) =>
	holes.length
		? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${holes
				.map((box) => box.map(Math.round))
				.map(
					([left, top, right, bottom]) =>
						`${left}px ${top}px, ${left}px ${bottom}px, ${right}px ${bottom}px, ${right}px ${top}px, ${left}px ${top}px, 0 0`
				)
				.join(', ')})`
		: ''

/** The scroll is drawn in the picture, under what is laid over it: names, bars and floating words are left out where it hangs, else they would show through */
export const questPhase: GameFramePhase = {
	name: 'quests',
	run(_, { layers }) {
		const clip = without(desk.covers)
		for (const layer of [layers.bars, layers.world]) {
			if ((layer.dataset.cut ?? '') === clip) continue
			layer.style.clipPath = clip
			layer.dataset.cut = clip
		}
	}
}

/** The paper, in its picture's pixels: how wide, how much of it is seen between the rollers at most and at least, and what is left blank at both ends for the curls */
const WIDE = 1024
const SEEN = 1340
const LEAST = 560
const END = 260
/** The scroll in its own measure: the paper is 1 wide; the rollers' thickness, and how far the paper goes round one */
const ROLL = 0.062
const ROUND = Math.PI * 0.56
/** Where it is held: how far before the camera, its middle on the screen (shares across and down), and how much of the screen's height it takes */
const FAR = 2.4
const HELD = { x: 0.835, y: 0.4, high: 0.56 }
/** Rolled up: where it lies on the screen, and how large */
const LAID = { x: 0.835, y: 0.118, high: 0.13 }
/** Seconds it takes to open */
const OPENS = 0.32
/** Where the light comes from: the top left, towards the paper */
const LIGHT: Triple = [-0.33, 0.62, -0.71]
const INK = '#1d130c'
const lit = (normal: Triple): number =>
	Math.min(1, 0.28 + (0.76 * Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2])) / 0.71)
const grey = (much: number): KitRgb => [much, much * 0.985, much * 0.96]

// ------------------------------------------------------------------ the writing

/** The pen: how full it is, 0 to 1, and whether it has just been dipped and its ink is coming back */
interface Pen {
	load: number
	dipped?: boolean
}

/** A line of a hand: every letter set by itself, a little off the line and off the upright, the ink thinning until the pen is dipped */
function handLine(g: Paint, words: string, x: number, y: number, size: number, random: () => number, pen: Pen): number {
	g.font = `500 ${size}px Alegreya, Georgia, serif`
	// the line climbs or sinks a little, and wanders about it; the hand leans, more or less from letter to letter
	const lean = (random() - 0.5) * 0.022
	const [wave, slow] = [random() * 6, random() * 6]
	let at = x
	let lift = 0
	for (const [index, letter] of [...words].entries()) {
		const wide = g.measureText(letter).width
		if (letter === ' ') {
			// (dipped again when the pen is nearly dry, between two words)
			if (pen.load < 0.2 + random() * 0.15) pen.dipped = true
			at += wide * (0.85 + random() * 0.5)
			lift = (random() - 0.5) * size * 0.07
			continue
		}
		// (the ink runs pale over a line or two, and comes back in a few letters, not at once: a word made dark all by itself reads as stressed)
		if (pen.dipped) {
			pen.load = Math.min(1, pen.load + 0.22)
			if (pen.load >= 1) pen.dipped = false
		} else pen.load = Math.max(0, pen.load - 0.0075 - random() * 0.004)
		g.save()
		const wander = Math.sin(index * 0.33 + wave) * size * 0.035 + Math.sin(index * 0.09 + slow) * size * 0.05
		g.translate(at, y + (at - x) * lean + wander + lift + (random() - 0.5) * size * 0.05)
		g.rotate((random() - 0.5) * 0.11)
		g.transform(1, 0, -0.2 - random() * 0.09, 1, 0, 0)
		g.scale(0.94 + random() * 0.1, 0.92 + random() * 0.18)
		g.fillStyle = INK
		g.globalAlpha = 0.86 + 0.14 * pen.load
		g.fillText(letter, 0, 0)
		// (the fuller the pen the fatter the line)
		g.globalAlpha = 0.4 + 0.3 * pen.load
		g.lineWidth = size * (0.02 + 0.018 * pen.load)
		g.lineJoin = 'round'
		g.strokeStyle = INK
		g.strokeText(letter, 0, 0)
		g.restore()
		// (the last letter of a word runs out in a stroke now and then)
		at += wide * (0.9 + random() * 0.12)
	}
	if (random() < 0.5)
		stroke(g, [at - size * 0.08, y - size * 0.02], [at + size * (0.2 + random() * 0.35), y - size * (0.05 + random() * 0.12)], size * 0.035, random)
	return at
}

/** Words broken into lines no wider than `fit` at a size */
function broken(g: Paint, words: string, size: number, fit: number): string[] {
	g.font = `500 ${size}px Alegreya, Georgia, serif`
	const lines: string[] = []
	let line = ''
	for (const word of words.split(/\s+/)) {
		const longer = line ? `${line} ${word}` : word
		if (line && g.measureText(longer).width * 1.02 > fit) {
			lines.push(line)
			line = word
		} else line = longer
	}
	if (line) lines.push(line)
	return lines
}

/** A stroke of the pen from one point to another, not quite straight, thick in its middle */
function stroke(g: Paint, from: [number, number], to: [number, number], thick: number, random: () => number, ink = INK): void {
	const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
	const bend = (random() - 0.5) * 0.08
	g.save()
	g.strokeStyle = ink
	g.lineCap = 'round'
	g.lineWidth = thick
	g.beginPath()
	g.moveTo(...from)
	g.quadraticCurveTo(from[0] + dx * 0.5 - dy * bend, from[1] + dy * 0.5 + dx * bend, to[0], to[1])
	g.stroke()
	g.restore()
}

/** A blot: ink or blood dropped on the paper and run a little */
function blot(g: Paint, x: number, y: number, size: number, colour: string, random: () => number): void {
	g.save()
	g.fillStyle = colour
	for (let drop = 0; drop < 9; drop++) {
		const [away, far] = [random() * Math.PI * 2, drop ? size * (0.3 + random() * 0.9) : 0]
		const radius = drop ? size * (0.08 + random() * 0.2) : size * 0.62
		g.globalAlpha = drop ? 0.75 : 0.82
		g.beginPath()
		g.ellipse(x + Math.cos(away) * far, y + Math.sin(away) * far, radius, radius * (0.7 + random() * 0.3), random() * 3, 0, Math.PI * 2)
		g.fill()
	}
	g.restore()
}

/** The paper itself over a rectangle: its tone in clouds, fibres, foxing, the rings water left, darker towards its sides, and its sides torn */
function paper(g: Paint, long: number, random: () => number): void {
	const tone = g.createLinearGradient(0, 0, WIDE, 0)
	tone.addColorStop(0, '#4f3922')
	tone.addColorStop(0.07, '#846a45')
	tone.addColorStop(0.2, '#ab9166')
	tone.addColorStop(0.5, '#bba274')
	tone.addColorStop(0.8, '#a58a5e')
	tone.addColorStop(0.93, '#7c6240')
	tone.addColorStop(1, '#47321d')
	g.fillStyle = tone
	g.fillRect(0, 0, WIDE, long)
	// clouds of lighter and darker, large and soft
	for (let cloud = 0; cloud < Math.floor(long / 90); cloud++) {
		const [x, y, size] = [random() * WIDE, random() * long, 90 + random() * 260]
		const shade = g.createRadialGradient(x, y, 0, x, y, size)
		const dark = random() < 0.6
		shade.addColorStop(0, dark ? 'rgba(74,46,20,0.2)' : 'rgba(255,238,200,0.12)')
		shade.addColorStop(1, 'rgba(0,0,0,0)')
		g.fillStyle = shade
		g.fillRect(x - size, y - size, size * 2, size * 2)
	}
	// fibres along it, foxing in spots
	g.lineWidth = 1
	for (let fibre = 0; fibre < long * 0.9; fibre++) {
		const [x, y, length] = [random() * WIDE, random() * long, 8 + random() * 40]
		g.strokeStyle = random() < 0.5 ? 'rgba(70,46,20,0.09)' : 'rgba(255,244,214,0.1)'
		g.beginPath()
		g.moveTo(x, y)
		g.lineTo(x + (random() - 0.5) * 7, y + length)
		g.stroke()
	}
	for (let spot = 0; spot < long / 26; spot++) {
		g.fillStyle = `rgba(96,58,24,${(0.08 + random() * 0.2).toFixed(2)})`
		g.beginPath()
		g.arc(random() * WIDE, random() * long, 0.8 + random() ** 3 * 7, 0, Math.PI * 2)
		g.fill()
	}
	// dirt of the hands that held it, along both sides
	for (let smudge = 0; smudge < long / 18; smudge++) {
		const side = random() < 0.5
		const [x, y, size] = [side ? random() ** 2 * 150 : WIDE - random() ** 2 * 150, random() * long, 14 + random() * 60]
		const dirt = g.createRadialGradient(x, y, 0, x, y, size)
		dirt.addColorStop(0, `rgba(48,30,14,${(0.1 + random() * 0.16).toFixed(2)})`)
		dirt.addColorStop(1, 'rgba(48,30,14,0)')
		g.fillStyle = dirt
		g.fillRect(x - size, y - size, size * 2, size * 2)
	}
	// where it was folded once, long ago: a dark line with a light one under it, worn through in places
	for (let fold = END + 640; fold < long - 200; fold += 1500) {
		for (let x = 0; x < WIDE; x += 6) {
			const y = fold + Math.sin(x * 0.011) * 3 + (random() - 0.5) * 1.6
			const worn = 0.5 + 0.5 * Math.sin(x * 0.045 + fold)
			g.fillStyle = `rgba(52,32,14,${(0.2 + worn * 0.24).toFixed(2)})`
			g.fillRect(x, y, 6, 2.4)
			g.fillStyle = `rgba(255,240,206,${(0.1 + worn * 0.12).toFixed(2)})`
			g.fillRect(x, y + 2.4, 6, 2)
			g.fillStyle = 'rgba(60,38,16,0.05)'
			g.fillRect(x, y - 14, 6, 34)
		}
	}
	// what water left: rings, darker at their rim
	for (let ring = 0; ring < Math.max(2, (long / 700) | 0); ring++) {
		const [x, y, size] = [120 + random() * (WIDE - 240), random() * long, 70 + random() * 120]
		g.strokeStyle = 'rgba(96,64,30,0.22)'
		g.lineWidth = 2 + random() * 3
		g.beginPath()
		for (let step = 0; step <= 40; step++) {
			const turn = (step / 40) * Math.PI * 2
			const far = size * (1 + Math.sin(turn * 3 + ring) * 0.08 + Math.sin(turn * 7 + ring * 2) * 0.04)
			g[step ? 'lineTo' : 'moveTo'](x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.8)
		}
		g.closePath()
		g.stroke()
		g.fillStyle = 'rgba(110,78,40,0.07)'
		g.fill()
	}
}

/** What is written, in words the game's language has (`ui.objectives.*`): the heading over what must be done, and over what may */
export interface Wording {
	title: string
	optional: string
}

/** A line of the scroll: a heading, a line of an objective's words, a smaller one under it (why it failed, what more there is to it), how far one that counts is, or room */
export interface ScrollRow {
	kind: 'head' | 'line' | 'small' | 'count' | 'gap'
	words?: string
	objective?: Objective
	/** The first and the last line of an objective's own words: where its mark is, and where a failed one's blot */
	first?: boolean
	last?: boolean
}

/**
 * What is written on the scroll, line by line from the top: what must be done under its heading, then what may be under its
 * own; each objective's words broken by `wrap` (the smaller hand where `small`), under a failed one why, under any what more
 * there is to it, and under an open one that counts how many of how many
 */
export function scrollRows(objectives: readonly Objective[], wording: Wording, wrap: (words: string, small: boolean) => string[]): ScrollRow[] {
	const rows: ScrollRow[] = []
	const group = (heading: string, items: readonly Objective[]) => {
		if (!items.length) return
		rows.push({ kind: 'head', words: heading })
		for (const objective of items) {
			const lines = wrap(objective.text, false)
			for (const [index, words] of lines.entries()) rows.push({ kind: 'line', words, objective, first: !index, last: index === lines.length - 1 })
			if (objective.status === 'open' && objective.count)
				rows.push({ kind: 'count', words: `${objective.count.value} of ${objective.count.max}`, objective })
			const more = [objective.status === 'failed' ? objective.reason : undefined, objective.detail].filter(Boolean).join(' ')
			if (more) for (const words of wrap(more, true)) rows.push({ kind: 'small', words, objective })
			rows.push({ kind: 'gap' })
		}
	}
	group(
		wording.title,
		objectives.filter((each) => each.required)
	)
	group(
		wording.optional,
		objectives.filter((each) => !each.required)
	)
	return rows
}

/**
 * The whole strip painted: blank paper for the upper curl, the heading, every objective with its mark, its words, how far
 * it is and what more there is to say of it, and blank paper for the lower curl. Gives the canvas and how long what is
 * written is
 */
function written(objectives: readonly Objective[], wording: Wording): { canvas: HTMLCanvasElement; long: number } {
	const random = dice(objectives.length * 13 + 7)
	const [left, fit] = [150, WIDE - 150 - 84]
	// laid out first on a sheet nobody sees, to know how long the paper must be
	const measure = sheet(8, 8).g
	const size = 62
	const rows = scrollRows(objectives, wording, (words, small) => broken(measure, words, small ? size * 0.78 : size, small ? fit - 20 : fit))
	const tall = { head: 150, line: 80, small: 62, count: 70, gap: 34 }
	const long = Math.max(LEAST, 70 + rows.reduce((sum, row) => sum + tall[row.kind], 0) + 50)
	const { canvas, g } = sheet(WIDE, long + END * 2)
	g.clearRect(0, 0, WIDE, long + END * 2)
	paper(g, long + END * 2, random)
	g.textBaseline = 'alphabetic'
	const pen: Pen = { load: 1 }
	let y = END + 70
	for (const row of rows) {
		y += tall[row.kind]
		const base = y - tall[row.kind] * 0.28
		if (row.kind === 'head') {
			pen.load = 1
			const end = handLine(g, row.words!, left - 54, base - 14, 92, random, pen)
			stroke(g, [left - 60, base + 8], [Math.max(end + 30, left + 330), base + 3], 3.4, random)
			stroke(g, [left - 40, base + 17], [Math.max(end - 60, left + 200), base + 14], 1.6, random)
			continue
		}
		const { objective } = row
		if (!objective || !row.words) continue
		const [done, failed] = [objective.status === 'done', objective.status === 'failed']
		if (row.kind === 'count') {
			// how far it is, for one that counts: so many of so many, and a line ruled beside it, inked as far as it has come
			const end = handLine(g, row.words, left + 20, base, size * 0.78, random, pen)
			const [from, to] = [end + 34, Math.min(end + 34 + 300, WIDE - 130)]
			const share = Math.min(1, objective.progress ?? 0)
			stroke(g, [from, base - 12], [to, base - 13], 1.4, random)
			if (share > 0.01) stroke(g, [from, base - 12], [from + (to - from) * share, base - 12.5], 6, random)
			for (const tick of [from, to]) stroke(g, [tick, base - 20], [tick, base - 5], 2, random)
			continue
		}
		if (row.kind === 'small') {
			g.save()
			g.globalAlpha = 0.84
			handLine(g, row.words, left + 20, base, size * 0.78, random, pen)
			g.restore()
			continue
		}
		if (row.first) {
			// its mark in the margin: a ring drawn round nothing; ticked when done; a blot and a cross when it failed
			const [mx, my] = [left - 52, base - size * 0.3]
			if (failed) blot(g, mx, my, 24, '#3a120c', random)
			g.save()
			g.strokeStyle = INK
			g.lineWidth = 3.2
			g.beginPath()
			g.ellipse(mx, my, 15, 13.5, random() * 0.6, 0.3, Math.PI * 2 + 0.7)
			g.stroke()
			g.restore()
			if (done) {
				stroke(g, [mx - 11, my - 2], [mx - 2, my + 10], 4.6, random)
				stroke(g, [mx - 2, my + 10], [mx + 22, my - 22], 4.2, random)
			}
			if (failed) {
				stroke(g, [mx - 13, my - 13], [mx + 13, my + 13], 4.4, random)
				stroke(g, [mx + 13, my - 12], [mx - 12, my + 13], 4.4, random)
			}
		}
		g.save()
		if (done || failed) g.globalAlpha = 0.72
		const end = handLine(g, row.words, left, base, size, random, pen)
		g.restore()
		// done: struck through, line by line, with one pull of the pen
		if (done) stroke(g, [left - 8, base - size * 0.27 + (random() - 0.5) * 6], [end + 10, base - size * 0.3 + (random() - 0.5) * 6], 3.6, random)
		if (failed && row.last) blot(g, Math.min(end + 34, WIDE - 120), base - size * 0.3, 15, '#4a140e', random)
	}
	return { canvas, long }
}

/**
 * How far in the paper's side is torn at a place down the strip, in the picture's pixels: bitten in and out in waves, with
 * a deep tear now and then. It belongs to the paper, so it runs with it over the rollers
 */
export function torn(y: number, right: boolean): number {
	const shift = right ? 517 : 0
	const at = y + shift
	const waves = 16 + Math.sin(at * 0.011 + 1) * 9 + Math.sin(at * 0.037 + shift) * 6 + Math.sin(at * 0.093) * 3.5
	// (a tear every few hundred pixels, where a hash of the place says so: a notch some thirty pixels long)
	const cell = Math.floor(at / 140)
	const hash = Math.abs(Math.sin(cell * 12.9898 + shift) * 43758.5453) % 1
	const notch = hash < 0.4 ? Math.max(0, 1 - Math.abs(at - (cell + 0.3 + hash) * 140) / 20) * (24 + hash * 90) : 0
	// (never out over the picture's own side)
	return Math.max(2, waves) + notch
}

// ------------------------------------------------------------------ the thing

/** One band of a bent sheet, drawn in one shade: several of them side by side are a curve under a light */
interface Band {
	set: KitShapeSet
	copy: KitCopy
}

/** The scroll as a renderer of the game's own (`liteView(view, { renderers })`) */
export const questScroll: LiteRendererFactory = (kit) => {
	let picture: KitPicture | undefined
	let woodPicture: KitPicture | undefined
	let shadePicture: KitPicture | undefined
	let shadowPicture: KitPicture | undefined
	let waxPicture: KitPicture | undefined
	/** How long what is written is, in the picture's pixels, and how long the picture */
	let [long, whole] = [SEEN, SEEN + END * 2]
	/** How much of it is seen between the rollers: all that is written, up to the most the scroll opens */
	const seenLong = () => Math.min(SEEN, long)
	/** What the picture was painted from, and what is being painted */
	let [shown, wanted] = ['', '']
	/** How far the paper is run, in pixels from its top; where it is going; and how far open the scroll is, 0 to 1 */
	let [run, runTo, open] = [0, 0, 0]
	/** What the bands were last built for */
	let built = ''
	let unread = false
	let seenBefore = false
	let held: { y: number; run: number } | undefined
	const paperBands: Band[] = []
	const fixed: Band[] = []
	const laid: Band[] = []
	let seal: Band | undefined
	const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

	const band = (list: Band[], mesh: Mesh, shade: number, look: { picture?: KitPicture; seenThrough?: boolean }): Band => {
		const set = kit.draw.once(mesh.done(), { ...look, unlit: true, bothSides: true, capacity: 1 })
		const each = { set, copy: set.add(undefined, { colour: grey(shade) }) }
		list.push(each)
		return each
	}
	const clear = (list: Band[]) => {
		for (const each of list.splice(0)) each.set.dispose()
	}

	/** A cylinder's near half along x, in bands: a roller, a knob, the rolled-up scroll */
	const barrel = (
		list: Band[],
		from: number,
		to: number,
		y: number,
		z: number,
		radius: number,
		patch: Patch,
		with_: KitPicture | undefined,
		bands = 6
	) => {
		for (let index = 0; index < bands; index++) {
			const [a, b] = [(index / bands - 0.5) * Math.PI, ((index + 1) / bands - 0.5) * Math.PI]
			const middle = (a + b) / 2
			const mesh = new Mesh().grid(
				1,
				1,
				(u, v) => {
					const turn = b + (a - b) * v
					return [from + (to - from) * u, y + Math.sin(turn) * radius, z - Math.cos(turn) * radius]
				},
				() => [0, Math.sin(middle), -Math.cos(middle)],
				{ u: patch.u, v: patch.v + (patch.h * index) / bands, w: patch.w, h: patch.h / bands }
			)
			band(list, mesh, lit([0, Math.sin(middle), -Math.cos(middle)]), { picture: with_ })
		}
	}

	/** The paper between the rollers and round them, for how far it is run and how far the scroll is open */
	const lay = () => {
		clear(paperBands)
		if (!picture) return
		const high = (seenLong() / WIDE) * open
		const seen = seenLong() * open
		// (rolled up it shows its middle; opening, the paper comes off both rollers)
		const top = run + (seenLong() - seen) / 2
		// (in rows, each as wide as the paper is left there: its torn sides)
		const strip = (mesh: Mesh, from: number, length: number, at: (v: number) => Triple, facing: Triple) => {
			const [left, right] = [torn(from + length / 2, false) / WIDE, 1 - torn(from + length / 2, true) / WIDE]
			mesh.grid(
				1,
				1,
				(u, v) => {
					const [, y, z] = at(v)
					return [left + (right - left) * u - 0.5, y, z]
				},
				() => facing,
				{ u: left, v: (END + from) / whole, w: right - left, h: length / whole }
			)
		}
		const rows = Math.max(1, Math.round(seen / 9))
		const flat = new Mesh()
		for (let row = 0; row < rows; row++)
			strip(flat, top + (seen * row) / rows, seen / rows, (v) => [0, high / 2 - ((row + v) / rows) * high, 0], [0, 0, -1])
		band(paperBands, flat, 1, { picture })
		// the shade of both rollers on the paper, where it is dirtiest
		if (shadePicture && open > 0.5)
			for (const side of [1, -1])
				band(
					paperBands,
					new Mesh().grid(
						1,
						1,
						(u, v) => [(u - 0.5) * 0.97, side * (high / 2 - v * 0.13), -0.002],
						() => [0, 0, -1]
					),
					1,
					{ picture: shadePicture, seenThrough: true }
				)
		// and a soft shadow behind it on the view (none on the world: it is held before the eye, not laid in the land)
		if (shadowPicture && open > 0.5)
			band(
				paperBands,
				new Mesh().grid(
					1,
					1,
					(u, v) => [(u - 0.5) * 1.5 + 0.03, (0.5 - v) * (high + 0.5) - 0.04, 0.06],
					() => [0, 0, -1]
				),
				1,
				{ picture: shadowPicture, seenThrough: true }
			)
		const round = ROLL * ROUND * WIDE
		const strips = 5
		for (const upper of [true, false])
			for (let index = 0; index < strips; index++) {
				const [a, b] = [(index / strips) * ROUND, ((index + 1) / strips) * ROUND]
				const side = upper ? 1 : -1
				const middle = (a + b) / 2
				const mesh = new Mesh()
				const [from, length] = upper
					? [top - (b / ROUND) * round, ((b - a) / ROUND) * round]
					: [top + seen + (a / ROUND) * round, ((b - a) / ROUND) * round]
				strip(
					mesh,
					from,
					length,
					(v) => {
						// (the upper one is laid from its far end down to where it meets the flat; the lower one from there on)
						const turn = upper ? b + (a - b) * v : a + (b - a) * v
						return [0, side * (high / 2 + Math.sin(turn) * ROLL), ROLL * (1 - Math.cos(turn))]
					},
					[0, side * Math.sin(middle), -Math.cos(middle)]
				)
				band(paperBands, mesh, lit([0, side * Math.sin(middle), -Math.cos(middle)]) * (upper ? 1 : 0.9), { picture })
			}
	}

	/** What does not change with the paper: the two rollers with their knobs, the shade the upper one throws, and the scroll rolled up */
	const furnish = () => {
		const grain: Patch = { u: 0, v: 0, w: 1, h: 0.5 }
		const knob: Patch = { u: 0, v: 0.5, w: 0.25, h: 0.5 }
		for (let roller = 0; roller < 2; roller++) {
			barrel(fixed, -0.56, 0.56, 0, 0, ROLL * 0.62, grain, woodPicture)
			for (const side of [-1, 1]) {
				barrel(fixed, side * 0.56, side * 0.6, 0, 0, ROLL * 1.25, knob, woodPicture)
				barrel(fixed, side * 0.6, side * 0.66, 0, 0, ROLL * 0.8, knob, woodPicture)
			}
		}
		// rolled up: paper round a stick, its knobs, and the seal
		barrel(laid, -0.42, 0.42, 0, 0, 0.115, { u: 0.1, v: 0.01, w: 0.8, h: 0.05 }, picture, 7)
		for (const side of [-1, 1]) barrel(laid, side * 0.42, side * 0.56, 0, 0, 0.05, knob, woodPicture, 5)
		// a cord wound twice round it, its ends hanging
		const cord: Patch = { u: 0.05, v: 0.55, w: 0.2, h: 0.4 }
		for (const x of [-0.07, -0.035]) barrel(laid, x, x + 0.026, 0, 0, 0.124, cord, woodPicture, 7)
		for (const [x, lean, length] of [
			[-0.075, -0.035, 0.2],
			[-0.03, 0.03, 0.15]
		])
			band(
				laid,
				new Mesh().grid(
					1,
					1,
					(u, v) => [x + (u - 0.5) * 0.024 + lean * v, -0.1 - v * length, -0.07],
					() => [0, 0, -1],
					cord
				),
				0.8,
				{ picture: woodPicture }
			)
	}

	const paintWood = async () => {
		const { canvas, g } = sheet(256, 128)
		wood(g, 0, 0, 256, 64, { ...DARKWOOD, light: '#6b4a30', dark: '#2a1a10', planks: 1, seed: 5 })
		wood(g, 0, 64, 256, 64, { ...DARKWOOD, light: '#4a3020', dark: '#1c110a', planks: 1, seed: 9 })
		woodPicture = await kit.draw.picture(canvas)
		// the upper roller's shade on the paper: dark under it, gone a little further down
		const shade = sheet(8, 64)
		const fall = shade.g.createLinearGradient(0, 0, 0, 64)
		fall.addColorStop(0, 'rgba(20,10,4,0.62)')
		fall.addColorStop(0.35, 'rgba(20,10,4,0.2)')
		fall.addColorStop(1, 'rgba(20,10,4,0)')
		shade.g.clearRect(0, 0, 8, 64)
		shade.g.fillStyle = fall
		shade.g.fillRect(0, 0, 8, 64)
		shadePicture = await kit.draw.picture(shade.canvas)
		// the shadow behind the whole scroll: dark in the middle, gone at its rim
		const shadow = sheet(128, 128)
		shadow.g.clearRect(0, 0, 128, 128)
		for (let y = 0; y < 128; y++)
			for (let x = 0; x < 128; x++) {
				const far = Math.max(Math.abs(x - 63.5), Math.abs(y - 63.5)) / 63.5
				const near = Math.max(0, Math.min(1, (1 - far) / 0.3))
				shadow.g.fillStyle = `rgba(0,0,0,${(0.5 * near * near * (3 - 2 * near)).toFixed(3)})`
				shadow.g.fillRect(x, y, 1, 1)
			}
		shadowPicture = await kit.draw.picture(shadow.canvas)
		// the seal: red wax run out unevenly, a ring pressed into it and a mark in the ring, lit from the top left
		const wax = sheet(160, 160)
		const w = wax.g
		w.clearRect(0, 0, 160, 160)
		const random = dice(41)
		const edge = (turn: number) => 62 * (1 + Math.sin(turn * 3 + 1) * 0.07 + Math.sin(turn * 5) * 0.06 + Math.sin(turn * 11 + 2) * 0.03)
		w.beginPath()
		for (let step = 0; step <= 72; step++) {
			const turn = (step / 72) * Math.PI * 2
			w[step ? 'lineTo' : 'moveTo'](80 + Math.cos(turn) * edge(turn), 80 + Math.sin(turn) * edge(turn))
		}
		w.closePath()
		const body = w.createRadialGradient(62, 58, 6, 80, 80, 74)
		body.addColorStop(0, '#a3241c')
		body.addColorStop(0.55, '#7a130f')
		body.addColorStop(1, '#3c0706')
		w.fillStyle = body
		w.fill()
		// (pressed in: dark where the stamp went down on the lit side, light on its far lip)
		for (const [by, ink] of [
			[-2.2, 'rgba(30,2,2,0.75)'],
			[2.2, 'rgba(255,150,130,0.4)']
		] as const) {
			w.strokeStyle = ink
			w.lineWidth = 4
			w.beginPath()
			w.arc(80 + by, 80 + by, 40, 0, Math.PI * 2)
			w.stroke()
			// the mark: the split field, a line struck down through a ring
			w.lineWidth = 6
			w.beginPath()
			w.moveTo(80 + by - 4, 52 + by)
			w.lineTo(80 + by + 5, 108 + by)
			w.moveTo(62 + by, 70 + by)
			w.lineTo(98 + by, 92 + by)
			w.stroke()
		}
		for (let drop = 0; drop < 30; drop++) {
			w.fillStyle = `rgba(20,0,0,${(0.1 + random() * 0.2).toFixed(2)})`
			w.beginPath()
			w.arc(30 + random() * 100, 30 + random() * 100, 1 + random() * 3, 0, Math.PI * 2)
			w.fill()
		}
		waxPicture = await kit.draw.picture(wax.canvas)
	}

	let making = false
	const write = async (client: HudClient, objectives: readonly Objective[], key: string) => {
		if (making) return
		making = true
		try {
			await fontsReady()
			if (!woodPicture) await paintWood()
			const made = written(objectives, { title: client.words.text('ui.objectives.title'), optional: client.words.text('ui.objectives.optional') })
			const next = await kit.draw.picture(made.canvas)
			clear(paperBands)
			clear(laid)
			clear(fixed)
			if (seal) seal.set.dispose()
			seal = undefined
			picture?.dispose()
			picture = next
			long = made.long
			whole = made.canvas.height
			furnish()
			// the seal: on the cord, a little off the middle
			const wax = new Mesh().grid(
				1,
				1,
				(u, v) => [-0.05 + (u - 0.5) * 0.3, (0.5 - v) * 0.3 - 0.02, -0.128],
				() => [0, 0, -1]
			)
			seal = band([], wax, 1, { picture: waxPicture })
			shown = key
			built = ''
			runTo = Math.min(runTo, Math.max(0, long - seenLong()))
		} finally {
			making = false
		}
	}

	const toggle = () => {
		const client = desk.client
		if (client) client.hud.hide('objectives', !client.ui.hiddenParts().has('objectives'))
	}
	/** Where on the view the open scroll and the rolled one are, in CSS pixels: left, top, right, bottom (nothing while not there) */
	let paperAt: Box | undefined
	let laidAt: Box | undefined
	const within = (event: MouseEvent, box: [number, number, number, number] | undefined) => {
		if (!box) return false
		const frame = kit.root.getBoundingClientRect()
		const [x, y] = [event.clientX - frame.left, event.clientY - frame.top]
		return x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]
	}
	/** A press on the paper takes hold of it, and it follows the hand; a press on the rolled scroll opens it. Neither is the game's */
	const pressed = (event: PointerEvent) => {
		if (event.button !== 0) return
		const onPaper = within(event, paperAt)
		if (!onPaper && !within(event, laidAt)) return
		event.preventDefault()
		event.stopImmediatePropagation()
		if (!onPaper) return toggle()
		const pixels = WIDE / Math.max(1, paperAt![2] - paperAt![0])
		const from = { y: event.clientY, run: runTo }
		held = { y: 0, run: runTo }
		kit.root.style.cursor = 'var(--vg-cursor-carry)'
		const moved = (move: PointerEvent) => void (runTo = from.run - (move.clientY - from.y) * pixels)
		const let_ = () => {
			held = undefined
			kit.root.style.cursor = ''
			removeEventListener('pointermove', moved)
			removeEventListener('pointerup', let_)
			removeEventListener('pointercancel', let_)
		}
		addEventListener('pointermove', moved)
		addEventListener('pointerup', let_)
		addEventListener('pointercancel', let_)
	}
	const wheel = (event: WheelEvent) => {
		if (!within(event, paperAt)) return
		// (the wheel is the paper's while the pointer is on it, and not the camera's)
		event.preventDefault()
		event.stopImmediatePropagation()
		runTo += event.deltaY * 0.9
	}
	kit.root.addEventListener('wheel', wheel, { capture: true, passive: false })
	kit.root.addEventListener('pointerdown', pressed, { capture: true })

	/** Places every band of a list as one thing: at a point of the world, turned to the camera, at a size, each moved by its own measure up it */
	const place = (
		list: readonly Band[],
		at: { x: number; y: number; z: number },
		turned: { yaw: number; pitch: number },
		scale: number,
		up = 0,
		deep = 0
	) => {
		const { up: upward, forward } = kit.view.axes()
		const [dy, dz] = [up * scale, deep * scale]
		const to = {
			x: at.x + upward.x * dy + forward.x * dz,
			y: at.y + upward.y * dy + forward.y * dz,
			z: at.z + upward.z * dy + forward.z * dz,
			...turned,
			scale
		}
		for (const each of list) each.copy.set(to)
	}
	const away = { x: 0, y: -1e5, z: 0, scale: 0.0001 }
	const hide = (list: readonly Band[]) => {
		for (const each of list) each.copy.set(away)
	}

	return {
		frame(_alpha, dt) {
			const client = desk.client
			const objectives = client?.ui.objectives() ?? []
			const film = !!client?.ui.cinematic()
			if (!client || !objectives.length) {
				hide(paperBands)
				hide(fixed)
				hide(laid)
				if (seal) hide([seal])
				open = 0
				seenBefore = false
				paperAt = laidAt = undefined
				desk.covers = []
				return
			}
			// rolled up until it is asked for: whoever begins a mission sees the land first, and the seal says there is something to read
			if (!seenBefore) {
				seenBefore = true
				if (!client.ui.hiddenParts().has('objectives')) client.hud.hide('objectives', true)
			}
			const key = objectives
				.map(
					(each) =>
						`${each.id}|${each.status}|${each.text}|${each.count ? `${each.count.value}/${each.count.max}` : Math.round((each.progress ?? -1) * 50)}|${each.reason ?? ''}`
				)
				.join('\n')
			if (key !== wanted) {
				// (something new is written: said by the seal, until it is read)
				if (wanted.split('\n').length !== key.split('\n').length || !wanted) unread = true
				wanted = key
			}
			if (wanted !== shown) void write(client, objectives, wanted)
			const asked = !client.ui.hiddenParts().has('objectives') && !film
			if (asked) unread = false
			open = still ? (asked ? 1 : 0) : Math.max(0, Math.min(1, open + ((asked ? 1 : -1) * dt) / OPENS))
			runTo = Math.max(0, Math.min(Math.max(0, long - seenLong()), runTo))
			run = still || held ? runTo : run + (runTo - run) * Math.min(1, dt * 14)
			const covers: Box[] = []
			if (!picture) return
			const { view } = kit
			const { forward } = view.axes()
			const turned = { yaw: Math.atan2(forward.x, forward.z), pitch: Math.asin(-forward.y) }
			const span = (share: number, y: number, x: number) => {
				const [a, b] = [view.at(x, y - share / 2, FAR), view.at(x, y + share / 2, FAR)]
				return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
			}
			if (open > 0.001) {
				const state = `${Math.round(run)}|${open.toFixed(3)}|${shown.length}`
				if (state !== built) {
					lay()
					built = state
				}
				// (no wider than a third of the view, on a narrow one)
				const scale = Math.min(span(HELD.high, HELD.y, HELD.x) / (SEEN / WIDE + ROLL * 2), (span(0.32, HELD.y, HELD.x) * view.width) / view.height)
				const at = view.at(HELD.x, HELD.y, FAR)
				const high = (seenLong() / WIDE) * open
				// (hung from its upper roller: a short one does not float in the middle)
				const hang = ((SEEN - seenLong()) / WIDE / 2) * scale
				const { up } = view.axes()
				at.x += up.x * hang
				at.y += up.y * hang
				at.z += up.z * hang
				place(paperBands, at, turned, scale)
				// where it is on the view, for the pointer: half its width and its height round its middle
				const [middle, edge] = [view.project(at.x, at.y, at.z), span(1, HELD.y, HELD.x)]
				const pixel = view.height / edge
				paperAt =
					middle && open > 0.9
						? [
								middle.x - 0.5 * scale * pixel,
								middle.y - (high / 2) * scale * pixel,
								middle.x + 0.5 * scale * pixel,
								middle.y + (high / 2) * scale * pixel
							]
						: undefined
				// (its rollers stand out over the paper at the sides: a box for each, and one for the paper between them)
				if (middle) {
					const [half, wide, thick, end] = [0.5, 0.67, ROLL * 1.2, high / 2].map((part) => part * scale * pixel)
					const inner = Math.max(0, end - thick)
					covers.push([middle.x - half, middle.y - inner, middle.x + half, middle.y + inner])
					for (const y of [middle.y - end, middle.y + end]) {
						const far = Math.min(thick, end)
						covers.push([middle.x - wide, y - (y < middle.y ? thick : far), middle.x + wide, y + (y < middle.y ? far : thick)])
					}
				}
				const each = fixed.length / 2
				place(fixed.slice(0, each), at, turned, scale, high / 2, ROLL)
				place(fixed.slice(each), at, turned, scale, -high / 2, ROLL)
			} else {
				hide(paperBands)
				hide(fixed)
				built = ''
				paperAt = undefined
			}
			desk.covers = covers
			// rolled up, small, at the side: there while the scroll is not open; it stirs and wears its seal while unread
			if (open < 0.5 && !film) {
				const scale = span(LAID.high, LAID.y, LAID.x) / 1.12
				const stir = unread && !still ? Math.sin(performance.now() / 260) * 0.012 * scale : 0
				const at = view.at(LAID.x, LAID.y, FAR)
				place(laid, { ...at, y: at.y + stir }, turned, scale)
				// (its seal bright while there is something unread, dull once it has been opened)
				if (seal) {
					place([seal], { ...at, y: at.y + stir }, turned, scale)
					seal.copy.paint({ colour: grey(unread ? 1.25 : 0.62) })
				}
				const [middle, pixel] = [view.project(at.x, at.y, at.z), view.height / span(1, LAID.y, LAID.x)]
				laidAt = middle
					? [middle.x - 0.6 * scale * pixel, middle.y - 0.16 * scale * pixel, middle.x + 0.6 * scale * pixel, middle.y + 0.16 * scale * pixel]
					: undefined
				if (laidAt) covers.push(laidAt)
			} else {
				hide(laid)
				if (seal) hide([seal])
				laidAt = undefined
			}
		},
		dispose() {
			kit.root.removeEventListener('wheel', wheel, { capture: true })
			kit.root.removeEventListener('pointerdown', pressed, { capture: true })
			clear(paperBands)
			clear(fixed)
			clear(laid)
			seal?.set.dispose()
			picture?.dispose()
			woodPicture?.dispose()
			shadePicture?.dispose()
			shadowPicture?.dispose()
			waxPicture?.dispose()
		}
	}
}

// ------------------------------------------------------------------ the HUD's side

const STATUS = { open: '', done: 'ui.objectives.done', failed: 'ui.objectives.failed' } as const

/**
 * The HUD's parts that go with the scroll: the client's own list of objectives left out, and a list that is not seen,
 * for who reads the screen by ear: the same words, said again as they change
 */
export const questParts: HudWidgetDef[] = [
	{ id: 'objectives', when: () => false },
	{
		id: 'oathbone.quests',
		place: 'over-map',
		order: 900,
		section: false,
		mount(element, client) {
			desk.client = client
			element.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'
			element.setAttribute('role', 'region')
			element.setAttribute('aria-live', 'polite')
			element.setAttribute('aria-label', client.words.text('ui.objectives.title'))
			let said = ''
			const say = () => {
				const lines = client.ui.objectives().map((each) => {
					const state = STATUS[each.status] ? client.words.textOr(STATUS[each.status], each.status) : ''
					return [each.text, state, each.status === 'failed' ? each.reason : undefined, each.detail].filter(Boolean).join('. ')
				})
				const now = lines.join('\n')
				if (now === said) return
				said = now
				const list = document.createElement('ul')
				for (const line of lines) list.append(Object.assign(document.createElement('li'), { textContent: line }))
				element.replaceChildren(list)
			}
			say()
			const timer = setInterval(say, 500)
			return () => {
				clearInterval(timer)
				if (desk.client === client) desk.client = undefined
			}
		}
	}
]

/** For the tests: the strip as it is painted, and how the paper lies */
export const questPaper = { written, WIDE, SEEN, END }
