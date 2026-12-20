/**
 * The shapes and the pictures of the waterfalls, as numbers: the client's `client/WaterfallView.ts` less Babylon (its
 * meshes are made there), every sum as it is. A fall's sheet (lines down its drop over the ground as it is there,
 * faded at its sides, where it begins and where it lands) and the ring of foam at its foot, put together for all the
 * falls of a map into two sets of arrays; the streaks' and the foam's pictures made in code.
 */
import { Rng, smoothstep } from '@v12-engine/engine'
import { type FallGround, fallShape, type Waterfall } from '#client/client/waterfalls'

/** How many cells of a sheet its streaks' picture covers: across, and down */
export const STREAK_ACROSS = 1.6
export const STREAK_DOWN = 3
/** How many cells its foam's picture covers across */
export const FOAM_CELLS = 2.5
/** The pixels of the pictures: the streaks', across and down, and the foam's */
export const STREAK_WIDTH = 32
export const STREAK_HEIGHT = 128
export const FOAM_SIZE = 64

/** Meshes' parts as they are put together: positions, normals, the vertices' alpha, uvs, indices */
export class FallParts {
	readonly positions: number[] = []
	readonly normals: number[] = []
	readonly alphas: number[] = []
	readonly uvs: number[] = []
	readonly indices: number[] = []

	get count(): number {
		return this.positions.length / 3
	}

	vertex(x: number, y: number, z: number, u: number, v: number, alpha: number, normal: readonly [number, number, number]): void {
		this.positions.push(x, y, z)
		this.normals.push(...normal)
		this.alphas.push(alpha)
		this.uvs.push(u, v)
	}

	/** A grid of `rows` by `columns` vertices from `first`, as triangles */
	grid(first: number, rows: number, columns: number): void {
		for (let r = 0; r < rows - 1; r++)
			for (let c = 0; c < columns - 1; c++) {
				const a = first + r * columns + c
				this.indices.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1)
			}
	}
}

/** The sheets and the foam of some falls, each put together for all of them */
export function fallMeshes(ground: FallGround, falls: readonly Waterfall[]): { sheet: FallParts; foam: FallParts } {
	const sheet = new FallParts()
	const foam = new FallParts()
	for (const fall of falls) {
		addSheet(sheet, ground, fall)
		addFoam(foam, fall)
	}
	return { sheet, foam }
}

/** Where a fall lands: ahead of its lip by its length, at its middle */
export function footOf(fall: Waterfall): { x: number; z: number } {
	const reach = fall.length + 0.3
	return { x: fall.x + Math.sin(fall.facing) * reach, z: fall.z + Math.cos(fall.facing) * reach }
}

/** How many of its lines across a fall's sheet is made of, from its middle out: two a cell, three at least */
const columnsOf = (fall: Waterfall) => Math.max(3, Math.ceil(fall.width * 2) + 1)
/** How many rows down its sheet each line is taken at */
const ROWS = 18

/**
 * A fall's sheet: lines down it at places across it (`fallShape`, each over the ground as it is there), each taken at
 * as many rows by how far along its way, the streaks' picture laid by the distance down it. Faded at its sides, where it
 * begins, and where it lands in its foam
 */
function addSheet(parts: FallParts, ground: FallGround, fall: Waterfall): void {
	const columns = columnsOf(fall)
	const first = parts.count
	const ahead = { x: Math.sin(fall.facing), z: Math.cos(fall.facing) }
	const across = { x: ahead.z, z: -ahead.x }
	const lines = Array.from({ length: columns }, (_, c) => {
		const side = (c / (columns - 1) - 0.5) * fall.width
		return { side, points: alongWay(fallShape(ground, fall, side)) }
	})
	for (let r = 0; r < ROWS; r++) {
		const t = r / (ROWS - 1)
		for (let c = 0; c < columns; c++) {
			const { side, points } = lines[c]
			const at = pointAlong(points, t)
			// the sheet bows out a little at its middle as it falls
			const edge = Math.abs(side) / Math.max(fall.width / 2, 1e-3)
			const bow = (1 - edge * edge) * 0.12 * Math.min(Math.max(at.fallen, 0), 1)
			const x = fall.x + across.x * side + ahead.x * (at.s + bow)
			const z = fall.z + across.z * side + ahead.z * (at.s + bow)
			// its sides fade over half a cell, its top over its first part, its foot into the foam
			const sides = smoothstep(0, Math.min(0.5, fall.width / 4), fall.width / 2 - Math.abs(side))
			const ends = smoothstep(0, 0.12, t) * (1 - smoothstep(0.8, 1, t))
			const normal = normalOf(at.dy, ahead)
			parts.vertex(x, at.y, z, (side + fall.width / 2) / STREAK_ACROSS, -at.distance / STREAK_DOWN, sides * ends, normal)
		}
	}
	parts.grid(first, ROWS, columns)
}

/** A line's points with how far along it each is, in cells walked over its ups and downs */
function alongWay(points: { s: number; y: number }[]): { s: number; y: number; distance: number }[] {
	let distance = 0
	return points.map((point, i) => {
		if (i) distance += Math.hypot(point.s - points[i - 1].s, point.y - points[i - 1].y)
		return { ...point, distance }
	})
}

