/**
 * The fog of war as a field of brightness a cell: the CPU half of the client's `FogRenderer` (`client/FogRenderer.ts`),
 * sum for sum, written into a texture a rectangle at a time (the renderer's `fogOfWar`, a byte a cell, which every
 * kind of material reads through the frame's `worldOver`).
 *
 * What the player's team sees of the map (`FogState`) gives each cell a level (seen, seen once, never; beyond the
 * bounds of play as seen once whatever is seen); each cell's target is the mean of its level and its neighbours', so
 * the edges are soft; what is shown eases towards the target, so sight fades in and out instead of popping. The map
 * is cut in squares of `TILE` cells: a change of sight softens, eases and writes the squares it touched only.
 *
 * What the fog hides is hidden by each view (`entity.hidden`); what lies beyond the bounds is the renderer's
 * (`world.beyond`, from `beyondShapeOf`).
 */
import type { FogSettings, FogState, MapEnvironment } from '@v12-engine/engine'
import type { WorldState } from '@v12-engine/render'
import type { FogBeyond, FogBrightness } from '#client/client/FogRenderer'

/** Brightness of the three fog states */
const UNEXPLORED = 0.0
const EXPLORED = 0.42
const VISIBLE = 1

/** The side of the squares the fog is worked out and written by: only those that changed, or are still easing */
const TILE = 32

/** Where the field is written: the renderer's `fogOfWar` (`DataTexture.write`) */
export interface FogTarget {
	write(data: Uint8Array, region?: { x?: number; y?: number; width?: number; height?: number }): void
}

/**
 * The fog's brightness as the rules have it (`FogSettings`): explored ground as black as never seen where nothing is
 * kept (`explored: 'nothing'`), never seen as dim as explored (`mask: 'dim'`); the client's own else
 */
export function fogBrightnessOf(rules: Pick<FogSettings, 'explored' | 'mask'> | undefined): Required<FogBrightness> {
	const explored = rules?.explored === 'nothing' ? UNEXPLORED : EXPLORED
	return { explored, unexplored: rules?.mask === 'dim' ? EXPLORED : UNEXPLORED }
}

/**
 * What the fog draws beyond the bounds of play (`FogBeyond`) of a map's size, bounds and look (`MapEnvironment.beyond`):
 * nothing where it has no bounds. It fades into the colour the map says, else the mist's where it has mist (its ground
 * mist's, its fog's, its sky's: as the mist is coloured), else black
 */
export function beyondOf(
	terrain: { width: number; depth: number; bounds?: FogBeyond['bounds'] },
	environment: MapEnvironment | undefined
): FogBeyond | undefined {
	const { bounds, width, depth } = terrain
	if (!bounds) return undefined
	const look = environment?.beyond
	const mist = environment?.mist && (environment.mist.ground?.color ?? environment.fog?.color ?? environment.sky)
	return {
		bounds,
		width,
		depth,
		color: look?.color ?? mist ?? [0, 0, 0],
		...(look?.brightness !== undefined && { brightness: look.brightness }),
		...(look?.fade !== undefined && { fade: look.fade })
	}
}

/** What is beyond the bounds as the renderer's world takes it (`WorldState.beyond`): the client's `beyondShape` */
export function beyondShapeOf(beyond: FogBeyond | undefined): WorldState['beyond'] {
	if (!beyond) return undefined
	const { bounds, width, depth, color } = beyond
	const [x1, z1] = [bounds.x + bounds.width, bounds.z + bounds.depth]
	return {
		bounds: [bounds.x, bounds.z, x1, z1],
		colour: [color[0], color[1], color[2]],
		margins: [bounds.x, bounds.z, Math.max(width - x1, 0), Math.max(depth - z1, 0)],
		fade: beyond.fade ?? 0
	}
}

/**
 * The fog of war as a field of brightness a cell, softened at its edges and eased in time, written into the
 * renderer's `fogOfWar` a square at a time: the CPU half of the client's `FogRenderer`
 *
 * @beta
 */
export class FogField {
	/** The map's width and depth in cells; the fog's texture is this size */
	readonly width: number
	/** The map's depth in cells */
	readonly depth: number

