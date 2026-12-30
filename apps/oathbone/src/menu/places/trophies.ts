/**
 * The trophies: everybody who fights in the war, to be looked at. A place for each people (`scripts/maps/menu-trophy.ts`); in
 * it a wall of boards hung with its people's framed faces, the names of the five peoples over them, and beside it the one
 * chosen, whole, on a stone. A face pressed takes the camera to who it is: turned by a drag, come close to by the wheel as far
 * as the face, moved by the right button or the keys; the camera stays out of it all the while (`trophyHull.ts`). A
 * sheet beside it says who it is, what it holds and what it is good for; tags under the sheet show it as the war left it (its
 * states), let it strike, and go to the next and the one before. Who is of another people stands in that people's place: the way
 * there is a way between two menus. The roll is written from the roster (`scripts/trophies.ts`), and a figure is fetched as it
 * is asked for
 */
import { type CutProp, type KitCopy, type KitPicture, loadTurn, type UnitLook } from '@v12-engine/client'
import type { TrophyLand } from '../../../scripts/maps/menu-trophy'
import type { Trophy } from '../../../scripts/trophies'
import { blend, type Shot } from '../stage/camera'
import { type BoneTurn, figure } from '../stage/figure'
import { Mesh } from '../stage/mesh'
import { clamp, dice, ease, mix, soft } from '../stage/motion'
import { DARKWOOD, fontsReady, parchment, sheet, stone, wood } from '../stage/paint'
import { plate } from '../stage/plate'
import type { Place, Stage, Thing } from '../stage/stage'
import roll from '../trophies.json'
import shapes from '../trophyShapes.json'
import { Hull, type Shape } from './trophyHull'
import type { Show } from './trophyShow'

export const TROPHIES = roll as Trophy[]
/** The room each takes as it stands (`npm run trophies -w oathbone` measures them) */
export const SHAPES = shapes as Record<string, Shape>
export const TROPHY_PEOPLES = ['brinehold', 'coldforge', 'windhollow', 'mothveil', 'dreadmourn'] as const satisfies readonly TrophyLand[]

/** Each people's name, the one colour of its place (its lamps behind who stands there), and whose colours its figures wear */
const PEOPLE: Record<TrophyLand, { name: string; colour: [number, number, number]; ink: string; owner: number }> = {
	brinehold: { name: 'Brinehold', colour: [0.3, 0.95, 0.85], ink: '#8fd6c8', owner: 1 },
	coldforge: { name: 'Coldforge', colour: [1, 0.5, 0.16], ink: '#f09a52', owner: 2 },
	windhollow: { name: 'Windhollow', colour: [1, 0.82, 0.3], ink: '#e6c668', owner: 3 },
	mothveil: { name: 'Mothveil', colour: [0.72, 0.6, 1], ink: '#c0aef0', owner: 4 },
	dreadmourn: { name: 'Dreadmourn', colour: [1, 0.3, 0.12], ink: '#d8603a', owner: 0 }
}

/** What a state is called on its tag */
export const STATE_WORDS: Record<string, string> = {
	whole: 'Whole',
	scarred: 'Scarred',
	corrupted: 'Corrupted',
	laststand: 'Last stand',
	grave: 'Grave',
	unburied: 'Risen',
	wounded: 'Wounded',
	hornless: 'Horn broken'
}

const KEPT = 'oathbone.trophy'

/** Who is chosen, and whether the camera is at the wall or at who stands beside it: kept from one people's place to the next */
const room = {
	id: TROPHIES[0].id,
	mode: 'wall' as 'wall' | 'figure'
}
try {
	const kept = localStorage.getItem(KEPT)
	if (kept && TROPHIES.some((each) => each.id === kept)) room.id = kept
} catch {
	// (a browser that keeps nothing: the first of the roll)
}

export const chosenTrophy = (): Trophy => TROPHIES.find((each) => each.id === room.id) ?? TROPHIES[0]
/** Who stands in a people's place: the one chosen, or their first while that is one of another people (the place stands ready behind another's) */
const chosenOf = (people: TrophyLand): Trophy => {
	const chosen = chosenTrophy()
	return chosen.people === people ? chosen : TROPHIES.find((each) => each.people === people)!
}
/** Come to a people's place by its address and not by the wall: their first is the one chosen */
export function choosePeople(people: TrophyLand): void {
	if (chosenTrophy().people !== people) chooseTrophy(chosenOf(people).id, 'wall')
}
/** The one so many further among its own people, round the ends */
export function trophyBeside(by: number, of: Trophy = chosenTrophy()): Trophy {
	const own = TROPHIES.filter((each) => each.people === of.people)
	return own[(own.indexOf(of) + by + own.length) % own.length]
}
export function chooseTrophy(id: string, mode: 'wall' | 'figure' = room.mode): void {
	room.id = id
	room.mode = mode
	try {
		localStorage.setItem(KEPT, id)
	} catch {
		// (not kept, then)
	}
}

// ---- the wall

/** The wall's picture, in pixels: the peoples' names along its top, the three heroes large under them, then the ten others in two rows; a name under each face */
const EDGE = 44
const NAMES = 120
const HEROES = { across: 3, cell: 492, picture: 372, down: 440 }
const OTHERS = { across: 5, cell: 295, picture: 254, down: 306 }
const ACROSS = OTHERS.across * OTHERS.cell + EDGE * 2
const DOWN = EDGE + NAMES + HEROES.down + OTHERS.down * 2 + 30
/** How wide the wall is in cells of the land; a frame's place on it, from its middle, in the same */
const WALL_WIDE = 6.4
const WALL_HIGH = (WALL_WIDE * DOWN) / ACROSS
const PIXEL = WALL_WIDE / ACROSS

/** Where a face hangs on its people's wall: the top left of its frame, and how large that is */
export function hangs(trophy: Trophy): { x: number; y: number; size: number } {
	const row = TROPHIES.filter((each) => each.people === trophy.people && each.hero === trophy.hero).indexOf(trophy)
	const { across, cell, picture, down } = trophy.hero ? HEROES : OTHERS
	const top = EDGE + NAMES + (trophy.hero ? 0 : HEROES.down)
	return { x: Math.round(EDGE + (row % across) * cell + (cell - picture) / 2), y: top + Math.floor(row / across) * down, size: picture }
}

/** Whose face is at a place of a people's wall, if any: its frame, and its name under it */
export const faceAt = (people: TrophyLand, x: number, y: number): Trophy | undefined =>
	TROPHIES.find((each) => {
		if (each.people !== people) return false
		const at = hangs(each)
		return x >= at.x && x <= at.x + at.size && y >= at.y && y <= at.y + at.size + 40
	})

/** Which people's name is at a place of the wall, if any */
export const peopleAt = (x: number, y: number): TrophyLand | undefined =>
	y >= EDGE && y <= EDGE + NAMES - 24 ? TROPHY_PEOPLES[Math.floor(((x - EDGE) / (ACROSS - EDGE * 2)) * TROPHY_PEOPLES.length)] : undefined

const fetched = (src: string) =>
	new Promise<HTMLImageElement | undefined>((done) => {
		const image = new Image()
		image.onload = () => done(image)
		image.onerror = () => done(undefined)
		image.src = `${import.meta.env.BASE_URL}${src}`
	})

