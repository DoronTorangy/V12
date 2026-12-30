/**
 * What a flood carries: planks torn from houses, beams, whole trees, thatch. Where each is follows from how far the flood has come
 * alone (and a little bobbing by the time), so a film may start at any second of it
 */
import type { Terrain } from '@v12-engine/engine'
import type { Batch, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/render'
import { flood, pathPoint, tongues } from './flood'
import { AIR, FAR_BINDINGS } from './shading'

export const WRECK = /* wgsl */ `
${AIR}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	@location(1) normal: vec3f,
	@location(2) own: vec3f,
	@location(3) colour: vec4f,
}
@vertex fn vertexMain(
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) world0: vec4f,
	@location(3) world1: vec4f,
	@location(4) world2: vec4f,
	@location(5) world3: vec4f,
	@location(6) colour: vec4f,
) -> Out {
	let world = mat4x4f(world0, world1, world2, world3);
	let at = world * vec4f(position, 1.0);
	return Out(frame.viewProjection * at, at.xyz, normalize((world * vec4f(normal, 0.0)).xyz), position, colour);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	// grain along it, stains across; wet through, so dark, with a shine
	let grain = noiseAt(vec2f(in.own.x * 0.06, (in.own.y + in.own.z) * 0.62) + in.colour.a, 0.0).g;
	let stain = noiseAt(in.own.xz * 0.11 + in.colour.a * 3.0, 0.0).r;
	let normal = normalize(in.normal);
	let toSun = -frame.sunWay.xyz;
	let sun = max(dot(normal, toSun), 0.0);
	let sky = mix(frame.groundColour.rgb, frame.skyColour.rgb, normal.y * 0.5 + 0.5);
	var colour = in.colour.rgb * (0.35 + 0.85 * grain) * (0.65 + 0.6 * stain) * min(frame.sunColour.rgb * sun * 0.8 + sky, vec3f(1.1));
	let way = normalize(in.at - frame.eye.xyz);
	colour += airColour(reflect(way, normal)) * pow(1.0 - max(dot(-way, normal), 0.0), 4.0) * 0.22;
	return vec4f(shaded(worldMist(worldSpace(intoAir(colour, in.at)), in.at), in.at), 1.0);
}
`
const KIND: MaterialKind = {
	name: 'oathbone wreckage',
	streams: [{ name: 'normal', format: 'float32x3' }],
	copyFloats: () => 4,
	view: () => WRECK,
	cascade: () => undefined
}

type Shape = { positions: number[]; normals: number[] }

/** A long piece from `from` to `to`: a ring of points at each end and between, each drawn in or out by its own chance. Flat-sided */
function piece(
	shape: Shape,
	points: readonly { at: [number, number, number]; high: number; wide: number }[],
	sides: number,
	chance: () => number,
	rough: number,
	// (how wide it is along x, for what lies across that)
	along = 0
): void {
	const rings = points.map(({ at, high, wide }) =>
		Array.from({ length: sides }, (_, i) => {
			const angle = ((i + 0.5) / sides) * Math.PI * 2
			const off = 1 + (chance() - 0.5) * rough
			// (a broken end is not cut square)
			return [
				at[0] + (chance() - 0.5) * rough * 0.9 + Math.cos(angle) * along,
				at[1] + Math.sin(angle) * high * off * Math.SQRT2,
				at[2] + Math.cos(angle) * wide * off * Math.SQRT2
			]
		})
	)
	const face = (...corners: number[][]) => {
		const [a, b, c] = corners
		const [u, v] = [b.map((n, i) => n - a[i]), c.map((n, i) => n - a[i])]
		const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
		const long = Math.hypot(...normal) || 1
		for (const corner of corners) {
			shape.positions.push(...corner)
			shape.normals.push(...normal.map((n) => n / long))
		}
	}
	for (let r = 1; r < rings.length; r++) {
		for (let i = 0; i < sides; i++) {
			const [a, b, c, d] = [rings[r - 1][i], rings[r - 1][(i + 1) % sides], rings[r][i], rings[r][(i + 1) % sides]]
			face(a, b, c)
			face(b, d, c)
		}
	}
	for (const [ring, way] of [
		[rings[0], 1],
		[rings.at(-1)!, 0]
	] as const) {
		for (let i = 2; i < sides; i++) way ? face(ring[0], ring[i], ring[i - 1]) : face(ring[0], ring[i - 1], ring[i])
	}
}

/** A stick from one place to another, whichever way: its ends are cut square to the axis it lies along most */
function stick(shape: Shape, chance: () => number, a: [number, number, number], b: [number, number, number], thick: number, wide = thick): void {
	const way = b.map((n, i) => n - a[i])
	const long = Math.hypot(...way) || 1
	const [x, y, z] = way.map((n) => n / long)
	// (across it, level where it can be, and square to both)
	const flat = Math.hypot(x, z)
	const side = flat > 0.05 ? [-z / flat, 0, x / flat] : [1, 0, 0]
	const up = [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]]
	const own: Shape = { positions: [], normals: [] }
	piece(
		own,
		[0, 0.5, 1].map((t) => ({ at: [t * long, 0, 0], high: thick * (0.9 + chance() * 0.2), wide: wide * (0.9 + chance() * 0.2) })),
		4,
		chance,
		0.1
	)
	for (const [from, into, base] of [
		[own.positions, shape.positions, a],
		[own.normals, shape.normals, [0, 0, 0]]
	] as const) {
		for (let i = 0; i < from.length; i += 3) {
			for (let k = 0; k < 3; k++) into.push(base[k] + way[k] * (from[i] / long) - up[k] * from[i + 1] + side[k] * from[i + 2])
		}
	}
}

