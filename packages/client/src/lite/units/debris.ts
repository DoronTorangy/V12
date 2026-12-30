/**
 * Debris on the renderer of our own: what breaks apart into pieces of what it is made of (`DeathDef.debris`,
 * `UnitVisual.debris`: the client's `Debris.burst` and `RenderKit.breakApart`), with no physics engine. The client
 * flew the pieces with Havok; here each is a ballistic body of its own, as simple as that look needs: it starts
 * somewhere in what broke and flies away from what broke it, and up, turning (the client's own `scatter` and
 * `launch`, its numbers), falls under the client's gravity (12 cells a second a second), bounces off the ground a
 * quarter as high as it came (Havok's restitution of 0.25), loses speed and turn on the ground as it slides (a
 * friction of 0.7), and comes to rest where it stops (at its lowest corner on the ground, as it lies), then settles
 * onto a face as Havok toppled it: over the face its weight stands over (`restingFace`: a stick on its end falls
 * onto its side unless it landed all but upright, a box on an edge drops onto a face, a cylinder rolls onto its side
 * or its end, a ball as it is), over `SETTLE_TIME`. It lies there three and a half seconds from when it broke, then
 * sinks into the ground over a second, and is gone. Only the screen's: nothing in the game hears of it. At most
 * `most` pieces, of every burst together: the oldest go first. Its shadow is not drawn: the client's pieces were never
 * the sun's casters (`SHADOWLESS`).
 *
 * The pieces are the units' parts (`UnitParts`: a shape a piece, in its colour), or pieces of a model cut from it
 * (`shards`, `shatter.ts`: what a `shatter` or a collapse that crumbles or explodes breaks into, the client's
 * `Debris.shatter`), each a geometry of its own drawn with its model's picture and colour, flown alike: launched from
 * where it was in the model (bigger ones slower and turning less), settling as a box of its size.
 */
import type { Vec2 } from '@v12-engine/engine'
import type { Batch, Geometry, Material, Picture, Renderer } from '@v12-engine/render'
import type { DebrisPiece } from '#client/client/render/debris'
import { type PartsBody, SHADOWLESS, type UnitParts } from './parts'
import type { Shard } from './shatter'

/** A piece of a model to fly (`LiteDebris.shards`): its triangles, and the look of what it was cut from */
export interface ShardLook {
	shard: Shard
	colour: readonly [number, number, number]
	picture?: Picture
}

/** Seconds a piece lies on the ground before it sinks into it, and how long it takes to sink (the client's) */
export const LIE = 3.5
export const SINK = 1
/** Pieces at most, of every burst together, as the quality has it when nothing says (the client's `MOST_PIECES`) */
export const MOST_PIECES = 240
/** Down, in cells a second a second (the client's scene's gravity for Havok) */
export const GRAVITY = 12
/** How much of its speed down a piece keeps up as it bounces, and how hard the ground holds it as it slides (Havok's numbers in the client) */
const RESTITUTION = 0.25
const FRICTION = 0.7
/** Under this speed into the ground a piece stops bouncing and lies */
const SETTLE = 0.6
/** A face a piece is more than this many times as tall on as it is narrow is never stood on: a stick does not stay on its end, nor a plank on its edge */
const SLENDER = 3
/** Seconds a piece takes to settle onto its face once it lies (toppling: slow at first) */
export const SETTLE_TIME = 0.3
/** Nothing laid over a piece's colour */
const NOTHING_OVER = [0, 0, 0, 0] as const

/** How a burst goes (the client's `BurstOptions`, as far as the pieces' flight goes) */
export interface BurstLook {
	/** Where what broke it stood: the pieces fly away from there. Every way when left out */
	from?: Vec2
	/** How hard: 1 is a blow, 2 a blast */
	strength?: number
	/** How high above the ground the pieces start, up to: the height of what broke */
	height?: number
}

/** A piece on its way: where it starts, how fast it goes and turns (the client's `Flying`) */
export interface Flying {
	piece: DebrisPiece
	at: { x: number; y: number; z: number }
	velocity: { x: number; y: number; z: number }
	spin: { x: number; y: number; z: number }
}

