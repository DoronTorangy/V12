/**
 * The land that dies as the renderer draws it (`GameView.world.wither`, `client/wither.ts`): the game's layer of cells
 * read into the renderer's `witherField`, eased in time and written a square of the map at a time, as the fog of war is
 * (`FogField`); and the scenery's dead models, put under the living ones as their leaves go and left in their place.
 *
 * The layer is looked through for changes a few times a second and not told of them: what comes from a save, a
 * cinematic, the editor or the rules is the same to it, and a map of 320 by 320 cells takes a tenth of a millisecond.
 */
import { clamp, type MapDoodad } from '@v12-engine/engine'
import type { WitherState } from '@v12-engine/render'
import { WITHER, type WitherDrawn, type WitherLook } from '#client/client/wither'

/** The side of the squares the field is eased and written by */
const TILE = 32
/** Seconds between two looks through the layer */
const LOOK_EVERY = 0.2
/** How dead the land is before a dead model is put under a living one, and before the living one is taken away */
const UNDER = 0.08
const BARE = 0.985
/** What leaves nothing goes somewhere between these, each at its own time, over so many seconds */
const GOES = { from: 0.3, to: 0.8, over: 2 }
/** Seconds the picture's mood takes most of its way */
const MOOD_OVER = 0.9
/** The dead models' ids are the living ones' and this: no doodad of a map comes near it */
const DEAD_IDS = 1_500_000_000

/** Where the field is written: the renderer's `witherField` (`DataTexture.write`), four bytes a cell */
export interface WitherTarget {
	write(data: Uint8Array, region?: { x?: number; y?: number; width?: number; height?: number }): void
}

/** The ground the field lies over: its size, its cells, how high it is */
export interface WitherGround {
	readonly width: number
	readonly depth: number
	readonly cells: Readonly<Record<string, Uint8Array | undefined>>
	heightAt(x: number, z: number): number
}

/** What the scenery is changed through as it dies: the world's `SceneryView` */
export interface WitherScenery {
	add(doodad: MapDoodad): void
	remove(id: number): void
	/** How much of one is drawn, 1 to 0, as it crumbles */
	seeThrough?(id: number, share: number): void
}

interface Dying {
	readonly doodad: MapDoodad
	/** What stands in its place: nothing for what crumbles away */
	readonly dead: MapDoodad | undefined
	readonly cell: number
	/** For what crumbles: how dead the land is when it does, and how much of it is left while it does so */
	readonly goes: number
	left?: number
	/** Whether the dead model stands, and whether the living one does */
	under: boolean
	living: boolean
}

export class WitherView {
	/** What the renderer's world is given (`WorldState.wither`) */
	readonly state: WitherState
	private readonly width: number
	private readonly depth: number
	private readonly tilesX: number
	private readonly tilesZ: number
	/** The layer as it was last looked through */
	private readonly seen: Uint8Array
	/** How dead and how fed each cell is to be, and how it is shown now */
	private readonly toDead: Float32Array
	private readonly toFed: Float32Array
	private readonly dead: Float32Array
	private readonly fed: Float32Array
	private readonly pixels: Uint8Array
	private readonly square = new Uint8Array(TILE * TILE * 4)
	private readonly moving: Uint8Array
	/** Each value of the layer as dead and as fed */
	private readonly deadOf = new Float32Array(256)
	private readonly fedOf = new Float32Array(256)
	private readonly dying = new Map<number, Dying>()
	private readonly crumbling = new Set<Dying>()
	private wait = 0
	private toMood = 0
	private laid = false
	/** How many cells are dead, or are to be */
	private deadCells = 0
	/** How many squares the last frame wrote */
	written = 0
	/** For the minimap (`WitherDrawn`): nothing where the look leaves it as it was */
	readonly drawn?: WitherDrawn

