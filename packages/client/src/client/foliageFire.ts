/**
 * Grass and bushes on fire, on the screen (`FoliageLook.fire`, `FoliageFireLook`): what plays over the burning cells
 * besides what the shader draws of each (`foliageRuin.ts`: a blade charring from the tip down, its edge glowing). The
 * rules say which cells burn (`<layer>.state`, `FOLIAGE_STATE.burning`); nothing else is sent.
 *
 * A front is thousands of cells: no effect, light or sound is one a cell. The cells are counted by squares of the map
 * (`FIRE_SQUARE` cells a side) as they are told, and a few times a second (`PICK_EVERY`) the squares burning that the
 * player sees (through the fog of war) and that are in the camera's view are picked, the nearest to where the camera
 * looks first, as many as there is room for (`MOST_FLAMES`, fewer at a lower quality of effects): one effect of flames
 * each, played through the effect system (`CellLayerContext.fx`, culled and kept to its budget with every other effect)
 * and moved to another square as the front goes rather than stopped and played again. Squares are gathered into regions
 * (`FIRE_REGION` squares a side) for what is bigger than flames: smoke (leaning with the wind, as the ready-made `smoke`
 * does), embers, and a few lights (`FIRE_LIGHTS`, the scene's `WorldLights`, made ahead as the layer is and moved along
 * the front, none at the lights' low quality). The crackle loops louder the more burns near where the camera looks,
 * and a cell catching where the player looks is heard, now and then. Burning trees (`render/burning.ts`) pick the same
 * way, from their own budget; neither takes from the other's.
 *
 * What it costs a frame is a countdown: the counting is done as cells are told, the picking a few times a second, over
 * the squares burning alone.
 */
import { FOLIAGE, FOLIAGE_STATE, foliageLayers, type FoliageOptions, foliageStyle, type Registry, type Vec2 } from '@v12-engine/engine'
import type { CellLayerFrame } from './cellLayerViews'
import { BURNS, FOLIAGE_HEIGHT, foliageStyleLook, type FoliageFireLook, type FoliageLookParts } from './foliageLook'
import { fireEffect } from './fires'
import type { FxDef, FxHandle, FxParams } from './fx/types'
import type { LightDef, LightHandle, LightsQuality } from './lights'
import type { Rgb } from './render/kit'
import type { SoundLoop } from './SoundPlayer'

/**
 * What a layer's fire is given, of either renderer: the client's `CellLayerContext` is one (Babylon's scene, its
 * effects and `WorldLights`); lite's foliage gives its own (`lite/foliage`: the renderer's effects and lamps)
 *
 * @beta
 */
export interface FoliageFireContext {
	readonly terrain: { readonly width: number; readonly depth: number; heightAt(x: number, z: number): number }
	/** The layer's cells, a value a cell: each style's fire */
	cells(): Uint8Array | undefined
	/** Whether the player sees a point now, through the fog of war */
	sees(x: number, z: number): boolean
	/** Plays a sound of the game's at a point, 1 the loudest */
	play(sound: string, at: Vec2, volume?: number): void
	/** The effects it plays through, culled and kept to their budget with every other effect */
	readonly fx: {
		readonly host: { amount?(): number }
		get(name: string): FxDef | undefined
		play(effect: string | FxDef, options: { at: Vec2; params: FxParams }): Pick<FxHandle, 'move' | 'set' | 'stop'>
	}
	/** The lights along the front: none where left out */
	readonly lights?: FoliageFireLights
	/** A sound that loops (the crackle): silent where left out */
	loop?(sound: string): SoundLoop | undefined
	/** How many seconds a style burns in the rules, by its value */
	burns?(value: number): number | undefined
}

/**
 * The lights a fire glows by (the client's `WorldLights`; lite's lamps): how many are drawn, made ahead, and one added
 *
 * @beta
 */
export interface FoliageFireLights {
	readonly quality: LightsQuality
	readonly made: { readonly spare: number }
	/** So many made ahead, unlit: one added later takes one of them */
	reserve(count: number): void
	add(def: LightDef): LightHandle
}

/**
 * A plane of the view (a point is inside where `normal · point + d >= 0`): what a fire out of the view is left out by
 *
 * @internal
 */
export interface FoliageFirePlane {
	readonly normal: { readonly x: number; readonly y: number; readonly z: number }
	readonly d: number
}

/**
 * Cells a side of a square of the map the burning cells are counted by: one effect of flames plays over a square
 *
 * @internal
 */
export const FIRE_SQUARE = 4
/**
 * Squares a side of a region: smoke, embers and a light play over a region
 *
 * @internal
 */
