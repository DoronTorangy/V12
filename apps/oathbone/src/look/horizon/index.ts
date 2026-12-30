/**
 * No end of the world: the game's own sky (`GameView.world.sky`) and, past the map's edge, land and sea to the horizon,
 * as each place's environment says (`MapEnvironment.horizon`)
 */
import type { CellRect, MapEnvironment, Terrain } from '@v12-engine/engine'
import { type LiteSkyFactory, loadTurn, Swell, windDirection } from '@v12-engine/client'
import type { DataTexture, Renderer, Uniforms } from '@v12-engine/render'
import { noise } from '../noise'
import { Downpour } from './downpour'
import { flood, MUD, pathPoint } from './flood'
import { inSteps } from '../steps'
import { drawLand } from './land'
import { CLEAR_DAY, type Horizon, SEA } from './settings'
import { FAR_AT, FAR_FLOATS } from './shading'
import { farShape, farTrees } from './shape'
import { lightShafts } from './shafts'
import { drawSky } from './sky'
import { tempest } from './tempest'
import { MapWater } from './water'

export type { FarLand, Horizon, Sea } from './settings'

const NOISE = 512
/** From one breaker to the next, in cells, and how many come in a second */
const BREAKERS = 6.5
const BREAKERS_COME = 0.19

/** A noise that repeats, hills on hills, each layer half as large as the last: as is, or `billowed`, all round tops */
function repeating(seed: number, first: number, layers: number, billowed: boolean): (x: number, z: number) => number {
	const each = Array.from({ length: layers }, (_, i) => ({ cells: first * 2 ** i, at: noise(seed + i, 1) }))
	return (x, z) => {
		let [sum, whole] = [0, 0]
		each.forEach(({ cells, at }, i) => {
			const [u, v] = [(x / NOISE) * cells, (z / NOISE) * cells]
			// blended over its last cell with its own beginning, so that the two ends meet
			const [bu, bv] = [Math.max(u - cells + 1, 0), Math.max(v - cells + 1, 0)]
			const row = (dv: number) => at(u, v - dv) * (1 - bu) + (bu && at(u - cells, v - dv) * bu)
			const value = row(0) * (1 - bv) + (bv && row(cells) * bv)
			sum += (billowed ? 1 - Math.abs(value * 2 - 1) : value) / 2 ** i
			whole += 1 / 2 ** i
		})
		return sum / whole
	}
}

/** The noise every sky and far land is drawn with: the same for each world, made once */
let picture: Uint8Array | undefined
function noisePicture(): Uint8Array {
	if (picture) return picture
	const [soft, billows] = [repeating(401, 4, 6, false), repeating(419, 8, 5, true)]
	// spread over the whole of 0..1, where the most of a noise lies near its middle
	const spread = (value: number, from: number, to: number) => Math.min(Math.max((value - from) / (to - from), 0), 1) * 255
	const pixels = new Uint8Array(NOISE * NOISE * 4)
	for (let z = 0; z < NOISE; z++) {
		for (let x = 0; x < NOISE; x++) {
			pixels.set([spread(soft(x, z), 0.2, 0.8), spread(billows(x, z), 0.25, 0.85), 0, 255], (z * NOISE + x) * 4)
		}
	}
	return (picture = pixels)
}