/** Where each piece of a burst starts and how it flies (the client's `scatter`): `random` gives numbers from 0 to 1 */
export function scatter(pieces: readonly DebrisPiece[], at: Vec2 & { y: number }, options: BurstLook = {}, random = Math.random): Flying[] {
	const { height = 1 } = options
	const flying: Flying[] = []
	for (const piece of pieces)
		for (let i = 0; i < (piece.count ?? 1); i++)
			flying.push({
				piece,
				at: { x: at.x + (random() - 0.5) * 0.6, y: at.y + 0.15 + random() * height, z: at.z + (random() - 0.5) * 0.6 },
				...launch(at, options, random)
			})
	return flying
}

/** How fast a piece flies and turns (the client's `launch`): away from what broke it (and up), or every way */
export function launch(at: Vec2, options: BurstLook, random = Math.random): Pick<Flying, 'velocity' | 'spin'> {
	const { from, strength = 1 } = options
	let angle = random() * Math.PI * 2
	if (from) {
		const dx = at.x - from.x
		const dz = at.z - from.z
		if (Math.hypot(dx, dz) > 1e-3) angle = Math.atan2(dz, dx) + (random() - 0.5) * (Math.PI / 2)
	}
	const speed = (1.5 + random() * 2.5) * strength
	return {
		velocity: { x: Math.cos(angle) * speed, y: (2 + random() * 3) * strength, z: Math.sin(angle) * speed },
		spin: { x: (random() - 0.5) * 12, y: (random() - 0.5) * 12, z: (random() - 0.5) * 12 }
	}
}

/** A piece something else held until now (`LiteDebris.letGo`): what draws it, where it is and how it goes on from there */
export interface LoosePiece {
	/** What draws it: a part of the units' (a shape), or a piece of a model (a batch of its own) */
	draw: { follow(matrix: Float32Array): void; remove(): void }
	/** Half its size along its own axes */
	half: [number, number, number]
	at: [number, number, number]
	velocity: [number, number, number]
	spin: [number, number, number]
	/** How it is turned: a quaternion, x, y, z, w */
	turn: [number, number, number, number]
	/** Seconds until it sinks into the ground: `LIE` when left out */
	lies?: number
}

interface Piece extends LoosePiece {
	age: number
	resting: boolean
	/** Its shape: what it settles onto */
	shape: DebrisPiece['shape']
	/** Settling onto a face once it lies: the turn it began from, the one it ends at, how far along (0 to 1) */
	settle?: { from: [number, number, number, number]; to: [number, number, number, number]; t: number }
	/** How far it sinks to be out of sight */
	depth: number
}

/** The pieces flying and lying about the map */
export class LiteDebris {
	/** Pieces at most, of every burst together: the oldest go first */
	most = MOST_PIECES
	private readonly pieces: Piece[] = []
	private readonly matrix = new Float32Array(16)

	constructor(
		/** What draws pieces that are shapes (`burst`): none, and there are none of those */
		private readonly parts: UnitParts | undefined,
		private readonly ground: { heightAt(x: number, z: number): number },
		/** What draws the pieces of a model (`shards`): none, and none is drawn */
		private readonly renderer?: Renderer
	) {}

	/** The materials of pieces of models, by their look: a picture and a colour */
	private readonly materials = new Map<string, Material>()
	private readonly pictureIds = new WeakMap<Picture, number>()

	/**
	 * Pieces of a model, cut from it where it stood (`shatter.ts`), which fly and settle (the client's `Debris.shatter`):
	 * each launched from where it was (`launch`, the bigger the slower, turning less), a box of its size as it lands
	 */
	shards(shards: readonly ShardLook[], options: BurstLook = {}, random = Math.random): void {
		const { renderer } = this
		if (this.most <= 0 || !renderer) return
		for (const { shard, colour, picture } of shards) {
			const { middle, half } = shard
			const { velocity, spin } = launch({ x: middle[0], z: middle[2] }, options, random)
			const volume = Math.max(half[0] * half[1] * half[2] * 8, 0.001)
			const weight = 1 / (1 + Math.cbrt(volume))
			const geometry: Geometry = renderer.geometry({ positions: shard.positions, normals: shard.normals, uvs: shard.uvs, indices: shard.indices })
			const matrices = new Float32Array(16)
			const batch: Batch = renderer.batch(geometry, this.materialOf(colour, picture), matrices, 1, { castsShadows: false, moving: true })
			this.pieces.push({
				draw: {
					follow: (matrix) => {
						matrices.set(matrix)
						batch.touch(1)
					},
					remove: () => {
						batch.dispose()
						geometry.dispose()
					}
				},
				half: [half[0], half[1], half[2]],
				at: [middle[0], middle[1], middle[2]],
				velocity: [velocity.x * weight, velocity.y * weight, velocity.z * weight],
				spin: [spin.x * weight * 0.5, spin.y * weight * 0.5, spin.z * weight * 0.5],
				turn: [0, 0, 0, 1],
				age: 0,
				resting: false,
				shape: 'box',
				depth: Math.max(...half) * 2
			})
			this.place(this.pieces[this.pieces.length - 1])
		}
		while (this.pieces.length > this.most) this.remove(0)
	}