export const FIRE_REGION = 3
/** Seconds between two picks of what plays where */
const PICK_EVERY = 0.25
/** How many squares play flames at once, regions smoke and embers, at the full quality of effects */
const MOST_FLAMES = 32
const MOST_SMOKE = 8
const MOST_EMBERS = 8
/**
 * How many lights glow along the front at most
 *
 * @internal
 */
export const FIRE_LIGHTS = 4
/** Seconds between two sounds of catching */
const CATCH_EVERY = 0.35
/** How far a fire is heard, in cells from where the camera looks */
const HEARD = 45
/** Seconds the crackle is kept silent before it is stopped */
const SILENT_FOR = 6
/** The glow of the burning edge, and the flames' colours, where the look says none */
const GLOW: Rgb = [1, 0.45, 0.12]
/** How bright the glow is, times the look's `bright` */
const GLOW_BRIGHT = 1.2
/** How tall grass is where its look does not say (`FoliageLook.height`) */
const GRASS_HEIGHT = FOLIAGE_HEIGHT
/** The client's own sounds of a fire (`fireSounds.ts`) */
const CRACKLE = 'foliage-fire'
const CATCHING = 'foliage-catch'

const FLAME_ART = { texture: 'fx/flame.png', fallback: 'puff', flipbook: { columns: 3, rows: 2, fps: 14, random: true, loop: true } } as const

/**
 * The grass's own flames (`FoliageFireLook.flames` left out): low flames over a few cells of the ground, licking up and
 * leaning with the wind, as many a second as `rate` says. `radius` cells across, `size` as tall as the grass is
 *
 * @internal
 */
export const GRASS_FLAMES: FxDef = {
	about: 'Grass on fire: low flames over a few cells of the ground, leaning with the wind',
	tags: ['fire', 'burning'],
	params: { radius: 2, size: 1, rate: 40, color: '#ffb347', tint: '#ff4a12' },
	parts: [
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'ground', radius: p.radius }),
				rate: (p) => p.rate,
				lifetime: [0.35, 0.8],
				speed: (p) => [0.5 * p.size, 1.3 * p.size],
				direction: [0, 1, 0],
				size: (p) => [
					[0, 0.7 * p.size, 1 * p.size],
					[0.4, 0.9 * p.size, 1.25 * p.size],
					[1, 0.2 * p.size, 0.3 * p.size]
				],
				color: (p) => [
					[0, p.color],
					[0.55, p.tint],
					[1, '#30100000']
				],
				alpha: [
					[0, 0.45],
					[0.15, 0.95],
					[1, 0]
				],
				// (facing the camera: an RTS camera looks down on grass, where flames stood up would be seen edge on)
				blend: 'alpha',
				noise: 0.3,
				wind: 0.5,
				gravity: -0.5
			}
		}
	]
}

/**
 * How many seconds a style of a layer burns in a game's rules (`FoliageStyleDef.burns`, as `foliageStyle` lays it):
 * none where the game has no foliage pack, its fire is off, or the pack has no such layer
 *
 * @internal
 */
export function foliageBurnsOf(registry: Pick<Registry, 'cellLayers' | 'assembly'>, layer: string, value: number): number | undefined {
	const packs = registry.assembly?.rules.packs
	const pack = packs?.find((each) => each.id === FOLIAGE)
	if (!pack) return undefined
	const options = pack.options as FoliageOptions
	if (options.fire === false || !foliageLayers(options).some((each) => each.layer === layer)) return undefined
	return foliageStyle({ cellLayers: registry.cellLayers, packs }, layer, value)?.burns ?? BURNS
}


/** Something playing over a square or a region: which (its key, -1 for none), its effect, and the knobs it was last given */
interface Playing {
	key: number
	handle: Pick<FxHandle, 'move' | 'set' | 'stop'>
	effect: string | FxDef
	/** How much burns under it, in steps: its knobs given again only as it changes */
	level: number
	/** Where it plays: moved only as that changes by a cell or more */
	at: { x: number; z: number }
}

/** A light along the front, and the region it glows over (-1 for none) */
interface Glowing {
	handle: LightHandle
	region: number
	level: number
}

/** What a part's fire costs and does now (`FoliageFireView.stats`) */
export interface FoliageFireStats {
	/** Cells burning, as told */
	burning: number
	/** Squares with any of them */
	squares: number
	/** Effects playing: flames, smoke, embers */
	flames: number
	smoke: number
	embers: number
	/** Lights along the front that glow */
	lights: number
	/** How loud the crackle is, 0 to 1 */
	sound: number
}

