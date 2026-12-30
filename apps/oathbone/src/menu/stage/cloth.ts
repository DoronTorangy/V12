/**
 * A cloth hung from a bar: points in rows, each held to its neighbours at the length it was woven, falling under their own
 * weight and pushed by the wind that blows against them. Nothing of it is drawn here and nothing is random: the same wind
 * moves it the same way (`tests/menus.test.ts`). Its own space is its bar's: x along the bar, y up, its face to -z
 */
export interface ClothDef {
	width: number
	/** From its bar to its foot, at its longest */
	long: number
	columns: number
	rows: number
	/** How long it is at a share of its width (0 to 1), as a share of `long`: a foot cut to tails. As long everywhere when left out */
	foot?: (across: number) => number
	/** How many rings hold its upper edge, and what share of its width they are drawn together to: less than 1, and it hangs in folds */
	rings?: number
	drawn?: number
	/** The pole behind it: how far behind the bar, how thick. The cloth lies against it and never goes through */
	pole?: { behind: number; radius: number }
}

/** What the wind does at a moment: how hard it blows at a point of the cloth, along x and along z */
export type Wind = (x: number, y: number, time: number) => { x: number; z: number }

/** The step it is reckoned in, in seconds; the times its threads are drawn to their length in each; what is left of a movement after a step */
const STEP = 1 / 90
const PULLS = 14
const KEPT = 0.988
const WEIGHT = -9.8

export class Cloth {
	readonly positions: Float32Array
	readonly normals: Float32Array
	readonly uvs: Float32Array
	readonly indices: Uint32Array
	time = 0
	private readonly before: Float32Array
	private readonly held: Uint8Array
	/** Each thread: its two points, and its length */
	private readonly threads: { a: number; b: number; long: number; stiff: number }[] = []
	private left = 0

	constructor(private readonly def: ClothDef) {
		const { columns, rows } = def
		const count = (columns + 1) * (rows + 1)
		this.positions = new Float32Array(count * 3)
		this.normals = new Float32Array(count * 3)
		this.uvs = new Float32Array(count * 2)
		this.held = new Uint8Array(count)
		const rings = def.rings ?? columns + 1
		const drawn = def.drawn ?? 1
		const woven = new Float32Array(count * 2)
		for (let row = 0; row <= rows; row++)
			for (let column = 0; column <= columns; column++) {
				const at = this.index(column, row)
				const [u, v] = [column / columns, row / rows]
				const x = (u - 0.5) * def.width
				const y = -v * def.long * (def.foot?.(u) ?? 1)
				woven.set([x, y], at * 2)
				// (between two rings it starts out bent to its face: which way a fold goes is not left to chance)
				const between = Math.abs(Math.sin(u * (rings - 1) * Math.PI))
				this.positions.set([x * drawn, y, -0.02 - between * 0.12], at * 3)
				this.uvs.set([u, v], at * 2)
			}
		for (let ring = 0; ring < rings; ring++) this.held[Math.round((ring / (rings - 1)) * columns)] = 1
		const tie = (a: number, b: number, stiff: number) => {
			const long = Math.hypot(woven[a * 2] - woven[b * 2], woven[a * 2 + 1] - woven[b * 2 + 1])
			this.threads.push({ a, b, long, stiff })
		}
		const indices: number[] = []
		for (let row = 0; row <= rows; row++)
			for (let column = 0; column <= columns; column++) {
				const at = this.index(column, row)
				if (column < columns) tie(at, at + 1, 1)
				if (row < rows) tie(at, this.index(column, row + 1), 1)
				if (column < columns && row < rows) {
					const [right, under, across] = [at + 1, this.index(column, row + 1), this.index(column + 1, row + 1)]
					tie(at, across, 0.4)
					tie(right, under, 0.4)
					indices.push(at, right, across, at, across, under)
				}
				// (a thread over two cells: it bends, and does not crumple)
				if (column < columns - 1) tie(at, at + 2, 0.12)
				if (row < rows - 1) tie(at, this.index(column, row + 2), 0.12)
			}
		this.indices = Uint32Array.from(indices)
		this.before = this.positions.slice()
		this.face()
	}

	private index(column: number, row: number): number {
		return row * (this.def.columns + 1) + column
	}