/** A people's wall painted: dark boards, the five names burnt in along the top, its own lit; every face in a frame of old wood with its name under it, a hero's in a wider one with nails */
async function paintWall(people: TrophyLand): Promise<HTMLCanvasElement> {
	const hung = TROPHIES.filter((each) => each.people === people)
	const faces = await Promise.all(hung.map((each) => fetched(each.portrait)))
	await fontsReady()
	const { canvas, g } = sheet(ACROSS, DOWN)
	wood(g, 0, 0, ACROSS, DOWN, { ...DARKWOOD, light: '#4a3a34', dark: '#1e1614', planks: 7, seed: 31 })
	const random = dice(77)
	/** Words burnt into the boards: dark, with a little colour left in them; set smaller where they do not fit */
	const burnt = (words: string, x: number, y: number, size: number, fit: number, colour: string, left: number) => {
		g.font = `700 ${size}px Alegreya, Georgia, serif`
		const wide = g.measureText(words).width
		if (wide > fit) g.font = `700 ${Math.floor((size * fit) / wide)}px Alegreya, Georgia, serif`
		g.fillStyle = 'rgba(8,5,4,0.9)'
		g.fillText(words, x + 2, y + 2)
		g.fillStyle = colour
		g.globalAlpha = left
		g.fillText(words, x, y)
		g.globalAlpha = 1
	}
	g.textAlign = 'center'
	g.textBaseline = 'alphabetic'
	const tab = (ACROSS - EDGE * 2) / TROPHY_PEOPLES.length
	for (const [index, each] of TROPHY_PEOPLES.entries()) {
		const x = EDGE + index * tab
		const own = each === people
		wood(
			g,
			x + 5,
			EDGE,
			tab - 10,
			NAMES - 34,
			own ? { light: '#7a6248', dark: '#3a2a1c', planks: 1, seed: 90 + index } : { light: '#4a3c33', dark: '#1f1713', planks: 1, seed: 90 + index }
		)
		g.fillStyle = own ? PEOPLE[each].ink : 'rgba(0,0,0,0.6)'
		g.fillRect(x + 5, EDGE + NAMES - 40, tab - 10, 6)
		burnt(PEOPLE[each].name, x + tab / 2, EDGE + 57, 48, tab - 36, PEOPLE[each].ink, own ? 1 : 0.62)
	}
	for (const [index, trophy] of hung.entries()) {
		const at = hangs(trophy)
		const rim = trophy.hero ? 24 : 16
		const { x, y, size } = at
		// its shadow on the boards, down and to the right: the light is from the top left
		g.fillStyle = 'rgba(0,0,0,0.5)'
		g.fillRect(x + 8, y + 11, size, size)
		// the frame: old wood, lit on its top and left lips
		wood(g, x, y, size, size, { light: trophy.hero ? '#7a6248' : '#5c4a3c', dark: trophy.hero ? '#3a2a1c' : '#2a201a', planks: 1, seed: 40 + index })
		g.fillStyle = 'rgba(255,236,200,0.2)'
		g.fillRect(x, y, size, 2.5)
		g.fillRect(x, y, 2.5, size)
		g.fillStyle = 'rgba(0,0,0,0.5)'
		g.fillRect(x, y + size - 3, size, 3)
		g.fillRect(x + size - 3, y, 3, size)
		const face = faces[index]
		const [fx, fy, inner] = [x + rim, y + rim, size - rim * 2]
		if (face) g.drawImage(face, fx, fy, inner, inner)
		else {
			g.fillStyle = '#15100e'
			g.fillRect(fx, fy, inner, inner)
		}
		// the picture sits deep in its frame: shade under the top and left lips, dust and age over it
		const deep = g.createLinearGradient(fx, fy, fx + inner * 0.3, fy + inner * 0.3)
		deep.addColorStop(0, 'rgba(0,0,0,0.6)')
		deep.addColorStop(1, 'rgba(0,0,0,0)')
		g.fillStyle = deep
		g.fillRect(fx, fy, inner, inner)
		g.fillStyle = 'rgba(40,26,14,0.22)'
		g.fillRect(fx, fy, inner, inner)
		for (let speck = 0; speck < 14; speck++) {
			g.fillStyle = `rgba(20,12,8,${(0.15 + random() * 0.3).toFixed(2)})`
			g.fillRect(fx + random() * inner, fy + random() * inner, 1 + random() * 3, 1 + random() * 2)
		}
		burnt(calledOf(trophy), x + size / 2, y + size + (trophy.hero ? 44 : 36), trophy.hero ? 44 : 35, size + 24, '#e2d2ae', 0.95)
		if (trophy.hero)
			for (const [nx, ny] of [
				[x + 12, y + 12],
				[x + size - 12, y + 12],
				[x + 12, y + size - 12],
				[x + size - 12, y + size - 12]
			]) {
				g.fillStyle = '#16100c'
				g.beginPath()
				g.arc(nx, ny, 5.4, 0, Math.PI * 2)
				g.fill()
				g.fillStyle = 'rgba(255,230,190,0.5)'
				g.beginPath()
				g.arc(nx - 1.6, ny - 1.6, 1.9, 0, Math.PI * 2)
				g.fill()
			}
	}
	return canvas
}

/** A mark round a face: four strokes of paint, uneven, with nothing in their middle */
function paintMark(colour: string): HTMLCanvasElement {
	const { canvas, g } = sheet(160, 160)
	g.clearRect(0, 0, 160, 160)
	const random = dice(9)
	g.strokeStyle = colour
	g.lineCap = 'round'
	for (let pass = 0; pass < 3; pass++) {
		g.lineWidth = 7 - pass * 2
		g.globalAlpha = 0.5 + pass * 0.2
		g.beginPath()
		const wobble = () => (random() - 0.5) * 5
		g.moveTo(10 + wobble(), 10 + wobble())
		g.lineTo(150 + wobble(), 10 + wobble())
		g.lineTo(150 + wobble(), 150 + wobble())
		g.lineTo(10 + wobble(), 150 + wobble())
		g.closePath()
		g.stroke()
	}
	return canvas
}

// ---- the sheet that says who it is

/** The sheet: how wide it is in cells before it is sized to its figure, how many pixels across, and how many down at the most (it is as long as what is written) */
const SHEET = { wide: 2.2, across: 1024, down: 1236 }
/** The same in the shares of the room it has: how high it is for each cell it is wide */
const LEAF = SHEET.down / SHEET.across

/** Words broken into lines that fit */
function lines(g: CanvasRenderingContext2D, words: string, fit: number): string[] {
	const out: string[] = []
	let line = ''
	for (const word of words.split(/\s+/)) {
		const longer = line ? `${line} ${word}` : word
		if (line && g.measureText(longer).width > fit) {
			out.push(line)
			line = word
		} else line = longer
	}
	if (line) out.push(line)
	return out
}

/** What one is called large: a hero by its own name, the others by their kind's */
export const calledOf = (trophy: Trophy): string => trophy.called ?? trophy.name
/** And small under it: "Tidesworn of Brinehold, a hero", "Brinehold" */
export const kindOf = (trophy: Trophy): string => {
	const people = PEOPLE[trophy.people as TrophyLand].name
	if (!trophy.hero) return people
	return trophy.called && trophy.called !== trophy.name ? `${trophy.name} of ${people}, a hero` : `${people}, a hero`
}

/** What is written on one's sheet, so many times as large as it is meant to be: how far down it comes. Written only with `ink` */
function writeSheet(g: CanvasRenderingContext2D, trophy: Trophy, large: number, ink: boolean): number {
	const [left, fit] = [96, SHEET.across - 192]
	const font = (size: number, style = '500') => (g.font = `${style} ${Math.round(size * large)}px Alegreya, Georgia, serif`)
	const put = (words: string, x: number, y: number) => ink && g.fillText(words, x, y)
	/** On one line whatever it takes: a long one is set smaller */
	const whole = (words: string, size: number, style: string, y: number) => {
		font(size, style)
		const wide = g.measureText(words).width
		if (wide > fit) font((size * fit) / wide, style)
		put(words, left, y)
	}
	g.textBaseline = 'alphabetic'
	g.fillStyle = INK
	let y = 92 + 88 * large
	whole(calledOf(trophy), 100, '700', y)
	y += 60 * large
	g.fillStyle = RUST
	whole(kindOf(trophy), 52, 'italic 500', y)
	y += 28 * large
	g.fillStyle = 'rgba(35,21,9,0.7)'
	if (ink) g.fillRect(left, y, fit, 3)
	y += 68 * large
	g.fillStyle = INK
	font(52)
	for (const line of lines(g, trophy.about.endsWith('.') ? trophy.about : `${trophy.about}.`, fit)) {
		put(line, left, y)
		y += 61 * large
	}
	for (const [title, said] of [
		['Carries', trophy.weapons],
		['Good for', trophy.strengths]
	] as const) {
		if (!said.length) continue
		y += 24 * large
		font(41, '700')
		g.fillStyle = RUST
		put(title.toUpperCase(), left, y)
		y += 54 * large
		font(49)
		g.fillStyle = INK
		for (const each of said)
			for (const [index, line] of lines(g, each, fit - 40).entries()) {
				if (!index && ink) g.fillRect(left + 4, y - 18 * large, 16, 5)
				put(line, left + 40, y)
				y += 56 * large
			}
	}
	return y
}
const INK = '#231509'
const RUST = '#5a2a16'

/** The sheet of one of them: its name, its people, who it is, what it holds, what it is good for; torn at its sides, a nail through each upper corner */
export function paintSheet(trophy: Trophy): HTMLCanvasElement {
	const { across, down } = SHEET
	const { canvas, g } = sheet(across, down)
	// (one leaf for them all: from one to the next only what is written changes)
	parchment(g, 0, 0, across, down, 9)
	const random = dice(77)
	// dirt and age toward its sides
	const age = g.createRadialGradient(across / 2, down / 2, down * 0.3, across / 2, down / 2, down * 0.75)
	age.addColorStop(0, 'rgba(60,38,16,0)')
	age.addColorStop(1, 'rgba(60,38,16,0.5)')
	g.fillStyle = age
	g.fillRect(0, 0, across, down)
	let large = 1
	while (large > 0.5 && writeSheet(g, trophy, large, false) > down - 60) large -= 0.02
	writeSheet(g, trophy, large, true)
	// torn all round: bitten in slowly, a deeper tear here and there, a corner gone
	g.globalCompositeOperation = 'destination-out'
	g.fillStyle = '#000'
	const bite = (along: number, side: number) =>
		16 + Math.sin(along * 0.013 + side) * 9 + Math.sin(along * 0.047 + side * 3) * 5 + (random() < 0.05 ? 18 + random() * 30 : 0)
	for (let x = 0; x < across; x += 9) {
		g.fillRect(x, 0, 10, bite(x, 1))
		const deep = bite(x, 2)
		g.fillRect(x, down - deep, 10, deep)
	}
	for (let yy = 0; yy < down; yy += 9) {
		g.fillRect(0, yy, bite(yy, 3), 10)
		const deep = bite(yy, 4)
		g.fillRect(across - deep, yy, deep, 10)
	}
	g.beginPath()
	g.moveTo(across, down)
	g.lineTo(across - 150, down)
	g.lineTo(across - 96, down - 60)
	g.lineTo(across, down - 130)
	g.fill()
	g.globalCompositeOperation = 'source-over'
	// the nails, and the paper dark and pulled round them
	for (const x of [92, across - 92]) {
		const pull = g.createRadialGradient(x, 70, 2, x, 70, 44)
		pull.addColorStop(0, 'rgba(40,24,10,0.6)')
		pull.addColorStop(1, 'rgba(40,24,10,0)')
		g.fillStyle = pull
		g.fillRect(x - 44, 26, 88, 88)
		g.fillStyle = '#17120f'
		g.beginPath()
		g.arc(x, 70, 11, 0, Math.PI * 2)
		g.fill()
		g.fillStyle = 'rgba(255,236,200,0.55)'
		g.beginPath()
		g.arc(x - 3, 67, 3.4, 0, Math.PI * 2)
		g.fill()
	}
	return canvas
}