	constructor(
		readonly look: WitherLook,
		private readonly ground: WitherGround,
		private readonly texture: WitherTarget,
		private readonly tileset: () => readonly string[],
		private readonly scenery?: () => WitherScenery | undefined
	) {
		const { width, depth } = ground
		this.width = width
		this.depth = depth
		const size = width * depth
		this.tilesX = Math.ceil(width / TILE)
		this.tilesZ = Math.ceil(depth / TILE)
		this.seen = new Uint8Array(size)
		this.toDead = new Float32Array(size)
		this.toFed = new Float32Array(size)
		this.dead = new Float32Array(size)
		this.fed = new Float32Array(size)
		this.pixels = new Uint8Array(size * 4)
		this.moving = new Uint8Array(this.tilesX * this.tilesZ)
		for (let value = 0; value < 256; value++) {
			this.deadOf[value] = clamp(look.dead ? look.dead(value) : value / 255, 0, 1)
			this.fedOf[value] = this.deadOf[value] > 0 ? clamp(look.fed ? look.fed(value) : 1, 0, 1) : 0
		}
		const { mist } = look
		const said = mist === false ? undefined : { ...WITHER.mist, ...mist }
		this.state = {
			time: 0,
			heights: [0, 1],
			drain: { light: [...(look.drain?.light ?? WITHER.light)], much: look.drain?.much ?? WITHER.drained },
			leaf: [...(look.leaf ?? WITHER.leaf)],
			edge: { colour: [...(look.edge?.color ?? WITHER.edge)], much: look.edge?.much ?? WITHER.glow },
			...(said && { mist: { height: said.height, density: said.density, colour: [...said.color], wisp: said.wisp, drift: [0, 0] } })
		}
		if (look.map !== false) this.drawn = { dead: this.dead, fed: this.fed, moved: 1, look: { ...WITHER.map, ...look.map } }
		this.measure()
	}

	/** Whether there is anything of it to draw: every pixel of the world looks for it while there is, so what draws it is told of none while nothing is dead */
	get shows(): boolean {
		return this.deadCells > 0 || !!this.state.mood || this.moving.includes(1)
	}

	/** How dead a point is as it is shown now, 0 to 1 */
	at(x: number, z: number): number {
		if (!(x >= 0 && z >= 0 && x < this.width && z < this.depth)) return 0
		return this.dead[Math.floor(z) * this.width + Math.floor(x)]
	}

	/** And how much of that is fed still */
	fedAt(x: number, z: number): number {
		if (!(x >= 0 && z >= 0 && x < this.width && z < this.depth)) return 0
		return this.fed[Math.floor(z) * this.width + Math.floor(x)]
	}

	/** The ground's heights read again, of an area or of all of it, and written with the rest of the field there */
	measure(area?: { x: number; z: number; width: number; depth: number }): void {
		const { width, depth, ground, pixels, state } = this
		if (area) {
			const x0 = Math.max(0, Math.floor(area.x) - 1)
			const z0 = Math.max(0, Math.floor(area.z) - 1)
			const x1 = Math.min(width, Math.ceil(area.x + area.width) + 1)
			const z1 = Math.min(depth, Math.ceil(area.z + area.depth) + 1)
			const [low, high] = state.heights
			let within = true
			for (let z = z0; z < z1 && within; z++)
				for (let x = x0; x < x1; x++) {
					const height = ground.heightAt(x + 0.5, z + 0.5)
					if (height < low || height > high) within = false
					pixels[(z * width + x) * 4 + 2] = Math.min(255, Math.max(0, Math.round(((height - low) / (high - low)) * 255)))
				}
			if (within) {
				for (let tz = (z0 / TILE) | 0; tz * TILE < z1; tz++)
					for (let tx = (x0 / TILE) | 0; tx * TILE < x1; tx++) this.moving[tz * this.tilesX + tx] = 1
				return
			}
		}
		let low = Infinity
		let high = -Infinity
		const heights = new Float32Array(width * depth)
		for (let z = 0, i = 0; z < depth; z++)
			for (let x = 0; x < width; x++, i++) {
				const height = (heights[i] = ground.heightAt(x + 0.5, z + 0.5))
				if (height < low) low = height
				if (height > high) high = height
			}
		if (!Number.isFinite(low)) return
		state.heights = [low, Math.max(high, low + 0.01)]
		const span = state.heights[1] - low
		for (let i = 0; i < heights.length; i++) pixels[i * 4 + 2] = Math.round(((heights[i] - low) / span) * 255)
		this.texture.write(pixels)
	}