class HorizonView {
	private readonly far: Uniforms
	private readonly shafts: ReturnType<typeof lightShafts>
	private sky?: { dispose(): void }
	private land?: { dispose(): void }
	private water?: MapWater
	/** Rain as a film has it (`tempest.ts`): made when the first storm is */
	private downpour?: Downpour
	private noise?: DataTexture
	/** What the far land was last made of */
	private made?: string
	private look: Horizon = CLEAR_DAY
	private environment: MapEnvironment = {}
	private seconds = 0
	private readonly swell = new Swell()
	/** How long the small waves have run, and how many breakers have come in: as fast as the water is just now */
	private running = 0
	private broken = 0
	private ran = 0
	private rocks: typeof flood.rocks = []
	private detail = 1
	private disposed = false

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain
	) {
		this.far = renderer.uniforms(new Float32Array(FAR_FLOATS))
		this.shafts = lightShafts(renderer)
		void this.start()
	}

	private get resources(): Record<string, unknown> {
		return { far: this.far.resource, farNoise: this.noise!.resource }
	}

	private async start(): Promise<void> {
		const texture = await this.renderer.texture({ width: NOISE, height: NOISE, format: 'rgba8unorm', mips: true, label: 'horizon noise' })
		if (this.disposed) return texture.dispose()
		await loadTurn()
		if (this.disposed) return texture.dispose()
		texture.write(noisePicture())
		texture.mips()
		this.noise = texture
		this.sky = drawSky(this.renderer, this.resources)
		this.water = new MapWater(this.renderer, this.terrain, this.resources)
		this.water.setDetail(this.detail)
		this.shape()
	}

	set(environment: MapEnvironment): void {
		this.environment = environment
		this.look = environment.horizon ?? CLEAR_DAY
		this.write()
		this.shape()
	}

	frame(dt: number): void {
		this.seconds += dt
		const { speed, dead } = { ...SEA, ...this.environment.seas }
		// (dead water is thick: it crawls)
		const run = dt * speed * (1 - 0.72 * dead)
		this.running += run
		this.broken += run * BREAKERS_COME
		this.swell.frame(run)
		this.ran = run
		this.write()
		if (this.water && this.rocks !== flood.rocks) this.water.stand((this.rocks = flood.rocks))
		this.water?.waves(this.environment.seas?.height ?? SEA.height)
		this.water?.frame(dt)
		if (tempest.wet && this.noise) this.downpour ??= new Downpour(this.renderer, this.terrain, this.resources)
		this.downpour?.frame()
		this.shafts.aim(this.look.sky.glow, this.look.shafts ?? 0.35)
	}

	setDetail(amount: number): void {
		this.detail = amount
		this.water?.setDetail(amount)
	}

	groundChanged(area?: CellRect): void {
		this.water?.groundChanged(area)
	}

	/** Makes the far land again, where what lies there is another */
	private shape(): void {
		const { land, sea } = this.look
		const made = JSON.stringify([land, sea])
		if (!this.noise || made === this.made) return
		this.made = made
		const current = () => !this.disposed && this.made === made
		void (async () => {
			const shape = await inSteps(farShape(this.terrain, land), current)
			const trees = shape && (await inSteps(farTrees(this.terrain, land, sea), current))
			if (!trees) return
			await loadTurn()
			if (!current()) return
			// (the land there was stays until then)
			this.land?.dispose()
			this.land = drawLand(this.renderer, this.resources, [shape, trees])
		})()
	}

	private write(): void {
		const { sky, clouds, stars = 0, moon, sea = -1e6, surf = 0.7 } = this.look
		const { water, wind } = this.environment
		const { width, depth } = this.terrain
		const around = ((wind?.around ?? 60) * Math.PI) / 180
		const blown = this.seconds * (0.004 + 0.012 * (wind?.strength ?? 0.3))
		const { data } = this.far
		data.set([...sky.high, this.seconds], 0)
		data.set([...sky.low, stars], 4)
		data.set([...sky.glow, moon ? 1 : 0], 8)
		data.set([...clouds.lit, clouds.cover], 12)
		data.set([...clouds.shade, flood.clock ?? this.running], 16)
		data.set([...(water?.shallow ?? [0.24, 0.55, 0.56]), sea], 20)
		data.set([...(water?.deep ?? [0.05, 0.22, 0.34]), surf], 24)
		data.set([width / 2, depth / 2, width / 2, depth / 2], 28)
		data.set([-Math.sin(around) * blown, Math.cos(around) * blown, blown * 0.02, this.ran], 32)
		const seas = { ...SEA, ...this.environment.seas }
		const way = windDirection(wind?.around ?? 60)
		// (`speed` is in the seconds it runs)
		this.swell.set({ ...seas, speed: 1 }, wind?.around ?? 60)
		data.set([seas.height, seas.foam, seas.rough, seas.clear], FAR_AT.sea)
		data.set([...seas.crest, seas.dead], FAR_AT.crest)
		data.set([BREAKERS, this.broken, 0.1 + 0.3 * Math.min(seas.height, 1.4), 0.22 + 0.5 * Math.min(seas.height, 1.6)], FAR_AT.surf)
		data.set([way.x, way.z, this.running, wind?.strength ?? 0.3], FAR_AT.breeze)
		const { look, at, rest, speed } = flood
		data.set(look ? [1, at, look.surface, look.front] : [0, 0, 0, 0], FAR_AT.flood)
		// (a tide that creeps is the sea's own water)
		data.set([...(look?.color ?? MUD), rest], FAR_AT.mud)
		const front = look && pathPoint(look.path, at)
		data.set([front?.wayX ?? 0, front?.wayZ ?? 0, flood.widthAt(at), speed], FAR_AT.front)
		data.set([front?.x ?? 0, front?.z ?? 0, look?.pours ?? -1e4, look?.front || look?.color ? 1 : 0], FAR_AT.lip)
		data.set(this.environment.seas?.pools ? [...this.environment.seas.pools, 1] : [0, 0, 0, 0], FAR_AT.still)
		this.swell.write(data, FAR_AT.swell)
		this.far.write()
	}

	dispose(): void {
		this.disposed = true
		this.land?.dispose()
		this.water?.dispose()
		this.downpour?.dispose()
		this.sky?.dispose()
		this.noise?.dispose()
		this.far.dispose()
		this.shafts.dispose()
	}
}

export const horizon: LiteSkyFactory = ({ renderer, terrain }) => new HorizonView(renderer, terrain)