	/** The material of a model's pieces: its picture times its colour, lit by the sun and the sky, both sides */
	private materialOf(colour: readonly [number, number, number], picture: Picture | undefined): Material {
		let id = picture ? this.pictureIds.get(picture) : 0
		if (picture && id === undefined) {
			id = ++this.pictured
			this.pictureIds.set(picture, id)
		}
		const key = `${id}|${colour.join(',')}`
		let material = this.materials.get(key)
		if (!material) {
			material = this.renderer!.material({ colour: [colour[0], colour[1], colour[2]], picture, backFaceCulling: false })
			this.materials.set(key, material)
		}
		return material
	}
	private pictured = 0

	/** Breaks something at a spot into pieces, which fly and settle (the client's `Debris.burst`) */
	burst(at: Vec2, pieces: readonly DebrisPiece[], options: BurstLook = {}, random = Math.random): void {
		const { parts } = this
		if (this.most <= 0 || !parts) return
		const y = this.ground.heightAt(at.x, at.z)
		for (const { piece, at: start, velocity, spin } of scatter(pieces, { x: at.x, y, z: at.z }, options, random)) {
			const body: PartsBody = parts.body([{ shape: piece.shape, size: piece.size, offset: [0, 0, 0], color: piece.color }])
			// (in the sun's shadow, casting none: the client's pieces were never its shadows' casters)
			parts.stand(body, true, undefined, SHADOWLESS)
			// (its colour written: a copy's slot holds what the last copy there carried, a unit's part or another piece's)
			parts.carry(body, { team: piece.color, share: 1, over: NOTHING_OVER })
			this.pieces.push({
				draw: { follow: (matrix) => parts.follow(body, matrix), remove: () => parts.stand(body, false, undefined, SHADOWLESS) },
				half: [piece.size[0] / 2, piece.size[1] / 2, piece.size[2] / 2],
				at: [start.x, start.y, start.z],
				velocity: [velocity.x, velocity.y, velocity.z],
				spin: [spin.x, spin.y, spin.z],
				turn: [0, 0, 0, 1],
				age: 0,
				resting: false,
				shape: piece.shape,
				depth: Math.max(...piece.size)
			})
			this.place(this.pieces[this.pieces.length - 1])
		}
		while (this.pieces.length > this.most) this.remove(0)
	}

	/** Takes over a piece that something else moved until now: it flies on, lands and lies as the rest do, as a box of its size */
	letGo(loose: LoosePiece): void {
		const piece: Piece = { ...loose, age: 0, resting: false, shape: 'box', depth: Math.max(...loose.half) * 2 }
		this.pieces.push(piece)
		this.place(piece)
		while (this.pieces.length > this.most) this.remove(0)
	}

	/** How many pieces there are */
	get size(): number {
		return this.pieces.length
	}

	/** A frame, `dt` seconds on: each piece flown, landed, lying, sinking or gone */
	frame(dt: number): void {
		if (dt <= 0) return
		for (let i = this.pieces.length - 1; i >= 0; i--) {
			const piece = this.pieces[i]
			piece.age += dt
			const lies = piece.lies ?? LIE
			if (piece.age >= lies + SINK) {
				this.remove(i)
				continue
			}
			if (piece.age >= lies) piece.at[1] -= (dt * piece.depth) / SINK
			else if (!piece.resting) this.fly(piece, dt)
			else if (piece.settle) this.settleStep(piece, dt)
			this.place(piece)
		}
	}