/** Whether a ball of `radius` at a point reaches into the view of the six planes; anywhere where there are none yet */
function inView(planes: readonly FoliageFirePlane[] | undefined, x: number, y: number, z: number, radius: number): boolean {
	if (!planes?.length) return true
	for (const plane of planes) if (plane.normal.x * x + plane.normal.y * y + plane.normal.z * z + plane.d < -radius) return false
	return true
}

/**
 * Puts `key` among the nearest kept so far (`keys` and `far`, `count` of them, `most` at most), nearest first: how many
 * are kept now
 */
function nearest(keys: Int32Array, far: Float64Array, count: number, most: number, key: number, distance: number): number {
	let at = count
	while (at > 0 && far[at - 1] > distance) at--
	if (at >= most) return count
	if (count < most) count++
	for (let j = count - 1; j > at; j--) {
		keys[j] = keys[j - 1]
		far[j] = far[j - 1]
	}
	keys[at] = key
	far[at] = distance
	return count
}

/** Where in `FoliageFireView.now` it was when how long each style burns was last asked */
const ASKED = 4

/**
 * A layer's fire on the screen: see the file's header. Told of the state's cells as they change (`told`), and of every
 * frame (`frame`), by the layer's part (`FoliageLayer`)
 *
 * @internal
 */
export class FoliageFireView {
	private readonly squaresX: number
	private readonly squaresZ: number
	private readonly regionsX: number
	/** Whether each cell burns, as told: what a change of the state is checked against */
	private readonly burning: Uint8Array
	/** How many cells burn in each square, and the style of the cell that caught there last */
	private readonly counts: Uint16Array
	private readonly styles: Uint8Array
	/** The squares with any, in no order, and where each is among them (-1 for none) */
	private active = new Int32Array(64)
	private activeCount = 0
	private readonly activeAt: Int32Array
	/** Cells burning, all together */
	private total = 0
	/** A pick's: how much burns in each region seen, where (the sums of its squares' middles by how much burns), its style */
	private readonly regionCount: Uint16Array
	private readonly regionX: Float32Array
	private readonly regionZ: Float32Array
	private readonly regionStyle: Uint8Array
	private readonly touched: Int32Array
	private touchedCount = 0
	/** A pick's nearest, of squares and regions */
	private readonly flameKeys = new Int32Array(MOST_FLAMES)
	private readonly flameFar = new Float64Array(MOST_FLAMES)
	private readonly smokeKeys = new Int32Array(MOST_SMOKE)
	private readonly smokeFar = new Float64Array(MOST_SMOKE)
	private readonly emberKeys = new Int32Array(MOST_EMBERS)
	private readonly emberFar = new Float64Array(MOST_EMBERS)
	private readonly lightKeys = new Int32Array(FIRE_LIGHTS)
	private readonly lightFar = new Float64Array(FIRE_LIGHTS)
	/** What plays, and which plays over each square or region (-1 for none) */
	private readonly flames: Playing[] = []
	private readonly smoke: Playing[] = []
	private readonly embers: Playing[] = []
	private readonly flameOf: Int32Array
	private readonly smokeOf: Int32Array
	private readonly emberOf: Int32Array
	/** Which keys a pick wants: the pick's number, by key */
	private readonly wantedSquare: Uint32Array
	private readonly wantedRegion: Uint32Array
	private pickNumber = 0
	private readonly lights: Glowing[] = []
	private loop?: SoundLoop
	private loudness = 0
	private silent = 0
	/**
	 * The numbers written every frame, in an array of doubles (a number field of an object is a new number on the heap
	 * each time it is written): the clock (seconds), the wait to the next pick, where the camera looks (x, z), and when
	 * how long each style burns was last asked (`ASKED`)
	 */
	private readonly now = new Float64Array(5)
	private get clock(): number {
		return this.now[0]
	}
	private set clock(seconds: number) {
		this.now[0] = seconds
	}
	private get wait(): number {
		return this.now[1]
	}
	private set wait(seconds: number) {
		this.now[1] = seconds
	}
	/** When the last pick was, by the clock */
	private pickedAt = -Infinity
	private lastCatch = -Infinity
	/** The cell caught nearest where the camera looks since the last sound of catching (-1 for none), and how far */
	private catchCell = -1
	private catchFar = Infinity
	/** The look the fire is of, and each style's fire as it says (null for not worked out yet) */
	private parts?: FoliageLookParts
	private readonly looks: (FoliageFireLook | false | null)[] = new Array(256).fill(null)
	/** How long each style burns in the rules, by value (NaN for not asked yet), asked again now and then */
	private readonly seconds = new Float32Array(256).fill(Number.NaN)
	private values: Uint8Array | undefined

