/**
 * How a thing of the scenery comes down (`sceneryChanged`'s `falls`): its model cut where it stands into pieces of
 * itself, held together and moved as one for as long as it still stands, each let go of at its own moment and flown
 * from there as the debris of the units is (`units/debris.ts`). The way it falls is when each is let go and how the
 * whole moves until then:
 *
 * - `crumble`: it shakes, its roof goes in, its walls after, each a little outwards;
 * - `cave`: from its middle outwards, straight down, over longer;
 * - `topple`: the whole tips over on its foot, slowly and then not, some of it breaking off on the way, the rest as it lands;
 * - `slide`: the whole goes off sideways and down, leaning, breaking up as it does;
 * - `sink`: whole, into the ground.
 *
 * The pieces are drawn with the looks of the model they are of. Where debris is off (`most` 0) the whole goes down in one
 * piece. Nothing in the game hears of it: what stands there after is put there by the rules.
 */
import type { MapDoodad, SceneryFall } from '@v12-engine/engine'
import type { Batch, Geometry, Renderer } from '@v12-engine/render'
import { fracture } from '#client/client/fracture'
import { LiteDebris } from '../units/debris'
import type { DrawnModel, DrawnPiece } from './models'
import { placeDoodad } from './place'
import { SWAY_FLOATS } from './sway'

/** Seconds each way takes from its first stone to its last let go, for a thing of three cells or so; the greater take longer */
export const FALL_TIME: Record<SceneryFall, number> = { crumble: 1.1, cave: 2.4, topple: 2.6, slide: 3.2, sink: 2.5 }
/** Sides longer than this are cut in two before the model is broken: a wall is two triangles, and would fall as one */
const LONGEST = 1.1
/** Pieces a thing breaks into by how big it is: so many a cell of the sum of its sides, between the two */
const PIECES = { each: 2.4, least: 14, most: 90 }
/** Pieces of all that falls together: the oldest go first */
const MOST = 420
/** Down, in cells a second a second: a little less than the debris', for what is great looks slow */
const HEAVY = 9

/** A piece still held: how far along the fall it is let go, and its place in the whole */
interface Held {
	batch: Batch
	geometry: Geometry
	matrices: Float32Array
	middle: [number, number, number]
	half: [number, number, number]
	/** The seconds into the fall it is let go */
	at: number
	free: boolean
}

interface Falling {
	how: SceneryFall
	time: number
	age: number
	held: Held[]
	/** What it turns about, or goes from: its foot on the side it falls to */
	foot: [number, number, number]
	/** Which way it falls, one long */
	way: [number, number]
	height: number
	/** How fast it turns over and how far it has */
	angle: number
	turning: number
	/** The model's stands, the whole of it (`sink`, or no debris) */
	whole: boolean
}

export interface SceneryFalls {
	how: SceneryFall
	time?: number
	to?: { readonly x: number; readonly z: number }
	pieces?: number
}

/** A triangle soup of one look of a model where it stands: nine floats a triangle, and what goes with its corners */
interface Soup {
	positions: number[]
	normals: number[]
	uvs?: number[]
	colours?: number[]
}

const mixed = (from: readonly number[], a: number, b: number, size: number, out: number[]) => {
	for (let k = 0; k < size; k++) out.push((from[a + k] + from[b + k]) / 2)
}

/** A look's triangles where the model stands, the long ones cut until none has a side longer than `LONGEST` */
export function soupOf(
	piece: Pick<DrawnPiece, 'positions' | 'normals' | 'uvs' | 'colours' | 'indices'>,
	m: ArrayLike<number>,
	longest = LONGEST
): Soup {
	const { positions, normals, uvs, colours, indices } = piece
	const corner = (v: number): number[] => {
		const [x, y, z] = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]]
		const [a, b, c] = [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]]
		const nx = a * m[0] + b * m[4] + c * m[8]
		const ny = a * m[1] + b * m[5] + c * m[9]
		const nz = a * m[2] + b * m[6] + c * m[10]
		const long = Math.hypot(nx, ny, nz) || 1
		return [
			x * m[0] + y * m[4] + z * m[8] + m[12],
			x * m[1] + y * m[5] + z * m[9] + m[13],
			x * m[2] + y * m[6] + z * m[10] + m[14],
			nx / long,
			ny / long,
			nz / long,
			uvs ? uvs[v * 2] : 0,
			uvs ? uvs[v * 2 + 1] : 0,
			colours ? colours[v * 3] : 0,
			colours ? colours[v * 3 + 1] : 0,
			colours ? colours[v * 3 + 2] : 0
		]
	}
	const out: Soup = { positions: [], normals: [], ...(uvs && { uvs: [] }), ...(colours && { colours: [] }) }
	const long = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
	const put = (a: number[], b: number[], c: number[], depth: number): void => {
		const sides = [long(a, b), long(b, c), long(c, a)]
		const most = Math.max(...sides)
		if (most > longest && depth < 6) {
			const half: number[] = []
			if (most === sides[0]) {
				mixed([...a, ...b], 0, 11, 11, half)
				put(a, half, c, depth + 1)
				put(half, b, c, depth + 1)
			} else if (most === sides[1]) {
				mixed([...b, ...c], 0, 11, 11, half)
				put(a, b, half, depth + 1)
				put(a, half, c, depth + 1)
			} else {
				mixed([...c, ...a], 0, 11, 11, half)
				put(a, b, half, depth + 1)
				put(half, b, c, depth + 1)
			}
			return
		}
		for (const each of [a, b, c]) {
			out.positions.push(each[0], each[1], each[2])
			out.normals.push(each[3], each[4], each[5])
			out.uvs?.push(each[6], each[7])
			out.colours?.push(each[8], each[9], each[10])
		}
	}
	for (let i = 0; i + 2 < indices.length; i += 3) put(corner(indices[i]), corner(indices[i + 1]), corner(indices[i + 2]), 0)
	return out
}