	/** The scenery of the map as it is to be drawn: what is dead already in the place of what lived. The view keeps
	 * what may still die and changes it as it does */
	stand(doodads: readonly MapDoodad[]): MapDoodad[] {
		const models = this.look.scenery
		this.dying.clear()
		this.crumbling.clear()
		if (!models) return [...doodads]
		if (!this.laid) this.lookThrough()
		return doodads.flatMap((doodad) => this.put(doodad))
	}

	/** One doodad come, or changed, while the game runs: what of it is to be drawn */
	put(doodad: MapDoodad): MapDoodad[] {
		const model = this.look.scenery?.[doodad.model]
		this.dying.delete(doodad.id)
		if (model === undefined || doodad.x < 0 || doodad.z < 0 || doodad.x >= this.width || doodad.z >= this.depth) return [doodad]
		const cell = Math.floor(doodad.z) * this.width + Math.floor(doodad.x)
		const dead = model === false ? undefined : { ...doodad, id: DEAD_IDS + doodad.id, model, name: undefined }
		const goes = model === false ? GOES.from + (GOES.to - GOES.from) * ((doodad.id * 0.618034) % 1) : BARE
		const dying: Dying = { doodad, dead, cell, goes, under: !!dead && this.dead[cell] > UNDER, living: this.dead[cell] < goes }
		this.dying.set(doodad.id, dying)
		return [...(dying.living ? [doodad] : []), ...(dying.under && dead ? [dead] : [])]
	}

	/** One taken away: its dead model's id, which is to go with it, where it has one */
	take(id: number): number | undefined {
		const dying = this.dying.get(id)
		if (!dying) return undefined
		this.dying.delete(id)
		this.crumbling.delete(dying)
		return dying.dead?.id
	}

	/** How dead the land about a point is as it is shown now, 0 to 1: what the picture's mood goes by */
	about(x: number, z: number, radius = 15): number {
		let sum = 0
		let count = 0
		for (let dz = -radius; dz <= radius; dz += 3)
			for (let dx = -radius; dx <= radius; dx += 3)
				if (dx * dx + dz * dz <= radius * radius) {
					sum += this.at(x + dx, z + dz)
					count++
				}
		return sum / count
	}

	/**
	 * A frame: the layer looked through as its time comes, what changed eased by `dt` seconds and written, the mist
	 * drifted. `focus` is what the camera looks at: over dead land the whole picture loses some of its colour
	 */
	frame(dt: number, light = 1, focus?: { readonly x: number; readonly z: number }): void {
		const { state } = this
		state.time += dt
		const tiles = this.tileset()
		const layerOf = (id: string | undefined) => (id === undefined ? -1 : tiles.indexOf(id) + 1 || -1)
		const dead = layerOf(this.look.ground)
		if (state.ground?.dead !== dead) state.ground = { dead, scar: this.look.scar === undefined ? -1 : layerOf(this.look.scar) }
		if (state.mist) {
			const said = this.look.mist || undefined
			const by = (said?.drift ?? WITHER.mist.drift) * dt
			state.mist.drift = [state.mist.drift[0] + by, state.mist.drift[1] + by * 0.37]
			const colour = said?.color ?? WITHER.mist.color
			// (mist is lit by the day as the rest is: at night it does not shine)
			const lit = 0.25 + 0.75 * Math.min(1, Math.max(0, light))
			state.mist.colour = [colour[0] * lit, colour[1] * lit, colour[2] * lit]
		}
		this.written = 0
		this.wait -= dt
		if (this.wait <= 0) {
			this.wait = LOOK_EVERY
			this.lookThrough()
			this.change()
			if (focus) this.toMood = this.about(focus.x, focus.z) * (this.look.mood ?? WITHER.mood)
		}
		const mood = state.mood ?? 0
		state.mood = Math.abs(this.toMood - mood) < 0.001 ? this.toMood : mood + (this.toMood - mood) * (1 - Math.exp(-dt / MOOD_OVER))
		this.crumble(dt)
		this.step(dt)
	}