function chances(seed: number): () => number {
	let state = seed >>> 0
	return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** The kinds of thing there are, what each is coloured, how much of all there is of it (or how many large ones ride in the front), and how deep it lies */
const THINGS: { make: (shape: Shape, chance: () => number) => void; colour: [number, number, number]; share?: number; big?: number; sunk: number }[] =
	[
		// planks off a wall, two still nailed across
		{
			make(shape, chance) {
				for (let i = 0; i < 3; i++) {
					const [z, x] = [(i - 1) * 0.27, (chance() - 0.5) * 0.5]
					piece(
						shape,
						[-1, -0.2, 0.9 + chance() * 0.4].map((at) => ({ at: [at + x, 0, z] as [number, number, number], high: 0.035, wide: 0.11 })),
						4,
						chance,
						0.18
					)
				}
				for (const x of [-0.5, 0.55])
					piece(
						shape,
						[-0.5, 0.5].map((z) => ({ at: [x, 0.06, z] as [number, number, number], high: 0.03, wide: 0.03 })),
						4,
						chance,
						0.15
					)
			},
			colour: [0.36, 0.26, 0.17],
			share: 0.2,
			sunk: 0.02
		},
		// a board by itself
		{
			make: (shape, chance) =>
				piece(
					shape,
					[-0.8, 0.1, 0.8].map((x) => ({ at: [x, 0, 0], high: 0.035, wide: 0.13 })),
					4,
					chance,
					0.2
				),
			colour: [0.42, 0.32, 0.22],
			share: 0.36,
			sunk: 0.01
		},
		// a roof beam, broken
		{
			make: (shape, chance) =>
				piece(
					shape,
					[-1.7, -0.6, 0.7, 1.6].map((x) => ({ at: [x, 0, 0], high: 0.12, wide: 0.13 })),
					4,
					chance,
					0.14
				),
			colour: [0.24, 0.17, 0.11],
			share: 0.16,
			sunk: 0.09
		},
		// a tree with its roots, and what is left of its branches
		{
			make(shape, chance) {
				piece(
					shape,
					[-1.9, -0.8, 0.5, 1.6, 2.6].map((x, i) => ({
						at: [x, Math.sin(i * 1.3) * 0.06, Math.cos(i * 1.9) * 0.08],
						high: 0.19 - i * 0.032,
						wide: 0.19 - i * 0.032
					})),
					7,
					chance,
					0.16
				)
				for (let i = 0; i < 5; i++) {
					const [turn, x] = [i * 2.4, 0.2 + i * 0.5]
					const out = 0.5 + chance() * 0.5
					const [y, z] = [Math.sin(turn), Math.cos(turn)]
					piece(
						shape,
						[0, 1].map((t) => ({ at: [x + t * out * 0.8, y * t * out, z * t * out], high: 0.055 * (1 - t * 0.7), wide: 0.055 * (1 - t * 0.7) })),
						5,
						chance,
						0.12
					)
				}
				for (let i = 0; i < 6; i++) {
					const turn = i * 1.05
					piece(
						shape,
						[0, 1].map((t) => ({
							at: [-1.8 - t * 0.35, Math.sin(turn) * t * 0.6, Math.cos(turn) * t * 0.6],
							high: 0.07 * (1 - t * 0.75),
							wide: 0.07 * (1 - t * 0.75)
						})),
						5,
						chance,
						0.12
					)
				}
			},
			colour: [0.2, 0.155, 0.12],
			share: 0.12,
			sunk: 0.08
		},
		// thatch in a sodden mat
		{
			make(shape, chance) {
				for (let i = 0; i < 9; i++) {
					const [turn, x, z] = [(chance() - 0.5) * 0.9, (chance() - 0.5) * 0.9, (chance() - 0.5) * 0.9]
					piece(
						shape,
						[-0.7, 0, 0.75].map((t) => ({ at: [x + t * Math.cos(turn), chance() * 0.07, z + t * Math.sin(turn)], high: 0.05, wide: 0.17 })),
						5,
						chance,
						0.3
					)
				}
			},
			colour: [0.4, 0.33, 0.2],
			share: 0.16,
			sunk: 0.03
		},
		// ---- few and large, in the front itself: half a roof with its rafters bare where the thatch is gone
		{
			make(shape, chance) {
				const [ridge, eave, down] = [1.35, 0.1, 1.75]
				for (const side of [-1, 1]) {
					for (let i = 0; i < 8; i++) {
						const x = -2.3 + i * 0.66
						stick(shape, chance, [x, ridge, 0], [x + (chance() - 0.5) * 0.12, eave - chance() * 0.25, side * (down + chance() * 0.2)], 0.055)
					}
					for (const t of [0.3, 0.62, 0.95])
						stick(
							shape,
							chance,
							[-2.5, ridge + (eave - ridge) * t, side * down * t],
							[2.5 - chance() * 0.7, ridge + (eave - ridge) * t, side * down * t],
							0.04
						)
				}
				stick(shape, chance, [-2.6, ridge + 0.04, 0], [2.7, ridge + 0.04, 0], 0.09)
				for (const x of [-1.9, 1.3]) stick(shape, chance, [x, 0.45, -1.2], [x, 0.45, 1.2], 0.07)
			},
			colour: [0.23, 0.165, 0.11],
			big: 4,
			sunk: 0.35
		},
		// the thatch that is still on it
		{
			make(shape, chance) {
				for (const side of [-1, 1]) {
					for (let row = 0; row < 5; row++) {
						for (let i = 0; i < 11; i++) {
							// (torn off towards one end)
							if (chance() < (i - 4) * 0.13 + row * 0.03) continue
							const [x, t] = [-2.4 + i * 0.46 + chance() * 0.1, row * 0.2]
							const at = (on: number, off: number): [number, number, number] => [
								x + (chance() - 0.5) * 0.1,
								1.5 - 1.25 * on + off,
								side * (0.03 + 1.8 * on)
							]
							piece(
								shape,
								[at(t, 0.05), at(t + 0.14, 0.08), at(t + 0.29, 0.01)].map((place, k) => ({ at: place, high: 0.08 - k * 0.02, wide: 0.05 })),
								5,
								chance,
								0.2,
								0.24
							)
						}
					}
				}
			},
			colour: [0.37, 0.3, 0.185],
			big: 4,
			sunk: 0.35
		},
		// a cart, a wheel of it gone
		{
			make(shape, chance) {
				for (let i = 0; i < 6; i++) stick(shape, chance, [-1.3, 0.5, -0.55 + i * 0.22], [1.25 + chance() * 0.15, 0.5, -0.55 + i * 0.22], 0.05, 0.095)
				for (const side of [-1, 1]) {
					for (const y of [0.72, 0.98]) stick(shape, chance, [-1.35, y, side * 0.66], [1.3, y, side * 0.66], 0.09, 0.03)
					for (const x of [-1.2, 0, 1.15]) stick(shape, chance, [x, 0.4, side * 0.63], [x, 1.12, side * 0.7], 0.045)
					stick(shape, chance, [1.1, 0.42, side * 0.42], [3.1, 0.62 + chance() * 0.2, side * 0.36], 0.05)
				}
				stick(shape, chance, [0, 0.38, -0.95], [0, 0.38, 0.95], 0.07)
				const [rim, spokes] = [0.72, 10]
				for (let i = 0; i < spokes; i++) {
					const point = (turn: number, far: number): [number, number, number] => [Math.cos(turn) * far, 0.38 + Math.sin(turn) * far, 0.88]
					const [here, next] = [(i / spokes) * Math.PI * 2, ((i + 1) / spokes) * Math.PI * 2]
					stick(shape, chance, point(here, 0.08), point(here, rim), 0.028)
					stick(shape, chance, point(here, rim), point(next, rim), 0.05)
				}
			},
			colour: [0.3, 0.215, 0.14],
			big: 5,
			sunk: 0.45
		},
		// a rick of hay, coming apart
		{
			make(shape, chance) {
				for (let i = 0; i < 130; i++) {
					const [turn, up] = [chance() * Math.PI * 2, chance() ** 1.3]
					const out = 1.15 * Math.sqrt(1 - up * 0.92) * (0.85 + chance() * 0.25)
					const [x, y, z] = [Math.cos(turn) * out, up * 1.25, Math.sin(turn) * out]
					const [lie, long] = [turn + 1.57 + (chance() - 0.5) * 1.5, 0.3 + chance() * 0.35]
					stick(
						shape,
						chance,
						[x - Math.cos(lie) * long, y + (chance() - 0.5) * 0.2, z - Math.sin(lie) * long],
						[x + Math.cos(lie) * long, y - chance() * 0.25, z + Math.sin(lie) * long],
						0.07,
						0.13
					)
				}
			},
			colour: [0.45, 0.375, 0.2],
			big: 5,
			sunk: 0.4
		},
		// the frame of a wall, its beams still pegged
		{
			make(shape, chance) {
				for (const x of [-1.6, -0.5, 0.6, 1.7]) stick(shape, chance, [x, 0, -1.1], [x + (chance() - 0.5) * 0.15, 0.03, 1.1 + chance() * 0.5], 0.1)
				for (const z of [-1.05, 0.15]) stick(shape, chance, [-1.9, 0.05, z], [2.1 + chance() * 0.6, 0.02, z], 0.11)
				stick(shape, chance, [-1.6, 0.08, -1], [-0.5, 0.08, 1], 0.08)
				stick(shape, chance, [1.7, 0.08, -1], [0.6, 0.08, 0.9], 0.08)
			},
			colour: [0.22, 0.155, 0.1],
			big: 7,
			sunk: 0.05
		}
	]
/** Which of them is a roof, and which its thatch */
const [ROOF, THATCH] = [5, 6]
/** How many pieces there are of all of them */
const PIECES = 260

interface Piece {
	/** How far behind the front it was taken up, where across it is (-1 to 1), and its own numbers */
	back: number
	across: number
	turn: number
	spin: number
	size: number
	luck: number
	/** Large, and in the front: it stays there */
	big: boolean
}

export class Wreckage {
	private readonly kinds: { geometry: Geometry; batch: Batch; pieces: Piece[]; sunk: number }[]
	private shown = false

	constructor(
		renderer: Renderer,
		private readonly terrain: Terrain,
		resources: Record<string, unknown>
	) {
		const material: Material = renderer.kindMaterial(KIND, { bindings: FAR_BINDINGS, resources, backFaceCulling: false })
		this.kinds = THINGS.map(({ make, colour, share = 0, big = 0, sunk }, i) => {
			// (a roof and its thatch are two of one: they go together)
			const chance = chances(701 + i * 97)
			const shape: Shape = { positions: [], normals: [] }
			make(shape, chance)
			const geometry = renderer.geometry({
				positions: new Float32Array(shape.positions),
				normals: new Float32Array(shape.normals),
				indices: new Uint32Array(shape.positions.length / 3).map((_, at) => at)
			})
			const count = big || Math.round(PIECES * share)
			const place = chances(i === THATCH ? 701 + ROOF * 97 + 1 : 702 + i * 97)
			const own = big ? place : chance
			const pieces = Array.from({ length: count }, (_, at) => ({
				big: big > 0,
				// (most of it is near the front, where it was torn loose)
				back: big ? own() * 5 + 1 : own() ** 2.2 * 70 - 1,
				// (the large ones share its width out among them)
				across: big ? ((at + 0.15 + 0.7 * own()) / big) * 1.3 - 0.65 : own() * 2 - 1,
				turn: own() * Math.PI * 2,
				spin: own() - 0.5,
				size: 0.75 + own() * 0.6,
				luck: own()
			}))
			const extra = new Float32Array(count * 4)
			pieces.forEach(({ luck }, at) => extra.set([...colour.map((part) => part * (0.7 + 0.6 * luck)), luck], at * 4))
			const batch = renderer.batch(geometry, material, new Float32Array(count * 16), count, { extra, moving: true, castsShadows: false })
			batch.touch(0)
			return { geometry, batch, pieces, sunk }
		})
	}

	frame(now: number): void {
		const { look, at, rest } = flood
		const seconds = flood.clock ?? now
		const much = look ? (look.wreck ?? (look.front > 0 ? 1 : 0)) : 0
		if (!much && !this.shown) return
		this.shown = much > 0
		const { vertsX, vertsZ, heights } = this.terrain
		for (const { batch, pieces, sunk } of this.kinds) {
			let count = 0
			const some = look ? Math.round(pieces.length * much) : 0
			for (const { back, across, turn, spin, size, luck, big } of pieces.slice(0, some)) {
				// carried along, and left behind the more the longer
				const behind = back + (big ? Math.sin(seconds * 0.5 + luck * 30) : Math.max(at - back, 0) * (0.12 + 0.5 * luck) * (back > 4 ? 1 : 0.25))
				let along = at - behind
				const across0 = across * flood.widthAt(along) * 0.47
				// (its front is no line: as far behind it as it is there)
				if (behind < 24) along += (tongues(along, across0) - across0 ** 2 * 0.0012) * (1 - behind / 24)
				if (along < 1) continue
				const middle = pathPoint(look!.path, along)
				const aside = across0 + Math.sin(seconds * 0.11 + luck * 40) * 0.8 * rest
				const [x, z] = [middle.x - middle.wayZ * aside, middle.z + middle.wayX * aside]
				const corner = Math.round(z) * vertsX + Math.round(x)
				const ground = x >= 0 && z >= 0 && x < vertsX && z < vertsZ ? heights[corner] : 0
				const level = flood.heightAt(x, z, ground)
				if (level === undefined || level - ground < 0.25) continue
				// thrown about in the front, slower and slower behind it
				const wild = Math.exp(-Math.max(behind, 0) / 9) * (1 - rest)
				const [roll, pitch] = [
					Math.sin(seconds * (1.1 + luck) + turn) * (0.07 + 0.9 * wild),
					Math.cos(seconds * (0.9 + luck * 0.8) + turn * 2) * (0.05 + 0.8 * wild)
				]
				const yaw = turn + spin * (at * 0.16 + seconds * 0.05)
				const y = level - sunk + Math.sin(seconds * 1.4 + turn * 3) * (0.03 + 0.35 * wild) + 0.25 * wild
				lay(batch.matrices, count++ * 16, [x, y, z], yaw, pitch, roll, size)
			}
			batch.touch(count)
		}
	}

	dispose(): void {
		for (const { batch, geometry } of this.kinds) {
			batch.dispose()
			geometry.dispose()
		}
	}
}

/** A matrix that rolls, tips, turns and moves */
function lay(into: Float32Array, at: number, [x, y, z]: number[], yaw: number, pitch: number, roll: number, size: number): void {
	const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
	into.set([cy * cp * size, sp * size, -sy * cp * size, 0], at)
	into.set([(sy * sr - cy * sp * cr) * size, cp * cr * size, (cy * sr + sy * sp * cr) * size, 0], at + 4)
	into.set([(sy * cr + cy * sp * sr) * size, -cp * sr * size, (cy * cr - sy * sp * sr) * size, 0], at + 8)
	into.set([x, y, z, 1], at + 12)
}