	private readonly target: Float32Array
	private readonly current: Float32Array
	/** Each cell's brightness before the edges are softened, as last worked out */
	private readonly levels: Float32Array
	private readonly pixels: Uint8Array
	private readonly tilesX: number
	private readonly tilesZ: number
	/** Squares whose levels changed since they were last softened */
	private readonly changed: Uint8Array
	/** Squares still easing towards their target */
	private readonly moving: Uint8Array
	/** A square's pixels laid out on their own, for its write */
	private readonly square = new Uint8Array(TILE * TILE)
	private version = -1
	private settled = false
	private explored = EXPLORED
	private unexplored = UNEXPLORED
	/** What lies beyond the bounds of play (`setBeyond`): none where the whole map is played */
	private beyond?: FogBeyond
	/** How many squares the last `update` wrote, and whether it wrote the whole map in one */
	written = 0
	/** Whether the last `update` wrote the whole map in one write */
	wroteWhole = false

	constructor(
		private source: () => FogState,
		private readonly texture: FogTarget
	) {
		const fog = source()
		this.width = fog.width
		this.depth = fog.depth
		const size = this.width * this.depth
		this.target = new Float32Array(size)
		this.current = new Float32Array(size)
		this.levels = new Float32Array(size)
		this.pixels = new Uint8Array(size)
		this.tilesX = Math.ceil(this.width / TILE)
		this.tilesZ = Math.ceil(this.depth / TILE)
		this.changed = new Uint8Array(this.tilesX * this.tilesZ)
		this.moving = new Uint8Array(this.tilesX * this.tilesZ)
	}

	/** The texture's bytes, a cell each, row by row from z 0: how bright each is drawn */
	get bytes(): Uint8Array {
		return this.pixels
	}

	/** Whether a point is seen now, or was seen once, as the fog of war says: all is, where there is no war */
	at(x: number, z: number, what: 'visible' | 'explored'): boolean {
		const fog = this.source()
		if (fog.revealed) return true
		if (x < 0 || z < 0 || x >= fog.width || z >= fog.depth) return false
		return fog[what][Math.floor(z) * fog.width + Math.floor(x)] > 0
	}

	/** How bright what was seen once (`explored`) and what never was (`unexplored`) are drawn, 0..1 */
	setBrightness(brightness: FogBrightness): void {
		this.explored = brightness.explored ?? EXPLORED
		this.unexplored = brightness.unexplored ?? UNEXPLORED
		this.refresh()
	}

	/**
	 * What lies beyond the part of the map play happens in (`FogBeyond`): as dim as explored ground whatever is seen.
	 * None, `undefined`, for a map that is played all over. Its fade into a colour is the renderer's (`beyondShapeOf`)
	 */
	setBeyond(beyond: FogBeyond | undefined): void {
		this.beyond = beyond
		this.refresh()
	}

	/** Whether a cell is beyond the bounds of play */
	private outside(x: number, z: number): boolean {
		const bounds = this.beyond?.bounds
		return !!bounds && (x < bounds.x || z < bounds.z || x >= bounds.x + bounds.width || z >= bounds.z + bounds.depth)
	}

	/** Marks the squares a changed cell's softening reaches (the cell's and its neighbours') */
	private touch(x: number, z: number): void {
		const { width, depth, tilesX, changed } = this
		const x0 = ((x > 0 ? x - 1 : 0) / TILE) | 0
		const x1 = ((x < width - 1 ? x + 1 : x) / TILE) | 0
		const z0 = ((z > 0 ? z - 1 : 0) / TILE) | 0
		const z1 = ((z < depth - 1 ? z + 1 : z) / TILE) | 0
		changed[z0 * tilesX + x0] = 1
		changed[z0 * tilesX + x1] = 1
		changed[z1 * tilesX + x0] = 1
		changed[z1 * tilesX + x1] = 1
	}