	/** A step of a piece's flight: gravity, its turn, the ground under it */
	private fly(piece: Piece, dt: number): void {
		const { at, velocity, spin, turn, half } = piece
		velocity[1] -= GRAVITY * dt
		for (let k = 0; k < 3; k++) at[k] += velocity[k] * dt
		// turned by its spin: q += ½ ω q dt
		const [qx, qy, qz, qw] = turn
		const [wx, wy, wz] = spin
		turn[0] += 0.5 * dt * (wx * qw + wy * qz - wz * qy)
		turn[1] += 0.5 * dt * (wy * qw + wz * qx - wx * qz)
		turn[2] += 0.5 * dt * (wz * qw + wx * qy - wy * qx)
		turn[3] += 0.5 * dt * (-wx * qx - wy * qy - wz * qz)
		const length = Math.hypot(turn[0], turn[1], turn[2], turn[3]) || 1
		for (let k = 0; k < 4; k++) turn[k] /= length
		// how far down its lowest corner reaches, as it is turned: the row of its turn that gives a point's height
		const reach = reachOf(turn, half)
		const floor = this.ground.heightAt(at[0], at[2])
		if (at[1] - reach > floor) return
		at[1] = floor + reach
		if (velocity[1] < 0) {
			// a bounce: a quarter as high, slowed along the ground, turning less
			if (-velocity[1] < SETTLE) {
				piece.resting = true
				velocity.fill(0)
				spin.fill(0)
				// onto the face its weight stands over
				const to = restingTurn(turn, half, piece.shape)
				if (to) piece.settle = { from: [turn[0], turn[1], turn[2], turn[3]], to, t: 0 }
				return
			}
			velocity[1] = -velocity[1] * RESTITUTION
			velocity[0] *= 1 - FRICTION * 0.5
			velocity[2] *= 1 - FRICTION * 0.5
			for (let k = 0; k < 3; k++) spin[k] *= 0.5
		}
	}

	/** A step of a piece settling onto its face: turned toward it, slowly at first, its lowest point kept on the ground */
	private settleStep(piece: Piece, dt: number): void {
		const settle = piece.settle!
		settle.t = Math.min(settle.t + dt / SETTLE_TIME, 1)
		const { from, to } = settle
		const along = settle.t * settle.t
		const { turn, at, half } = piece
		for (let k = 0; k < 4; k++) turn[k] = from[k] + (to[k] - from[k]) * along
		const length = Math.hypot(turn[0], turn[1], turn[2], turn[3]) || 1
		for (let k = 0; k < 4; k++) turn[k] /= length
		at[1] = this.ground.heightAt(at[0], at[2]) + reachOf(turn, half)
		if (settle.t >= 1) piece.settle = undefined
	}

	/** A piece's matrix: turned, where it is (its size is its shape's) */
	private place(piece: Piece): void {
		const [x, y, z, w] = piece.turn
		const m = this.matrix
		m[0] = 1 - 2 * (y * y + z * z)
		m[1] = 2 * (x * y + z * w)
		m[2] = 2 * (x * z - y * w)
		m[3] = 0
		m[4] = 2 * (x * y - z * w)
		m[5] = 1 - 2 * (x * x + z * z)
		m[6] = 2 * (y * z + x * w)
		m[7] = 0
		m[8] = 2 * (x * z + y * w)
		m[9] = 2 * (y * z - x * w)
		m[10] = 1 - 2 * (x * x + y * y)
		m[11] = 0
		m[12] = piece.at[0]
		m[13] = piece.at[1]
		m[14] = piece.at[2]
		m[15] = 1
		piece.draw.follow(m)
	}

	private remove(index: number): void {
		const [piece] = this.pieces.splice(index, 1)
		piece.draw.remove()
	}

	/** Every piece taken away */
	dispose(): void {
		while (this.pieces.length) this.remove(this.pieces.length - 1)
	}
}

