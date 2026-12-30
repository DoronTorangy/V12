/**
 * A signpost and its fingerboards: a heavy post, lanterns hung by it, and boards on iron pins that point where they lead,
 * their words carved and once gilded. A board is a thing that can be pressed: it stirs in the wind on its pin; as the pointer
 * comes it swings up and creaks, and the lantern's light falls on it; pressed, it is knocked and swings hard
 */
import { type KitCopy, type LightHandle, loadTurn } from '@v12-engine/client'
import { Mesh, WHOLE } from './mesh'
import { type Point, Spring, placed as at } from './motion'
import { carve, fontsReady, gild, iron, nail, patchOf, sheet, wood, type WoodLook } from './paint'
import type { Parts, Pressable, Stage } from './stage'
import { Touch } from './touch'
import { hold } from './zone'

export interface FingerBoard {
	/** Its control's id */
	id: string
	words: string
	/** Where its pin is in the world: the end of it that is at the post */
	pin: Point
	/** Which way its face looks, as a copy of the kit is turned */
	yaw: number
	/** Which way it points along its face: to the right as one reads it (1), or to the left (-1) */
	points: 1 | -1
	/** Across and up, in cells */
	width: number
	height: number
	wood: WoodLook
	/** Carved and never to be pressed, a plank nailed across the post by its middle: the place's name over the choices */
	title?: boolean
	/** Its words painted on in pale gold and not carved: for dark wood */
	painted?: boolean
	/** The lantern whose light falls on it as it is lit */
	lamp?: Lantern
}

const FACE = { width: 1024, edge: 40 }
/** How thick a board is, in cells */
const THICK = 0.075