	private rebuildTarget(all: boolean): void {
		const { width, depth, levels, target, explored, unexplored, tilesX, tilesZ, changed, moving } = this
		const cells = this.source()
		const { revealed, visible } = cells
		if (all) changed.fill(1)
		for (let z = 0, i = 0; z < depth; z++) {
			for (let x = 0; x < width; x++, i++) {
				// beyond the bounds of play, as explored ground whatever is seen: scenery, never played in
				const level = this.outside(x, z)
					? (this.beyond!.brightness ?? EXPLORED)
					: revealed || visible[i]
						? VISIBLE
						: cells.explored[i]
							? explored
							: unexplored
				if (levels[i] === level) continue
				levels[i] = level
				if (!all) this.touch(x, z)
			}
		}

		// soften the cell edges, in the squares that changed
		for (let tz = 0; tz < tilesZ; tz++) {
			for (let tx = 0; tx < tilesX; tx++) {
				const tile = tz * tilesX + tx
				if (!changed[tile]) continue
				changed[tile] = 0
				moving[tile] = 1
				const zEnd = Math.min(tz * TILE + TILE, depth)
				const xEnd = Math.min(tx * TILE + TILE, width)
				for (let z = tz * TILE; z < zEnd; z++) {
					for (let x = tx * TILE; x < xEnd; x++) {
						let sum = 0
						let count = 0
						for (let dz = -1; dz <= 1; dz++) {
							const nz = z + dz
							if (nz < 0 || nz >= depth) continue
							for (let dx = -1; dx <= 1; dx++) {
								const nx = x + dx
								if (nx < 0 || nx >= width) continue
								sum += levels[nz * width + nx]
								count++
							}
						}
						target[z * width + x] = sum / count
					}
				}
			}
		}
	}

	/** Brightness at a point, as currently shown */
	brightnessAt(x: number, z: number): number {
		const cx = Math.min(Math.max(Math.floor(x), 0), this.width - 1)
		const cz = Math.min(Math.max(Math.floor(z), 0), this.depth - 1)
		return this.current[cz * this.width + cx]
	}

	/** Makes the next `update` work out the whole map again, after the visibility source changed */
	refresh(): void {
		this.version = -1
	}

	/** Eases the fog's brightness towards the simulation's by `dt` seconds, and works out and writes the squares that changed */
	update(dt: number): void {
		this.written = 0
		this.wroteWhole = false
		const { version } = this.source()
		if (this.version !== version) {
			const all = this.version === -1
			const first = all && !this.settled
			this.version = version
			this.rebuildTarget(all)
			this.settled = false
			if (first) this.current.set(this.target)
		}
		if (this.settled) return

		const { width, depth, current, target, pixels, tilesX, tilesZ, moving } = this
		const ease = 1 - Math.exp(-dt * 7)
		let squares = 0
		for (let tile = 0; tile < moving.length; tile++) squares += moving[tile]
		// every square moving: the whole picture in one write (a rectangle of the texture has no row alignment to mind
		// on the renderer: `queue.writeTexture`, where the client's engine wanted rows of whole words)
		const whole = squares === moving.length
		let still = true
		for (let tz = 0; tz < tilesZ; tz++) {
			for (let tx = 0; tx < tilesX; tx++) {
				const tile = tz * tilesX + tx
				if (!moving[tile]) continue
				const x0 = tx * TILE
				const z0 = tz * TILE
				const xEnd = Math.min(x0 + TILE, width)
				const zEnd = Math.min(z0 + TILE, depth)
				let easing = false
				for (let z = z0; z < zEnd; z++) {
					for (let i = z * width + x0, end = z * width + xEnd; i < end; i++) {
						const difference = target[i] - current[i]
						if (difference !== 0) {
							if (Math.abs(difference) < 0.004) current[i] = target[i]
							else {
								current[i] += difference * ease
								easing = true
							}
						}
						pixels[i] = current[i] * 255
					}
				}
				if (easing) still = false
				else moving[tile] = 0
				if (!whole) this.upload(x0, z0, xEnd - x0, zEnd - z0)
			}
		}
		this.settled = still
		if (whole) {
			this.texture.write(pixels)
			this.wroteWhole = true
		}
	}

	/** Hands a square of the pixels to the texture */
	private upload(x: number, z: number, w: number, h: number): void {
		const { square, pixels, width } = this
		for (let row = 0; row < h; row++) square.set(pixels.subarray((z + row) * width + x, (z + row) * width + x + w), row * w)
		// (the texture takes the bytes as it is told: the square is laid out again for the next)
		this.texture.write(square.subarray(0, w * h), { x, y: z, width: w, height: h })
		this.written++
	}

	/** Lets go of what it read the fog from (the game that ended, whole) */
	dispose(): void {
		this.source = () => NO_FOG
	}
}

/** What a field let go of says of the fog: nothing, of no cell */
const NO_FOG: FogState = { width: 0, depth: 0, version: 0, revealed: true, visible: new Uint8Array(0), explored: new Uint8Array(0) }

export type { FogBeyond, FogBrightness }