/** The seconds into a fall of `time` a piece is let go: `up` how far up the whole it is, `out` how far from its middle, both 0 to 1 */
export function letGoAt(how: SceneryFall, time: number, up: number, out: number, dice: number): number {
	if (how === 'crumble') return time * (0.12 + 0.6 * (1 - up) + 0.28 * dice)
	if (how === 'cave') return time * (0.12 + 0.55 * out + 0.13 * (1 - up) + 0.2 * dice)
	if (how === 'topple') return dice < 0.22 ? time * (0.35 + dice * 2) : Infinity
	if (how === 'slide') return time * (0.3 + 0.35 * up + 0.35 * dice)
	return Infinity
}

export class FallingScenery {
	private readonly falling: Falling[] = []
	private readonly debris: LiteDebris
	private readonly place = new Float32Array(16)

	constructor(
		private readonly renderer: Renderer,
		private readonly ground: { heightAt(x: number, z: number): number }
	) {
		this.debris = new LiteDebris(undefined, ground, renderer)
		this.debris.most = MOST
	}

	/** Pieces at most, of all that falls together: none, and everything goes down whole */
	get most(): number {
		return this.debris.most
	}
	set most(most: number) {
		this.debris.most = most
	}

	/** Things coming down now, and pieces flying or lying */
	get size(): number {
		return this.falling.length + this.debris.size
	}

