/**
 * What is shot or thrown by an ability (the client's `spells/missile.ts`): an arrow that spins, a hawk that flaps
 * its wings, a rock that tumbles, a cannonball. It flies with what the ability sent on its way, at its height and
 * on its arc, and leaves a trail of sparks; where it hits there is a burst of them, with a ring for the ones that hit
 * an area, or one that stays a while (`linger`).
 *
 * Its pieces are the client's, each in its place under the missile's node put into its points (`placed`): an arrow
 * a shaft, its head and two feathers, a hawk its body, its tail and a wing on each shoulder, a rock two stones. TODO(models): a ball's own model (`model`) is the iron one, as the client's is until its model is there.
 */
import type { FxHandle } from '#client/client/fx/types'
import type { AbilityLook } from '#client/client/looks'
import type { MissileSight, Rgb } from '#client/client/spells/types'
import type { KitCopy, KitPaint, KitPlace } from '../../kit/draw'
import { box, cylinder, torus } from '../../kit/shapes'
import { icosahedron, type LiteSpellContext, type LiteSpellStyle, placed } from '../context'

type Shape = 'arrow' | 'hawk' | 'rock' | 'ball'

interface MissileLook {
	shape: Shape
	model?: string
	tint?: Rgb
	size: number
	height: number
	arc?: number
	trail: number
	burst: number
	linger?: number
}

const USUAL: Record<Shape, MissileLook> = {
	arrow: { shape: 'arrow', size: 1, height: 1.2, trail: 14, burst: 8 },
	hawk: { shape: 'hawk', size: 1, height: 3, trail: 24, burst: 16 },
	rock: { shape: 'rock', size: 1, height: 0.55, trail: 28, burst: 14 },
	ball: { shape: 'ball', size: 1, height: 1.1, trail: 60, burst: 45 }
}

const IRON: Rgb = [0.17, 0.17, 0.2]

const looks = new WeakMap<AbilityLook, MissileLook>()
const lookOf = (visual: AbilityLook): MissileLook => {
	let look = looks.get(visual)
	if (!look) {
		const options = visual.options as Partial<MissileLook> | undefined
		looks.set(visual, (look = { ...USUAL[options?.shape ?? 'arrow'], ...options }))
	}
	return look
}

const stoneOf = (color: Rgb): Rgb => [color[0] * 0.62, color[1] * 0.62, color[2] * 0.62]

/** A cone along z: Babylon's cylinder of no top, pitched a quarter turn */
const cone = () => cylinder({ height: 1, diameterBottom: 1, diameterTop: 0, tessellation: 6 })

/** The arrow's shaft, its head and its feathers */
const SHAFT = () => placed(box({ size: 1 }), { scale: [0.05, 0.05, 1] })
const HEAD = () => placed(cone(), { pitch: Math.PI / 2, z: 0.62, scale: [0.2, 0.36, 0.2] })
const FEATHER = (flat: boolean) => () => placed(box({ size: 1 }), { z: -0.42, scale: flat ? [0.2, 0.02, 0.24] : [0.02, 0.2, 0.24] })
/** The hawk's body and tail; a wing under its shoulder, swept back */
const BODY = () => placed(cone(), { pitch: Math.PI / 2, z: 0.1, scale: [0.22, 0.85, 0.16] })
const TAIL = () => placed(box({ size: 1 }), { z: -0.42, scale: [0.22, 0.03, 0.3] })
const WING = (side: number) => () => placed(box({ size: 1 }), { x: side * 0.4, z: -0.08, yaw: side * 0.45, scale: [0.75, 0.03, 0.3] })

interface Piece {
	copy: KitCopy
	/** Where it is under the missile's node, as the client's child was */
	x: number
	y: number
	z: number
	/** How it turns as it flies: an arrow's spin, a wing's flap, a rock's tumble */
	turn: 'spin' | 'left' | 'right' | 'tumble' | 'still'
	/** Its own size (a rock's stones) */
	sx: number
	sy: number
	sz: number
	index: number
}