// ---- the stone each people's stand on

/**
 * What one of a people stands on, as a shape a cell and a quarter in radius, its top at 0.35: tarred pilings round a deck
 * with shells on it; a slab of fired clay, cracked, embers in the cracks; a stone with felt laid over it and two horns;
 * a ring of root with ivory pegs; a heap of bones. Its picture's left half is what it is of, its right half what lies on it
 */
function standOf(people: TrophyLand): { mesh: Mesh; canvas: HTMLCanvasElement } {
	const { canvas, g } = sheet(768, 256)
	const [base, more] = [
		{ u: 0.013, v: 0.04, w: 0.3, h: 0.92 },
		{ u: 0.353, v: 0.04, w: 0.293, h: 0.92 }
	]
	// (its third part is what one stands on, seen from above)
	const top = { u: 0.68, v: 0.03, w: 0.31, h: 0.94 }
	const random = dice(people.length * 17)
	const mesh = new Mesh()
	const drum = (radius = 2.5, top = 0.35, taper = 0.94) => mesh.rod([0, 0, 0], [0, top, 0], radius, base, 16, taper)
	const round = (count: number, far: number, each: (x: number, z: number, turn: number, index: number) => void) => {
		for (let index = 0; index < count; index++) {
			const turn = (index / count) * Math.PI * 2 + random() * 0.3
			each(Math.cos(turn) * far, Math.sin(turn) * far, turn, index)
		}
	}
	const specks = (colour: string, count: number, size: number, x0 = 0, x1 = 256) => {
		for (let speck = 0; speck < count; speck++) {
			g.fillStyle = colour
			g.beginPath()
			g.arc(x0 + random() * (x1 - x0), random() * 256, size * (0.4 + random()), 0, Math.PI * 2)
			g.fill()
		}
	}
	if (people === 'brinehold') {
		wood(g, 0, 0, 256, 256, { light: '#3d4244', dark: '#121516', planks: 5, seed: 3 })
		specks('rgba(210,222,214,0.5)', 60, 3)
		wood(g, 256, 0, 256, 256, { light: '#33302c', dark: '#0e0d0c', planks: 2, seed: 5 })
		specks('rgba(190,214,204,0.4)', 40, 2.4, 256, 512)
		drum()
		round(11, 1.3, (x, z) => mesh.rod([x, -0.1, z], [x * 0.98, 0.42 + random() * 0.36, z * 0.98], 0.24, more, 7, 0.86))
	} else if (people === 'coldforge') {
		stone(g, 0, 0, 256, 256, { light: '#8f6248', dark: '#3c241a', seed: 4 })
		// cracks with fire in them
		for (let crack = 0; crack < 9; crack++) {
			let [x, y] = [random() * 256, random() * 256]
			g.beginPath()
			g.moveTo(x, y)
			for (let step = 0; step < 7; step++) g.lineTo((x += (random() - 0.5) * 70), (y += (random() - 0.5) * 70))
			g.strokeStyle = 'rgba(20,8,4,0.9)'
			g.lineWidth = 7
			g.stroke()
			g.strokeStyle = '#ff8a2a'
			g.lineWidth = 2.4
			g.stroke()
		}
		stone(g, 256, 0, 256, 256, { light: '#5a4034', dark: '#22140e', seed: 9 })
		drum(2.5, 0.35, 0.9)
		round(7, 1.34, (x, z, turn) =>
			mesh.rod([x, 0, z], [x + Math.cos(turn + 1.4) * 0.5, 0.16 + random() * 0.14, z + Math.sin(turn + 1.4) * 0.5], 0.34, more, 5, 0.6)
		)
	} else if (people === 'windhollow') {
		stone(g, 0, 0, 256, 256, { light: '#7b766c', dark: '#35322e', seed: 6 })
		// felt: matted, a border worked in it
		g.fillStyle = '#3f3423'
		g.fillRect(256, 0, 256, 256)
		specks('rgba(30,22,12,0.25)', 900, 1.6, 256, 512)
		specks('rgba(230,206,150,0.14)', 500, 1.4, 256, 512)
		// a worked border, dull, and the stitches that hold it: thread paler than the felt, each a little askew
		g.strokeStyle = '#6e5a2c'
		g.lineWidth = 9
		g.strokeRect(278, 22, 212, 212)
		g.strokeStyle = '#1c150c'
		g.lineWidth = 3
		g.strokeRect(292, 36, 184, 184)
		g.strokeStyle = '#b9a67c'
		g.lineWidth = 2.4
		for (let stitch = 0; stitch < 26; stitch++) {
			const along = 268 + stitch * 9
			for (const [x, y, dx, dy] of [
				[along, 14, 3, 12],
				[along, 230, -3, 12],
				[268, along - 254, 12, 3],
				[486, along - 254, 12, -3]
			]) {
				g.beginPath()
				g.moveTo(x, y + random() * 2)
				g.lineTo(x + dx, y + dy)
				g.stroke()
			}
		}
		// worn dark where they have stood on it
		const worn = g.createRadialGradient(384, 128, 10, 384, 128, 120)
		worn.addColorStop(0, 'rgba(10,8,5,0.5)')
		worn.addColorStop(1, 'rgba(10,8,5,0)')
		g.fillStyle = worn
		g.fillRect(256, 0, 256, 256)
		drum(2.3, 0.2, 0.9)
		// felt, thick, laid over the stone and hanging down it at every side; a horn at each of its corners
		mesh.block([0, 0.27, 0], [2.2, 0.15, 2.2], more)
		for (const side of [-1, 1]) {
			mesh.block([side * 1.1, 0.12, 0], [0.09, 0.42, 2.2], more)
			mesh.block([0, 0.12, side * 1.1], [2.2, 0.42, 0.09], more)
			for (const end of [-1, 1]) mesh.rod([side * 1.1, 0.02, end * 1.1], [side * 1.42, 0.92, end * 1.3], 0.22, base, 6, 0.15)
		}
	} else if (people === 'mothveil') {
		wood(g, 0, 0, 256, 256, { light: '#4a3a5a', dark: '#1a1226', planks: 3, seed: 7 })
		g.fillStyle = '#d8ceb8'
		g.fillRect(256, 0, 256, 256)
		specks('rgba(90,70,40,0.25)', 200, 1.6, 256, 512)
		drum(2.5, 0.35, 0.96)
		round(14, 1.2, (x, z) => mesh.rod([x, 0.3, z], [x, 0.47, z], 0.1, more, 6, 0.7))
		round(6, 1.2, (x, z, turn) =>
			mesh.rod([x, 0.12, z], [x + Math.cos(turn + 0.5) * 0.95, -0.05, z + Math.sin(turn + 0.5) * 0.95], 0.28, base, 6, 0.3)
		)
	} else {
		stone(g, 0, 0, 256, 256, { light: '#4a4040', dark: '#191414', seed: 8 })
		g.fillStyle = '#cfc2a4'
		g.fillRect(256, 0, 256, 256)
		specks('rgba(70,40,24,0.3)', 300, 2, 256, 512)
		drum(2.5, 0.35, 0.86)
		// bones heaped against it, ribs standing out of it
		round(13, 1.32, (x, z, turn) =>
			mesh.rod(
				[x, 0.06 + random() * 0.14, z],
				[x + Math.cos(turn + 1.7) * 0.7, 0.05 + random() * 0.2, z + Math.sin(turn + 1.7) * 0.7],
				0.1,
				more,
				5,
				0.8
			)
		)
		round(7, 1.24, (x, z) => mesh.rod([x, 0, z], [x * 0.86, 0.62 + random() * 0.3, z * 0.86], 0.09, more, 5, 0.35))
	}
	// what one stands on, seen from above: dark, so that feet stand out from it, and of what it is
	const cracks = (count: number, dark: string, lit?: string) => {
		for (let crack = 0; crack < count; crack++) {
			let [x, y] = [512 + random() * 256, random() * 256]
			g.beginPath()
			g.moveTo(x, y)
			for (let step = 0; step < 6; step++) g.lineTo((x += (random() - 0.5) * 60), (y += (random() - 0.5) * 60))
			g.strokeStyle = dark
			g.lineWidth = 5
			g.stroke()
			if (lit) {
				g.strokeStyle = lit
				g.lineWidth = 1.4
				g.stroke()
			}
		}
	}
	const stains = (colour: string, count: number, size: number) => {
		for (let stain = 0; stain < count; stain++) {
			const [x, y, r] = [512 + random() * 256, random() * 256, size * (0.5 + random())]
			const blot = g.createRadialGradient(x, y, 0, x, y, r)
			blot.addColorStop(0, colour)
			blot.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'))
			g.fillStyle = blot
			g.fillRect(x - r, y - r, r * 2, r * 2)
		}
	}
	/** A round lid of that part of the picture, laid flat from above: strips across it, each as wide as the round is there */
	const lid = (radius: number, y: number) => {
		const strips = 14
		for (let strip = 0; strip < strips; strip++) {
			const [z0, z1] = [-radius + (strip * 2 * radius) / strips, -radius + ((strip + 1) * 2 * radius) / strips]
			const wide = (z: number) => Math.sqrt(Math.max(0, radius * radius - z * z))
			const mean = wide((z0 + z1) / 2)
			mesh.grid(
				1,
				1,
				(u, v) => [(u - 0.5) * 2 * wide(z0 + (z1 - z0) * v), y, z0 + (z1 - z0) * v],
				() => [0, 1, 0],
				{ u: top.u + top.w * (0.5 - mean / (2 * radius)), v: top.v + (top.h * strip) / strips, w: (top.w * mean) / radius, h: top.h / strips }
			)
		}
	}
	if (people === 'brinehold') {
		// tarred deck: planks nearly black, wet, salt in the seams, a few shells grown on
		wood(g, 512, 0, 256, 256, { light: '#262b2c', dark: '#0b0d0e', planks: 6, seed: 11 })
		stains('rgba(150,190,180,0.16)', 14, 34)
		specks('rgba(214,222,210,0.55)', 26, 2.6, 512, 768)
		lid(1.25 * 0.94 - 0.01, 0.356)
	} else if (people === 'coldforge') {
		// fired clay, cracked across, soot lying on it, a little fire left in the deepest cracks
		stone(g, 512, 0, 256, 256, { light: '#6a4532', dark: '#2a170f', seed: 14 })
		stains('rgba(8,6,5,0.55)', 16, 46)
		cracks(11, 'rgba(12,6,4,0.95)')
		cracks(4, 'rgba(12,6,4,0.95)', '#e0661c')
		lid(1.25 * 0.9 - 0.01, 0.356)
	} else if (people === 'mothveil') {
		// a root's cut face: bark and rings, dark violet, moss in it
		wood(g, 512, 0, 256, 256, { light: '#33273f', dark: '#120c1a', planks: 1, seed: 16 })
		g.strokeStyle = 'rgba(10,6,16,0.55)'
		g.lineWidth = 3
		for (let ring = 14; ring < 180; ring += 13 + random() * 8) {
			g.beginPath()
			g.ellipse(640 + random() * 6, 128 + random() * 6, ring, ring * (0.92 + random() * 0.1), 0, 0, Math.PI * 2)
			g.stroke()
		}
		stains('rgba(52,86,44,0.5)', 12, 30)
		cracks(5, 'rgba(8,5,12,0.9)')
		lid(1.25 * 0.96 - 0.01, 0.356)
	} else if (people === 'dreadmourn') {
		// dead ground trodden hard: ash, what has dried on it, bone meal in the cracks
		stone(g, 512, 0, 256, 256, { light: '#3a3030', dark: '#120e0e', seed: 18 })
		stains('rgba(70,10,8,0.5)', 9, 44)
		stains('rgba(150,140,130,0.14)', 14, 30)
		cracks(8, 'rgba(6,4,4,0.95)', 'rgba(190,176,150,0.5)')
		lid(1.25 * 0.86 - 0.01, 0.356)
	}
	return { mesh, canvas }
}

