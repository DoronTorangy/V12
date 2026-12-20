/**
 * The lamps: lights at a place with a reach (a torch, a brazier, a spell's flash), a point's or a spot's, none
 * throwing a shadow. Many at once (the sandbox has 204 on its map and up to 24 more from effects), each lighting only
 * what is within its reach, so a pixel is lit by the few that reach it and not by all.
 *
 * How a pixel finds its few (the scheme of Babylon's clustered lights, which the client drew them with): the screen is
 * cut into 64 by 64 tiles, and each tile keeps a bit for every lamp whose sphere covers it; the lamps are in the order
 * of their distance along the view, and each of 16 slices of that distance (logarithmic) keeps the first and the last
 * lamp that reaches into it, so a pixel reads only the bits between those two. Any binning that leaves no lamp out is
 * exact: a lamp's light is nothing at its reach.
 *
 * The binning is done here, on the processor, each frame there is a lamp: 228 lamps are 0.05 to 0.16 ms to bin (the
 * more the more tiles each covers) and 0.05 ms to send, two buffers of 14.6 KB and 128 KB (measured on the ground's
 * page at vsync, `?lamps=228`, the machine at load 4). A compute pass would save the larger buffer's sending and
 * cost a dispatch of 4096 tiles by 228 tests on the card, which is the scarcer of the two here.
 *
 * A lamp is an object the game keeps and writes to (its place, its colour, how bright): adding one puts it in a set
 * and nothing else; no material, shader or draw knows how many there are.
 *
 * The bins are a camera's: the main view has its own (`LampStore.main`), and a side view of the world from another
 * camera one more (`LampStore.bin()`: its two buffers, binned each time the view is drawn), bound by that view's draws.
 */
import { createStorageBuffer, disposeStorageBuffer, type EngineContext, type StorageBuffer, updateStorageBuffer } from '@babylonjs/lite'
import type { Mat4, Vec3 } from './math'
import { LAMP_SLICES, LAMP_TILES, LAMP_WORDS } from './shaders'

/**
 * A lamp as it is added: where it stands, and what is left out taken as said beside each
 *
 * @beta
 */
export interface LampOptions {
	/** Where it stands, in the world */
	position: Vec3
	/** Warm, `[1, 0.78, 0.5]`, where left out */
	colour?: Vec3
	/** How bright: its colour is multiplied by it (1) */
	intensity?: number
	/** How far it lights, in cells: all of its light at the lamp, none at this distance (8) */
	range?: number
	/** How much of its colour its highlights have, on what has highlights (0.25) */
	specular?: number
	/** A spot's way; a point's where left out */
	direction?: Vec3
	/** A spot's whole angle, in radians (0.8) */
	angle?: number
	/** How fast a spot dims away from its middle: the power of the cosine (2) */
	focus?: number
}

/**
 * A lamp: every field written in place by who owns it, read each frame
 *
 * @beta
 */
export interface Lamp {
	/** Where it stands, in the world */
	position: [number, number, number]
	/** Its light's colour */
	colour: [number, number, number]
	/** How bright: its colour is multiplied by it */
	intensity: number
	/** How far it lights, in cells: all of its light at the lamp, none at this distance */
	range: number
	/** How much of its colour its highlights have, on what has highlights */
	specular: number
	/** A spot's way (any length); a point's where left out */
	direction?: [number, number, number]
	/** A spot's whole angle, in radians */
	angle: number
	/** How fast a spot dims away from its middle: the power of the cosine */
	focus: number
	/** Whether it is lit: one that is not costs nothing */
	on: boolean
	/** Taken out for good */
	remove(): void
}

/**
 * The renderer's lamps: lights at a place with a reach, none throwing a shadow, as many at once as `max`
 *
 * @beta
 */
export interface Lamps {
	/** Adds a lamp, lit, and gives it to be written to */
	add(options: LampOptions): Lamp
	/** How many there are, lit or not */
	readonly count: number
	/** How many light at once at most: the nearest along the view where there are more */
	readonly max: number
	/** How many the last frame lit, and what binning them and sending them to the card took, in ms (over the last frames) */
	readonly lit: number
	/** What binning the lamps into the screen's tiles took, in ms (over the last frames) */
	readonly binMs: number
	/** What sending the lamps and their tiles to the card took, in ms (over the last frames) */
	readonly sendMs: number
}