	constructor(
		private readonly context: FoliageFireContext,
		/** The layer's ruin, whose uniforms carry the glow of the burning edge */
		private readonly ruin?: { glow(color: Readonly<Rgb> | undefined, bright: number): void },
		/** The view's planes as they are now (Babylon's scene's `frustumPlanes`, the renderer's `viewPlanes`): anywhere where none */
		private readonly planes?: () => readonly FoliageFirePlane[] | undefined
	) {
		const { width, depth } = context.terrain
		this.squaresX = Math.ceil(width / FIRE_SQUARE)
		this.squaresZ = Math.ceil(depth / FIRE_SQUARE)
		this.regionsX = Math.ceil(this.squaresX / FIRE_REGION)
		const squares = this.squaresX * this.squaresZ
		const regions = this.regionsX * Math.ceil(this.squaresZ / FIRE_REGION)
		this.burning = new Uint8Array(width * depth)
		this.counts = new Uint16Array(squares)
		this.styles = new Uint8Array(squares)
		this.activeAt = new Int32Array(squares).fill(-1)
		this.flameOf = new Int32Array(squares).fill(-1)
		this.wantedSquare = new Uint32Array(squares)
		this.regionCount = new Uint16Array(regions)
		this.regionX = new Float32Array(regions)
		this.regionZ = new Float32Array(regions)
		this.regionStyle = new Uint8Array(regions)
		this.touched = new Int32Array(regions)
		this.smokeOf = new Int32Array(regions).fill(-1)
		this.emberOf = new Int32Array(regions).fill(-1)
		this.wantedRegion = new Uint32Array(regions)
		// the lights along the front made now, as the scene is: one made while the game runs walks every mesh of it
		const { lights } = context
		if (lights && context.burns?.(1) !== undefined) lights.reserve(lights.made.spare + FIRE_LIGHTS)
	}

	/** How many seconds the style of a cell burns, as the rules say (`CellLayerContext.burns`): what its burn is timed by */
	readonly burnsOf = (cell: number): number => {
		const value = this.values?.[cell] ?? 0
		let seconds = this.seconds[value]
		if (Number.isNaN(seconds)) seconds = this.seconds[value] = this.shownBurns?.(value) ?? this.context.burns?.(value) ?? BURNS
		return seconds
	}

	/** How long each style burns where a state is shown in the place of the rules' (`FoliageLayer.showState`): none for the rules' */
	private shownBurns?: (value: number) => number | undefined

	/** How long each style burns while a state of an editor's is shown (`FoliageLayer.showState`), over the rules': none for the rules' again */
	burnsShown(burns: ((value: number) => number | undefined) | undefined): void {
		this.shownBurns = burns
		this.seconds.fill(Number.NaN)
	}

	/** Before the cells' states are told (`FoliageRuinView.told`): the layer's styles, to time each by */
	telling(): void {
		this.values = this.context.cells()
	}

	/**
	 * The state's cells changed (these, or all of them): counted in their squares as they catch and go out. A cell
	 * that caught where it was seen to (not `seen` as it came into sight, nor read as the part is made) is heard
	 */
	told(changed: readonly number[] | undefined, states: Uint8Array | undefined, seen = false): void {
		if (!states) return
		const { burning, counts, styles, context } = this
		const values = (this.values = context.cells())
		const width = context.terrain.width
		const burningState = FOLIAGE_STATE.burning
		const heard = !!changed && !seen
		const wasPlaying = this.flames.length > 0
		const count = changed ? changed.length : states.length
		for (let i = 0; i < count; i++) {
			const cell = changed ? changed[i] : i
			const now = states[cell] === burningState ? 1 : 0
			if (now === burning[cell]) continue
			burning[cell] = now
			const x = cell % width
			const z = (cell - x) / width
			const square = Math.floor(z / FIRE_SQUARE) * this.squaresX + Math.floor(x / FIRE_SQUARE)
			if (now) {
				if (counts[square]++ === 0) this.activate(square)
				styles[square] = values?.[cell] ?? 1
				this.total++
				if (heard) this.caught(x + 0.5, z + 0.5, cell)
			} else {
				if (--counts[square] === 0) this.deactivate(square)
				this.total--
			}
		}
		// the first fire in view plays from the frame it is told (picked at most ten times a second so: a front out of
		// sight told every tick is not picked every frame)
		if (this.total > 0 && !wasPlaying && this.clock - this.pickedAt >= 0.1) this.wait = 0
	}

