/**
 * What the abilities' styles draw with on the renderer of our own: the client's `SpellContext`
 * (`client/spells/types.ts`) with the kit's shapes in the place of Babylon's meshes and materials.
 *
 * - **A material** (`SpellContext.material(colour, alpha, glow)`: a standard material of that diffuse colour, glowing
 *   with the colour times `glow`, no highlight, seen through where `alpha` is under 1, both sides drawn then) is a
 *   look and a paint of the kit's: `shape(key, make, alpha)` the copies of a shape drawn so, `paint(colour, alpha,
 *   glow)` what a copy is painted with (one object for each, kept: nothing is made a frame). A mesh's `visibility` is
 *   the copy's alpha times the material's.
 * - **A node's children** (a missile's pieces under its root) are shapes with their place under the root put into
 *   their points (`placed`), each copy placed where the root is: one copy a material, not a node a piece.
 * - **The sparks** are the client's (`Sparks`, plain data on the effects), on the kit's effects; on a stand-in that
 *   plays nothing where the world has none.
 * - **A shake** is the effects' own part (`{ shake }`), which the host's camera takes.
 */
import type { Terrain } from '@v12-engine/engine'
import type { FxHandle } from '#client/client/fx/types'
import { Sparks } from '#client/client/spells/particles'
import type { Anchors, Rgb } from '#client/client/spells/types'
import type { KitLook, KitPaint, KitShapeSet } from '../kit/draw'
import type { KitFx, LiteRenderKit } from '../kit/kit'
import type { KitShape } from '../kit/shapes'
import { composeInto } from '../units/place'

/** What a style is given to draw with: see the file's head */
export interface LiteSpellContext {
	readonly kit: LiteRenderKit
	readonly terrain: Terrain
	readonly anchors: Anchors
	/** Seconds since the styles were made, for what moves on its own */
	readonly time: number
	/** The effects (`kit.fx`), or a stand-in that plays nothing */
	readonly fx: KitFx
	/** Sparks on the effects, as the client's styles make them (each style its own, to end with it) */
	sparks(): Sparks
	/** A ring on the ground that grows from one size to another and goes */
	ring(x: number, z: number, colour: Rgb, from: number, to: number): void
	/** The view shaken for something heavy that came down at a spot (about 1 for a big blast) */
	shake(x: number, z: number, strength: number): void
	/** Every copy of a shape (`key` names it with its sizes), drawn in a material of this `alpha`: made the first time */
	shape(key: string, make: () => KitShape, alpha?: number): KitShapeSet
	/** What a copy is painted with in a material of a colour (`SpellContext.material`): one object for each, kept */
	paint(colour: Rgb, alpha?: number, glow?: number): Readonly<KitPaint>
}

/** A style on the renderer of our own: the client's `SpellStyle`, member for member */
export type { SpellStyle as LiteSpellStyle } from '#client/client/spells/types'

const SOLID: KitLook = { capacity: 16 }
const THROUGH: KitLook = { seenThrough: true, bothSides: true, capacity: 16 }

/** A handle that does nothing, for the effects where the world has none */
const QUIET: FxHandle = {
	def: { parts: [] },
	params: {},
	alive: false,
	particles: 0,
	done: Promise.resolve(),
	marks: 0,
	length: 0,
	held: false,
	hold() {},
	set() {},
	move() {},
	stop() {}
}

export function liteSpellContext(kit: LiteRenderKit, anchors: Anchors, clock: () => number): LiteSpellContext {
	const paints = new Map<string, KitPaint>()
	const fx: KitFx = kit.fx ?? { play: () => QUIET }
	return {
		kit,
		terrain: kit.terrain,
		anchors,
		fx,
		get time() {
			return clock()
		},
		sparks: () => new Sparks(fx as never),
		ring: (x, z, colour, from, to) => kit.ring(x, z, colour, from, to),
		shake(x, z, strength) {
			if (kit.fx && strength > 0) kit.fx.play({ parts: [{ shake: strength }] }, { at: { x, y: kit.terrain.heightAt(x, z), z } })
		},
		shape: (key, make, alpha = 1) => kit.draw.shape(`spell ${key}`, make, alpha < 1 ? THROUGH : SOLID),
		paint(colour, alpha = 1, glow = 0.25) {
			const key = `${colour[0]},${colour[1]},${colour[2]}:${alpha}:${glow}`
			let paint = paints.get(key)
			if (!paint) paints.set(key, (paint = { colour: [colour[0], colour[1], colour[2]], alpha, glow: [colour[0] * glow, colour[1] * glow, colour[2] * glow] }))
			return paint
		}
	}
}

/** Where a piece stands under its node, as a Babylon node was placed under its parent */
export interface PiecePlace {
	x?: number
	y?: number
	z?: number
	yaw?: number
	pitch?: number
	roll?: number
	scale?: readonly [number, number, number]
}

const matrix = new Float32Array(16)