/** A fingerboard on the stage: see the file's head */
export async function fingerBoard(stage: Stage, { kit }: Parts, board: FingerBoard): Promise<Pressable> {
	await fontsReady()
	await loadTurn()
	const high = Math.round((FACE.width * board.height) / board.width)
	const { canvas, g } = sheet(FACE.width, high * 2 + FACE.edge * 2)
	// its point: a share of its width, cut to a tip at the end away from the pin
	const tip = board.title ? 0 : board.height * 0.55
	const tipPixels = (tip / board.width) * FACE.width
	const face = (top: number, worded: boolean) => {
		wood(g, 0, top, FACE.width, high, { ...board.wood, planks: board.title ? 3 : 2, seed: board.words.length * 7 + (worded ? 1 : 2) })
		if (!worded) return
		// read from left to right whichever way it points: the words keep clear of the tip
		const middle = FACE.width / 2 - (board.points * tipPixels) / 2
		const look = { size: high * (board.title ? 0.6 : 0.52), spacing: high * 0.04, fit: FACE.width - tipPixels - high * (board.title ? 1.3 : 0.95) }
		// (a name is cut deep and was painted once: what the weather left of the paint, no gold)
		if (board.title) carve(g, board.words.toUpperCase(), middle, top + high * 0.5, look, 0.42, 5)
		else if (board.painted) gild(g, board.words.toUpperCase(), middle, top + high * 0.53, look)
		else carve(g, board.words.toUpperCase(), middle, top + high * 0.53, look, 0.3)
		if (board.title) {
			// a beam, bound in iron at both ends
			for (const x of [high * 0.16, FACE.width - high * 0.16 - high * 0.3]) {
				iron(g, x, top, high * 0.3, high)
				for (const y of [0.18, 0.5, 0.82]) nail(g, x + high * 0.15, top + high * y, high * 0.055)
			}
			return
		}
		const pinAt = board.points > 0 ? high * 0.36 : FACE.width - high * 0.36
		nail(g, pinAt, top + high * 0.5, high * 0.1)
		nail(g, FACE.width - pinAt + (board.points > 0 ? -tipPixels : tipPixels), top + high * 0.5, high * 0.045)
	}
	face(0, true)
	face(high, false)
	wood(g, 0, high * 2, FACE.width, FACE.edge, { ...board.wood, seed: 31 })
	iron(g, 0, high * 2 + FACE.edge, FACE.width, FACE.edge)
	const picture = await kit.draw.picture(canvas)
	// the gold that is laid into the words as the board is lit: the same words on a sheet of their own, over the cut ones
	const gilt = sheet(FACE.width, high)
	const across = FACE.width / 2 - (board.points * tipPixels) / 2
	// (a name is no choice: nothing is laid into it)
	if (!board.title)
		gild(gilt.g, board.words.toUpperCase(), across, high * 0.53, {
			size: high * 0.52,
			spacing: high * 0.04,
			fit: FACE.width - tipPixels - high * 0.95
		})
	const gold = await kit.draw.picture(board.title ? new ImageData(4, 4) : gilt.canvas)
	const thick = board.title ? 0.2 : THICK

	// the board hangs by its pin: its shape's own middle is the pin, the board out to one side of it
	const [w, h] = [board.width, board.height]
	const reach = board.title ? w / 2 : 0.16
	const outline: [number, number][] = [
		[-reach, -h / 2],
		[w - reach - tip, -h / 2],
		[w - reach, 0],
		[w - reach - tip, h / 2],
		[-reach, h / 2]
	]
	const mesh = new Mesh()
	// (a board that points left is the same shape turned over: its face mirrored back so the words read)
	const flipped = board.points < 0
	const shaped = flipped ? outline.map(([x, y]) => [-x, y] as [number, number]).reverse() : outline
	mesh.slab(
		shaped,
		-thick / 2,
		thick / 2,
		patchOf(canvas, 0, 0, FACE.width, high),
		patchOf(canvas, 0, high * 2, FACE.width, FACE.edge),
		patchOf(canvas, 0, high, FACE.width, high)
	)
	mesh.rod([0, 0, -thick * 0.9], [0, 0, thick * 2.4], 0.07, patchOf(canvas, 0, high * 2 + FACE.edge, FACE.width, FACE.edge), 8)
	const set = kit.draw.once(mesh.done(), { picture, casts: true, bothSides: true })
	const copy: KitCopy = set.add({ x: board.pin.x, y: board.pin.y, z: board.pin.z, yaw: board.yaw })
	const [x0, x1] = flipped ? [reach - w, reach] : [-reach, w - reach]
	const over = new Mesh().face(
		[
			[x0, -h / 2, -thick / 2 - 0.006],
			[x1, -h / 2, -thick / 2 - 0.006],
			[x1, h / 2, -thick / 2 - 0.006],
			[x0, h / 2, -thick / 2 - 0.006]
		],
		[0, 0, -1],
		WHOLE
	)
	const goldSet = kit.draw.once(over.done(), { picture: gold, seenThrough: true, unlit: true })
	const goldCopy = goldSet.add({ x: board.pin.x, y: board.pin.y, z: board.pin.z, yaw: board.yaw })

	// how it hangs: sagging a little from its pin, swinging about it
	const sag = board.title ? 0.012 : -board.points * 0.03
	const swing = new Spring(sag, 46, 2.6)
	const knock = new Spring(0, 90, 7)
	const phase = board.words.length * 1.7
	const touch = new Touch(stage, board.id, {
		stuff: 'wood',
		delay: 0.12,
		lit: () => swing.kick(board.points * 0.9),
		pressed: () => {
			knock.kick(5.5)
			swing.kick(-board.points * 1.6)
		}
	})
	// (a finger's width more than the board, and it hangs still)
	const held = board.title
		? undefined
		: await hold(
				kit,
				{ middle: [board.points * (w / 2 - reach), 0, 0], size: [w + 0.06, h + 0.08, thick] },
				{ x: board.pin.x, y: board.pin.y, z: board.pin.z, yaw: board.yaw, roll: sag }
			)
	if (held) touch.listen(held.copy)
	const middle = (): Point => at(board.pin, board.yaw, 0, swing.value, { x: board.points * (w / 2 - reach), y: 0, z: -thick })
	const thing: Pressable = {
		id: board.id,
		focus: (on) => touch.focus(on),
		press: () => touch.press(),
		middle,
		frame(dt) {
			touch.frame(dt)
			const still = stage.still
			const wind = still ? 0 : Math.sin(stage.time * 0.83 + phase) * 0.012 + Math.sin(stage.time * 2.1 + phase * 2) * 0.004
			// lit, it is held up level and a little past it; let go, it falls back and swings out
			const target = sag + (touch.lit ? board.points * 0.055 : 0)
			if (still) {
				swing.snap(target)
				knock.snap(0)
			} else {
				swing.to(target, dt)
				knock.to(0, dt)
			}
			const placed = { x: board.pin.x, y: board.pin.y, z: board.pin.z, yaw: board.yaw, pitch: knock.value * 0.2, roll: swing.value + wind }
			copy.set(placed)
			goldCopy.set(placed)
			const dim = board.title || touch.can ? 1 : 0.55
			const warm = touch.glow
			copy.paint({
				colour: [dim * (1 + warm * 0.16), dim * (1 + warm * 0.12), dim * (1 + warm * 0.04)],
				glow: [0.05 * warm, 0.03 * warm, 0.01 * warm]
			})
			// (painted words are as bright in the shade as in the sun)
			goldCopy.paint({ alpha: board.title ? 0 : board.painted ? 0.8 + 0.2 * warm : warm })
			if (touch.lit) stage.noticed = thing
			board.lamp?.want(touch.glow)
		},
		dispose() {
			held?.dispose()
			set.dispose()
			picture.dispose()
			goldSet.dispose()
			gold.dispose()
		}
	}
	return stage.add(thing)
}

/** A lantern as what stands in its light asks more of it: the most asked in a frame is how bright it burns the next */
export interface Lantern {
	want(share: number): void
}

export interface SignPost {
	/** Where it stands */
	at: { x: number; z: number }
	/** How tall, in cells */
	height: number
	wood: WoodLook
}

