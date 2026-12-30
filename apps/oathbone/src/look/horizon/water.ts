/**
 * The map's own water and the sea past its edge, drawn whole by the game as one (the engine's is made clear: `unseenWater` of
 * `settings.ts`). Three things: the sheet the water is drawn on (`seaSheet.ts`, `seaShader.ts`), the ground by it, dark and wet,
 * and what the shader reads of the map (`WaterSurface`), written again where a tide or a dug ditch changes it
 */
import { loadTurn, RIPPLE_SIZE, ripplePicture } from '@v12-engine/client'
import type { CellRect, Terrain } from '@v12-engine/engine'
import type { Batch, DataTexture, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/render'
import { flood } from './flood'
import { FloodFront } from './floodFront'
import { Overwash } from './overwash'
import { LIE, SEA_BINDINGS, seaShader, seaVelocity, SEEING_BINDINGS } from './seaShader'
import { SeaSpray, type Struck } from './seaSpray'
import { COARSE, FINE, seaSheet } from './seaSheet'
import { AIR, IDENTITY } from './shading'
import { type Box, join, pieces, WaterSurface } from './waterSurface'
import { Wreckage } from './wreckage'

/** How many cells across a part of the map is whose wet ground is one mesh */
const PART = 32
/** How often the shores are worked out again while a tide comes in, in seconds: the waves can be that late */
const SHORES_EVERY = 3
/** Ground that rises more than this within a cell is a cliff's: it is not drawn wet */
const STEEP = 1.2
/** Ground this high over the water by it is dry, whatever washes up */
const DRY = 1.1
/** From this much of the effects on (the quality's), what stands behind the water is read for each pixel, and its mesh is fine */
const SEEING_FROM = 0.6

/** The ground by the water, dark and glossy with it: drawn on the ground itself, a hair nearer to the eye */
export const BANK = /* wgsl */ `
${AIR}
${LIE}
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f }
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	return Out(frame.viewProjection * vec4f(position, 1.0), position);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let lie = lieAt(in.at.xz);
	if (lie.dry > 0.5) { discard; }
	let river = smoothstep(0.15, 0.6, length(lie.flow));
	let over = in.at.y - lie.level;
	let ragged = noiseAt(in.at.xz * 0.09, 0.0).g - 0.5;
	// as high as the waves come it is wet, and shines where one has just drawn back
	let reach = 0.07 + far.surf.z * far.deep.w * lie.surf * (1.0 - river) * 0.95;
	let wet = smoothstep(reach * 1.25 + 0.05, reach * 0.55, over + ragged * (0.08 + reach * 0.3));
	let breaker = breakerAt(in.at.xz, lie.shore, lie.surf);
	let fresh = wet * smoothstep(0.4, 0.0, over - breaker.wash) * far.deep.w * lie.surf * (1.0 - river);
	let way = normalize(in.at - frame.eye.xyz);
	let shine = fresh * pow(1.0 - max(-way.y, 0.0), 2.5) * 0.75;
	let dark = wet * 0.46 * worldHazeShare(distance(in.at, frame.eye.xyz));
	let colour = mix(vec3f(0.05, 0.045, 0.04), min(airColour(reflect(way, vec3f(0.0, 1.0, 0.0))), vec3f(0.85)), shine);
	return vec4f(shaded(colour, in.at), max(dark, shine * 0.6));
}
`

/** A kind of material for each way of drawing the water */
const kind = (name: string, source: string, velocity?: string): MaterialKind => ({
	name,
	streams: [],
	copyFloats: () => 0,
	view: () => source,
	cascade: () => undefined,
	layer: (_, layer) => (layer === 'velocity' ? velocity : undefined)
})
const BANK_KIND = kind('oathbone wet ground', BANK)
const FINE_KIND = kind('oathbone water', seaShader(FINE.half, FINE.spacing, true), seaVelocity(FINE.half, FINE.spacing))
const COARSE_KIND = kind('oathbone water, coarse', seaShader(COARSE.half, COARSE.spacing, false))

interface Drawn {
	geometry: Geometry
	batch: Batch
}

export class MapWater {
	private bank!: Material
	private sheet?: Drawn
	private spray?: SeaSpray
	private wreckage?: Wreckage
	private overwash?: Overwash
	private front?: FloodFront
	private seconds = 0
	/** What stands in the sea and is struck by it, besides the shore: told by who knows (`seaPlay.ts`) */
	private rocks: readonly { x: number; z: number; radius: number }[] = []
	private readonly parts = new Map<number, Drawn>()
	private readonly surface: WaterSurface
	private ripples?: DataTexture
	private lies?: DataTexture
	private flows?: DataTexture
	private behind?: unknown
	/** How far along the flood's way each vertex is, and of which flood that is */
	private along?: Float32Array
	private floods = 0
	/** Where the ground or the water changed since its depths were worked out, and since its shores were */
	private changed: Box[] = []
	private moved: Box[] = []
	/** What is being worked out just now, a step a frame */
	private work?: Generator<void>
	/** Seconds since the shores were worked out */
	private since = 0
	/** The parts that are not drawn as they are yet */
	private readonly waiting = new Set<number>()
	private seeing = true
	private disposed = false

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		private readonly resources: Record<string, unknown>
	) {
		this.surface = new WaterSurface(terrain)
		this.surface.bake()
		this.surface.settle()
		void this.start()
	}

	private async start(): Promise<void> {
		const { renderer, terrain } = this
		const { vertsX: width, vertsZ: height } = terrain
		const [ripples, lies, flows, behind] = await Promise.all([
			renderer.texture({ width: RIPPLE_SIZE, height: RIPPLE_SIZE, format: 'rgba8unorm', mips: true, label: 'ripples' }),
			renderer.texture({ width, height, format: 'rgba32float', label: 'how the water lies' }),
			renderer.texture({ width, height, format: 'rgba8unorm', label: 'how the water flows' }),
			renderer.behind()
		])
		await loadTurn()
		if (this.disposed) return [ripples, lies, flows].forEach((texture) => texture.dispose())
		ripples.write(ripplePicture())
		ripples.mips()
		Object.assign(this, { ripples, lies, flows, behind })
		this.tell(this.surface.all)
		// (after the engine's own, 0, and before whatever else is seen through)
		this.bank = this.material(BANK_KIND, 0.4)
		for (const part of this.partsIn(this.surface.all)) this.make(part)
		this.lay()
		const all = { ...this.resources, ripples: ripples.resource, seaField: lies.resource, seaFlow: flows.resource }
		this.spray = new SeaSpray(renderer, (x, z) => terrain.heights[Math.round(z) * terrain.vertsX + Math.round(x)], { ...all, behind })
		this.front = new FloodFront(renderer, all)
		this.overwash = new Overwash(renderer, terrain, all)
		this.strike()
		this.wreckage = new Wreckage(renderer, terrain, this.resources)
	}

	/** What stands in the sea, from now on */
	stand(rocks: readonly { x: number; z: number; radius: number }[]): void {
		this.rocks = rocks
		if (this.spray) this.strike()
	}

	private strike(): void {
		const places = this.struck()
		this.spray!.strike(places)
		this.overwash!.strike(places)
	}

	/** Where the sea strikes something steep: its cliffs and quays, and what stands in it */
	private struck(): Struck[] {
		const { vertsX, vertsZ, heights } = this.terrain
		const { exposed, levels, field } = this.surface
		const places: Struck[] = []
		for (let z = 2; z < vertsZ - 2; z++) {
			for (let x = 2 + (z % 2); x < vertsX - 2; x += 2) {
				const i = z * vertsX + x
				if (exposed[i] < 0.6 || field!.distance[i] <= 0 || field!.distance[i] > 1.5) continue
				// (towards the higher ground, and away from it)
				const wayX = heights[i - 2] - heights[i + 2]
				const wayZ = heights[i - 2 * vertsX] - heights[i + 2 * vertsX]
				const steep = Math.hypot(wayX, wayZ)
				if (steep < 1.6) continue
				places.push({ x: x - wayX / steep / 2, y: levels[i], z: z - wayZ / steep / 2, wayX: wayX / steep, wayZ: wayZ / steep, size: 1.4 })
			}
		}
		for (const { x, z, radius } of this.rocks) {
			const i = Math.min(Math.max(Math.round(z), 0), vertsZ - 1) * vertsX + Math.min(Math.max(Math.round(x), 0), vertsX - 1)
			if (exposed[i] < 0.6 || levels[i] - heights[i] < 0.3) continue
			for (let k = 0; k < 4; k++) {
				const [wayX, wayZ] = [Math.sin(x + k * 1.57), Math.cos(x + k * 1.57)]
				places.push({ x: x + wayX * radius, y: levels[i], z: z + wayZ * radius, wayX, wayZ, size: radius })
			}
		}
		return places
	}

	private material(of: MaterialKind, order: number): Material {
		const seeing = of === FINE_KIND
		const resources = {
			...this.resources,
			ripples: this.ripples!.resource,
			seaField: this.lies!.resource,
			seaFlow: this.flows!.resource,
			...(seeing && { behind: this.behind })
		}
		return this.renderer.kindMaterial(of, {
			bindings: seeing ? SEEING_BINDINGS : SEA_BINDINGS,
			resources,
			backFaceCulling: false,
			blend: true,
			order
		})
	}

	/** The sheet, as fine as the quality has it */
	private lay(): void {
		if (!this.lies) return
		this.drop(this.sheet)
		const geometry = seaSheet(this.renderer, this.seeing ? FINE : COARSE)
		const material = this.material(this.seeing ? FINE_KIND : COARSE_KIND, 0.5)
		this.sheet = { geometry, batch: this.renderer.batch(geometry, material, new Float32Array(IDENTITY), 1, { velocity: this.seeing }) }
	}

	/** How much detail the quality allows, 0 to 1 */
	setDetail(amount: number): void {
		const seeing = amount >= SEEING_FROM
		if (seeing === this.seeing) return
		this.seeing = seeing
		this.lay()
	}

	/**
	 * The ground or its water changed, in these cells or anywhere: drawn so over the next frames. Nothing is done where that is
	 * nothing to the water: a tile was painted, a house fell, a cell was opened or shut
	 */
	groundChanged(area?: CellRect): void {
		const { vertsX, vertsZ } = this.terrain
		const { x, z, width, depth } = area ?? { x: 0, z: 0, width: vertsX, depth: vertsZ }
		const box = { x0: x, z0: z, x1: Math.min(x + width + 1, vertsX), z1: Math.min(z + depth + 1, vertsZ) }
		for (const news of this.surface.news(box)) {
			this.changed = join(this.changed, news)
			this.moved = join(this.moved, news)
		}
	}

	/** How high its waves are, in cells (`Sea.height`): low water does not run on into its banks */
	waves(height: number): void {
		const runsOn = height > 0.3
		if (runsOn === this.surface.runsOn) return
		this.surface.runsOn = runsOn
		if (this.lies) this.tell(this.surface.all)
	}

	/** Every frame: a little of what is still to do, so that a rising tide never holds a frame up */
	frame(dt: number): void {
		this.since += dt
		this.seconds += dt
		if (!this.lies) return
		this.spray?.frame()
		this.front?.frame()
		this.wreckage?.frame(this.seconds)
		// (where it was a frame ago is another place every frame)
		if (this.seeing) this.sheet?.batch.animated()
		if (this.floods !== flood.version) {
			this.floods = flood.version
			this.along = flood.look && flood.field(this.terrain.vertsX, this.terrain.vertsZ)
			this.tell(this.surface.all)
			return
		}
		const [next] = this.waiting
		if (next !== undefined) {
			this.waiting.delete(next)
			this.tell(this.cornersOf(next))
			this.make(next)
		} else if (this.work) {
			if (this.work.next().done) this.work = undefined
		} else if (this.changed.length && !flood.rising) {
			this.work = this.settling(this.changed)
			this.changed = []
		} else if (this.moved.length && this.since > SHORES_EVERY) {
			this.work = this.shoring(this.moved)
			this.moved = []
			this.since = 0
		}
	}

	private *settling(changed: readonly Box[]): Generator<void> {
		const all: Box[] = []
		for (const box of pieces(changed)) {
			all.push(this.surface.settle(box))
			yield
		}
		for (const box of all) this.wait(box)
	}

	private *shoring(moved: readonly Box[]): Generator<void> {
		const all: Box[] = []
		yield* this.surface.baking(moved, all)
		for (const box of all) this.wait(box)
	}

	private wait(box: Box): void {
		for (const part of this.partsIn(box)) this.waiting.add(part)
	}

	/** The vertices of a part, each of the map's in one alone: the last ones have the map's edge too */
	private cornersOf(part: number): Box {
		const { width, depth, vertsX, vertsZ } = this.terrain
		const across = Math.ceil(width / PART)
		const [x0, z0] = [(part % across) * PART, Math.floor(part / across) * PART]
		return { x0, z0, x1: x0 + PART >= width ? vertsX : x0 + PART, z1: z0 + PART >= depth ? vertsZ : z0 + PART }
	}

	/** Writes how the water lies in a box into what the shader reads */
	private tell(box: Box): void {
		const { surface, terrain, along } = this
		const lie = surface.lie(box)
		const region = { x: box.x0, y: box.z0, width: box.x1 - box.x0, height: box.z1 - box.z0 }
		const how = new Uint8Array(region.width * region.height * 4)
		let at = 0
		for (let z = box.z0; z < box.z1; z++) {
			for (let x = box.x0; x < box.x1; x++, at += 4) {
				const i = z * terrain.vertsX + x
				const open = Math.round(surface.exposed[i] * 255)
				const [flowX, flowZ] = surface.flowAt(i)
				how.set([Math.round(flowX * 127 + 128), Math.round(flowZ * 127 + 128), open, Math.round(lie[at + 3] * 255)], at)
				lie[at + 3] = along?.[i] ?? 0
			}
		}
		this.lies!.write(lie, region)
		this.flows!.write(how, region)
	}

	/** The parts of the map with any of these vertices */
	private *partsIn({ x0, z0, x1, z1 }: Box): Generator<number> {
		const { width, depth } = this.terrain
		const across = Math.ceil(width / PART)
		for (let pz = Math.floor(Math.min(z0, depth - 1) / PART); pz * PART < Math.min(z1, depth); pz++) {
			for (let px = Math.floor(Math.min(x0, width - 1) / PART); px * PART < Math.min(x1, width); px++) yield pz * across + px
		}
	}

	/** The wet ground of a part */
	private make(part: number): void {
		this.drop(this.parts.get(part))
		this.parts.delete(part)
		const { width, depth, vertsX, heights } = this.terrain
		const across = Math.ceil(width / PART)
		const [x0, z0] = [(part % across) * PART, Math.floor(part / across) * PART]
		const [positions, indices]: number[][] = [[], []]
		const known = new Map<number, number>()
		const corner = (x: number, z: number) => {
			const i = z * vertsX + x
			let at = known.get(i)
			if (at === undefined) {
				known.set(i, (at = known.size))
				positions.push(x, heights[i] + 0.03, z)
			}
			return at
		}
		for (let z = z0; z < Math.min(z0 + PART, depth); z++) {
			for (let x = x0; x < Math.min(x0 + PART, width); x++) {
				if (!this.isBank(x, z)) continue
				const [a, b, c, d] = [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)]
				indices.push(a, b, c, b, d, c)
			}
		}
		if (!indices.length) return
		const geometry = this.renderer.geometry({ positions: new Float32Array(positions), indices: new Uint32Array(indices) })
		this.parts.set(part, { geometry, batch: this.renderer.batch(geometry, this.bank, new Float32Array(IDENTITY), 1) })
	}

	/** Whether a cell has ground a little out of the water near it, and no cliff */
	private isBank(x: number, z: number): boolean {
		const { vertsX, heights } = this.terrain
		const { levels, field } = this.surface
		const { distance } = field!
		const first = z * vertsX + x
		// (most of a map is nowhere near water: that is told first, and makes nothing)
		const by = (corner: number) => this.surface.near(corner) < 9 && distance[corner] < 3
		if (!by(first) && !by(first + 1) && !by(first + vertsX) && !by(first + vertsX + 1)) return false
		const corners = [first, first + 1, first + vertsX, first + vertsX + 1]
		const ground = corners.map((corner) => heights[corner])
		const over = corners.map((corner, i) => ground[i] - levels[corner])
		return over.some((high) => high > 0) && Math.min(...over.map(Math.abs)) < DRY && Math.max(...ground) - Math.min(...ground) < STEEP
	}

	private drop(drawn?: Drawn): void {
		drawn?.batch.dispose()
		drawn?.geometry.dispose()
	}

	dispose(): void {
		this.disposed = true
		for (const part of this.parts.values()) this.drop(part)
		this.parts.clear()
		this.drop(this.sheet)
		this.spray?.dispose()
		this.front?.dispose()
		this.wreckage?.dispose()
		this.overwash?.dispose()
		for (const texture of [this.ripples, this.lies, this.flows]) texture?.dispose()
	}
}