// ---- the place

/** How far the camera comes: 0 the whole figure, 1 its face. How it is moved aside and up, in cells; how far it is turned, in radians */
export interface Held {
	zoom: number
	aside: number
	up: number
	turn: number
}
const REST: Held = { zoom: 0, aside: 0, up: 0, turn: 0 }

/** Through which lens it is looked at before the wall and by itself, in degrees; and how much of the picture's height it and its stone take there */
const LENS = { wall: 40, figure: 34 }
const FILLS = { wall: 0.66, figure: 0.8 }
/** How far off the camera is for something so high to take that share of the picture */
const offFor = (high: number, share: number, lens: number) => high / share / (2 * Math.tan((lens * Math.PI) / 360))

/**
 * Where everything is for one who is so tall and reaches so far to a side with what it holds and so far to who looks at it (`Shape`): how far off
 * the camera is at the figure (`d`), the figure right of the picture's middle, its sheet at the left edge beyond its reach,
 * the tags under the sheet
 */
export function roomFor(tall: number, reach = tall * 0.5, top = tall, fore = 0, stone = 0.35) {
	const high = tall + stone
	// (all of it with what it holds up: that is what is in the picture from foot to top)
	const whole = Math.max(tall, top) + stone
	// half the picture's width at the figure, 16 to 9, for each cell the camera is off
	const across = Math.tan((LENS.figure * Math.PI) / 360) * (16 / 9)
	// (who holds something very long is looked at from a little further off: so far that it ends before the sheet begins)
	const d = Math.max(offFor(high, FILLS.figure, LENS.figure), offFor(whole, 0.95, LENS.figure) + fore, reach / (0.98 * across) + fore * 0.5)
	const half = d * across
	// the sheet's near side is 0.38 of that half left of the picture's middle: the figure stands as far right of the middle
	// as keeps what it holds off the sheet, and no further than leaves all of itself in the picture
	const middle = clamp((reach * d) / (d - fore * 0.7) - half * 0.38, half * 0.36, half * 0.6)
	// (the sheet and two rows of tags under it are over the ground, however far off it is looked at from)
	const mid = Math.max(whole / 2, d * 0.225)
	return {
		d,
		/** How high the middle of the picture is over its foot, and how much of the picture's height all of it takes */
		mid,
		fills: whole / (2 * d * Math.tan((LENS.figure * Math.PI) / 360)),
		wallOff: Math.max(offFor(high, FILLS.wall, LENS.wall), offFor(whole, 0.9, LENS.wall) + fore * 0.5),
		/** The picture's middle, left of the figure */
		middle,
		/** The sheet's middle left of the figure, and how wide it is there */
		sheetAt: middle + half * 0.67,
		sheetWide: half * 0.58,
		/** How far the nearest of the sheet is from the figure's middle, and how far the picture's left edge */
		gap: middle + half * 0.38,
		edge: middle + half
	}
}

/** Where the sheet's top is over the picture's middle, and the two rows of tags under it, for each cell the camera is off */
const SHEET_TOP = 0.275
const TAG_ROWS = [-0.133, -0.184]
/** How far to the right of who looks at them they turn to shoot, in radians */
const AIMED = 0.95

/** One of them, there to be looked at or ready to be */
interface Stood {
	trophy: Trophy
	state: string
	prop: CutProp
	thing: Thing
	look: UnitLook
	shape: Shape
	hull: Hull
	/** How much of it is seen: it comes and goes */
	alpha: number
	/** Where its head is, in the world */
	head?: { x: number; y: number; z: number }
	/** Its show of arms, while that goes on, and how many it has given: each ends with another ability */
	show?: Show
	casts: number
}

export interface TrophyPlace extends Place {
	people: TrophyLand
	/** Goes to who is chosen now: at the wall or at the figure (`room.mode`) */
	show(): void
	/** The figure in one of its states (`whole` for as it is trained), or striking */
	state(name: string): void
	strike(): void
	/** Moved by the keys as by the hand: `aside` and `up` in cells, `turn` in radians, `zoom` a share */
	nudge(by: Partial<Held>): void
	/** The states the one standing there has, `whole` first */
	states(): string[]
	/** Told when a face of the wall is pressed, or a people's name over them */
	onFace?: (trophy: Trophy) => void
	onPeople?: (people: TrophyLand) => void
}

/** The light from the front on each people's own: cold on the sea's and the wood's, warm on the others */
const KEY: Record<TrophyLand, [number, number, number]> = {
	// (a lantern's warmth on the sea's: skin, rope and rust are seen as such in all that green)
	brinehold: [1, 0.84, 0.62],
	coldforge: [1, 0.86, 0.68],
	windhollow: [1, 0.92, 0.76],
	mothveil: [0.86, 0.88, 1],
	dreadmourn: [1, 0.84, 0.72]
}