/** A shape with a place under its node put into its points: what is drawn of the node is copies of it placed as the node */
export function placed(shape: KitShape, place: PiecePlace): KitShape {
	const [sx, sy, sz] = place.scale ?? [1, 1, 1]
	composeInto(matrix, 0, place.x ?? 0, place.y ?? 0, place.z ?? 0, place.yaw ?? 0, place.pitch ?? 0, place.roll ?? 0, 1, 1, 1)
	const m = matrix
	const count = shape.positions.length
	const positions = new Float32Array(count)
	const normals = new Float32Array(count)
	for (let i = 0; i < count; i += 3) {
		const px = shape.positions[i] * sx
		const py = shape.positions[i + 1] * sy
		const pz = shape.positions[i + 2] * sz
		positions[i] = px * m[0] + py * m[4] + pz * m[8] + m[12]
		positions[i + 1] = px * m[1] + py * m[5] + pz * m[9] + m[13]
		positions[i + 2] = px * m[2] + py * m[6] + pz * m[10] + m[14]
		// (a normal through the inverse of the size, then the turn)
		const nx = shape.normals[i] / sx
		const ny = shape.normals[i + 1] / sy
		const nz = shape.normals[i + 2] / sz
		const x = nx * m[0] + ny * m[4] + nz * m[8]
		const y = nx * m[1] + ny * m[5] + nz * m[9]
		const z = nx * m[2] + ny * m[6] + nz * m[10]
		const length = Math.hypot(x, y, z) || 1
		normals[i] = x / length
		normals[i + 1] = y / length
		normals[i + 2] = z / length
	}
	return { positions, normals, indices: shape.indices, ...(shape.flat && { flat: true }) }
}

/** Several shapes as one (`kit/shapes.ts`' `merged`, with no place of their own: `placed` first) */
export function joined(pieces: readonly KitShape[]): KitShape {
	let points = 0
	let corners = 0
	for (const shape of pieces) {
		points += shape.positions.length
		corners += shape.indices.length
	}
	const positions = new Float32Array(points)
	const normals = new Float32Array(points)
	const indices = new Uint32Array(corners)
	let at = 0
	let index = 0
	for (const shape of pieces) {
		const first = at / 3
		positions.set(shape.positions, at)
		normals.set(shape.normals, at)
		at += shape.positions.length
		for (let i = 0; i < shape.indices.length; i++) indices[index++] = shape.indices[i] + first
	}
	return { positions, normals, indices }
}

/**
 * An icosahedron `radius` round, its faces flat (Babylon's `CreateIcoSphere` with one subdivision and `flat`): a rock,
 * a cannonball with no model
 */
export function icosahedron(radius = 0.5): KitShape {
	const t = (1 + Math.sqrt(5)) / 2
	const corners = [
		[-1, t, 0],
		[1, t, 0],
		[-1, -t, 0],
		[1, -t, 0],
		[0, -1, t],
		[0, 1, t],
		[0, -1, -t],
		[0, 1, -t],
		[t, 0, -1],
		[t, 0, 1],
		[-t, 0, -1],
		[-t, 0, 1]
	].map(([x, y, z]) => {
		const length = Math.hypot(x, y, z)
		return [(x / length) * radius, (y / length) * radius, (z / length) * radius]
	})
	const faces = [
		[0, 11, 5],
		[0, 5, 1],
		[0, 1, 7],
		[0, 7, 10],
		[0, 10, 11],
		[1, 5, 9],
		[5, 11, 4],
		[11, 10, 2],
		[10, 7, 6],
		[7, 1, 8],
		[3, 9, 4],
		[3, 4, 2],
		[3, 2, 6],
		[3, 6, 8],
		[3, 8, 9],
		[4, 9, 5],
		[2, 4, 11],
		[6, 2, 10],
		[8, 6, 7],
		[9, 8, 1]
	]
	const positions = new Float32Array(faces.length * 9)
	const normals = new Float32Array(faces.length * 9)
	const indices = new Uint32Array(faces.length * 3)
	faces.forEach((face, f) => {
		const [a, b, c] = face.map((i) => corners[i])
		// the face's normal, outwards: wound so that the first edge crossed with the second points along it
		let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
		let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
		let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
		const out = nx * (a[0] + b[0] + c[0]) + ny * (a[1] + b[1] + c[1]) + nz * (a[2] + b[2] + c[2])
		const order = out >= 0 ? [a, b, c] : [a, c, b]
		const length = Math.hypot(nx, ny, nz) * Math.sign(out || 1)
		nx /= length
		ny /= length
		nz /= length
		order.forEach((corner, k) => {
			const at = (f * 3 + k) * 3
			positions.set(corner, at)
			normals[at] = nx
			normals[at + 1] = ny
			normals[at + 2] = nz
			indices[f * 3 + k] = f * 3 + k
		})
	})
	return { positions, normals, indices }
}