	/** A cell caught: the nearest to where the camera looks is heard, at the next frame */
	private caught(x: number, z: number, cell: number): void {
		const far = (x - this.now[2]) ** 2 + (z - this.now[3]) ** 2
		if (far < this.catchFar) {
			this.catchFar = far
			this.catchCell = cell
		}
	}

	private activate(square: number): void {
		if (this.activeCount === this.active.length) {
			const grown = new Int32Array(this.active.length * 2)
			grown.set(this.active)
			this.active = grown
		}
		this.activeAt[square] = this.activeCount
		this.active[this.activeCount++] = square
	}

	private deactivate(square: number): void {
		const at = this.activeAt[square]
		if (at < 0) return
		const last = this.active[--this.activeCount]
		this.active[at] = last
		this.activeAt[last] = at
		this.activeAt[square] = -1
	}

	/** The look the fire is of now (the layer's, by its groups): each style's worked out again as it is asked, the glow handed on */
	look(parts: FoliageLookParts): void {
		if (parts === this.parts) return
		this.parts = parts
		this.looks.fill(null)
		const fire = parts.fire
		this.ruin?.glow(fire === false ? undefined : (fire?.color ?? GLOW), fire === false ? 0 : GLOW_BRIGHT * (fire?.bright ?? 1))
		// a look's change: everything picked again at once
		this.wait = 0
	}

	/** A style's fire, its own over the layer's (`foliageStyleLook`): `false` for one with none */
	private fireOf(value: number): FoliageFireLook | false {
		let fire = this.looks[value]
		if (fire === null) {
			const style = this.parts ? foliageStyleLook(this.parts, value) : {}
			fire = this.looks[value] = style === false || style.fire === false ? false : (style.fire ?? {})
		}
		return fire
	}

	/** How tall a style's grass is, for its flames: as its look says */
	private heightOf(value: number): number {
		const style = this.parts ? foliageStyleLook(this.parts, value) : {}
		return (style !== false && style.height) || GRASS_HEIGHT
	}

	/** Every frame: a catch heard, and a few times a second what plays where picked again */
	frame(frame: Pick<CellLayerFrame, 'dt' | 'focus'>, parts: FoliageLookParts): void {
		this.look(parts)
		// (the clock and the rest read and written in the array of doubles here, not through `clock`: nothing on the heap)
		const now = this.now
		now[0] += frame.dt
		now[2] = frame.focus.x
		now[3] = frame.focus.z
		// how long each style burns asked again now and then: the rules' styles change as a game is played in the editor
		if (now[0] - now[ASKED] > 2) {
			now[ASKED] = now[0]
			this.seconds.fill(Number.NaN)
		}
		if (this.catchCell >= 0) {
			this.heardCatch()
			this.catchCell = -1
			this.catchFar = Infinity
		}
		if (!this.total && !this.flames.length && !this.smoke.length && !this.embers.length && !this.loop && !this.lit) return
		now[1] -= frame.dt
		if (now[1] > 0) return
		now[1] = PICK_EVERY
		this.pickedAt = this.clock
		this.pick()
	}

	/** Whether a light of the front glows */
	private get lit(): boolean {
		// (a loop: no function made a frame)
		for (let i = 0; i < this.lights.length; i++) if (this.lights[i].region >= 0) return true
		return false
	}

	/** The sound of the cell caught nearest where the camera looks, where the player sees it, now and then */
	private heardCatch(): void {
		if (this.clock - this.lastCatch < CATCH_EVERY) return
		const fire = this.parts?.fire
		const sound = fire === false ? false : (fire?.catches ?? CATCHING)
		if (!sound) return
		const width = this.context.terrain.width
		const x = (this.catchCell % width) + 0.5
		const z = Math.floor(this.catchCell / width) + 0.5
		if (this.catchFar > HEARD * HEARD || !this.context.sees(x, z)) return
		this.lastCatch = this.clock
		this.context.play(sound, { x, z }, 0.55)
	}

