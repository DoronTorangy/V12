/**
 * A plate with words on it, standing or lying in the world: a wooden tag, a stone cut with a name, a sheet of parchment. What
 * the menus say that is not a signpost's board is on one. One with an id is a thing that can be pressed: it lifts and warms
 * as the pointer comes and sinks as it is pressed. One whose words change (`says`) is painted again as they do
 */
import { type KitCopy, loadTurn } from '@v12-engine/client'
import { Mesh, type Patch } from './mesh'
import { type Point, Spring } from './motion'
import {
	carve,
	fontsReady,
	gild,
	GREYSTONE,
	OAK,
	parchment,
	patchOf,
	sheet,
	stone,
	type StoneLook,
	wood,
	type WoodLook,
	write,
	WRITTEN
} from './paint'
import type { Parts, Pressable, Stage } from './stage'
import { type Stuff, Touch, type TouchOptions } from './touch'
import { hold } from './zone'

/** A line of a plate: its words, and how tall its letters are as a share of the plate's height */
export interface PlateLine {
	words: string
	size: number
	/** Written in ink and not carved: the small lines under a name */
	written?: boolean
	/** An arrow's head cut in, in the place of words: the way to the one before, or the next */
	chevron?: 'left' | 'right'
}

/** Where a plate that moves is now: the middle of its face, which way that looks, how much larger than it was made */
export interface PlatePlace extends Point {
	facing: number
	scale: number
}

export interface PlateDef {
	/** Its control's id: a plate without one is only read */
	id?: string
	/** Its lines, from the top; or what gives them, asked every frame, for words that change */
	says: readonly PlateLine[] | (() => readonly PlateLine[])
	/** The middle of its face */
	at: Point
	/** Which way its face looks, as the maps say a facing (radians, 0 to +z) */
	facing: number
	/** How far it leans back from upright, in radians: half a turn's quarter lies it flat, face up */
	lean?: number
	/** Across, up and thick, in cells */
	width: number
	height: number
	thick?: number
	/** What it is of. `air`: nothing, only its words, bright, for what is cut into a made thing's own face (`prop.ts`) */
	stuff?: 'wood' | 'stone' | 'parchment' | 'air'
	/** Its words painted on in pale gold and not carved, as bright in the shade as in the sun: read from further off */
	painted?: boolean
	wood?: WoodLook
	stone?: StoneLook
	/** How much of the gilding is left in its carved words, 0 to 1 */
	gold?: number
	/** How it answers a press, where it has an id */
	touch?: TouchOptions
	/** Of a thing beside it, whose words it has: it is pressed as that is */
	of?: Touch
	/** Asked every frame, for one that is carried along with the view: where it is; nothing while it is not there at all */
	carried?(): PlatePlace | undefined
	/** Lit as if the pointer were on it: the one chosen of several */
	chosen?(): boolean
	seed?: number
}

/** Pixels across a plate's face a cell of its width */
const DENSITY = 420

/** An arrow's head cut into a plate, its lower edge catching the light */
function chevron(g: CanvasRenderingContext2D, x: number, y: number, size: number, way: 'left' | 'right'): void {
	const [half, deep] = [size * 0.5, size * 0.28 * (way === 'left' ? 1 : -1)]
	g.lineCap = 'round'
	g.lineJoin = 'round'
	for (const [down, colour, wide] of [
		[size * 0.045, 'rgba(255,246,222,0.75)', 0.23],
		[0, '#1b120b', 0.21]
	] as const) {
		g.strokeStyle = colour
		g.lineWidth = size * wide
		g.beginPath()
		g.moveTo(x + deep, y - half + down)
		g.lineTo(x - deep, y + down)
		g.lineTo(x + deep, y + half + down)
		g.stroke()
	}
}