	/** The layer looked through: what changed since is on its way */
	private lookThrough(): void {
		const cells = this.ground.cells[this.look.layer]
		const { seen, width, tilesX, moving } = this
		if (cells && cells.length === seen.length)
			for (let i = 0; i < cells.length; i++) {
				if (cells[i] === seen[i]) continue
				const value = (seen[i] = cells[i])
				this.deadCells += Number(this.deadOf[value] > 0) - Number(this.toDead[i] > 0)
				this.toDead[i] = this.deadOf[value]
				this.toFed[i] = this.fedOf[value]
				const x = i % width
				moving[(((i - x) / width / TILE) | 0) * tilesX + ((x / TILE) | 0)] = 1
			}
		// what the map begins with is there at once
		if (!this.laid) {
			this.laid = true
			this.dead.set(this.toDead)
			this.fed.set(this.toFed)
		}
	}

	private step(dt: number): void {
		const { width, depth, dead, fed, toDead, toFed, pixels, moving, tilesX, tilesZ } = this
		const by = 1 - Math.exp((-dt * 3) / Math.max(this.look.ease ?? WITHER.ease, 0.01))
		for (let tz = 0; tz < tilesZ; tz++)
			for (let tx = 0; tx < tilesX; tx++) {
				const tile = tz * tilesX + tx
				if (!moving[tile]) continue
				let easing = false
				const x0 = tx * TILE
				const z0 = tz * TILE
				const x1 = Math.min(x0 + TILE, width)
				const z1 = Math.min(z0 + TILE, depth)
				let to = 0
				for (let z = z0; z < z1; z++)
					for (let i = z * width + x0, end = z * width + x1; i < end; i++, to += 4) {
						const more = toDead[i] - dead[i]
						const feeds = toFed[i] - fed[i]
						if (more !== 0) {
							if (Math.abs(more) < 0.003) dead[i] = toDead[i]
							else {
								dead[i] += more * by
								easing = true
							}
						}
						if (feeds !== 0) {
							if (Math.abs(feeds) < 0.003) fed[i] = toFed[i]
							else {
								fed[i] += feeds * by * 0.5
								easing = true
							}
						}
						pixels[i * 4] = this.square[to] = Math.round(dead[i] * 255)
						pixels[i * 4 + 1] = this.square[to + 1] = Math.round(fed[i] * 255)
						this.square[to + 2] = pixels[i * 4 + 2]
						this.square[to + 3] = 0
					}
				if (!easing) moving[tile] = 0
				this.texture.write(this.square.subarray(0, to), { x: x0, y: z0, width: x1 - x0, height: z1 - z0 })
				this.written++
			}
		if (this.written && this.drawn) this.drawn.moved++
	}

	/** The scenery as the land under it is now: dead models put under what loses its leaves, bare trees left alone */
	private change(): void {
		const scenery = this.scenery?.()
		if (!scenery) return
		for (const each of this.dying.values()) {
			const dead = this.dead[each.cell]
			if (each.dead && !each.under && dead > UNDER) {
				each.under = true
				scenery.add(each.dead)
			} else if (each.dead && each.under && dead < UNDER / 2) {
				each.under = false
				scenery.remove(each.dead.id)
			}
			if (each.living && dead >= each.goes) {
				each.living = false
				if (each.dead || !scenery.seeThrough) scenery.remove(each.doodad.id)
				else {
					each.left = 1
					this.crumbling.add(each)
				}
			} else if (!each.living && dead < each.goes - 0.05) {
				each.living = true
				if (this.crumbling.delete(each)) scenery.seeThrough?.(each.doodad.id, 1)
				else scenery.add(each.doodad)
			}
		}
	}

	/** What leaves nothing goes a little every frame, and then it is taken away */
	private crumble(dt: number): void {
		const scenery = this.crumbling.size ? this.scenery?.() : undefined
		if (!scenery) return
		for (const each of this.crumbling) {
			each.left = (each.left ?? 1) - dt / GOES.over
			if (each.left > 0) scenery.seeThrough?.(each.doodad.id, each.left)
			else {
				this.crumbling.delete(each)
				scenery.remove(each.doodad.id)
			}
		}
	}
}