	/** What plays where: see the file's header */
	private pick(): void {
		const { context, counts, styles, regionCount, regionX, regionZ, regionStyle, touched } = this
		const { terrain } = context
		const planes = this.planes?.()
		const amount = Math.max(0, Math.min(1, context.fx.host.amount?.() ?? 1))
		const fx = this.now[2]
		const fz = this.now[3]
		const mostFlames = Math.round(MOST_FLAMES * amount)
		let flameCount = 0
		for (let t = 0; t < this.touchedCount; t++) {
			const region = touched[t]
			regionCount[region] = 0
			regionX[region] = regionZ[region] = 0
		}
		this.touchedCount = 0
		const reach = FIRE_SQUARE * 0.75 + 3
		for (let i = 0; i < this.activeCount; i++) {
			const square = this.active[i]
			const sx = square % this.squaresX
			const sz = (square - sx) / this.squaresX
			const x = Math.min(terrain.width, (sx + 0.5) * FIRE_SQUARE)
			const z = Math.min(terrain.depth, (sz + 0.5) * FIRE_SQUARE)
			// nothing of a fire the player does not see, or out of the view
			if (!context.sees(x, z)) continue
			if (!inView(planes, x, terrain.heightAt(x, z), z, reach)) continue
			const fire = this.fireOf(styles[square])
			if (fire === false) continue
			const n = counts[square]
			const region = Math.floor(sz / FIRE_REGION) * this.regionsX + Math.floor(sx / FIRE_REGION)
			if (!regionCount[region]) touched[this.touchedCount++] = region
			regionCount[region] += n
			regionX[region] += x * n
			regionZ[region] += z * n
			regionStyle[region] = styles[square]
			if (fire.flames !== false) flameCount = nearest(this.flameKeys, this.flameFar, flameCount, mostFlames, square, (x - fx) ** 2 + (z - fz) ** 2)
		}
		// the regions seen: smoke and embers over the nearest, lights over the nearest few
		let smokeCount = 0
		let emberCount = 0
		let lightCount = 0
		const mostSmoke = Math.round(MOST_SMOKE * amount)
		const mostEmbers = Math.round(MOST_EMBERS * amount)
		const lights = context.lights
		const mostLights = lights && lights.quality === 'high' && amount > 0 ? FIRE_LIGHTS : 0
		let loud = 0
		for (let t = 0; t < this.touchedCount; t++) {
			const region = touched[t]
			const n = regionCount[region]
			const x = regionX[region] / n
			const z = regionZ[region] / n
			const far = (x - fx) ** 2 + (z - fz) ** 2
			const near = Math.max(0, 1 - Math.sqrt(far) / HEARD)
			loud += n * near * near
			const fire = this.fireOf(regionStyle[region]) as FoliageFireLook
			if (fire.smoke !== false && (fire.smoky ?? 1) > 0 && n >= 3)
				smokeCount = nearest(this.smokeKeys, this.smokeFar, smokeCount, mostSmoke, region, far)
			if (fire.embers !== false) emberCount = nearest(this.emberKeys, this.emberFar, emberCount, mostEmbers, region, far)
			if (fire.light !== false) lightCount = nearest(this.lightKeys, this.lightFar, lightCount, mostLights, region, far)
		}
		const number = ++this.pickNumber
		this.place(this.flames, this.flameOf, this.wantedSquare, this.flameKeys, flameCount, number, 'flames')
		this.place(this.smoke, this.smokeOf, this.wantedRegion, this.smokeKeys, smokeCount, number, 'smoke')
		this.place(this.embers, this.emberOf, this.wantedRegion, this.emberKeys, emberCount, number, 'embers')
		this.glow(lightCount)
		this.hear(loud)
	}

	/** The knobs of what plays over a square or a region (`kind`), by how much burns there (`level`, in steps) */
	private paramsOf(kind: 'flames' | 'smoke' | 'embers', key: number, level: number): FxParams {
		if (kind === 'flames') {
			const style = this.styles[key]
			const fire = this.fireOf(style) as FoliageFireLook
			const bright = fire.bright ?? 1
			const tall = Math.max(0.6, Math.min(2.2, this.heightOf(style) / 1.6))
			const color = fire.color ?? GLOW
			return {
				radius: FIRE_SQUARE * 0.55,
				size: 1.6 * tall * Math.sqrt(bright),
				rate: 10 * level * bright,
				color: [Math.min(1, color[0] + 0.25), Math.min(1, color[1] + 0.25), Math.min(1, color[2] + 0.25)],
				// (the front's light, smoke and embers are its own: a fire of the game's that has them plays without)
				light: 0,
				smoke: false,
				embers: false
			}
		}
		const fire = this.fireOf(this.regionStyle[key]) as FoliageFireLook
		if (kind === 'smoke') {
			const smoky = fire.smoky ?? 1
			return { size: 1.2 + 0.25 * level, darkness: Math.min(0.95, 0.45 + 0.15 * smoky), rate: (3 + 1.5 * level) * smoky }
		}
		const color = fire.color ?? GLOW
		return {
			size: 1,
			rate: Math.min(24, 4 + 3 * level) * (fire.bright ?? 1),
			radius: FIRE_SQUARE * FIRE_REGION * 0.3,
			color: [color[0], color[1], color[2]]
		}
	}