/** A plate on the stage: see the file's head */
export async function plate(stage: Stage, { kit }: Parts, def: PlateDef): Promise<Pressable | undefined> {
	await fontsReady()
	await loadTurn()
	const stuff = def.stuff ?? 'wood'
	const thick = def.thick ?? (stuff === 'parchment' ? 0.012 : 0.07)
	const across = Math.min(2048, Math.max(384, Math.round(def.width * DENSITY)))
	const high = Math.round((across * def.height) / def.width)
	const edge = 24
	const lines = () => (typeof def.says === 'function' ? def.says() : def.says)
	const key = (said: readonly PlateLine[]) => said.map((line) => line.words).join('\n')

	/** The plate as it is painted; or, over one that is `painted`, its words alone */
	const paint = (said: readonly PlateLine[], alone = false) => {
		const { canvas, g } = sheet(across, high + edge)
		const seed = def.seed ?? 11
		if (stuff === 'air' || alone) g.clearRect(0, 0, across, high + edge)
		else if (stuff === 'wood') wood(g, 0, 0, across, high + edge, { ...(def.wood ?? OAK), planks: def.height > 0.5 ? 3 : 1, seed })
		else if (stuff === 'stone') stone(g, 0, 0, across, high + edge, { ...(def.stone ?? GREYSTONE), seed })
		else parchment(g, 0, 0, across, high + edge, seed)
		const total = said.reduce((sum, line) => sum + line.size * 1.25, 0)
		let top = (high * (1 - total)) / 2
		for (const line of said) {
			const size = high * line.size
			const y = top + size * 0.62
			const look = { size, fit: across * 0.9, spacing: line.written ? 0 : size * 0.06 }
			if (line.chevron) chevron(g, across / 2, high / 2, size, line.chevron)
			else if (stuff === 'air' || def.painted) gild(g, line.words, across / 2, y, { ...look, ...(line.written && { face: WRITTEN }) })
			else if (line.written || stuff === 'parchment') write(g, line.words, across / 2, y, look, stuff === 'stone' ? '#1d1a18' : '#2e1c0e')
			else carve(g, line.words, across / 2, y, look, def.gold ?? 0.8, seed + line.words.length)
			top += size * 1.25
		}
		return canvas
	}

	// its face looks down -z as it is made, its middle the plate's own
	const build = async (said: readonly PlateLine[]) => {
		const canvas = paint(said)
		const picture = await kit.draw.picture(canvas)
		const mesh = new Mesh()
		const face = patchOf(canvas, 0, 0, across, high)
		const [w, h] = [def.width / 2, def.height / 2]
		if (stuff === 'air')
			mesh.face(
				[
					[-w, -h, 0],
					[w, -h, 0],
					[w, h, 0],
					[-w, h, 0]
				],
				[0, 0, -1],
				face
			)
		else mesh.block([0, 0, thick / 2], [def.width, def.height, thick], face, patchOf(canvas, 0, high, across, edge))
		const set = kit.draw.once(mesh.done(), { picture, casts: stuff !== 'air', bothSides: stuff === 'parchment', unlit: stuff === 'air' })
		return { set, picture, copy: set.add(place(0, 0)) as KitCopy, words: def.painted && stuff !== 'air' ? await bright(said, face) : undefined }
	}
	/** Its words again on a sheet a hair before its face, which no shade falls on */
	const bright = async (said: readonly PlateLine[], face: Patch) => {
		const picture = await kit.draw.picture(paint(said, true))
		const [w, h, off] = [def.width / 2, def.height / 2, -0.004]
		const mesh = new Mesh().face(
			[
				[-w, -h, off],
				[w, -h, off],
				[w, h, off],
				[-w, h, off]
			],
			[0, 0, -1],
			face
		)
		const set = kit.draw.once(mesh.done(), { picture, seenThrough: true, unlit: true })
		const copy: KitCopy = set.add(place(0, 0))
		copy.paint({ alpha: 0.8 })
		return { set, picture, copy }
	}
	const takeDown = (plate: Awaited<ReturnType<typeof build>>) => {
		for (const each of [plate, plate.words]) {
			each?.set.dispose()
			each?.picture.dispose()
		}
	}
	const yaw = def.facing + Math.PI
	const place = (lift: number, nod: number) => {
		const pitch = -(def.lean ?? 0) + nod
		if (!def.carried) return { x: def.at.x, y: def.at.y + lift, z: def.at.z, yaw, pitch }
		const now = def.carried()
		// (not there: under the ground, where nothing sees or presses it)
		if (!now) return { x: def.at.x, y: def.at.y - 60, z: def.at.z, yaw, pitch }
		return { x: now.x, y: now.y + lift * now.scale, z: now.z, yaw: now.facing + Math.PI, pitch, scale: now.scale }
	}

	let said = lines()
	let made = await build(said)
	let making = false
	const lift = new Spring(0, 140, 14)
	const touch = def.id ? new Touch(stage, def.id, { stuff: (stuff === 'parchment' ? 'page' : stuff) as Stuff, delay: 0.25, ...def.touch }) : undefined
	// (it rises and sinks: what the pointer finds stays where it hangs)
	const hears = touch ?? def.of
	const held = hears && (await hold(kit, { size: [def.width + 0.04, def.height + 0.04, thick] }, place(0, 0)))
	if (held) hears.listen(held.copy)

	const thing: Pressable = {
		id: def.id ?? '',
		focus: (on) => touch?.focus(on),
		press: () => touch?.press(),
		middle: () => def.carried?.() ?? def.at,
		frame(dt) {
			const says = lines()
			if (!making && key(says) !== key(said)) {
				making = true
				said = says
				void build(says).then((next) => {
					takeDown(made)
					made = next
					making = false
				})
			}
			touch?.frame(dt)
			const lit = Math.max(touch?.glow ?? 0, def.chosen?.() ? 0.75 : 0)
			if (stage.still) lift.snap(lit)
			else lift.to(lit, dt)
			const sink = touch?.sink ?? 0
			const now = place(lift.value * 0.035 - sink * 0.02, lift.value * 0.05)
			made.copy.set(now)
			made.words?.copy.set(now)
			if (def.carried) held?.copy.set(place(0, 0))
			const dim = !touch || touch.can ? 1 : 0.68
			made.copy.paint({
				colour: [dim * (1 + lit * 0.3), dim * (1 + lit * 0.22), dim * (1 + lit * 0.08)],
				glow: [0.12 * lit, 0.08 * lit, 0.025 * lit]
			})
			if (touch?.lit) stage.noticed = thing
		},
		dispose() {
			held?.dispose()
			takeDown(made)
		}
	}
	stage.add(thing)
	return def.id ? thing : undefined
}