/** The post the boards are pinned to, sunk in the ground and leaning a little */
export async function signPost(stage: Stage, { kit }: Parts, post: SignPost): Promise<void> {
	const { canvas, g } = sheet(256, 512)
	wood(g, 0, 0, 256, 400, { ...post.wood, planks: 1, seed: 41 })
	iron(g, 0, 400, 256, 112)
	const picture = await kit.draw.picture(canvas)
	const timber = patchOf(canvas, 0, 0, 256, 400)
	const metal = patchOf(canvas, 0, 400, 256, 112)
	const ground = stage.ground(post.at.x, post.at.z)
	const mesh = new Mesh()
	mesh.rod([0, -0.6, 0], [0, post.height, 0], 0.3, timber, 8, 0.78)
	// its cap
	mesh.rod([0, post.height, 0], [0, post.height + 0.18, 0], 0.34, metal, 8, 0.4)
	const set = kit.draw.once(mesh.done(), { picture, casts: true })
	set.add({ x: post.at.x, y: ground, z: post.at.z, roll: 0.02, pitch: -0.015 })
	stage.add({
		dispose() {
			set.dispose()
			picture.dispose()
		}
	})
}

export interface HungLantern {
	/** Where its chain is hooked */
	from: Point
	/** How long the chain is, in cells */
	chain: number
	yaw: number
	colour: [number, number, number]
	range: number
	/** How bright it burns by itself, and with something lit in its light */
	rest: number
	lit: number
}

/** A lantern of iron and horn on a chain, swinging a little in the wind: what it gives back takes what is asked of its light */
export async function lantern(stage: Stage, { kit }: Parts, def: HungLantern): Promise<Lantern> {
	const { canvas, g } = sheet(128, 128)
	iron(g, 0, 0, 128, 64)
	// its panes: horn, lit from inside
	const pane = g.createLinearGradient(0, 64, 0, 128)
	pane.addColorStop(0, '#fff3c4')
	pane.addColorStop(1, '#f0a23a')
	g.fillStyle = pane
	g.fillRect(0, 64, 128, 64)
	const picture = await kit.draw.picture(canvas)
	const metal = patchOf(canvas, 0, 0, 128, 64)
	const horn = patchOf(canvas, 0, 64, 128, 64)
	// (its own middle is the hook: it swings about it)
	const drop = def.chain
	const cage = new Mesh()
	cage.rod([0, 0, 0], [0, -drop, 0], 0.022, metal, 5)
	cage.block([0, -drop - 0.19, 0], [0.2, 0.26, 0.2], horn)
	cage.block([0, -drop - 0.04, 0], [0.26, 0.05, 0.26], metal)
	cage.block([0, -drop - 0.34, 0], [0.24, 0.04, 0.24], metal)
	for (const [x, z] of [
		[-0.1, -0.1],
		[0.1, -0.1],
		[0.1, 0.1],
		[-0.1, 0.1]
	])
		cage.rod([x, -drop - 0.34, z], [x, -drop - 0.04, z], 0.025, metal, 4)
	const frame = kit.draw.once(cage.done(), { picture, unlit: true })
	const hung = frame.add({ ...def.from, yaw: def.yaw })
	const lamp: LightHandle = kit.lamps.add({
		x: def.from.x,
		y: def.from.y - drop - 0.2,
		z: def.from.z,
		color: def.colour,
		intensity: def.rest,
		range: def.range,
		when: 'always',
		flicker: { amount: 0.14, speed: 1.3 }
	})
	const swing = new Spring(0, 30, 1.2)
	const phase = def.from.x * 1.7
	let wanted = 0
	stage.add({
		frame(dt) {
			lamp.set({ intensity: def.rest + (def.lit - def.rest) * wanted })
			wanted = 0
			if (stage.still) return
			// it swings in the wind, a gust now and then
			if (Math.sin(stage.time * 0.31 + phase) > 0.985) swing.kick(0.03)
			swing.to(Math.sin(stage.time * 1.3 + phase) * 0.05, dt)
			hung.set({ ...def.from, yaw: def.yaw, roll: swing.value })
		},
		dispose() {
			frame.dispose()
			picture.dispose()
			lamp.dispose()
		}
	})
	return { want: (share) => void (wanted = Math.max(wanted, share)) }
}

/** The way back out of a place: a low post with one board on it, pointing off to the left, turned to who looks at it (`back`) */
export async function wayBack(
	stage: Stage,
	parts: Parts,
	at: { x: number; z: number },
	eye: { x: number; z: number },
	look: WoodLook,
	words = 'Back',
	painted = false
): Promise<void> {
	const [nx, nz] = [eye.x - at.x, eye.z - at.z]
	const far = Math.hypot(nx, nz)
	await signPost(stage, parts, { at, height: 1.75, wood: look })
	const pin = { x: at.x + (nx / far) * 0.2, y: stage.ground(at.x, at.z) + 1.35, z: at.z + (nz / far) * 0.2 }
	await fingerBoard(stage, parts, {
		id: 'back',
		words,
		pin,
		yaw: Math.atan2(-nx / far, -nz / far),
		points: -1,
		width: 1.5,
		height: 0.42,
		wood: look,
		painted
	})
}