	/** Where something plays: the middle of a square, or of what burns in a region */
	private placeOf(kind: 'flames' | 'smoke' | 'embers', key: number): { x: number; z: number } {
		if (kind === 'flames') {
			const sx = key % this.squaresX
			const sz = (key - sx) / this.squaresX
			return { x: Math.min(this.context.terrain.width, (sx + 0.5) * FIRE_SQUARE), z: Math.min(this.context.terrain.depth, (sz + 0.5) * FIRE_SQUARE) }
		}
		const n = this.regionCount[key]
		return { x: this.regionX[key] / n, z: this.regionZ[key] / n }
	}

	/** What plays moved over a key, where it is a cell or more from where it played: nothing made where it stays */
	private moveTo(each: Playing, kind: 'flames' | 'smoke' | 'embers', key: number): void {
		let x: number
		let z: number
		if (kind === 'flames') {
			const sx = key % this.squaresX
			x = Math.min(this.context.terrain.width, (sx + 0.5) * FIRE_SQUARE)
			z = Math.min(this.context.terrain.depth, ((key - sx) / this.squaresX + 0.5) * FIRE_SQUARE)
		} else {
			x = this.regionX[key] / this.regionCount[key]
			z = this.regionZ[key] / this.regionCount[key]
		}
		if (Math.abs(x - each.at.x) + Math.abs(z - each.at.z) < 1) return
		each.at = { x, z }
		each.handle.move({ at: each.at })
	}

	/** The effect a kind plays over a key, by its style's look */
	private effectOf(kind: 'flames' | 'smoke' | 'embers', key: number): string | FxDef | undefined {
		const fire = this.fireOf(kind === 'flames' ? this.styles[key] : this.regionStyle[key])
		if (fire === false) return undefined
		const named = kind === 'flames' ? (fire.flames ?? GRASS_FLAMES) : kind === 'smoke' ? (fire.smoke ?? 'smoke') : (fire.embers ?? 'embers')
		return named === false ? undefined : fireEffect(this.context.fx, named)
	}

	/** How much burns under a square or a region, in steps */
	private levelOf(kind: 'flames' | 'smoke' | 'embers', key: number): number {
		return kind === 'flames' ? Math.ceil(this.counts[key] / 4) : Math.min(8, Math.ceil(this.regionCount[key] / 12))
	}

	/**
	 * What plays of a kind over the keys picked (`keys`, `count` of them): what plays over one still picked stays and is
	 * told how much burns there; one no longer picked is moved over one newly picked; what is left over stops, and what
	 * is still wanted is played
	 */
	private place(
		playing: Playing[],
		of: Int32Array,
		wanted: Uint32Array,
		keys: Int32Array,
		count: number,
		number: number,
		kind: 'flames' | 'smoke' | 'embers'
	): void {
		for (let i = 0; i < count; i++) wanted[keys[i]] = number
		// what plays over a key no longer picked is free
		for (const each of playing)
			if (each.key >= 0 && wanted[each.key] !== number) {
				of[each.key] = -1
				each.key = -1
			}
		let free = 0
		for (let i = 0; i < count; i++) {
			const key = keys[i]
			const level = this.levelOf(kind, key)
			const at = of[key]
			if (at >= 0) {
				const each = playing[at]
				if (each.level !== level) {
					each.level = level
					each.handle.set(this.paramsOf(kind, key, level))
				}
				if (kind !== 'flames') this.moveTo(each, kind, key)
				continue
			}
			const effect = this.effectOf(kind, key)
			if (!effect) continue
			// one free of the same effect moved here, else one played
			while (free < playing.length && (playing[free].key >= 0 || playing[free].effect !== effect)) free++
			if (free < playing.length) {
				const each = playing[free]
				each.key = key
				each.level = level
				this.moveTo(each, kind, key)
				each.handle.set(this.paramsOf(kind, key, level))
				of[key] = free
				continue
			}
			const place = this.placeOf(kind, key)
			const handle = this.context.fx.play(effect, { at: place, params: this.paramsOf(kind, key, level) })
			of[key] = playing.length
			playing.push({ key, handle, effect, level, at: place })
		}
		// what is left free stops, its last flames dying away
		let kept = 0
		for (let i = 0; i < playing.length; i++) {
			const each = playing[i]
			if (each.key < 0) {
				each.handle.stop({ mode: 'fade', fade: kind === 'smoke' ? 2 : 0.6 })
				continue
			}
			of[each.key] = kept
			playing[kept++] = each
		}
		playing.length = kept
	}