	/** A doodad's model comes down from where it stood: what drew it is to be taken away in the same frame */
	fall(doodad: MapDoodad, model: DrawnModel, falls: SceneryFalls, random = Math.random): void {
		const base = this.ground.heightAt(doodad.x, doodad.z)
		placeDoodad(doodad, base, model.size[1], this.place, 0)
		const m = this.place
		const size = [0, 1, 2].map((k) => model.size[k] * Math.abs(doodad.scale[k]))
		const great = Math.max(...size)
		const how = falls.how
		const time = falls.time ?? FALL_TIME[how] * Math.min(2, Math.max(0.8, Math.sqrt(great / 5)))
		const whole = how === 'sink' || this.debris.most <= 0
		const count = whole ? 1 : (falls.pieces ?? Math.min(PIECES.most, Math.max(PIECES.least, Math.round((size[0] + size[1] + size[2]) * PIECES.each))))
		let [dx, dz] = falls.to ? [falls.to.x - doodad.x, falls.to.z - doodad.z] : [0, 0]
		const long = Math.hypot(dx, dz)
		const angle = random() * Math.PI * 2
		;[dx, dz] = long > 0.01 ? [dx / long, dz / long] : [Math.cos(angle), Math.sin(angle)]
		const reach = Math.min(size[0], size[2]) * 0.42
		const held: Held[] = []
		const triangles = model.pieces.reduce((sum, piece) => sum + piece.indices.length, 0)
		for (const piece of model.pieces) {
			// (three floats a corner either way: a plain look's colours, or where a painted one lies on the game's surfaces)
			const soup = soupOf({ ...piece, colours: piece.colours ?? piece.surfaces }, m, whole ? Infinity : LONGEST)
			const share = whole ? 1 : Math.max(1, Math.round((count * piece.indices.length) / triangles))
			for (const each of cut(soup, share, random)) {
				const { half, middle, geometry: made } = each
				const geometry = this.renderer.geometry({
					positions: made.positions,
					normals: made.normals,
					uvs: made.uvs,
					indices: made.indices,
					...((made.colours || piece.sways) && {
						streams: {
							...(made.colours && { [piece.surfaces ? 'surface' : 'colour']: made.colours }),
							...(piece.sways && { sway: new Float32Array((made.positions.length / 3) * SWAY_FLOATS) })
						}
					})
				})
				const matrices = new Float32Array(16)
				matrices.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, middle[0], middle[1], middle[2], 1])
				const batch = this.renderer.batch(geometry, piece.look.material(false), matrices, 1, {
					castsShadows: false,
					moving: true,
					// (what was put out falls dark: `shaders.ts`)
					extra: new Float32Array([(doodad.tint?.[0] ?? 1) * (doodad.light?.on === false ? -1 : 1), doodad.tint?.[1] ?? 1, doodad.tint?.[2] ?? 1, 1])
				})
				const up = Math.min(1, Math.max(0, (middle[1] - base) / Math.max(size[1], 0.1)))
				const out = Math.min(1, Math.hypot(middle[0] - doodad.x, middle[2] - doodad.z) / Math.max(great * 0.6, 0.1))
				held.push({ batch, geometry, matrices, middle, half, at: whole ? Infinity : letGoAt(how, time, up, out, random()), free: false })
			}
		}
		this.falling.push({
			how,
			time,
			age: 0,
			held,
			foot: [doodad.x + dx * reach, base, doodad.z + dz * reach],
			way: [dx, dz],
			height: size[1],
			angle: 0,
			turning: 0.12,
			whole
		})
	}

	frame(dt: number): void {
		if (dt <= 0) return
		for (let i = this.falling.length - 1; i >= 0; i--) if (this.step(this.falling[i], dt)) this.falling.splice(i, 1)
		this.debris.frame(dt)
	}

	/** A step of something coming down: whether all of it is let go */
	private step(fall: Falling, dt: number): boolean {
		fall.age += dt
		const { how, age, time, foot, way, held } = fall
		const along = age / time
		// how the whole moves: turned about its foot, shifted
		let [sx, sy, sz] = [0, 0, 0]
		if (how === 'topple') {
			// a pole falling over, as heavy at its middle
			fall.turning += ((HEAVY * 1.5) / Math.max(fall.height, 2)) * Math.sin(Math.max(fall.angle, 0.06)) * dt * (2.6 / time) ** 2 * 1.6
			fall.angle = Math.min(fall.angle + fall.turning * dt, Math.PI / 2)
		} else if (how === 'slide') {
			fall.angle = 0.75 * Math.min(1, along) ** 2
			fall.turning = (1.5 / time) * Math.min(1, along)
			sx = way[0] * fall.height * 0.7 * along * along
			sz = way[1] * fall.height * 0.7 * along * along
			sy = -fall.height * 0.75 * along * along
		} else if (fall.whole) sy = -fall.height * 1.1 * along * along
		else {
			// what is about to go shakes and settles
			const shakes = 0.045 * Math.min(1, along * 4)
			sx = Math.sin(age * 61) * shakes
			sz = Math.sin(age * 47 + 1) * shakes
			sy = -fall.height * 0.05 * along
		}
		const [sin, cos] = [Math.sin(fall.angle), Math.cos(fall.angle)]
		let left = 0
		for (const piece of held) {
			if (piece.free) continue
			// about the foot: along the way it falls, and up
			const [x, y, z] = [piece.middle[0] - foot[0], piece.middle[1] - foot[1], piece.middle[2] - foot[2]]
			const forth = x * way[0] + z * way[1]
			const aside = [x - forth * way[0], z - forth * way[1]]
			const f = forth * cos + y * sin
			const u = y * cos - forth * sin
			const at: [number, number, number] = [foot[0] + aside[0] + f * way[0] + sx, foot[1] + u + sy, foot[2] + aside[1] + f * way[1] + sz]
			const lands =
				(how === 'topple' || how === 'slide') &&
				age > time * 0.2 &&
				at[1] < this.ground.heightAt(at[0], at[2]) + Math.min(...piece.half) * 0.8 &&
				f > -0.2
			const ends = fall.whole ? age >= time : age >= piece.at || lands || age > time * 2.2 || (how === 'topple' && fall.angle >= Math.PI / 2)
			// turned over about the level line across the way it falls: the axis is (way.z, 0, -way.x)
			const turn: [number, number, number, number] = [
				way[1] * Math.sin(fall.angle / 2),
				0,
				-way[0] * Math.sin(fall.angle / 2),
				Math.cos(fall.angle / 2)
			]
			if (!ends) {
				left++
				matrixOf(turn, at, piece.matrices)
				piece.batch.touch(1)
				continue
			}
			piece.free = true
			if (fall.whole) {
				piece.batch.dispose()
				piece.geometry.dispose()
				continue
			}
			// as fast as the whole was going there, and what it breaks off with
			const w = how === 'topple' || how === 'slide' ? fall.turning : 0
			const loose = how === 'cave' ? 0.35 : how === 'crumble' ? 0.7 : 1
			const out = [at[0] - (foot[0] - way[0]), at[2] - (foot[2] - way[1])]
			const far = Math.hypot(out[0], out[1]) || 1
			const own = () => (Math.random() - 0.5) * 2 * loose
			this.debris.letGo({
				draw: {
					follow: (matrix) => {
						piece.matrices.set(matrix)
						piece.batch.touch(1)
					},
					remove: () => {
						piece.batch.dispose()
						piece.geometry.dispose()
					}
				},
				half: piece.half,
				at,
				velocity: [
					w * u * way[0] * (lands ? 0.45 : 1) + (out[0] / far) * loose * 0.8 + own() * 0.5,
					(lands ? 0.25 : -1) * w * Math.abs(f) + (how === 'crumble' ? 0.4 : 0) + own() * 0.4,
					w * u * way[1] * (lands ? 0.45 : 1) + (out[1] / far) * loose * 0.8 + own() * 0.5
				],
				spin: [way[1] * w + own() * 1.4, own() * 0.8, -way[0] * w + own() * 1.4],
				turn,
				lies: how === 'crumble' ? 4 : 6
			})
		}
		return !left
	}

	dispose(): void {
		for (const { held } of this.falling)
			for (const { batch, geometry, free } of held)
				if (!free) {
					batch.dispose()
					geometry.dispose()
				}
		this.falling.length = 0
		this.debris.dispose()
	}
}