/** @internal The lamps as one camera's draws read them */
export interface LampBin {
	readonly list: StorageBuffer
	readonly tiles: StorageBuffer
	/**
	 * Bins the lamps for a frame's camera and sends them; writes what the frame's uniforms hold of them (`slices`: 32
	 * numbers, the first and last lamp of each slice) and gives how many light, and the slices' scale and bias
	 */
	bin(view: Mat4, projection: Mat4, near: number, far: number, slices: Uint32Array): { count: number; scale: number; bias: number }
	dispose(): void
}

/** @internal What the renderer asks of them */
export interface LampStore {
	readonly lamps: Lamps
	/** The main view's */
	readonly main: LampBin
	/** One more camera's */
	bin(): LampBin
}

/** @internal The lamps of a renderer, made with it */
export function createLamps(engine: EngineContext): LampStore {
	const max = LAMP_WORDS * 32
	const all = new Set<Lamp>()
	// what the main view's last frame lit, and took
	let lit = 0
	let binMs = 0
	let sendMs = 0

	const lamps: Lamps = {
		add(options) {
			const lamp: Lamp = {
				position: [options.position[0], options.position[1], options.position[2]],
				colour: options.colour ? [options.colour[0], options.colour[1], options.colour[2]] : [1, 0.78, 0.5],
				intensity: options.intensity ?? 1,
				range: options.range ?? 8,
				specular: options.specular ?? 0.25,
				direction: options.direction && [options.direction[0], options.direction[1], options.direction[2]],
				angle: options.angle ?? 0.8,
				focus: options.focus ?? 2,
				on: true,
				remove: () => void all.delete(lamp)
			}
			all.add(lamp)
			return lamp
		},
		get count() {
			return all.size
		},
		max,
		get lit() {
			return lit
		},
		get binMs() {
			return binMs
		},
		get sendMs() {
			return sendMs
		}
	}

	const createBin = (own: boolean): LampBin => {
		const data = new Float32Array(max * 16)
		const masks = new Uint32Array(LAMP_TILES * LAMP_TILES * LAMP_WORDS)
		const list = createStorageBuffer(engine, data, 'lamps')
		const tiles = createStorageBuffer(engine, masks, 'lamp tiles')
		// what a frame gathers: each lit lamp, its place in view space and its order along the view
		const found: Lamp[] = []
		const places = new Float32Array(max * 4 * 4)
		const order = new Uint32Array(max * 4)
		let dirty = false
		const bin: LampBin['bin'] = (view, projection, near, far, slices) => {
			const scale = LAMP_SLICES / Math.log(far / near)
			const bias = (-LAMP_SLICES * Math.log(near)) / Math.log(far / near)
			if (all.size === 0) {
				if (own) lit = 0
				return { count: 0, scale, bias }
			}
			const began = performance.now()
			// the lit ones that reach in front of the eye, with their places in view space
			found.length = 0
			for (const lamp of all) {
				if (!lamp.on || lamp.intensity <= 0.001 || lamp.range <= 0) continue
				const [x, y, z] = lamp.position
				const vz = x * view[2] + y * view[6] + z * view[10] + view[14]
				if (vz + lamp.range < near || vz - lamp.range > far) continue
				const at = found.length * 4
				if (at >= places.length) break
				places[at] = x * view[0] + y * view[4] + z * view[8] + view[12]
				places[at + 1] = x * view[1] + y * view[5] + z * view[9] + view[13]
				places[at + 2] = vz
				order[found.length] = found.length
				found.push(lamp)
			}
			// in their order along the view, the nearest `max` of them
			const sorted = order.subarray(0, found.length).sort((a, b) => places[a * 4 + 2] - places[b * 4 + 2])
			const count = Math.min(sorted.length, max)
			for (let s = 0; s < LAMP_SLICES; s++) {
				slices[s * 2] = 1
				slices[s * 2 + 1] = 0
			}
			if (count || dirty) masks.fill(0)
			dirty = count > 0
			const sx = projection[0]
			const sy = projection[5]
			for (let i = 0; i < count; i++) {
				const lamp = found[sorted[i]]
				const at = sorted[i] * 4
				const cx = places[at]
				const cy = places[at + 1]
				const cz = places[at + 2]
				const r = lamp.range
				// what the shader reads of it: its place and reach, its colour as bright as it is and a spot's power, a
				// spot's way and the cosine of half its angle (-1: a point's), its highlights' colour
				const to = i * 16
				const bright = lamp.intensity
				data[to] = lamp.position[0]
				data[to + 1] = lamp.position[1]
				data[to + 2] = lamp.position[2]
				data[to + 3] = r
				data[to + 4] = lamp.colour[0] * bright
				data[to + 5] = lamp.colour[1] * bright
				data[to + 6] = lamp.colour[2] * bright
				data[to + 7] = lamp.focus
				const way = lamp.direction
				if (way) {
					const length = Math.hypot(way[0], way[1], way[2]) || 1
					data[to + 8] = way[0] / length
					data[to + 9] = way[1] / length
					data[to + 10] = way[2] / length
					data[to + 11] = Math.cos(lamp.angle / 2)
				} else data[to + 11] = -1
				data[to + 12] = lamp.colour[0] * bright * lamp.specular
				data[to + 13] = lamp.colour[1] * bright * lamp.specular
				data[to + 14] = lamp.colour[2] * bright * lamp.specular
				// the slices of the view's depth it reaches into
				const low = Math.max(0, Math.min(LAMP_SLICES - 1, Math.floor(Math.log(Math.max(cz - r, near)) * scale + bias)))
				const high = Math.max(0, Math.min(LAMP_SLICES - 1, Math.floor(Math.log(Math.max(cz + r, near)) * scale + bias)))
				for (let s = low; s <= high; s++) {
					if (slices[s * 2] > slices[s * 2 + 1]) slices[s * 2] = i
					slices[s * 2 + 1] = i
				}
				// the tiles its sphere covers: the whole screen where the sphere reaches behind the near plane, else between
				// the lines from the eye that touch it, across and up
				let x0 = -1
				let x1 = 1
				let y0 = -1
				let y1 = 1
				if (cz - r > near) {
					const tx = Math.sqrt(cx * cx + cz * cz - r * r)
					x0 = ((cx * tx - cz * r) / (cz * tx + cx * r)) * sx
					x1 = ((cx * tx + cz * r) / (cz * tx - cx * r)) * sx
					const ty = Math.sqrt(cy * cy + cz * cz - r * r)
					y0 = ((cy * ty - cz * r) / (cz * ty + cy * r)) * sy
					y1 = ((cy * ty + cz * r) / (cz * ty - cy * r)) * sy
				}
				if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) continue
				// (a pixel more each way: the frame is drawn jittered by less than one)
				const pad = 0.004
				const fromX = Math.max(0, Math.floor((x0 * 0.5 + 0.5 - pad) * LAMP_TILES))
				const toX = Math.min(LAMP_TILES - 1, Math.floor((x1 * 0.5 + 0.5 + pad) * LAMP_TILES))
				const fromY = Math.max(0, Math.floor((0.5 - y1 * 0.5 - pad) * LAMP_TILES))
				const toY = Math.min(LAMP_TILES - 1, Math.floor((0.5 - y0 * 0.5 + pad) * LAMP_TILES))
				const word = i >> 5
				const bit = 1 << (i & 31)
				for (let y = fromY; y <= toY; y++) {
					let tile = (y * LAMP_TILES + fromX) * LAMP_WORDS + word
					for (let x = fromX; x <= toX; x++, tile += LAMP_WORDS) masks[tile] |= bit
				}
			}
			const binned = performance.now()
			if (count) {
				updateStorageBuffer(engine, list, data.subarray(0, count * 16))
				updateStorageBuffer(engine, tiles, masks)
			}
			if (own) {
				lit = count
				binMs += (binned - began - binMs) * 0.05
				sendMs += (performance.now() - binned - sendMs) * 0.05
			}
			return { count, scale, bias }
		}
		return {
			list,
			tiles,
			bin,
			dispose() {
				disposeStorageBuffer(list)
				disposeStorageBuffer(tiles)
			}
		}
	}

	return { lamps, main: createBin(true), bin: () => createBin(false) }
}