/** The point a share of the way along a line (`t`, 0..1 of its distance), with how steeply it falls there and how far down it is */
function pointAlong(
	points: { s: number; y: number; distance: number }[],
	t: number
): { s: number; y: number; distance: number; dy: number; fallen: number } {
	const total = points[points.length - 1].distance
	const want = total * t
	let i = 1
	while (i < points.length - 1 && points[i].distance < want) i++
	const a = points[i - 1]
	const b = points[i] ?? a
	const span = b.distance - a.distance
	const k = span > 0 ? Math.min(Math.max((want - a.distance) / span, 0), 1) : 0
	const top = points[0].y
	const drop = Math.max(top - points[points.length - 1].y, 1e-3)
	const y = a.y + (b.y - a.y) * k
	return {
		s: a.s + (b.s - a.s) * k,
		y,
		distance: want,
		dy: span > 0 ? (b.y - a.y) / Math.max(Math.hypot(b.s - a.s, 1e-4), 1e-4) : 0,
		fallen: (top - y) / drop
	}
}

/** The normal of a sheet going down at a slope (`dy` a cell ahead), facing up and out */
function normalOf(dy: number, ahead: { x: number; z: number }): [number, number, number] {
	// the way along it is (1, dy) ahead; up from it is (-dy, 1)
	const length = Math.hypot(dy, 1)
	return [(ahead.x * -dy) / length, 1 / length, (ahead.z * -dy) / length]
}

/** The ring of foam where a fall lands: wider than it, longer the higher it falls, faded out at its rim */
function addFoam(parts: FallParts, fall: Waterfall): void {
	const rings = 5
	const around = 20
	const drop = Math.max(fall.top - fall.bottom, 0)
	const foot = footOf(fall)
	const ahead = { x: Math.sin(fall.facing), z: Math.cos(fall.facing) }
	const across = { x: ahead.z, z: -ahead.x }
	const wide = fall.width / 2 + 0.6
	const long = 0.8 + Math.min(drop, 6) * 0.12
	const y = fall.bottom + 0.06
	const first = parts.count
	for (let r = 0; r < rings; r++) {
		const k = r / (rings - 1)
		for (let a = 0; a <= around; a++) {
			const angle = (a / around) * Math.PI * 2
			const side = Math.cos(angle) * wide * k
			const out = Math.sin(angle) * long * k
			const x = foot.x + across.x * side + ahead.x * out
			const z = foot.z + across.z * side + ahead.z * out
			// laid flat the way it falls: the foam drifts away from the fall as its picture moves
			parts.vertex(x, y, z, side / FOAM_CELLS, -out / FOAM_CELLS, (1 - k * k) * 0.95, [0, 1, 0])
		}
	}
	parts.grid(first, rings, around + 1)
}

/** The streaks of falling water: lines down it, each lighter or darker, thicker or thinner, breaking up along it (made to repeat both ways) */
export function streakPixels(): Uint8Array {
	const pixels = new Uint8Array(STREAK_WIDTH * STREAK_HEIGHT * 4)
	const rng = new Rng(41)
	const columns = Array.from({ length: STREAK_WIDTH }, () => ({
		base: 0.45 + rng.next() * 0.5,
		k1: 1 + Math.floor(rng.next() * 3),
		k2: 4 + Math.floor(rng.next() * 6),
		p1: rng.next(),
		p2: rng.next()
	}))
	for (let y = 0; y < STREAK_HEIGHT; y++) {
		const v = y / STREAK_HEIGHT
		for (let x = 0; x < STREAK_WIDTH; x++) {
			// each column with its neighbours: soft lines rather than single pixels
			let sum = 0
			for (let d = -1; d <= 1; d++) {
				const col = columns[(x + d + STREAK_WIDTH) % STREAK_WIDTH]
				const wave = 0.5 + 0.3 * Math.sin(2 * Math.PI * (col.k1 * v + col.p1)) + 0.2 * Math.sin(2 * Math.PI * (col.k2 * v + col.p2))
				sum += col.base * wave * (d === 0 ? 0.5 : 0.25)
			}
			const i = (y * STREAK_WIDTH + x) * 4
			const light = Math.min(0.75 + sum * 0.35, 1)
			pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(light * 255)
			pixels[i + 3] = Math.round(Math.min(Math.max(0.3 + sum * 0.8, 0), 1) * 255)
		}
	}
	return pixels
}

/** Foam: white patches and holes between them, of two sizes (made to repeat both ways) */
export function foamPixels(): Uint8Array {
	const pixels = new Uint8Array(FOAM_SIZE * FOAM_SIZE * 4)
	const rng = new Rng(17)
	// smooth noise on a grid that wraps: random values at its points, eased between
	const layer = (cells: number) => {
		const values = Array.from({ length: cells * cells }, () => rng.next())
		const at = (x: number, z: number) => values[((z + cells) % cells) * cells + ((x + cells) % cells)]
		return (u: number, v: number) => {
			const x = u * cells
			const z = v * cells
			const ix = Math.floor(x)
			const iz = Math.floor(z)
			const fx = smoothstep(0, 1, x - ix)
			const fz = smoothstep(0, 1, z - iz)
			const top = at(ix, iz) + (at(ix + 1, iz) - at(ix, iz)) * fx
			const bottom = at(ix, iz + 1) + (at(ix + 1, iz + 1) - at(ix, iz + 1)) * fx
			return top + (bottom - top) * fz
		}
	}
	const big = layer(6)
	const small = layer(16)
	for (let z = 0; z < FOAM_SIZE; z++)
		for (let x = 0; x < FOAM_SIZE; x++) {
			const n = big(x / FOAM_SIZE, z / FOAM_SIZE) * 0.65 + small(x / FOAM_SIZE, z / FOAM_SIZE) * 0.35
			const i = (z * FOAM_SIZE + x) * 4
			pixels[i] = pixels[i + 1] = pixels[i + 2] = 245
			pixels[i + 3] = Math.round(smoothstep(0.38, 0.62, n) * 235)
		}
	return pixels
}