/** A turn (a quaternion) and a place as a matrix */
function matrixOf([x, y, z, w]: readonly number[], at: readonly number[], m: Float32Array): void {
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
	m[12] = at[0]
	m[13] = at[1]
	m[14] = at[2]
	m[15] = 1
}

/** A soup cut into about `count` pieces, each its triangles about its middle, both sides of every one */
function cut(soup: Soup, count: number, random: () => number) {
	const many = Math.floor(soup.positions.length / 9)
	const middles = new Float32Array(many * 3)
	for (let t = 0; t < many; t++)
		for (let k = 0; k < 3; k++) middles[t * 3 + k] = (soup.positions[t * 9 + k] + soup.positions[t * 9 + 3 + k] + soup.positions[t * 9 + 6 + k]) / 3
	const pieceOf = fracture(middles, count, random)
	const lists = new Map<number, number[]>()
	for (let t = 0; t < many; t++) {
		const list = lists.get(pieceOf[t])
		if (list) list.push(t)
		else lists.set(pieceOf[t], [t])
	}
	return [...lists.values()].map((list) => {
		const low = [Infinity, Infinity, Infinity]
		const high = [-Infinity, -Infinity, -Infinity]
		for (const t of list)
			for (let c = 0; c < 9; c++) {
				const value = soup.positions[t * 9 + c]
				if (value < low[c % 3]) low[c % 3] = value
				if (value > high[c % 3]) high[c % 3] = value
			}
		const middle: [number, number, number] = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2]
		const corners = list.length * 3
		const positions = new Float32Array(corners * 6)
		const normals = new Float32Array(corners * 6)
		const uvs = soup.uvs ? new Float32Array(corners * 4) : undefined
		const colours = soup.colours ? new Float32Array(corners * 6) : undefined
		const indices = new Uint32Array(corners * 2)
		list.forEach((t, i) => {
			for (let c = 0; c < 3; c++) {
				const from = t * 3 + c
				const front = i * 3 + c
				const back = corners + front
				for (let k = 0; k < 3; k++) {
					positions[front * 3 + k] = positions[back * 3 + k] = soup.positions[from * 3 + k] - middle[k]
					normals[front * 3 + k] = soup.normals[from * 3 + k]
					normals[back * 3 + k] = -soup.normals[from * 3 + k]
					if (colours) colours[front * 3 + k] = colours[back * 3 + k] = soup.colours![from * 3 + k]
				}
				if (uvs) for (let k = 0; k < 2; k++) uvs[front * 2 + k] = uvs[back * 2 + k] = soup.uvs![from * 2 + k]
				indices[front] = front
				indices[corners + i * 3 + c] = corners + i * 3 + (2 - c)
			}
		})
		const half: [number, number, number] = [
			Math.max((high[0] - low[0]) / 2, 0.02),
			Math.max((high[1] - low[1]) / 2, 0.02),
			Math.max((high[2] - low[2]) / 2, 0.02)
		]
		return { middle, half, geometry: { positions, normals, uvs, colours, indices } }
	})
}