/** How far down a piece's lowest corner reaches from its middle, as it is turned: the row of its turn that gives a point's height */
function reachOf(turn: readonly number[], half: readonly number[]): number {
	const [x, y, z, w] = turn
	const r10 = 2 * (x * y + z * w)
	const r11 = 1 - 2 * (x * x + z * z)
	const r12 = 2 * (y * z - x * w)
	return Math.abs(r10) * half[0] + Math.abs(r11) * half[1] + Math.abs(r12) * half[2]
}

/**
 * The direction, in a piece's own space, of the face it settles onto as it lies turned so (`turn`): the one its weight
 * stands over. Down in its own space is `u`; on a face across axis `i` its middle is over that face while, for every
 * other axis `j`, `|u_j| / half_j < |u_i| / half_i`: the face of the largest `|u_i| / half_i`, but for one it would
 * stand on more than `SLENDER` times as tall as it is narrow (it lands all but balanced there, and Havok's bounces
 * never left it so). A box (and a pyramid, as its box) on any of its six faces; a cylinder (and a cone) on an end or
 * on its round side (any way round); a ball as it lies. Nothing where it lies as it is
 */
export function restingFace(turn: readonly number[], half: readonly number[], shape: DebrisPiece['shape']): [number, number, number] | undefined {
	if (shape === 'sphere') return undefined
	const [x, y, z, w] = turn
	// down in its own space: minus the world's up through its turn's columns' heights
	const u = [-2 * (x * y + z * w), -(1 - 2 * (x * x + z * z)), -2 * (y * z - x * w)]
	if (shape === 'cylinder' || shape === 'cone') {
		const radial = Math.hypot(u[0], u[2])
		const radius = Math.max(half[0], half[2]) || 1e-6
		if (half[1] <= SLENDER * radius && Math.abs(u[1]) / (half[1] || 1e-6) >= radial / radius) return [0, Math.sign(u[1]) || -1, 0]
		return radial > 1e-6 ? [u[0] / radial, 0, u[2] / radial] : [1, 0, 0]
	}
	let best = 0
	let score = -1
	for (let i = 0; i < 3; i++) {
		if (half[i] > SLENDER * Math.min(half[(i + 1) % 3], half[(i + 2) % 3])) continue
		const each = Math.abs(u[i]) / (half[i] || 1e-6)
		if (each > score) {
			score = each
			best = i
		}
	}
	const face: [number, number, number] = [0, 0, 0]
	face[best] = Math.sign(u[best]) || 1
	return face
}

/** The turn a piece settles at (`restingFace`): turned the least way that puts that face straight down. Nothing for none */
export function restingTurn(turn: readonly number[], half: readonly number[], shape: DebrisPiece['shape']): [number, number, number, number] | undefined {
	const face = restingFace(turn, half, shape)
	if (!face) return undefined
	const [x, y, z, w] = turn
	// the face's direction in the world: the turn's matrix times it
	const [fx, fy, fz] = face
	const a = [
		(1 - 2 * (y * y + z * z)) * fx + 2 * (x * y - z * w) * fy + 2 * (x * z + y * w) * fz,
		2 * (x * y + z * w) * fx + (1 - 2 * (x * x + z * z)) * fy + 2 * (y * z - x * w) * fz,
		2 * (x * z - y * w) * fx + 2 * (y * z + x * w) * fy + (1 - 2 * (x * x + y * y)) * fz
	]
	// the shortest turn from it to straight down (0, -1, 0): about a × down, by the angle between
	const dot = -a[1]
	let dx = a[2]
	let dy = 0
	let dz = -a[0]
	let dw = 1 + dot
	if (dw < 1e-6) {
		// (straight up: half a turn about any level axis)
		dx = 1
		dy = dz = dw = 0
	}
	const length = Math.hypot(dx, dy, dz, dw)
	dx /= length
	dy /= length
	dz /= length
	dw /= length
	// that turn after its own: d * q
	const out: [number, number, number, number] = [
		dw * x + dx * w + dy * z - dz * y,
		dw * y - dx * z + dy * w + dz * x,
		dw * z + dx * y - dy * x + dz * w,
		dw * w - dx * x - dy * y - dz * z
	]
	// the same way round as it is, for the turn between to be the short one
	if (out[0] * x + out[1] * y + out[2] * z + out[3] * w < 0) for (let k = 0; k < 4; k++) out[k] = -out[k]
	return out
}