interface Flying {
	pieces: Piece[]
	shape: Shape
	size: number
	height: number
	arc: number
	tail: number
	behind: { x: number; y: number; z: number }
	trail?: FxHandle
	seen: number
}

interface Ring {
	copy: KitCopy
	x: number
	y: number
	z: number
	age: number
	time: number
}

export function missile(context: LiteSpellContext): LiteSpellStyle {
	const { terrain } = context
	const sparks = context.sparks()
	const flying = new Map<number, Flying>()
	const rings: Ring[] = []
	const at: KitPlace = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: [1, 1, 1] }
	const size: [number, number, number] = [1, 1, 1]
	const fade: KitPaint = { alpha: 1 }
	let frame = 0

	const piece = (key: string, make: () => ReturnType<typeof box>, paint: Readonly<KitPaint>, turn: Piece['turn'], index = 0, place?: Partial<Piece>): Piece => ({
		copy: context.shape(`missile ${key}`, make).add(undefined, paint),
		x: 0,
		y: 0,
		z: 0,
		sx: 1,
		sy: 1,
		sz: 1,
		turn,
		index,
		...place
	})

	const build = (look: MissileLook, color: Rgb): Piece[] => {
		switch (look.shape) {
			case 'ball':
				return [piece('rock', () => icosahedron(0.5), context.paint(IRON, 1, 0.1), 'tumble')]
			case 'rock': {
				const stone = context.paint(stoneOf(color), 1, 0.15)
				return [
					piece('rock', () => icosahedron(0.5), stone, 'tumble', 0, { sx: 0.85, sy: 0.65, sz: 1 }),
					piece('rock', () => icosahedron(0.5), stone, 'tumble', 1, { x: 0.3, y: 0.12, z: -0.25, sx: 0.45, sy: 0.45, sz: 0.45 })
				]
			}
			case 'hawk': {
				const bright = context.paint(color, 1, 1)
				return [
					piece('hawk', BODY, bright, 'still'),
					piece('hawk tail', TAIL, bright, 'still'),
					piece('wing left', WING(-1), bright, 'left'),
					piece('wing right', WING(1), bright, 'right')
				]
			}
			default: {
				const bright = context.paint(color, 1, 1)
				return [
					piece('shaft', SHAFT, context.paint(color, 1, 0.6), 'spin'),
					piece('head', HEAD, bright, 'spin'),
					piece('feather flat', FEATHER(true), bright, 'spin'),
					piece('feather up', FEATHER(false), bright, 'spin')
				]
			}
		}
	}

	const launch = (sight: MissileSight): Flying => {
		const { color } = sight.visual
		const look = lookOf(sight.visual)
		const behind = { x: sight.x, y: terrain.heightAt(sight.x, sight.z) + look.height, z: sight.z }
		const dust = look.shape === 'rock'
		const fire = look.shape === 'ball'
		const big = Math.sqrt(look.size)
		const trail =
			look.trail > 0
				? sparks.stream(behind as never, {
						color,
						tint: look.tint,
						count: look.trail,
						way: 'about',
						solid: dust,
						radius: (dust ? 0.25 : fire ? 0.22 : 0.08) * look.size,
						size: dust ? [0.25, 0.5] : fire ? [0.3 * big, 0.7 * big] : [0.09 * big, 0.22 * big],
						life: fire ? [0.25, 0.55] : [0.2, 0.45],
						speed: fire ? [0.2, 1.1] : [0.1, 0.6]
					})
				: undefined
		return { pieces: build(look, color), shape: look.shape, size: look.size, height: look.height, arc: look.arc ?? 0, tail: look.size * 0.45, behind, trail, seen: frame }
	}

	const place = (own: Flying, sight: MissileSight): void => {
		const way = sight.progress ?? 0
		const y = terrain.heightAt(sight.x, sight.z) + own.height + (sight.arc ?? own.arc * 4 * way * (1 - way))
		// on its way back it still faces the way it went out, as a fist on a chain does
		const yaw = sight.returning ? sight.heading + Math.PI : sight.heading
		own.behind.x = sight.x - Math.sin(sight.heading) * own.tail
		own.behind.y = y
		own.behind.z = sight.z - Math.cos(sight.heading) * own.tail
		const { time } = context
		const c = Math.cos(yaw)
		const s = Math.sin(yaw)
		for (const piece of own.pieces) {
			// its place under the node, turned with it and as big as it
			const px = piece.x * own.size
			const py = piece.y * own.size
			const pz = piece.z * own.size
			at.x = sight.x + px * c + pz * s
			at.y = y + py
			at.z = sight.z - px * s + pz * c
			at.yaw = yaw
			at.pitch = 0
			at.roll = 0
			if (piece.turn === 'spin') at.roll = time * 7 + sight.id
			else if (piece.turn === 'left' || piece.turn === 'right') at.roll = Math.sin(time * 11) * 0.55 * (piece.turn === 'right' ? 1 : -1)
			else if (piece.turn === 'tumble') {
				// (the client's chunk turned under its node: its own turn, after the node's)
				const i = piece.index
				at.pitch = time * (9 + i * 4)
				at.yaw = yaw + i * 1.3
				at.roll = time * 3 * i
			}
			size[0] = piece.sx * own.size
			size[1] = piece.sy * own.size
			size[2] = piece.sz * own.size
			at.scale = size
			piece.copy.set(at)
		}
	}

	const end = (own: Flying): void => {
		if (own.trail) sparks.release(own.trail)
		for (const piece of own.pieces) piece.copy.remove()
	}

	return {
		missiles(missiles) {
			if (missiles.length === 0 && flying.size === 0) return
			frame++
			for (const sight of missiles) {
				let own = flying.get(sight.id)
				if (!own) flying.set(sight.id, (own = launch(sight)))
				own.seen = frame
				place(own, sight)
			}
			for (const [id, own] of flying) {
				if (own.seen === frame) continue
				flying.delete(id)
				end(own)
			}
		},

		strike(event, visual) {
			const { color } = visual
			const look = lookOf(visual)
			const { x, z } = event
			const hit = event.target === undefined ? undefined : context.anchors.position(event.target)
			const dust = look.shape === 'rock'
			const big = Math.sqrt(look.size)
			sparks.burst(x, (hit?.y ?? terrain.heightAt(x, z)) + look.height, z, {
				color,
				tint: look.tint,
				count: look.burst,
				way: 'about',
				solid: dust,
				radius: 0.2 * look.size,
				size: dust ? [0.3, 0.6] : [0.1 * big, 0.3 * big],
				life: [0.25, 0.6],
				speed: [1.2 * big, 3.6 * big],
				gravity: dust ? 3 : 0
			})
			if (!event.radius) return
			if (!look.linger) {
				context.ring(x, z, color, 0.5, event.radius * 2)
				return
			}
			const radius = event.radius
			const y = terrain.heightAt(x, z) + 0.2
			const copy = context
				.shape(`missile arrival ${radius}`, () => torus({ diameter: radius * 2, thickness: 0.08, tessellation: 64 }), 0.9)
				.add({ x, y, z, scale: 0.05 }, context.paint(color, 0.9, 1))
			rings.push({ copy, x, y, z, age: 0, time: look.linger })
		},

		update(dt) {
			for (let i = rings.length - 1; i >= 0; i--) {
				const ring = rings[i]
				ring.age += dt
				const t = ring.age / ring.time
				if (t >= 1) {
					ring.copy.remove()
					rings.splice(i, 1)
					continue
				}
				// out to the edge in no time, and there it fades
				const reach = Math.max(1 - (1 - Math.min(t * 3, 1)) ** 2, 0.05)
				at.x = ring.x
				at.y = ring.y
				at.z = ring.z
				at.yaw = at.pitch = at.roll = 0
				size[0] = size[2] = reach
				size[1] = 1
				at.scale = size
				ring.copy.set(at)
				fade.alpha = 0.9 * (1 - t)
				ring.copy.paint(fade)
			}
		},

		dispose() {
			for (const own of flying.values()) end(own)
			flying.clear()
			for (const ring of rings) ring.copy.remove()
			rings.length = 0
			sparks.dispose()
		}
	}
}