	/** Lets so many seconds go by, in even steps */
	run(seconds: number, wind: Wind): void {
		this.left = Math.min(this.left + seconds, 0.1 + STEP)
		while (this.left >= STEP) {
			this.left -= STEP
			this.step(wind)
		}
		this.face()
	}

	/** Lets it come to hang as it hangs, before anybody sees it */
	settle(seconds: number, wind: Wind): void {
		for (let left = seconds; left > 0; left -= STEP) this.step(wind)
		this.face()
	}

	/** A hand brushes over it at a place of its face: what is within `reach` goes along, so far */
	brush(at: { x: number; y: number }, by: { x: number; y: number; z: number }, reach = 0.5): void {
		const p = this.positions
		for (let i = 0; i < this.held.length; i++) {
			if (this.held[i]) continue
			const near = 1 - Math.hypot(p[i * 3] - at.x, p[i * 3 + 1] - at.y) / reach
			if (near <= 0) continue
			this.before[i * 3] -= by.x * near
			this.before[i * 3 + 1] -= by.y * near
			this.before[i * 3 + 2] -= by.z * near
		}
	}

	private step(wind: Wind): void {
		this.time += STEP
		const { positions: p, before, normals, held, threads } = this
		const fall = WEIGHT * STEP * STEP
		for (let i = 0; i < held.length; i++) {
			if (held[i]) continue
			const at = i * 3
			const [x, y, z] = [p[at], p[at + 1], p[at + 2]]
			// the wind bears on it as it stands across it: one hanging edge on is let by
			const blows = wind(x, y, this.time)
			const [nx, nz] = [normals[at], normals[at + 2]]
			const push = (blows.x * nx + blows.z * nz) * STEP * STEP
			p[at] = x + (x - before[at]) * KEPT + nx * push
			p[at + 1] = y + (y - before[at + 1]) * KEPT + fall + normals[at + 1] * push
			p[at + 2] = z + (z - before[at + 2]) * KEPT + nz * push
			before[at] = x
			before[at + 1] = y
			before[at + 2] = z
		}
		for (let pull = 0; pull < PULLS; pull++)
			for (const { a, b, long, stiff } of threads) {
				const [ha, hb] = [held[a], held[b]]
				if (ha && hb) continue
				const [ia, ib] = [a * 3, b * 3]
				const [dx, dy, dz] = [p[ib] - p[ia], p[ib + 1] - p[ia + 1], p[ib + 2] - p[ia + 2]]
				const far = Math.hypot(dx, dy, dz) || 1e-6
				const off = ((far - long) / far) * stiff * (ha || hb ? 1 : 0.5)
				if (!ha) {
					p[ia] += dx * off
					p[ia + 1] += dy * off
					p[ia + 2] += dz * off
				}
				if (!hb) {
					p[ib] -= dx * off
					p[ib + 1] -= dy * off
					p[ib + 2] -= dz * off
				}
			}
		const { pole } = this.def
		if (!pole) return
		for (let at = 0; at < p.length; at += 3) {
			if (Math.abs(p[at]) >= pole.radius) continue
			const front = pole.behind - Math.sqrt(pole.radius ** 2 - p[at] ** 2) - 0.012
			if (p[at + 2] > front) p[at + 2] = front
		}
	}

	/** Which way each point faces, of the points round it: to -z where it hangs flat */
	private face(): void {
		const { columns, rows } = this.def
		const { positions: p, normals: n } = this
		for (let row = 0; row <= rows; row++)
			for (let column = 0; column <= columns; column++) {
				const [left, right] = [this.index(Math.max(0, column - 1), row) * 3, this.index(Math.min(columns, column + 1), row) * 3]
				const [over, under] = [this.index(column, Math.max(0, row - 1)) * 3, this.index(column, Math.min(rows, row + 1)) * 3]
				const [ax, ay, az] = [p[right] - p[left], p[right + 1] - p[left + 1], p[right + 2] - p[left + 2]]
				const [bx, by, bz] = [p[under] - p[over], p[under + 1] - p[over + 1], p[under + 2] - p[over + 2]]
				const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
				const far = Math.hypot(x, y, z) || 1
				n.set([x / far, y / far, z / far], this.index(column, row) * 3)
			}
	}
}