	/** The lights along the front over the nearest regions picked (`lightKeys`), as bright as how much burns there; the rest out */
	private glow(count: number): void {
		const lights = this.context.lights
		if (!lights) return
		for (let i = 0; i < count; i++) {
			if (this.lights.length > i) continue
			// (made ahead as the layer was: this takes one kept)
			this.lights.push({ handle: lights.add({ x: 0, y: 0, z: 0, on: false, when: 'always', range: 9 }), region: -1, level: -1 })
		}
		for (let i = 0; i < this.lights.length; i++) {
			const light = this.lights[i]
			if (i >= count) {
				if (light.region >= 0) light.handle.set({ on: false })
				light.region = -1
				continue
			}
			const region = this.lightKeys[i]
			const n = this.regionCount[region]
			const level = Math.min(8, Math.ceil(n / 12))
			const x = this.regionX[region] / n
			const z = this.regionZ[region] / n
			const moved = light.region !== region || Math.abs(light.handle.def.x - x) + Math.abs(light.handle.def.z - z) > 1
			if (!moved && light.level === level) continue
			light.region = region
			light.level = level
			const fire = this.fireOf(this.regionStyle[region]) as FoliageFireLook
			const own = typeof fire.light === 'object' ? fire.light : undefined
			const color = own?.color ?? fire.color ?? GLOW
			light.handle.set({
				x,
				y: this.context.terrain.heightAt(x, z) + 1.6,
				z,
				on: true,
				color: [Math.min(1, color[0] + 0.1), Math.min(1, color[1] + 0.15), Math.min(1, color[2] + 0.1)],
				intensity: (own?.intensity ?? 1.8) * (0.45 + 0.07 * level) * (fire.bright ?? 1),
				range: own?.range ?? 8 + level,
				flicker: { amount: 0.35, speed: 1.6 }
			})
		}
	}

	/** The crackle, as loud as how much burns near where the camera looks (`loud`): begun as a fire is heard, stopped once long quiet */
	private hear(loud: number): void {
		const fire = this.parts?.fire
		const sound = fire === false ? false : (fire?.sound ?? CRACKLE)
		const level = sound ? Math.min(1, loud / 60) * 0.8 : 0
		if (level > 0 && !this.loop && sound) this.loop = this.context.loop?.(sound)
		if (!this.loop) return
		if (Math.abs(level - this.loudness) > 0.02 || (level === 0 && this.loudness !== 0)) {
			this.loudness = level
			this.loop.volume(level)
		}
		this.silent = level > 0 ? 0 : this.silent + PICK_EVERY
		if (this.silent >= SILENT_FOR) {
			this.loop.stop()
			this.loop = undefined
			this.silent = 0
		}
	}

	/** What it costs and does now (`FoliageFireStats`) */
	get stats(): FoliageFireStats {
		return {
			burning: this.total,
			squares: this.activeCount,
			flames: this.flames.length,
			smoke: this.smoke.length,
			embers: this.embers.length,
			lights: this.lights.filter((light) => light.region >= 0).length,
			sound: this.loudness
		}
	}

	/** The effects its looks name, as played (the layer's and each style's that says its own): what the warm-up plays ahead */
	effects(): { name: string; effect: string | FxDef }[] {
		const out = new Map<string | FxDef, string>()
		const add = (fire: FoliageFireLook | false | undefined) => {
			if (fire === false) return
			for (const named of [fire?.flames ?? GRASS_FLAMES, fire?.smoke ?? 'smoke', fire?.embers ?? 'embers'])
				if (named !== false) out.set(fireEffect(this.context.fx, named), typeof named === 'string' ? named : 'grass-flames')
		}
		const parts = this.parts
		add(parts?.fire)
		for (const style of Object.values(parts?.styles ?? {})) if (style && style.fire !== undefined) add(style.fire)
		return [...out].map(([effect, name]) => ({ name, effect }))
	}

	/** Everything it plays stopped at once, its lights given back, its sound stopped */
	dispose(): void {
		for (const each of [...this.flames, ...this.smoke, ...this.embers]) each.handle.stop({ mode: 'at-once' })
		this.flames.length = this.smoke.length = this.embers.length = 0
		for (const light of this.lights) light.handle.dispose()
		this.lights.length = 0
		this.loop?.stop()
		this.loop = undefined
	}
}