export function trophyPlace(people: TrophyLand): TrophyPlace {
	let theStage: Stage | undefined
	let put: ((trophy: Trophy, state: string) => Promise<void>) | undefined
	let show: (() => void) | undefined
	const held: Held = { ...REST }
	const want: Held = { ...REST }
	let standing: Stood | undefined

	const place: TrophyPlace = {
		id: `trophies-${people}`,
		people,
		fights: true,
		async build(stage, parts) {
			theStage = stage
			const { kit, cut } = parts
			const stand = stage.spot('stand')
			const ground = stage.ground(stand.x, stand.z)
			// the way from the figure to the camera, and what is at the left hand of who looks along it
			const toEye = { x: 0.472, z: -0.881 }
			const left = { x: -0.881, z: -0.472 }
			const facing = Math.atan2(toEye.x, toEye.z)
			const from = (aside: number, back: number) => ({ x: stand.x + left.x * aside + toEye.x * back, z: stand.z + left.z * aside + toEye.z * back })
			/** All that goes by how large somebody is: where the camera stands, the stone, the sheet. From one to the next it is eased, all of it at once */
			const roomOf = (trophy: Trophy) => {
				const shape = SHAPES[trophy.id]
				const tall = trophy.height
				// (a stone as large as has all its feet on it; its top over the ground: `standOf`)
				const stone = Math.max(0.75, tall * 0.34, shape.stands / 1.02)
				const lift = (people === 'windhollow' ? 0.345 : 0.356) * stone - 0.02
				return { ...roomFor(tall, shape.reach, shape.top, shape.fore, lift), tall, stone, lift, top: shape.top }
			}
			type Room = ReturnType<typeof roomOf>
			const between = (a: Room, b: Room, t: number) =>
				Object.fromEntries((Object.keys(a) as (keyof Room)[]).map((key) => [key, mix(a[key], b[key], t)])) as Room
			let was = roomOf(chosenOf(people))
			let goes = was
			let gone = 1
			let now = was
			/** How far the camera has gone from the wall to the figure, 0 to 1 */
			let there = room.mode === 'figure' && chosenTrophy().people === people ? 1 : 0
			/** How far it has given way to a show of arms, and turned with what is shot, 0 to 1 */
			let opens = 0
			let aims = 0
			/** The room at the figure as the camera has it now: further off for a show of arms, and to the side a shot flies to. The sheet goes with it */
			const laid = () => {
				const d = now.d * (1 + opens * 0.06 + aims * 0.1)
				const half = d * Math.tan((LENS.figure * Math.PI) / 360) * (16 / 9)
				const middle = now.middle - aims * half * 0.2
				return { d, half, middle, mid: Math.max(now.mid, d * 0.225), sheetAt: middle + half * 0.67, sheetWide: half * 0.58 }
			}
			/** Which way somebody faces now: turned by the hand, and come close to, more to who looks at it (who has a shield before it, less: it is seen past that) */
			const faces = ({ trophy }: Pick<Stood, 'trophy'>) => {
				const turn = trophy.pose.turn ?? 0
				return facing + held.turn + mix(turn * (1 - (turn < 0 ? 0.1 : 0.8) * held.zoom), -AIMED, aims)
			}
			/** How much further back the camera stands than the hand has it, so as to stay out of who stands there */
			let backed = 0
			const keepOut = (eye: Shot['eye'], back: { x: number; z: number }, off: number, struck: boolean) =>
				standing
					? standing.hull.backOff(
							{ x: eye.x - stand.x, z: eye.z - stand.z, height: stage.ground(eye.x, eye.z) + eye.h - ground - now.lift },
							back,
							faces(standing),
							off,
							struck
						)
					: 0

			// before the wall: the figure large in the left third, the wall behind it at the right
			const wallShot = (at: Room): Shot => {
				const high = at.tall + at.lift
				const half = at.wallOff * Math.tan((LENS.wall * Math.PI) / 360) * (16 / 9)
				return {
					eye: { ...from(-half * 0.6, at.wallOff), h: high * 0.5 + 0.2 },
					look: { ...from(-half * 0.6, 0), h: high * 0.5 },
					lens: LENS.wall
				}
			}
			const figureShot = (dt: number): Shot => {
				const at = laid()
				const { tall } = now
				const { aside, up } = held
				const zoom = held.zoom * (1 - 0.8 * opens)
				const head = standing?.head
				const face = head ? { x: head.x, z: head.z, h: head.y - stage.ground(head.x, head.z) } : { ...from(0, 0), h: now.lift + now.top * 0.6 }
				// near: before its face, on the side the camera is on (it turns, the camera does not), no nearer than leaves its head half the picture's height
				const close = Math.max(1.4, tall * 0.62)
				const near = { x: face.x + toEye.x * close, z: face.z + toEye.z * close, h: face.h + tall * 0.02 }
				const wide = { ...from(at.middle, at.d), h: at.mid + 0.15 }
				const middle = { ...from(at.middle, 0), h: at.mid }
				const z = zoom * zoom * (3 - 2 * zoom)
				const eye = { x: mix(wide.x, near.x, z), z: mix(wide.z, near.z, z), h: mix(wide.h, near.h, z) }
				const to = {
					x: mix(middle.x, face.x, Math.min(1, z * 1.5)),
					z: mix(middle.z, face.z, Math.min(1, z * 1.5)),
					h: mix(middle.h, face.h, Math.min(1, z * 1.5))
				}
				// (aside is across the view: at right angles to the way it looks, on the ground)
				const long = Math.hypot(to.x - eye.x, to.z - eye.z) || 1
				const [rx, rz] = [(to.z - eye.z) / long, -(to.x - eye.x) / long]
				const stood = { x: eye.x + rx * aside, z: eye.z + rz * aside, h: Math.max(0.35, eye.h + up) }
				// (out of it whatever is turned past the camera: back in good time, and never less than just out of it)
				const back = { x: (eye.x - to.x) / long, z: (eye.z - to.z) / long }
				const struck = !!standing?.show?.going
				backed = Math.max(ease(backed, keepOut(stood, back, 0.8, struck), 9, dt), keepOut(stood, back, 0.6, false))
				// (a blow that lands is felt)
				const shaken = (standing?.show?.kick ?? 0) * at.d * 0.0075
				const [sideways, upwards] = [Math.sin(stage.time * 71) * shaken, Math.sin(stage.time * 57 + 1) * shaken]
				return {
					eye: { x: stood.x + back.x * backed + rx * sideways, z: stood.z + back.z * backed + rz * sideways, h: stood.h + upwards },
					look: { x: to.x + rx * (aside + sideways * 0.4), z: to.z + rz * (aside + sideways * 0.4), h: to.h + up + upwards * 0.4 },
					lens: LENS.figure,
					near: 0.2
				}
			}
			const look = (dt: number) => {
				const share = soft(there)
				stage.camera.cut(share <= 0 ? wallShot(now) : share >= 1 ? figureShot(dt) : blend(wallShot(now), figureShot(dt), share))
			}
			look(0)

			// ---- the stone it stands on
			const made = standOf(people)
			await loadTurn()
			const rockPicture = await kit.draw.picture(made.canvas)
			const rock = kit.draw.once(made.mesh.done(), { picture: rockPicture, bothSides: true })
			const rockCopy = rock.add({ x: stand.x, y: ground - 0.02, z: stand.z, scale: now.stone })
			// (the Coldforge's burns from inside: a low ember light at its foot)
			const glow =
				people === 'coldforge' || people === 'dreadmourn'
					? kit.lamps.add({
							x: stand.x,
							y: ground + 0.5,
							z: stand.z - 1.4,
							color: [1, 0.42, 0.14],
							intensity: 0.7,
							range: 2.6,
							when: 'always',
							flicker: { amount: 0.2, speed: 1.6 }
						})
					: undefined

			// ---- light for who stands there, and nothing else: a key from the front at the camera's left, a hard edge from behind
			// both shoulders in its people's colour. Near it, and reaching no further than it is tall
			const { colour } = PEOPLE[people]
			const lamps = {
				key: kit.lamps.add({ x: 0, y: 0, z: 0, color: KEY[people], intensity: 1.25, range: 5, when: 'always' }),
				fill: kit.lamps.add({ x: 0, y: 0, z: 0, color: KEY[people], intensity: 0.4, range: 5, when: 'always' }),
				rim: kit.lamps.add({ x: 0, y: 0, z: 0, color: colour, intensity: 2.4, range: 5, when: 'always' }),
				edge: kit.lamps.add({ x: 0, y: 0, z: 0, color: colour, intensity: 1.5, range: 5, when: 'always' })
			}
			const light = () => {
				// (high and near: on it, and little of them on the ground round it)
				const { tall, lift } = now
				const reach = tall * 1.15 + 1.4
				// (a lamp twice as far off for one twice as tall lights it a quarter as much: they are made stronger by nearly as much)
				const more = clamp((tall / 2.3) ** 1.7, 1, 4.5)
				const put = (lamp: (typeof lamps)['key'], strong: number, aside: number, back: number, up: number) =>
					lamp.set({ ...from(aside * tall, back * tall), y: ground + lift + up * tall, range: reach, intensity: strong * more })
				// (from near, a face is all there is to see: less light on it, so that pale skin keeps its drawing)
				put(lamps.key, 1.25 * (1 - 0.45 * held.zoom), 0.6, 0.75, 1.05)
				put(lamps.fill, 0.4, -0.65, 0.7, 0.6)
				put(lamps.rim, 2.4, -0.5, -0.6, 1.1)
				put(lamps.edge, 1.5, 0.6, -0.5, 0.8)
			}
			light()

			// ---- the wall, behind it at the right: all of it sized and put by how tall the one before it is
			await loadTurn()
			const wallPicture = await kit.draw.picture(await paintWall(people))
			// (its face looks down -z as it is made, and its own +x is at the right hand of who looks at it)
			const wall = kit.draw.once(
				new Mesh()
					.grid(
						1,
						1,
						(u, v) => [(u - 0.5) * WALL_WIDE, (0.5 - v) * WALL_HIGH, 0],
						() => [0, 0, -1]
					)
					.done(),
				{ picture: wallPicture }
			)
			const wallCopy = wall.add({ x: stand.x, y: ground, z: stand.z })
			const timber = sheet(128, 256)
			wood(timber.g, 0, 0, 128, 256, { ...DARKWOOD, light: '#3c2e2a', dark: '#161010', planks: 1, seed: 8 })
			await loadTurn()
			const timberPicture = await kit.draw.picture(timber.canvas)
			const whole = { u: 0.05, v: 0.02, w: 0.9, h: 0.96 }
			const posts = new Mesh()
			for (const side of [-1, 1])
				posts.rod([side * (WALL_WIDE / 2 + 0.12), -WALL_HIGH / 2 - 3, 0.1], [side * (WALL_WIDE / 2 + 0.12), WALL_HIGH / 2 + 0.3, 0.1], 0.24, whole, 6)
			posts.rod([-WALL_WIDE / 2 - 0.4, WALL_HIGH / 2 + 0.16, 0.1], [WALL_WIDE / 2 + 0.4, WALL_HIGH / 2 + 0.16, 0.1], 0.2, whole, 6)
			const frame = kit.draw.once(posts.done(), { picture: timberPicture })
			const frameCopy = frame.add({ x: stand.x, y: ground, z: stand.z })
			// ---- the people's picture, a painting in a frame of their own stuff, at the wall's left: seen as one arrives. Put up when
			// it has come, after the place stands: the opening does not wait for it
			const PAINTING = { wide: 2.1, high: 2.8 }
			const FRAMES: Record<TrophyLand, [number, number, number]> = {
				// tarred timber, fired clay, horn, violet wood, bone
				brinehold: [0.5, 0.56, 0.56],
				coldforge: [1.5, 0.8, 0.55],
				windhollow: [1.7, 1.45, 1],
				mothveil: [0.95, 0.75, 1.35],
				dreadmourn: [2.4, 2.2, 1.9]
			}
			const edge = new Mesh()
			for (const side of [-1, 1]) {
				edge.rod(
					[side * (PAINTING.wide / 2 + 0.08), -PAINTING.high / 2 - 0.2, 0.02],
					[side * (PAINTING.wide / 2 + 0.08), PAINTING.high / 2 + 0.2, 0.02],
					0.2,
					whole,
					5
				)
				edge.rod(
					[-PAINTING.wide / 2 - 0.2, side * (PAINTING.high / 2 + 0.08), 0.02],
					[PAINTING.wide / 2 + 0.2, side * (PAINTING.high / 2 + 0.08), 0.02],
					0.2,
					whole,
					5
				)
			}
			edge.rod([0, -PAINTING.high / 2 - 6, 0.14], [0, PAINTING.high / 2, 0.14], 0.22, whole, 6)
			const paintFrame = kit.draw.once(edge.done(), { picture: timberPicture })
			const paintFrameCopy = paintFrame.add({ x: stand.x, y: ground - 50, z: stand.z }, { colour: FRAMES[people] })
			let painting: { picture: KitPicture; set: ReturnType<typeof kit.draw.once>; copy: KitCopy } | undefined
			let taken = false
			void (async () => {
				const image = new Image()
				image.src = `images/peoples/${people}.small.webp`
				await image.decode()
				const canvas = sheet(600, 800)
				canvas.g.drawImage(image, 0, 0, 600, 800)
				// (its light taken down to the place's)
				canvas.g.fillStyle = 'rgba(12,9,7,0.22)'
				canvas.g.fillRect(0, 0, 600, 800)
				await loadTurn()
				const picture = await kit.draw.picture(canvas.canvas)
				if (taken) return picture.dispose()
				const set = kit.draw.once(
					new Mesh()
						.grid(
							1,
							1,
							(u, v) => [(u - 0.5) * PAINTING.wide, (0.5 - v) * PAINTING.high, 0],
							() => [0, 0, -1]
						)
						.done(),
					{ picture }
				)
				painting = { picture, set, copy: set.add({ x: stand.x, y: ground - 50, z: stand.z }) }
			})().catch(() => {})
			const wallLamps = [-1, 1].map(() =>
				kit.lamps.add({ x: 0, y: 0, z: 0, color: [1, 0.78, 0.5], intensity: 1.15, range: 6, when: 'always', flicker: { amount: 0.1, speed: 1.3 } })
			)
			const markOf = async (colour: string) => {
				await loadTurn()
				const picture = await kit.draw.picture(paintMark(colour))
				const set = kit.draw.once(
					new Mesh()
						.grid(
							1,
							1,
							// (a pixel large, and made as large as the frame it goes round: its way off the boards with it)
							(u, v) => [(u - 0.5) * PIXEL, (0.5 - v) * PIXEL, -0.0001],
							() => [0, 0, -1]
						)
						.done(),
					{ picture, seenThrough: true, unlit: true }
				)
				return { picture, set, copy: set.add({ x: stand.x, y: ground, z: stand.z }) }
			}
			const [chosenMark, overMark] = [await markOf(PEOPLE[people].ink), await markOf('#e8dcc0')]
			/** Where the wall is now: its middle, how it is turned and sized. It stands aside while the figure is looked at by itself */
			const wallNow = (at: Room = now, away = soft(there)) => {
				const off = at.wallOff
				const half = off * Math.tan((LENS.wall * Math.PI) / 360) * (16 / 9)
				// (close behind the figure, where the ground is bare: its middle at four tenths of the right half, half the picture wide)
				const depth = off * 1.18
				const aside = -half * 0.6 - half * 1.18 * 0.42 - away * half * 3
				const scale = (half * 1.18 * 0.98) / WALL_WIDE
				const hung = from(aside, off - depth)
				const eye = from(-half * 0.6, off)
				const high = at.tall + at.lift
				return { x: hung.x, y: ground + high * 0.5 + off * 0.07, z: hung.z, yaw: Math.atan2(-(eye.x - hung.x), -(eye.z - hung.z)), scale }
			}
			let over: Trophy | undefined
			/** What of the wall is under the pointer: a face, or a people's name */
			const met = (local: { x: number; y: number }): { face?: Trophy; people?: TrophyLand } => {
				const [x, y] = [(0.5 + local.x / WALL_WIDE) * ACROSS, (0.5 - local.y / WALL_HIGH) * DOWN]
				return { face: faceAt(people, x, y), people: peopleAt(x, y) }
			}
			wallCopy.on({
				cursor: 'var(--vg-cursor-press)',
				move: (hit) => {
					const now = met(hit.local).face
					if (now && now !== over) stage.sound('hover', 0.6)
					over = now
				},
				leave: () => (over = undefined),
				click: (hit) => {
					const now = met(hit.local)
					if (!now.face && (!now.people || now.people === people)) return
					stage.sound('press-wood')
					if (now.face) place.onFace?.(now.face)
					else place.onPeople?.(now.people!)
				}
			})
			const layWall = () => {
				const at = wallNow()
				const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)]
				wallCopy.set(at)
				frameCopy.set(at)
				for (const [index, lamp] of wallLamps.entries()) {
					const side = index ? 1 : -1
					// (before the boards at their middle, one a little higher: the lowest row is lit as the highest is)
					lamp.set({
						x: at.x + (cos * side * 1.7 - sin * 2.7) * at.scale,
						y: at.y + (index ? -0.5 : 0.7) * at.scale,
						z: at.z + (-sin * side * 1.7 - cos * 2.7) * at.scale,
						range: 6.5 * at.scale
					})
				}
				const mark = (each: { copy: KitCopy }, trophy: Trophy | undefined, alpha: number) => {
					if (!trophy) return each.copy.paint({ alpha: 0 })
					const hung = hangs(trophy)
					const half = hung.size / 2
					const [lx, ly] = [((hung.x + half) / ACROSS - 0.5) * WALL_WIDE * at.scale, (0.5 - (hung.y + half) / DOWN) * WALL_HIGH * at.scale]
					each.copy.set({ x: at.x + cos * lx, y: at.y + ly, z: at.z - sin * lx, yaw: at.yaw, scale: at.scale * hung.size * 1.07 })
					each.copy.paint({ alpha })
				}
				// (the painting hangs left of the wall, a little nearer and turned to who arrives)
				const off = -(WALL_WIDE / 2 + 0.75 + PAINTING.wide / 2) * at.scale
				const hung = { x: at.x + cos * off, y: at.y - 0.1 * at.scale, z: at.z - sin * off, yaw: at.yaw + 0.16, scale: at.scale }
				paintFrameCopy.set(hung)
				painting?.copy.set(hung)
				mark(chosenMark, chosenOf(people), 0.95)
				mark(overMark, over && over !== chosenOf(people) ? over : undefined, 0.7)
			}

			// ---- the sheet at its left, nailed to a board on a post, and the tags under it: always there, whoever stands beside them. Only what is
			// written changes, and the sheets of who comes next are written before they are asked for
			const backing = kit.draw.once(
				new Mesh()
					.rod([0, -9, 0.12], [0, 0.1, 0.12], 0.2, whole, 6)
					.rod([-SHEET.wide / 2, -0.14, 0.08], [SHEET.wide / 2, -0.14, 0.08], 0.16, whole, 6)
					.done(),
				{ picture: timberPicture }
			)
			const backingCopy = backing.add({ x: stand.x, y: ground, z: stand.z })
			// (hung from its top)
			const leaf = new Mesh()
				.grid(
					1,
					1,
					(u, v) => [(u - 0.5) * SHEET.wide, -v * SHEET.wide * LEAF, 0],
					() => [0, 0, -1]
				)
				.done()
			// (and one that flashes where a blow lands, in its people's colour)
			const flash = kit.lamps.add({ x: stand.x, y: ground, z: stand.z, color: PEOPLE[people].colour, intensity: 0, range: 5, when: 'always' })
			const sheetLamp = kit.lamps.add({ x: 0, y: 0, z: 0, color: [1, 0.84, 0.62], intensity: 0.45, range: 5, when: 'always' })
			interface Written {
				picture: KitPicture
				set: ReturnType<typeof kit.draw.once>
				copy: KitCopy
			}
			const written = new Map<string, Promise<Written>>()
			let page: Written | undefined
			const writes = (trophy: Trophy): Promise<Written> => {
				const kept = written.get(trophy.id)
				if (kept) return kept
				const made = (async () => {
					await loadTurn()
					const picture = await kit.draw.picture(paintSheet(trophy))
					const set = kit.draw.once(leaf, { picture })
					return { picture, set, copy: set.add({ x: stand.x, y: ground - 60, z: stand.z }, { colour: [0.74, 0.72, 0.68] }) }
				})()
				written.set(trophy.id, made)
				return made
			}
			/** The sheet's middle left of the figure: further off the further one stands from it, or a wide screen shows its edge from before the wall */
			const sheetAt = (at: { sheetAt: number; sheetWide: number }) => at.sheetAt + (1 - soft(there)) * at.sheetWide * 4
			const layPage = () => {
				const at = laid()
				const middle = from(sheetAt(at), 0)
				const hung = {
					x: middle.x,
					y: ground + at.mid + at.d * SHEET_TOP,
					z: middle.z,
					yaw: Math.atan2(-toEye.x, -toEye.z),
					scale: at.sheetWide / SHEET.wide
				}
				page?.copy.set(hung)
				backingCopy.set(hung)
				// (over the sheet's foot, for the tags to be read as well; stronger the further off it has to stand)
				sheetLamp.set({
					...from(sheetAt(at) - at.sheetWide * 0.2, at.d * 0.3),
					y: ground + at.mid - at.d * 0.06,
					range: at.d * 0.8,
					intensity: 0.75 * clamp((at.d / 5) ** 1.7, 1, 5)
				})
			}
			const turnTo = async (trophy: Trophy) => {
				const next = await writes(trophy)
				if (standing?.trophy !== trophy || page === next) return
				page?.copy.set({ x: stand.x, y: ground - 60, z: stand.z })
				page = next
			}
			/** A tag: its row, and from where to where of the sheet's width it is */
			type Tag = { id: string; row: number; from: number; to: number; says?: () => string; chevron?: 'left' | 'right'; chosen?: () => boolean }
			const TAGS: Tag[] = [
				...[0, 1, 2, 3].map((index) => ({
					id: `state-${index}`,
					row: 0,
					from: index / 4,
					to: (index + 1) / 4,
					says: () => (place.states().length > 1 ? (STATE_WORDS[place.states()[index]] ?? '') : ''),
					chosen: () => !!standing && place.states()[index] === standing.state
				})),
				{ id: 'previous', row: 1, from: 0, to: 0.17, chevron: 'left' },
				{ id: 'strike', row: 1, from: 0.17, to: 0.5, says: () => 'Strike' },
				{ id: 'wall', row: 1, from: 0.5, to: 0.83, says: () => 'The wall' },
				{ id: 'next', row: 1, from: 0.83, to: 1, chevron: 'right' }
			]
			// (made once, as large as they are five cells off, and carried along with the view)
			const MADE = 5
			const wideAt = (at: { sheetWide: number }) => at.sheetWide * 1.04
			const fullWide = MADE * Math.tan((LENS.figure * Math.PI) / 360) * (16 / 9) * 0.58 * 1.04
			for (const [index, tag] of TAGS.entries()) {
				let words = tag.says?.() || ' '
				void plate(stage, parts, {
					id: tag.id,
					// (one that is not there keeps its last words)
					says: () => [{ words: (words = tag.says?.() || words), size: tag.chevron ? 0.62 : 0.52, chevron: tag.chevron }],
					at: { x: stand.x, y: ground, z: stand.z },
					carried: () => {
						if (!page || (tag.says && !tag.says())) return undefined
						const at = laid()
						const here = from(sheetAt(at) + (0.5 - (tag.from + tag.to) / 2) * wideAt(at), 0.02)
						return { x: here.x, y: ground + at.mid + at.d * TAG_ROWS[tag.row], z: here.z, facing, scale: at.d / MADE }
					},
					facing,
					width: fullWide * (tag.to - tag.from) * 0.95,
					height: MADE * 0.042,
					// bone, the letters cut dark into it: read at a glance, in any of the five lights
					stuff: 'stone',
					stone: { light: '#e4d9bd', dark: '#a39474' },
					gold: 0,
					...(tag.chosen && { chosen: tag.chosen }),
					seed: 3 + index
				})
			}

			// ---- who stands there. The two beside them stand ready out of sight, and whoever's face the pointer is on: going to the next takes no
			// longer than the one before needs to fade
			const [{ looks }, { Show }] = await Promise.all([import('folk/view'), import('./trophyShow')])
			const ready = new Map<string, Promise<Stood | undefined>>()
			const keyOf = (trophy: Trophy, state: string) => `${trophy.id} ${state}`
			const fetches = (trophy: Trophy, state: string): Promise<Stood | undefined> => {
				const key = keyOf(trophy, state)
				const kept = ready.get(key)
				if (kept) return kept
				const made = (async (): Promise<Stood | undefined> => {
					const look = (looks as Record<string, UnitLook>)[trophy.id]
					const model = (state !== 'whole' && look?.looks?.[state]) || look?.model
					if (!model) return undefined
					let one: Stood | undefined
					let thing: Thing | undefined
					let head: Stood['head']
					const prop = await figure(stage, parts, {
						model: model as never,
						at: stand,
						facing,
						owner: PEOPLE[people].owner,
						// what cloth it has in the wind
						blown: ['cape.2', 'cape.3', 'cape.4', 'cloak.2', 'cloak.3', 'tails.f.2', 'tails.l.2', 'tails.r.2', 'skirt.2'].map((bone, index) => ({
							bone,
							about: index % 2 ? ('side' as const) : ('front' as const),
							angle: 0.1 + (index % 3) * 0.04,
							rate: 0.5 + (index % 4) * 0.13
						})),
						every: [6, 11],
						seed: trophy.id.length * 7,
						// held in its pose, a moment of a clip of its own; its breath and its eyes go on over it. Its show of arms, when that is asked for
						plays: () => one?.show?.now() ?? { ...trophy.pose, blend: 0.3 },
						// (a hero's chin down, an arm held as its pose says, and its eyes on who looks at it)
						poise: [
							...(trophy.pose.chin ? [{ bone: 'head', about: 'side' as const, angle: trophy.pose.chin }] : []),
							...((trophy.pose.poise ?? []) as BoneTurn[])
						],
						watches: () => {
							const at = laid()
							return { ...from(at.middle, at.d), y: ground + at.mid + 0.15 }
						},
						keep: (made) => (thing = made),
						head: (at) => {
							head = { x: at.x, y: at.y, z: at.z }
							if (one) one.head = head
						}
					})
					if (!prop || !thing) return undefined
					prop.alpha = 0
					const shape = SHAPES[trophy.id]
					one = { trophy, state, prop, thing, look, shape, hull: new Hull(shape), alpha: 0, casts: 0, head }
					all.add(one)
					return one
				})()
				ready.set(key, made)
				return made
			}
			const all = new Set<Stood>()
			/** Seconds since somebody came to stand there: those beside them are fetched when all is still */
			let rested = 0
			let fetching = false
			let asked = 0
			const fetchAhead = async () => {
				const { trophy } = standing!
				const near = [over && over.people === people ? over : undefined, trophyBeside(1, trophy), trophyBeside(-1, trophy)].filter((each) => !!each)
				const next = near.find((each) => !ready.has(keyOf(each, 'whole')) || !written.has(each.id))
				if (!next) return
				fetching = true
				await Promise.all([fetches(next, 'whole'), writes(next)]).catch(() => {})
				fetching = false
				// (three or four of them are kept, no more)
				const wanted = new Set([standing!, ...near.map((each) => [...all].find((one) => one.trophy === each && one.state === 'whole'))])
				for (const one of all) {
					if (wanted.has(one) || one.alpha > 0) continue
					all.delete(one)
					ready.delete(keyOf(one.trophy, one.state))
					stage.remove(one.thing)
				}
				for (const [id, made] of written) {
					if (id === standing!.trophy.id || near.some((each) => each.id === id)) continue
					written.delete(id)
					void made.then(({ picture, set }) => {
						set.dispose()
						picture.dispose()
					})
				}
			}
			put = async (trophy, state) => {
				const mine = ++asked
				const next = await fetches(trophy, state)
				// (another was asked for while this one came: it is not put up)
				if (mine !== asked || !next || standing === next) return
				const first = !standing
				standing?.show?.stop()
				standing = next
				next.casts = 0
				was = now
				goes = roomOf(trophy)
				gone = first || stage.still ? 1 : 0
				if (first) next.alpha = 1
				rested = 0
				void turnTo(trophy)
				clearView(goes)
			}
			show = () => {
				if (!standing || standing.show?.going) return
				standing.show?.stop()
				const one = standing
				const { trophy, prop, look } = one
				const at = laid()
				one.show = new Show({
					kit,
					prop,
					look,
					id: trophy.id,
					strikes: trophy.strikes,
					ability: trophy.casts.length ? trophy.casts[one.casts++ % trophy.casts.length] : undefined,
					reach: trophy.height * 0.75 + 0.5,
					far: at.half * 0.8,
					stands: () => ({ x: stand.x, y: ground + now.lift, z: stand.z, facing: faces(one) }),
					tall: trophy.height,
					sound: (name, volume) => stage.sound(name, volume)
				})
			}

			// ---- nothing stands before the wall, the sheet or who is looked at: what does is taken out of the picture, as in a film
			const clearView = (at: Room) => {
				const sight = cut.stage?.sight
				if (!sight) return
				type Found = Parameters<typeof sight.clear>[0] extends readonly (infer T)[] | null ? T : never
				const found = new Map<string, Found>()
				const find = (thing: Found) => void found.set(thing.kind + thing.id, thing)
				const grass: { x: number; z: number; radius: number }[] = []
				const through = (eye: Shot['eye'], to: { x: number; y: number; z: number }) => {
					// (the camera breathes, and leans after the pointer)
					for (const aside of [-0.35, 0.35]) {
						const start = { x: eye.x - left.x * aside, y: stage.ground(eye.x, eye.z) + eye.h, z: eye.z - left.z * aside }
						for (const thing of sight.between(start, to, (each) => found.has(each.kind + each.id))) find(thing)
					}
				}
				const board = wallNow(at, 0)
				const [sin, cos] = [Math.sin(board.yaw), Math.cos(board.yaw)]
				const { eye } = wallShot(at)
				// all that stands between the camera and the boards, or pokes through them from close behind, by where it stands: a lamp's post or a stalk is too thin for the looks below to meet
				const onBoard = (x: number, off: number) => ({ x: board.x + cos * x + sin * off, z: board.z - sin * x + cos * off })
				const half = (WALL_WIDE / 2 + 0.4) * board.scale
				const [one, other] = [onBoard(-half, 0.8), onBoard(half, 0.8)]
				const side = (a: { x: number; z: number }, b: { x: number; z: number }, p: { x: number; z: number }) =>
					(b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
				for (const doodad of stage.scenery ?? []) {
					const sides = [side(eye, one, doodad), side(one, other, doodad), side(other, eye, doodad)]
					if (sides.every((each) => each > 0) || sides.every((each) => each < 0)) find({ kind: 'doodad', id: doodad.id })
				}
				// (eight rounds of grass are what the foliage takes out: two rows of four before the boards)
				const apart = (half * 2) / 4
				for (let across = 0; across < 4; across++)
					for (const before of [0.45, 1.5]) grass.push({ ...onBoard(-half + (across + 0.5) * apart, -before * apart), radius: apart * 0.95 })
				// (as far as the painting at the wall's left, and a little past the boards: what comes through them goes as well)
				for (let across = 0; across <= 18; across++)
					for (let up = 0; up <= 8; up++) {
						const [x, y] = [
							mix(-WALL_WIDE / 2 - 3, WALL_WIDE / 2 + 0.3, across / 18) * board.scale,
							mix(-0.5, 0.52, up / 8) * WALL_HIGH * board.scale
						]
						through(eye, { x: board.x + cos * x + sin * 0.5, y: board.y + y, z: board.z - sin * x + cos * 0.5 })
					}
				const wide = { ...from(at.middle, at.d), h: at.mid + 0.15 }
				for (let across = 0; across <= 10; across++)
					for (let up = 0; up <= 6; up++) {
						const to = from(mix(at.sheetAt + at.sheetWide * 0.6, -at.tall * 0.6, across / 10), 0)
						through(wide, { ...to, y: ground + mix(0.25, at.mid + at.d * SHEET_TOP, up / 6) })
					}
				sight.clear([...found.values()], grass)
			}
			await put(chosenOf(people), 'whole')

			// ---- the hand on it: a drag turns it, the way the hand goes; the right button moves the view, the wheel comes close
			let drag: { x: number; y: number; button: number } | undefined
			const down = (event: PointerEvent) => {
				if (room.mode !== 'figure') return
				drag = { x: event.clientX, y: event.clientY, button: event.button }
			}
			const moved = (event: PointerEvent) => {
				if (!drag) return
				const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y]
				drag.x = event.clientX
				drag.y = event.clientY
				const reach = Math.max(1, now.tall / 2.5)
				if (drag.button === 2) {
					want.aside = clamp(want.aside - dx * 0.006 * reach, -1.4 * reach, 1.4 * reach)
					want.up = clamp(want.up + dy * 0.006 * reach, -1.2 * reach, 1.4 * reach)
				} else want.turn -= dx * 0.011
			}
			const up = () => (drag = undefined)
			const wheel = (event: WheelEvent) => {
				if (room.mode !== 'figure') return
				event.preventDefault()
				want.zoom = clamp(want.zoom - event.deltaY * 0.0012)
			}
			const menu = (event: Event) => event.preventDefault()
			kit.root.addEventListener('pointerdown', down)
			addEventListener('pointermove', moved)
			addEventListener('pointerup', up)
			kit.root.addEventListener('wheel', wheel, { passive: false })
			kit.root.addEventListener('contextmenu', menu)
			stage.add({
				frame(dt) {
					const still = stage.still
					const { mode } = room
					const pace = (value: number, to: number, seconds: number) => (still ? to : value + clamp(to - value, -dt / seconds, dt / seconds))
					for (const key of ['zoom', 'aside', 'up', 'turn'] as const) held[key] = still ? want[key] : ease(held[key], want[key], 9, dt)
					there = pace(there, mode === 'figure' ? 1 : 0, 0.8)
					gone = pace(gone, 1, 0.45)
					now = gone >= 1 ? goes : between(was, goes, soft(gone))
					const doing = standing?.show
					opens = still ? 0 : ease(opens, doing?.going ? 1 : 0, doing?.going ? 9 : 3.5, dt)
					aims = still ? 0 : ease(aims, doing?.aside ?? 0, doing?.aside ? 8 : 3.5, dt)
					for (const one of all) {
						const here = one === standing
						one.alpha = here && !one.alpha && still ? 1 : pace(one.alpha, here ? 1 : 0, here ? 0.22 : 0.16)
						one.prop.alpha = one.alpha
						one.prop.place(stand, faces(one))
						// (its height is the world's, not over the ground: its feet on the stone's top; who is not seen is under it)
						one.prop.root.position.y = one.alpha > 0 ? ground + now.lift - one.shape.drop : ground - 60
					}
					doing?.frame(dt)
					flash.set({ ...(doing?.flash ?? stand), intensity: (doing?.kick ?? 0) * 1.5, range: now.d * 0.9 })
					if (doing?.over && standing) standing.show = undefined
					rockCopy.set({ x: stand.x, y: ground - 0.02, z: stand.z, yaw: held.turn, scale: now.stone })
					layWall()
					layPage()
					light()
					look(still ? 10 : dt)
					rested += dt
					if (rested > 0.5 && !fetching && !doing && standing) void fetchAhead()
				},
				dispose() {
					kit.root.removeEventListener('pointerdown', down)
					removeEventListener('pointermove', moved)
					removeEventListener('pointerup', up)
					kit.root.removeEventListener('wheel', wheel)
					kit.root.removeEventListener('contextmenu', menu)
					standing?.show?.stop()
					for (const made of written.values())
						void made.then(({ picture, set }) => {
							set.dispose()
							picture.dispose()
						})
					for (const each of [chosenMark, overMark]) {
						each.set.dispose()
						each.picture.dispose()
					}
					taken = true
					painting?.set.dispose()
					painting?.picture.dispose()
					for (const each of [wall, frame, backing, rock, paintFrame]) each.dispose()
					for (const each of [wallPicture, timberPicture, rockPicture]) each.dispose()
					for (const each of [...wallLamps, ...Object.values(lamps), sheetLamp, flash, ...(glow ? [glow] : [])]) each.dispose()
				}
			})
		},
		arrive() {
			place.show()
		},
		show() {
			if (!theStage || !put) return
			const trophy = chosenTrophy()
			held.turn = Math.atan2(Math.sin(held.turn), Math.cos(held.turn))
			Object.assign(want, REST)
			if (trophy.people === people && standing?.trophy !== trophy) void put(trophy, 'whole')
		},
		state(name) {
			if (standing && standing.state !== name && place.states().includes(name)) void put?.(standing.trophy, name)
		},
		strike() {
			show?.()
		},
		nudge(by) {
			want.aside = clamp(want.aside + (by.aside ?? 0), -3, 3)
			want.up = clamp(want.up + (by.up ?? 0), -3, 3)
			want.turn += by.turn ?? 0
			want.zoom = clamp(want.zoom + (by.zoom ?? 0))
		},
		states() {
			return standing ? ['whole', ...standing.trophy.states].slice(0, 4) : []
		}
	}
	return place
}

export const trophyMode = (): 'wall' | 'figure' => room.mode
