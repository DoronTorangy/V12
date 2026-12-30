/**
 * A layer's grass and bushes on `@v12-engine/render`: the client's `FoliageLayer` (`FoliageView.ts`) with its public
 * surface, without Babylon. The grass in chunks of the map (`FoliageChunks`), each chunk of a shape a batch kept or
 * left out whole by its box (`BatchOptions.box`), its copies laid again only where its cells changed, a whole laying
 * a few chunks a frame within the frame's budget, the nearest the camera first; each style of the layer laid as its
 * look says, and what happened to each cell read by the shader from a texture (`state`). The laying is the client's
 * own code, the same tufts for the same cells (a test holds it to the client's).
 *
 * What a frame costs is by the chunk, never by the tuft: a chunk's level by its distance, the first of its copies
 * drawn far off (`Batch.limit`: they are laid in the order of their parts, so those kept the longest come first), a
 * lighter tuft of the same geometry (`Batch.range`), and whether it is drawn by the shader that leaves no pixel out
 * (`Batch.use`: `solidify`). Nothing is made a frame.
 *
 * The fire over what burns is the client's own `FoliageFireView` (flames a square of burning cells, smoke, embers and
 * lights over regions, the crackle, a catch heard), played through the effects (`context.fx`) and lit by the world's
 * lamps (`context.lights`), out of view by the renderer's planes of the view; the glow of the burning edge is the
 * grass's own (`ruin.glow`).
 */
import { BLOCKS_BUILD, BLOCKS_WALK, foliageStateLayer } from '@v12-engine/engine'
import type { Batch, DataTexture, Geometry, Material, Picture, Uniforms } from '@v12-engine/render'
import { BushShake, SHAKE_SLOTS } from '#client/client/bushShake'
import type { CellGroundColors, CellLayerContext as ClientContext, CellWalker } from '#client/client/cellLayerViews'
import { FOLIAGE_LEVEL, FoliageChunks, FoliagePool } from '#client/client/foliageChunks'
import { FOOT, JITTER, laidScatterOf, type LaidStyle, laidStyleOf, shiftColor, TIP } from '#client/client/foliageLayout'
import {
	FOLIAGE_HEIGHT,
	type FoliageColor,
	foliageDraw,
	type FoliageLook,
	type FoliageLookParts,
	foliageLookParts,
	type FoliageStats,
	foliageStyleLook,
	opacityOf
} from '#client/client/foliageLook'
import { FoliageChunkStyles, knownValues, sameKnown, sameLook, shakeOf } from '#client/client/foliageRelook'
import { FoliageTileCells } from '#client/client/foliageTiles'
import { windFrame, writeWindRow } from '#client/client/foliageWind'
import { cliffCells } from '#client/client/groundCliffs'
import { FoliageFireView, type FoliageFireStats, type FoliageFirePlane } from '#client/client/foliageFire'
import type { FxDef } from '#client/client/fx/types'
import { clientLog } from '#client/client/log'
import type { Rgb } from '#client/client/render/kit'
import { GUST_SLOTS } from '#client/client/wind'
import { BushModels, foliageDraws } from './bushes'
import type { CellLayerContext, CellLayerFrame, CellLayerView } from './context'
import { FoliageRuinView, RuinPaints, writeRuinRows } from './ruin'
import {
	CLEAR_RADIUS,
	CLEARINGS,
	FOLIAGE_FLOATS,
	FOLIAGE_GRASS,
	foliageAt,
	GRASS_BINDINGS,
	GRASS_PICTURE_BINDINGS
} from './shaders'
import { foliageNoise, hasLighterLevels, type MadeShape, madeShape, modelData, shapeKey, shapeLevels, tuftOf } from './shapes'
import { FOLIAGE_STATE_CHANNEL, FOLIAGE_STYLE_ROW, FoliageStateTexture, FoliageStyleTable, SWAY_STEP } from './textures'
import { FoliageWalk, WALKED_NONE } from './walked'

/** How much closer a chunk comes back to a nearer level than it went (the client's `DETAIL_HYSTERESIS`) */
const DETAIL_HYSTERESIS = 0.8

/**
 * What every material of a layer's foliage is drawn with this frame (the client's `FoliageFrame`): the wind, the
 * camera, the shakes, the clearings. One for the layer, written into its block of uniforms once a frame
 */
export class FoliageFrame {
	/** How far the sway has gone, how much the wind moves it now, the wind's way (x, z) */
	readonly wind = new Float32Array([0, 1, 0.8, 0.6])
	/** How far the blades lean downwind besides swaying: none without a wind */
	lean = 0
	/** How much a model sways, of the wind's: the grass reads its style's from the style table */
	sway = 1
	/** The waves over a field: how far they have rolled, their way (x, z), the wind's strength, 0 in still air */
	readonly waves = new Float32Array([0, 0.8, 0.6, 0])
	/** A model's stiffness, waves, flutter and lean: the grass reads its style's from the style table */
	readonly modelWind = new Float32Array([0.4, 1, 0.3, 1])
	/** The local gusts blowing, two vec4 a slot */
	gusts = new Float32Array(GUST_SLOTS * 8)
	/** Whether the way it sways was set yet (`windFrame`) */
	steadied = false
	/** Where it is see-through, a place each: x, z, how far around, 1 when on */
	readonly clearings = new Float32Array(CLEARINGS * 4)
	/** Where the camera is */
	readonly eye = new Float32Array([0, 0, 0, 0])
	/** How the far tufts are thinned: from, to, the part kept (from 0 for no thinning) */
	readonly far = new Float32Array([0, 1, 1, 0])
	/** Where they fade out to none: from, to (to 0 for never) */
	readonly cull = new Float32Array([0, 0, 0, 0])
	/** The grass's ruin (`FoliageRuinView.uniforms`): the clock, and the glow of the burning edge */
	ruin = new Float32Array(8)
	/** A model's stump and the colour of what is burnt (`BushModels`) */
	readonly modelRuin = new Float32Array([0.15, 0.05, 0.04, 0.035])
	/** The part kept from `mid` to `far`, over how many cells the levels fade into each other, and 1 where the look says a part */
	readonly levels = new Float32Array([1, 4, 0, 0])
	/** The way the sun's light goes (x, y, z), and how strong it is: what comes through the tips and shines */
	readonly sun = new Float32Array([0, -1, 0, 1])
	constructor(
		/** Where they are shaken now */
		readonly shake: BushShake
	) {}
}

/** How many slots of `stride` numbers the shaders go through: up to the last whose number at `on` is over 0 */
function inUse(slots: Float32Array, stride: number, on: number): number {
	for (let i = slots.length / stride - 1; i >= 0; i--) if (slots[i * stride + on] > 0) return i + 1
	return 0
}

/**
 * A frame's state into the layer's block of uniforms (`FOLIAGE_UNIFORMS`), as the client's plugin binds it
 * (`bindForSubMesh`, `bindWind`, `bindRuin`, `bindWalked`)
 */
export function writeFoliageUniforms(out: Float32Array, frame: FoliageFrame, walked: ArrayLike<number>): void {
	const { wind, clearings, eye, far, cull, levels, sun, waves, modelWind, gusts, ruin, modelRuin, shake } = frame
	out.set(wind, AT.wind)
	out[AT.lean] = frame.lean
	out[AT.lean + 1] = frame.sway
	out.set(eye.subarray(0, 3), AT.eye)
	out.set(far.subarray(0, 3), AT.far)
	out.set(cull.subarray(0, 2), AT.cull)
	out.set(levels.subarray(0, 3), AT.levels)
	out.set(sun, AT.sun)
	out[AT.counts] = inUse(shake.places, 4, 2)
	out[AT.counts + 1] = inUse(clearings, 4, 3)
	out[AT.counts + 2] = inUse(gusts, 8, 3)
	out.set(waves, AT.waves)
	out.set(modelWind, AT.modelWind)
	out.set(ruin.subarray(0, 8), AT.ruin)
	for (let k = 0; k < 4; k++) out[AT.walked + k] = walked[k]
	out.set(modelRuin, AT.modelRuin)
	out.set(shake.places, AT.shake)
	for (let i = 0; i < SHAKE_SLOTS; i++) {
		out[AT.wobble + i * 4] = shake.wobbles[i * 4]
		out[AT.wobble + i * 4 + 1] = shake.wobbles[i * 4 + 1]
	}
	out.set(clearings, AT.clear)
	for (let i = 0; i < GUST_SLOTS; i++) {
		out.set(gusts.subarray(i * 8, i * 8 + 4), AT.gust + i * 4)
		out.set(gusts.subarray(i * 8 + 4, i * 8 + 8), AT.gustWay + i * 4)
	}
}
const AT = {
	wind: foliageAt('foliageWind'),
	lean: foliageAt('foliageLean'),
	eye: foliageAt('foliageEye'),
	far: foliageAt('foliageFar'),
	cull: foliageAt('foliageCull'),
	levels: foliageAt('foliageLevels'),
	sun: foliageAt('foliageSun'),
	counts: foliageAt('foliageCounts'),
	waves: foliageAt('foliageWaves'),
	modelWind: foliageAt('foliageModelWind'),
	// (the ruin's clock, then the fire's glow: the two follow each other)
	ruin: foliageAt('foliageRuin'),
	walked: foliageAt('foliageWalked'),
	modelRuin: foliageAt('foliageModelRuin'),
	shake: foliageAt('foliageShake0'),
	wobble: foliageAt('foliageWobble0'),
	clear: foliageAt('foliageClear0'),
	gust: foliageAt('foliageGust0'),
	gustWay: foliageAt('foliageGustWay0')
}

/**
 * A shape of the layer's grass as it is drawn (`FoliageShape`, `madeShape`): its tuft near the camera and the lighter
 * ones further off in one geometry (a run of its indices each), and its materials. Every style of that shape draws
 * with these, a batch a chunk; the first is the layer's own look's
 */
interface GrassShape {
	readonly made: MadeShape
	geometry: Geometry
	/** The run of indices of its tuft near, mid and far: the first and how many */
	runs: [number, number][]
	/** Its picture, once loaded: a card's, a model's */
	picture?: Picture
	/** The alpha under which a pixel of its picture is left out: none for a picture that does not cut */
	cut?: number
	/** Its materials: the one that leaves no pixel out, and the one that may */
	readonly materials: { solid?: Material; seen?: Material }
	/** Whether it is lighter further off: a chunk's batch draws the run of its level */
	readonly lighter: boolean
	/**
	 * Whether its chunks may be drawn leaving no pixel out (`solidify`): a tuft or blades of the client's, wholly seen in
	 * their own colours and with no picture; a card or a model may cut its picture out
	 */
	solidable: boolean
}

/**
 * Buckets of a copy's part (its tuft's second number, 0 to 1): a chunk's copies are laid in the order of their
 * buckets, so that those that are kept far off (the lowest parts) come first and a chunk far away draws only the first
 * of its copies
 */
export const PARTS = 32
/** A whole laying of no more copies than this is laid at once: a small field, as a game starts with one */
const AT_ONCE = 16_000
/** A change of no more chunks than this is laid at once, whatever the budget: a brush's stroke, a few cells of the rules */
const CHANGED_AT_ONCE = 8
/** How much farther than its feet and tips a copy may be drawn (the sway, a shake, the far ones widened), in cells */
const REACH = 2.5
const NONE: readonly CellWalker[] = Object.freeze([]) as readonly CellWalker[]
/** Nothing of the layer taken out for a cinematic */
const NOWHERE: NonNullable<CellLayerFrame['cleared']> = []
/** Where a walker is looked for in the layer: where it stands, and `reach` each way along the axes */
const AROUND_X = new Int8Array([0, 1, -1, 0, 0])
const AROUND_Z = new Int8Array([0, 0, 0, 1, -1])

/** Where a tuft tried is kept as the layout's first pass works it out: x, z, its part (-1 for one left out), how far it is from the edge */
const SPOT = 4
/** Floats a copy carries beside its matrix: its colour and how much of it is seen, then its tuft's own (`FOLIAGE_GRASS`) */
const EXTRA = 8

/** A chunk of the grass of one shape as laid: its batch, its copies' arrays (the pool's) and where the buckets of their parts begin */
interface GrassChunk {
	batch: Batch
	/** The level whose tuft its batch draws now (`FOLIAGE_LEVEL`): near, mid, far */
	level: number
	/** Where its copies stand: the least x, y, z and the greatest. What its batch is kept or left out by */
	readonly bounds: Float32Array
	matrices: Float32Array
	/** Each copy's colour (rgb, how much of it is seen) and its tuft's own (style, part, cell, the ground's colour) */
	extras: Float32Array
	/** Copies laid */
	count: number
	/** Where each bucket of parts begins, the last the count: the copies drawn are those before one */
	readonly starts: Uint32Array
	/** Copies drawn now */
	drawn: number
	/** Whether every copy of it is wholly seen by its own colour (its fourth 1): what a chunk needs to leave no pixel out (`solidify`) */
	whole: boolean
	/** Whether it is drawn by the material that leaves no pixel out */
	solid: boolean
}

/**
 * How many of a chunk's copies are drawn at a distance: all of them near, and past where the thinning begins the
 * buckets of parts the shader keeps there and one more (what it leaves out of that is collapsed to a point), the
 * buckets' first copies first (`starts`). The client's `drawLevels`, its sum
 */
export function drawnAt(
	distance: number,
	count: number,
	starts: ArrayLike<number>,
	far: ArrayLike<number>,
	levels: ArrayLike<number>
): number {
	const from = far[0]
	const to = far[1]
	if (!(from > 0 && distance > from)) return count
	const keep = far[2]
	const fade = levels[1]
	let kept = 1 + (keep - 1) * Math.min((distance - from) / Math.max(to - from, 0.001), 1)
	if (levels[2] > 0) {
		kept = 1 + (levels[0] - 1) * Math.min((distance - from) / fade, 1)
		if (distance > to) kept += (keep - kept) * Math.min((distance - to) / fade, 1)
	}
	// (a bucket more than the shader keeps: what it leaves out of that is collapsed, as before)
	return starts[Math.min(PARTS, Math.ceil(kept * PARTS) + 1)]
}

/** 1 for a cell's state that burns or is burnt (`FOLIAGE_STATE`'s burning, burnt), else 0 */
const isCharred = (value: number): number => (value === 3 || value === 4 ? 1 : 0)

/**
 * A layer's grass and bushes as drawn: what a game's code reaches through the layer's part. See the file's comment
 *
 * @beta
 */
export class FoliageView implements CellLayerView {
	/** Where they are shaken now: `disturb` shakes them from code */
	readonly shake: BushShake
	/** What every material of it is drawn with this frame */
	readonly frameState: FoliageFrame
	/** The game's models, where a style of it draws them (`draw: 'models'`) */
	readonly models?: BushModels
	/** The grass's chunks: which wait to be laid, where each is, its level by its distance. None where no style draws grass */
	readonly chunks?: FoliageChunks
	/** What happened to each cell, as the grass's and the bushes' shaders read it */
	readonly state: FoliageStateTexture
	/** What each style says that the grass's shader reads as it draws */
	readonly styleTable: FoliageStyleTable
	/** Where the grass is pushed and laid down by who walks in it on this screen. None for models, which only shake */
	readonly walk?: FoliageWalk
	/** The cells it is drawn from where it grows from the ground's paint (`FoliageLook.on`): none where it grows where the layer is painted alone */
	readonly tileCells?: FoliageTileCells
	/** Settles once its textures are on the card and what was asked of it before is laid */
	readonly ready: Promise<void>
	/** How strong the sun is for what comes through the tips and shines (the client's light's intensity, 2 at most): the brightest of the sun's colour where left out */
	sunStrength?: number
	/** Every chunk drawn by the shader that may leave pixels out, whatever it holds: for measuring what `solidify` saves */
	neverSolid = false
	private readonly ruin: FoliageRuinView
	/** Paint on the ground under its ruined cells: none where the screen has no ground to paint */
	private readonly ruinPaints?: RuinPaints
	/** What plays over its cells burning: flames, smoke, embers, lights, the crackle (`FoliageFireView`) */
	private readonly fire?: FoliageFireView
	/** The view's four sides as the fire reads them, from the renderer's last frame (`viewPlanes`) */
	private readonly firePlanes: { normal: { x: number; y: number; z: number }; d: number }[] = []
	/** The shapes of its grass, a batch a chunk each: the first the layer's look's, the others its styles' where they differ */
	private readonly shapes: GrassShape[] = []
	/** The look by its groups, which the styles are laid from: the one given with this screen's changes over it (`setScreen`) */
	private parts: FoliageLookParts
	private screen?: (given: FoliageLookParts) => FoliageLookParts
	/** Which styles each chunk holds: what a change of a style's look lays again. None for models */
	private readonly held?: FoliageChunkStyles
	/** The values the game names for the layer, a byte a value: every value where it says none */
	private known?: Uint8Array
	private readonly unknownSaid = new Uint8Array(256)
	/** Each value's style as laid: undefined until asked, null for a value not drawn */
	private readonly laidStyles: (LaidStyle | null | undefined)[] = new Array(256)
	/** Each shape's chunks, by the chunk's key */
	private readonly grass: (GrassChunk | undefined)[][] = []
	/** Where the tufts tried in a chunk stand as the layout's first pass worked them out (`SPOT` numbers each), and how many each cell tried */
	private spots = new Float32Array(0)
	private readonly tried = new Uint16Array(256)
	/** The walls of cliffs over the map (`cliffCells`), worked out a chunk at a time as it is laid */
	private cliffs?: Uint8Array<ArrayBuffer>
	/** The ground's colours as the ground's view draws them, asked once a laying */
	private groundLook?: CellGroundColors | null
	private readonly groundRgb = new Float32Array(3)
	/** The cells about the cell being laid where its grass ends, by how far they are along x and z */
	private edgeCells = new Int16Array(64)
	private edgeCount = 0
	/** The way the map's wind blows as it is laid, for what faces or leans downwind: x, z, and 1 where it blows */
	private readonly layWind = new Float64Array(3)
	private disposed = false
	private readonly pool = new FoliagePool()
	/** Where a chunk's copies are copied aside as it is laid again where its cells changed (`keptCopies`): grown, never made again */
	private kept: { matrices: Float32Array; extras: Float32Array } = { matrices: new Float32Array(0), extras: new Float32Array(0) }
	/** Copies laid, all chunks together */
	private instances = 0
	private readonly bucketCounts = new Uint32Array(PARTS)
	private readonly cursors = new Uint32Array(PARTS)
	/** Where the camera looks (x, z), and is (x, y, z) */
	private readonly focus = new Float64Array(2)
	private readonly eye = new Float64Array(3)
	/** The distances the levels change at (`FoliageChunks.level`): mid, far, none */
	private readonly edges = new Float64Array([Infinity, Infinity, Infinity])
	private readonly touched: Int32Array
	private readonly touchedStamp: Uint32Array
	private stamp = 0
	private readonly unwait?: () => void
	/** Milliseconds since the part was made, whole, and when each walker rustled it last, and leaves flew off it, by id */
	private clock = 0
	private shownState?: Uint8Array
	private shownAway?: number
	private readonly heard = new Map<number, number>()
	private readonly flew = new Map<number, number>()
	private readonly inside: CellWalker[] = []
	private insideCount = 0
	private readonly nearby: CellWalker[] = []
	/** How much of its density is drawn, 0 to 1: the graphics settings' */
	private amount = 1
	private laid = false
	private readonly times = new Float64Array(3)
	/** The layer's block of uniforms, which every material of it binds */
	private readonly uniforms: Uniforms
	/** The textures on the card, once made */
	private textures?: { state: DataTexture; styles: DataTexture; walk: DataTexture }
	/** What `lay` was asked before the textures were there: all (true), or these cells */
	private waiting?: true | number[]
	/** Chunks drawn by the material that may leave pixels out, of all its shapes: what the stats say */
	private seenThrough = 0
	private readonly context: CellLayerContext
	private readonly log: (message: string) => void
	/** Milliseconds its last frame took on the CPU, the laying in it left out */
	get cost(): number {
		return this.times[0]
	}

	constructor(
		given: CellLayerContext,
		/** The look it was given: made with, or taken since (`relook`) */
		public look: FoliageLook
	) {
		this.log = given.log ?? ((message) => clientLog.warn('foliage', message))
		this.parts = foliageLookParts(look)
		const on = this.parts.on
		// (the client's part reads its context's terrain, cells, tileset and log, which this one has by the same names)
		if (on?.tiles.length) this.tileCells = new FoliageTileCells({ ...given, log: this.log } as unknown as ClientContext, on)
		const context = (this.context = (this.tileCells?.context as unknown as CellLayerContext | undefined) ?? given)
		this.shake = new BushShake(shakeOf(this.parts.walked))
		this.shake.radiusOf = this.radiusOf
		this.frameState = new FoliageFrame(this.shake)
		const { layer, terrain, renderer } = context
		this.touched = new Int32Array(0)
		this.touchedStamp = new Uint32Array(0)
		this.known = knownValues(context.values?.())
		this.state = new FoliageStateTexture(terrain.width, terrain.depth)
		this.styleTable = new FoliageStyleTable()
		this.ruin = new FoliageRuinView(this.state)
		this.frameState.ruin = this.ruin.uniforms
		this.uniforms = renderer.uniforms(new Float32Array(FOLIAGE_FLOATS))
		if (context.ground) this.ruinPaints = new RuinPaints(context, this.stateCells)
		// the fire over what burns, where there are effects to play it through (the client's own: see the file's header)
		const fx = given.fx
		if (fx) {
			const planes = this.firePlanes
			for (let i = 0; i < 4; i++) planes.push({ normal: { x: 0, y: 0, z: 0 }, d: 0 })
			this.fire = new FoliageFireView(
				{
					terrain,
					cells: () => context.cells(),
					sees: (x, z) => given.sees?.(x, z) ?? true,
					play: (sound, at, volume) => given.play?.(sound, at, volume),
					fx,
					lights: given.lights,
					loop: given.loop && ((sound) => given.loop!(sound)),
					burns: given.burns && ((value) => given.burns!(value))
				},
				this.ruin,
				this.viewPlanes
			)
		}
		// the styles that draw the game's models, by the bushes' own module; those that draw grass, here
		const draws = foliageDraws(this.parts)
		if (draws.grass) {
			// where every walker the player sees pushes the grass and lays it down (bushes only shake)
			this.walk = new FoliageWalk(terrain.width, terrain.depth)
			this.readWalked()
			const chunks = (this.chunks = new FoliageChunks(terrain.width, terrain.depth))
			this.held = new FoliageChunkStyles(chunks)
			this.touched = new Int32Array(chunks.count)
			this.touchedStamp = new Uint32Array(chunks.count)
			this.focus[0] = terrain.width / 2
			this.focus[1] = terrain.depth / 2
			this.unwait = context.budget?.waiting('foliage', () => chunks.pending > 0)
		}
		// what happened to the cells already (a map saved with its grass cut or burnt), as it begins
		this.layState()
		this.ready = this.make(draws)
		this.ready.catch((error) => this.log(`foliage ${layer}: ${String(error)}`))
	}

	/** Its textures made on the card, and what was asked of it meanwhile laid */
	private async make(draws: { grass: boolean; models: boolean }): Promise<void> {
		const { layer, terrain, renderer } = this.context
		const context = this.context
		const texture = (name: string, width: number, height: number) =>
			renderer.texture({ label: `foliage-${layer}-${name}`, width, height, format: 'rgba8unorm' })
		// (a layer of models alone has no walked grass: a texel in its place, bound by no shader of it)
		const [state, styles, walk] = await Promise.all([
			texture('state', terrain.width, terrain.depth),
			texture('styles', 256, 9),
			this.walk ? texture('walked', terrain.width * 2, terrain.depth) : texture('walked', 1, 1)
		])
		if (this.disposed) {
			for (const each of [state, styles, walk]) each.dispose()
			return
		}
		this.textures = { state, styles, walk }
		this.state.attach(state)
		this.styleTable.attach(styles)
		if (this.walk) this.walk.attach(walk)
		else walk.write(new Uint8Array(4))
		if (draws.models) {
			;(this as { models?: BushModels }).models = new BushModels(context, this.parts, this.frameState, {
				state: state.resource,
				uniforms: this.uniforms.resource,
				charred: () => this.charred
			})
			this.models!.setDetail(this.amount)
		}
		// the layer's own shape: the tuft every chunk draws the copies of
		if (draws.grass) this.shapeOf(madeShape(this.parts.shape, this.parts.light))
		const waiting = this.waiting
		this.waiting = undefined
		if (waiting) this.lay(waiting === true ? undefined : waiting)
	}

	/** How much of its density is drawn, 0 to 1: the graphics settings' tall grass */
	setDetail(amount: number): void {
		if (amount === this.amount) return
		this.amount = amount
		this.laidStyles.fill(undefined)
		this.models?.setDetail(amount)
		if (this.laid) this.lay()
	}

	/** How many tufts or models are laid */
	get drawn(): number {
		return (this.chunks ? this.instances : 0) + (this.models?.drawn ?? 0)
	}

	/** Whether anything of it is drawn */
	private get shown(): boolean {
		return this.instances > 0 || (this.models?.drawn ?? 0) > 0
	}

	/** Chunks that wait to be laid: none once a laying is done */
	get pending(): number {
		return (this.waiting ? 1 : 0) + (this.chunks?.pending ?? 0) + (this.models?.pending ?? 0)
	}

	/**
	 * What it costs now (`FoliageStats`): its chunks, those drawn at a level (the renderer leaves out those out of
	 * the view), its copies, those drawn, what its last laying took and its last frame
	 */
	get stats(): FoliageStats & { solid: number; seenThrough: number } {
		const { chunks, grass } = this
		let laid = 0
		let drawnChunks = 0
		let drawn = 0
		if (chunks)
			for (let s = 0; s < grass.length; s++)
				for (let key = 0; key < grass[s].length; key++) {
					const chunk = grass[s][key]
					if (!chunk) continue
					laid++
					if (!chunk.drawn) continue
					drawnChunks++
					drawn += chunk.drawn
				}
		return {
			chunks: laid + (this.models?.chunksLaid ?? 0),
			chunksDrawn: drawnChunks,
			instances: this.drawn,
			instancesDrawn: drawn + (this.models?.shownCount ?? 0),
			layMs: (chunks?.laying.ms ?? 0) + (this.models?.chunks?.laying.ms ?? 0),
			frameMs: this.cost,
			solid: laid - this.seenThrough,
			seenThrough: this.seenThrough
		}
	}

	/**
	 * The grass and the bushes laid out again from its cells: after they changed (these, or all), or the ground under
	 * them did. A few chunks' worth at once; a whole map's a few chunks a frame, the nearest the camera first
	 */
	lay(changed?: readonly number[]): void {
		// (before its textures are on the card nothing can be drawn: laid as they come)
		if (!this.textures) {
			if (!changed) this.waiting = true
			else if (this.waiting !== true) this.waiting = [...(this.waiting ?? []), ...changed]
			return
		}
		this.laid = true
		// where it grows from the ground's paint: its cells worked out again where the layer or the ground changed
		if (changed) this.tileCells?.at(changed)
		else this.tileCells?.whole()
		this.models?.lay(changed)
		const chunks = this.chunks
		if (!chunks) return
		this.held!.touch(changed)
		// the ground's colours and the wind asked again for this laying, as they are now
		this.groundLook = undefined
		this.readWind()
		const budget = this.context.budget
		if (changed) {
			if (!changed.length) return
			chunks.startLaying()
			chunks.markCells(changed)
			// the chunks it touched, once each: at once where they are few
			const stamp = ++this.stamp
			let count = 0
			for (let i = 0; i < changed.length && count <= CHANGED_AT_ONCE; i++) {
				const cell = changed[i]
				if (!(cell >= 0 && cell < chunks.changed.length)) continue
				const key = chunks.keyOf(cell)
				if (this.touchedStamp[key] === stamp) continue
				this.touchedStamp[key] = stamp
				this.touched[count++] = key
			}
			if (count <= CHANGED_AT_ONCE || !budget) chunks.layNow((key) => this.touchedStamp[key] === stamp || !budget, this.layChunk, budget)
			else this.layWaiting()
			return
		}
		const first = !this.instances && !this.grass.some((shape) => shape.some(Boolean))
		chunks.startLaying()
		chunks.markAll()
		// a small field at once; the rest in pieces, what is near where the camera looks first where nothing is drawn yet
		if (!budget || budget.free || this.copiesToLay() <= AT_ONCE) {
			chunks.layNow(() => true, this.layChunk, budget)
			return
		}
		if (first) chunks.layNow((key) => this.nearFocus(key), this.layChunk, budget)
		this.layWaiting()
	}

	/** The ground under these cells changed (or all of it): what stands on it laid again at its new heights */
	groundChanged(cells?: readonly number[]): void {
		this.cliffs = undefined
		this.lay(cells)
	}

	/**
	 * What happened to the layer's cells changed (`foliageStateLayer`): their state written into the texture the shader
	 * reads, and when what grows back started and how long it takes (`over`, as the rules said), when what burns caught
	 * (not said where it came into sight burning: `seen`)
	 */
	layState(changed?: readonly number[], over?: number, seen?: boolean): void {
		const { state } = this
		const cells = this.stateCells()
		const channel = FOLIAGE_STATE_CHANNEL.state
		// how many cells burn or are burnt, what a bush's leaves are left out for: kept by the cells told (this is the one
		// writer of the state's channel), so that a few told cost no pass over the map
		if (changed)
			for (let i = 0; i < changed.length; i++) {
				const cell = changed[i]
				const was = state.get(cell, channel)
				state.set(cell, channel, cells?.[cell] ?? 0)
				this.charred += isCharred(state.get(cell, channel)) - isCharred(was)
			}
		else {
			let charred = 0
			for (let c = 0, n = state.width * state.depth; c < n; c++) {
				state.set(c, channel, cells?.[c] ?? 0)
				charred += isCharred(state.get(c, channel))
			}
			this.charred = charred
		}
		const burns = this.context.burns
		const fire = this.fire
		fire?.telling()
		this.ruin.told(changed, cells, over, this.clock, seen, fire ? fire.burnsOf : burns && ((cell) => burns(this.context.cells()?.[cell] ?? 0) ?? 6))
		fire?.told(changed, cells, seen)
		this.ruinPaints?.lay(changed)
		state.upload()
	}
	/** Cells of the layer burning or burnt, as the state was last told */
	private charred = 0

	/**
	 * The state of each cell drawn: what is shown in the place of the rules' (`showState`), else the state layer's; all
	 * whole where there is none once a state was shown
	 */
	private readonly stateCells = (): Uint8Array | undefined =>
		this.shownState ?? this.context.terrain.cells[foliageStateLayer(this.context.layer)] ?? this.wholeState
	private wholeState?: Uint8Array

	/**
	 * Shows the cells in a state of the caller's in the place of the rules' (`FOLIAGE_STATE`), on this screen alone and
	 * written nowhere: an editor's preview of how a patch burns, is ruined and grows back. `cells` a value a cell of the
	 * map, row by row; `changed` the cells that changed since it was last shown (all when left out); `over` the seconds
	 * what turns to growing takes. None (`undefined`) shows the rules' state again
	 */
	showState(
		cells: Uint8Array | undefined,
		options: { changed?: readonly number[]; over?: number; burns?: (value: number) => number | undefined } = {}
	): void {
		const was = this.shownState
		this.shownState = cells
		// how long each style burns while it is shown (the editor's), over the rules'
		this.fire?.burnsShown(cells ? options.burns : undefined)
		if (cells) this.wholeState ??= new Uint8Array(cells.length)
		// back to the rules': every cell told again, as it is there
		this.layState(cells && was ? options.changed : undefined, options.over)
	}

	/** Whether a state of the caller's is shown in the place of the rules' (`showState`) */
	get stateShown(): boolean {
		return this.shownState !== undefined
	}

	/**
	 * Draws it as the camera would from `away` cells from where it looks, on the line it looks along: which copies are
	 * thinned out and at which level each chunk is drawn, to judge the levels without moving the camera. None
	 * (`undefined`) for where the camera is
	 */
	showAway(away: number | undefined): void {
		this.shownAway = away !== undefined && away > 0 ? away : undefined
	}

	/** The look it draws now, by its groups: the one it was given, with this screen's changes over it (`setScreen`) */
	get drawnLook(): FoliageLookParts {
		return this.parts
	}

	/**
	 * Takes another look in place, this screen's changes still over it: the chunks whose copies it changes laid again,
	 * and nothing where it changes only what the shader reads (the sway, the shakes, the levels). The values the game
	 * names are read again with it. Whether it could: not between grass and models, nor where the models are laid
	 * otherwise (a part is made anew for those)
	 */
	relook(look: FoliageLook): boolean {
		const given = foliageLookParts(look)
		const known = knownValues(this.context.values?.())
		const revalued = !sameKnown(known, this.known)
		if (revalued) {
			this.known = known
			this.unknownSaid.fill(0)
			this.models?.readKnown()
		}
		if (!this.take(this.screen ? this.screen(given) : given, revalued)) return false
		this.look = look
		return true
	}

	/**
	 * This screen's own changes over the look it is given, from now on: a function of that look, by its groups, to the
	 * look drawn; none for the look as given. Taken in place as `relook` takes a look: whether it could
	 */
	setScreen(screen: ((given: FoliageLookParts) => FoliageLookParts) | undefined): boolean {
		const given = foliageLookParts(this.look)
		if (!this.take(screen ? screen(given) : given)) return false
		this.screen = screen
		return true
	}

	/**
	 * Lays grass flat at these cells on this screen, 1 flat, 0 standing again at once, read by the shader, nothing laid
	 * again. It stands up again as its style's `walked.recover` says, never for 0
	 */
	flatten(cells: readonly number[], amount = 1): void {
		const { walk } = this
		if (!walk) return
		walk.flatten(cells, amount, this.context.cells())
		walk.upload()
	}

	/** How far around a walker it is bent, by the look (`walked.radius`): the springs' */
	private readonly radiusOf = (walker: CellWalker): number => {
		const walked = this.parts.walked
		const radius = walked ? walked.radius : undefined
		if (radius === 'size') return Math.min(Math.max((walker.radius ?? 0.5) * 2 + 0.6, 0.2), 3.2)
		return radius ?? 1.6
	}

	/** How it is walked through, from its look by its groups (`walked`): the springs' and the walked grass's, each style its own */
	private readWalked(): void {
		this.shake.look = shakeOf(this.parts.walked)
		this.walk?.setLook(this.parts.walked, (value) => {
			const style = foliageStyleLook(this.isKnown(value) ? this.parts : { ...this.parts, styles: undefined }, value)
			// bushes drawn as models shake, and are never laid down
			if (style === false || style.walked === false) return false
			return foliageDraw(style) === 'models' ? { ...style.walked, flatten: 0 } : style.walked
		})
	}

	/** Whether the game names a value of the layer: one it does not is drawn as the layer, and said once */
	private isKnown(value: number): boolean {
		if (!this.known || this.known[value]) return true
		// the style grass grown from the ground's paint is drawn as, its own (no value of the game's)
		if (this.tileCells?.ownStyle && value === this.tileCells.value) return true
		if (!this.unknownSaid[value]) {
			this.unknownSaid[value] = 1
			this.log(`Cells of ${this.context.layer} have the value ${value}, which the game does not name: drawn as the layer`)
		}
		return false
	}

	/**
	 * The look by its groups to draw from now on, in place: what the shader reads (the style table, the shakes, the
	 * levels, the sound) from the next frame, and the chunks holding a style whose copies are laid otherwise now laid
	 * again, at once where they are few, else a few a frame. Whether it could
	 */
	private take(next: FoliageLookParts, revalued = false): boolean {
		if (!revalued && sameLook(next, this.parts)) return true
		// where it grows from the ground's paint changed: made anew, its cells another layer's
		if (!sameLook(next.on, this.parts.on)) return false
		const draws = foliageDraws(next)
		const had = foliageDraws(this.parts)
		if (had.models !== draws.models || !this.chunks !== !draws.grass) return false
		// the bushes: the chunks holding a style of theirs laid otherwise, laid again
		if (this.models && !this.models.take(next)) return false
		if (!this.chunks) {
			this.parts = next
			this.readWalked()
			return true
		}
		const was = this.laidStyles.slice()
		this.parts = next
		this.readWalked()
		this.laidStyles.fill(undefined)
		const stale = new Uint8Array(256)
		let count = 0
		for (let value = 1; value < 256; value++) {
			const before = was[value]
			// (a value never asked for is on no chunk laid)
			if (before === undefined) continue
			if (!sameLook(before, this.styleOf(value))) {
				stale[value] = 1
				count++
			}
		}
		if (count) this.layStyles(stale)
		return true
	}

	/** The chunks that hold any of the values flagged laid again whole: at once where they are few, else a few a frame */
	private layStyles(values: Uint8Array): void {
		const chunks = this.chunks!
		const keys = this.held!.holding(values, this.context.cells())
		if (!keys.length) return
		const stamp = ++this.stamp
		for (const key of keys) {
			chunks.mark(key)
			this.touchedStamp[key] = stamp
		}
		chunks.startLaying()
		const budget = this.context.budget
		if (keys.length <= CHANGED_AT_ONCE || !budget) chunks.layNow((key) => this.touchedStamp[key] === stamp || !budget, this.layChunk, budget)
		else this.layWaiting()
	}

	/** Copies a whole laying lays, about: the cells with grass, at the most copies a style has */
	private copiesToLay(): number {
		const cells = this.context.cells()
		if (!cells) return 0
		let copies = 0
		for (let c = 0; c < cells.length; c++) {
			const value = cells[c]
			if (!value) continue
			const style = this.styleOf(value)
			if (!style) continue
			copies += style.per
			if (style.scatter) for (let i = 0; i < style.scatter.length; i++) copies += style.scatter[i].per * style.scatter[i].keep
		}
		return copies
	}

	/** The chunks waiting laid as long as the frame's budget allows, the nearest where the camera looks first */
	private layWaiting(): void {
		this.chunks?.layWaiting(this.focus[0], this.focus[1], this.context.budget, this.layChunk)
	}

	/** Whether a chunk is near where the camera looks: what a first laying lays at once (the client lays what its camera sees) */
	private nearFocus(key: number): boolean {
		const chunks = this.chunks!
		const reach = Math.hypot(this.eye[0] - this.focus[0], this.eye[2] - this.focus[1]) + 2 * chunks.size
		const dx = Math.max(chunks.x0(key) - this.focus[0], 0, this.focus[0] - chunks.x1(key))
		const dz = Math.max(chunks.z0(key) - this.focus[1], 0, this.focus[1] - chunks.z1(key))
		return dx * dx + dz * dz <= reach * reach
	}

	/** A value's style as its copies are laid, worked out the first time it is asked; null for one with no grass drawn */
	private styleOf(value: number): LaidStyle | null {
		const known = this.laidStyles[value]
		if (known !== undefined) return known
		const { parts, tileCells } = this
		// grass grown from the ground's paint, as its own style: the layer's look at its density and shorter, under its style's
		const style =
			tileCells?.ownStyle && value === tileCells.value
				? foliageStyleLook({ ...parts, density: parts.on?.density ?? 1, height: parts.on?.height ?? (parts.height ?? FOLIAGE_HEIGHT) * 0.7 }, value)
				: foliageStyleLook(this.isKnown(value) ? parts : { ...parts, styles: undefined }, value)
		let laid: LaidStyle | null = null
		if (style !== false && foliageDraw(style) === 'grass') {
			const per = Math.max(0, Math.round((style.density ?? 3) * this.amount))
			const tileset = this.context.tileset?.()
			if (per > 0) laid = laidStyleOf(style, per, this.shapeOf(madeShape(style.shape, style.light)), tileset)
			// the flowers mixed into it, each kind its shape's (a batch a chunk a shape, shared with every style of that shape)
			const scatter = style.scatter
			if (laid && scatter?.length) {
				laid.scatter = []
				for (let i = 0; i < scatter.length; i++) {
					const kind = laidScatterOf(style, scatter[i], i, this.amount, tileset, (shape) => this.shapeOf(madeShape(shape, style.light)))
					if (kind) laid.scatter.push(kind)
				}
			}
		}
		this.laidStyles[value] = laid
		// what the shader reads of it as it draws: how it moves in the wind, its colours up the blade and its light
		// (the client's writers take its own table, which this one is, less Babylon's texture)
		if (style !== false) writeWindRow(this.styleTable, value, style.wind, SWAY_STEP)
		if (style !== false) this.tableLook(value, style)
		if (style !== false) writeRuinRows(this.styleTable, value, style.ruined)
		return laid
	}

	/**
	 * What the shader reads of a style's colours and light (`FOLIAGE_STYLE_ROW`): its colours up the blade as parts of the
	 * tip's where it has stops, nothing where it has none (each copy shaded up its blade as the grass always was); how much
	 * light comes through its tips, how much it shines, how far up it fades into the ground; how much of its foot, its tip,
	 * its colours up the blade and its whole (the tint's fourth) is not seen (`FOLIAGE_STYLE_ROW.opacity`, 0 for all of
	 * it seen): a change of these alone lays nothing again
	 */
	private tableLook(value: number, style: Omit<FoliageLookParts, 'styles'>): void {
		const table = this.styleTable
		const { colors, light } = style
		const stops = colors?.stops
		const row = FOLIAGE_STYLE_ROW
		if (stops?.length) {
			const tip = colors?.tip ?? TIP
			const foot = colors?.foot ?? FOOT
			// a colour as a part of the tip's, a byte of 127.5 a whole
			const part = (color: FoliageColor, channel: number) => Math.min(2, color[channel] / Math.max(tip[channel], 0.004)) * 127.5
			const sorted = [...stops].sort((p, q) => p.at - q.at).slice(0, 2)
			for (let channel = 0; channel < 3; channel++) table.set(value, row.colors, channel, part(foot, channel))
			table.set(value, row.colors, 3, 255)
			for (let i = 0; i < 2; i++) {
				const stop = sorted[Math.min(i, sorted.length - 1)]
				for (let channel = 0; channel < 3; channel++) table.set(value, row.stops + i, channel, part(stop.color, channel))
				table.set(value, row.stops + i, 3, Math.min(Math.max(stop.at, 0), 1) * 255)
			}
		} else table.set(value, row.colors, 3, 0)
		// how much is not seen, 255 none of it: the foot's, the tip's, the whole style's; the two up the blade's in the row after
		const clear = (color: FoliageColor | undefined) => (1 - opacityOf(color)) * 255
		table.set(value, row.opacity, 0, clear(colors?.foot))
		table.set(value, row.opacity, 1, clear(colors?.tip))
		table.set(value, row.opacity, 2, clear(colors?.tint))
		const sorted = stops?.length ? [...stops].sort((p, q) => p.at - q.at) : undefined
		for (let i = 0; i < 2; i++) table.set(value, row.opacity + 1, i, sorted ? clear(sorted[Math.min(i, sorted.length - 1)].color) : 0)
		table.set(value, row.light, 0, Math.min(Math.max(light?.translucency ?? 0, 0), 1) * 255)
		table.set(value, row.light, 1, Math.min(Math.max(light?.specular ?? 0, 0), 1) * 255)
		table.set(value, row.light, 2, Math.min(Math.max(light?.footFade ?? 0, 0), 1) * 255)
	}

	/**
	 * The layer's shape for a style's (`madeShape`), made the first time one asks: its tuft near, and lighter ones
	 * further off where it has them, in one geometry, and its materials, which every style of that shape shares. Its index
	 */
	private shapeOf(made: MadeShape): number {
		const key = shapeKey(made)
		for (let i = 0; i < this.shapes.length; i++) if (shapeKey(this.shapes[i].made) === key) return i
		const index = this.shapes.length
		const lighter = hasLighterLevels(made)
		const levels = shapeLevels(lighter ? [tuftOf(made, 0), tuftOf(made, 1), tuftOf(made, 2)] : [tuftOf(made, 0)])
		const shape: GrassShape = {
			made,
			geometry: this.geometryOf(levels),
			runs: levels.runs,
			materials: {},
			lighter,
			solidable: made.kind === 'blade' || made.kind === 'tuft'
		}
		this.shapes.push(shape)
		this.grass.push([])
		// a card's picture, cut out (not blended: nothing to sort, and seen through as the rest is): plain until it has loaded
		if (made.kind === 'cross' && made.texture) void this.loadPicture(index, made.texture)
		// a model of the game's as the tuft: drawn as a tuft until it has loaded, then with its vertices
		if (made.kind === 'mesh') void this.loadModel(index)
		return index
	}

	private geometryOf(levels: { positions: Float32Array; normals: Float32Array; colors: Float32Array; uvs: Float32Array; indices: Uint32Array }): Geometry {
		return this.context.renderer.geometry({
			positions: levels.positions,
			indices: levels.indices,
			normals: levels.normals,
			uvs: levels.uvs,
			streams: { color: levels.colors }
		})
	}

	/** A shape's material: the one that leaves no pixel out, or the one that may (the clearings, what is partly seen, a picture's cut) */
	private materialOf(shape: GrassShape, solid: boolean): Material {
		const which = solid ? 'solid' : 'seen'
		let material = shape.materials[which]
		if (!material) {
			const { renderer } = this.context
			const { made, picture } = shape
			const textures = this.textures!
			const flags = [
				solid ? 'solid' : '',
				picture ? 'picture' : '',
				picture && shape.cut !== undefined ? `cutout:${shape.cut}` : '',
				// lit by the way each blade faces, on both of its sides
				made.normals === 'true' ? 'twosided' : '',
				made.shadows ? 'shadows' : ''
			]
				.filter(Boolean)
				.join(' ')
			material = shape.materials[which] = renderer.kindMaterial(FOLIAGE_GRASS, {
				flags,
				bindings: picture ? GRASS_PICTURE_BINDINGS : GRASS_BINDINGS,
				resources: {
					uniforms: this.uniforms.resource,
					foliageState: textures.state.resource,
					foliageStyles: textures.styles.resource,
					foliageWalk: textures.walk.resource,
					...(picture && { picture: picture.resource, pictureSampler: renderer.samplers.picture })
				},
				backFaceCulling: false
			})
		}
		return material
	}

	/** A shape's picture taken: its chunks drawn with it from now on */
	private pictured(index: number, picture: Picture, cut: number | undefined): void {
		const shape = this.shapes[index]
		shape.picture = picture
		shape.cut = cut
		shape.solidable = false
		shape.materials.solid = shape.materials.seen = undefined
		for (const chunk of this.grass[index])
			if (chunk) {
				chunk.solid = false
				chunk.batch.use(this.materialOf(shape, false))
			}
	}

	/** A card's picture loaded from the game's files */
	private async loadPicture(index: number, path: string): Promise<void> {
		const { renderer, asset, layer } = this.context
		try {
			const response = await fetch(/^(\w+:|\/)/.test(path) || !asset ? path : asset(path))
			if (!response.ok) throw new Error(`${response.status}`)
			const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' })
			const picture = await renderer.picture(bitmap).finally(() => bitmap.close?.())
			if (this.disposed) return picture.dispose()
			this.pictured(index, picture, this.shapes[index].made.alphaCutoff)
		} catch (error) {
			this.log(`foliage ${layer}: the picture "${path}" of its cards could not be drawn: ${error instanceof Error ? error.message : error}`)
		}
	}

	/**
	 * A shape that is a model of the game's (`mesh`), loaded: its vertices as a tuft a unit tall (`modelData`), its picture
	 * on the shape's material (cut out where it is see-through), every chunk of it laid again with them
	 */
	private async loadModel(index: number): Promise<void> {
		const shape = this.shapes[index]
		const { src } = shape.made
		const { models, layer } = this.context
		if (!src || !models) {
			this.log(`foliage ${layer}: a tuft of a model (shape.kind 'mesh') wants a model (shape.src) and the screen's models: drawn as a tuft`)
			return
		}
		try {
			const model = await models.load(src)
			if (this.disposed) return
			// (the piece with the most triangles: a tuft is one draw, as the client's merged model is one material here)
			const piece = model.pieces.reduce((most, each) => (each.indices.length > most.indices.length ? each : most), model.pieces[0])
			const data = piece && modelData(piece)
			if (!data) throw new Error('it has no triangles, or no height')
			const was = shape.geometry
			shape.geometry = this.geometryOf(shapeLevels([data]))
			shape.runs = shapeLevels([data]).runs
			if (piece.look.picture && data.uvs) this.pictured(index, piece.look.picture, piece.look.cutout ? shape.made.alphaCutoff : undefined)
			// its chunks made again with its vertices
			const chunks = this.chunks!
			for (let key = 0; key < this.grass[index].length; key++)
				if (this.grass[index][key]) {
					this.release(key, index)
					chunks.mark(key)
				}
			was.dispose()
			this.layWaiting()
		} catch (error) {
			this.log(`foliage ${layer}: the model "${src}" could not be drawn as a tuft: ${error instanceof Error ? error.message : error}`)
		}
	}

	/** The way the map's wind blows now, for what faces or leans downwind as it is laid */
	private readWind(): void {
		const wind = this.context.wind?.now
		const length = wind ? Math.hypot(wind.x, wind.z) : 0
		this.layWind[0] = wind && length > 0 ? wind.x / length : 0
		this.layWind[1] = wind && length > 0 ? wind.z / length : 1
		this.layWind[2] = wind?.blowing && length > 0 ? 1 : 0
	}

	/** The colour of the ground under a cell, into `groundRgb`: its tile's, or the colour of ground nothing is painted on there */
	private groundUnder(c: number): void {
		const out = this.groundRgb
		if (this.groundLook === undefined) this.groundLook = this.context.groundColors?.() ?? null
		const look = this.groundLook
		const { terrain } = this.context
		const tile = terrain.tiles[c]
		let color: Readonly<Rgb> | undefined = look && tile ? look.tiles[tile] : undefined
		if (!color && look) {
			const x = (c % terrain.width) + 0.5
			const z = Math.floor(c / terrain.width) + 0.5
			color = look.natural(terrain.slopeAt(x, z), terrain.heightAt(x, z))
		}
		out[0] = color?.[0] ?? 0.36
		out[1] = color?.[1] ?? 0.56
		out[2] = color?.[2] ?? 0.24
	}

	/** Whether grass of a style grows in a cell, by what is there: water, what blocks, a building, the wall of a cliff, the tile */
	private grows(c: number, style: LaidStyle): boolean {
		const { terrain } = this.context
		if (style.offWater && terrain.water[c]) return false
		if (style.offDoodads && (terrain.blocked[c] === BLOCKS_BUILD || terrain.blocked[c] === BLOCKS_WALK)) return false
		if (style.offBuildings && this.context.covered?.[c]) return false
		if (style.offCliffs && this.cliffs?.[c]) return false
		const tile = terrain.tiles[c]
		if (style.road && tile === style.road) return false
		if (style.tiles && !style.tiles[tile]) return false
		if (style.notTiles?.[tile]) return false
		return true
	}

	/** The cells within `reach` of a cell where its grass ends (none there, or none drawn), into `edgeCells`: how many */
	private edgesAround(cx: number, cz: number, reach: number): number {
		const cells = this.context.cells()!
		const { width, depth } = this.context.terrain
		let count = 0
		for (let dz = -reach; dz <= reach; dz++) {
			const z = cz + dz
			if (z < 0 || z >= depth) continue
			for (let dx = -reach; dx <= reach; dx++) {
				const x = cx + dx
				if (x < 0 || x >= width || (dx === 0 && dz === 0)) continue
				const value = cells[z * width + x]
				if (value && this.styleOf(value)) continue
				if (count * 2 + 2 > this.edgeCells.length) {
					const grown = new Int16Array(this.edgeCells.length * 2)
					grown.set(this.edgeCells)
					this.edgeCells = grown
				}
				this.edgeCells[count * 2] = x
				this.edgeCells[count * 2 + 1] = z
				count++
			}
		}
		return (this.edgeCount = count)
	}

	/** How far a point is from the nearest of the cells `edgesAround` found, in cells: Infinity where there is none */
	private edgeDistance(x: number, z: number): number {
		const cells = this.edgeCells
		let least = Infinity
		for (let i = 0; i < this.edgeCount; i++) {
			const ex = cells[i * 2]
			const ez = cells[i * 2 + 1]
			const dx = ex > x ? ex - x : x > ex + 1 ? x - ex - 1 : 0
			const dz = ez > z ? ez - z : z > ez + 1 ? z - ez - 1 : 0
			const d = dx * dx + dz * dz
			if (d < least) least = d
		}
		return Math.sqrt(least)
	}

	/**
	 * A chunk laid, each of its shapes: whole, or again only where its cells changed (`FoliageChunks.changed`), the copies
	 * of the others kept as they were. Its bounds those of all its shapes' copies
	 */
	private readonly layChunk = (key: number, whole: boolean): void => {
		const chunks = this.chunks!
		const { terrain } = this.context
		// the walls of cliffs in it, as the ground is now
		const x0 = chunks.x0(key)
		const z0 = chunks.z0(key)
		this.cliffs ??= new Uint8Array(terrain.width * terrain.depth)
		if (this.cliffs.length === terrain.width * terrain.depth)
			cliffCells(terrain, this.cliffs, { x: x0, z: z0, width: chunks.x1(key) - x0, depth: chunks.z1(key) - z0 })
		// (a shape is made as a style of it is first met: those made while this chunk is laid are laid in it too)
		for (let s = 0; s < this.shapes.length; s++) this.layShape(key, whole, s)
		const bounds = chunks.bounds
		chunks.empty(key)
		for (let s = 0; s < this.shapes.length; s++) {
			const chunk = this.grass[s][key]
			if (!chunk) continue
			for (let i = 0; i < 3; i++) {
				if (chunk.bounds[i] < bounds[key * 6 + i]) bounds[key * 6 + i] = chunk.bounds[i]
				if (chunk.bounds[i + 3] > bounds[key * 6 + i + 3]) bounds[key * 6 + i + 3] = chunk.bounds[i + 3]
			}
		}
		chunks.levels[key] = FOLIAGE_LEVEL.near
	}

	/**
	 * A chunk's copies of one shape laid: in the order of their parts' buckets, written into its arrays (the pool's),
	 * which its batch keeps and sends when told (`touch`): the same batch laying after laying, a new one only where it
	 * outgrew its arrays.
	 *
	 * Two passes over its cells: the first tries each cell's tufts and keeps those that grow (where they stand, how thick
	 * it grows there, how near its edge), counting them by their buckets; the second lays those kept. Placed, sized, turned
	 * and coloured by the cell, the tuft and the seed alone: the same tufts every laying
	 */
	private layShape(key: number, whole: boolean, shape: number): void {
		const chunks = this.chunks!
		const { terrain } = this.context
		const { width, depth, heights, vertsX } = terrain
		const cells = this.context.cells()
		const size = chunks.size
		const x0 = chunks.x0(key)
		const x1 = chunks.x1(key)
		const z0 = chunks.z0(key)
		const z1 = chunks.z1(key)
		const old = this.grass[shape][key]
		const { changed } = chunks
		const counts = this.bucketCounts
		counts.fill(0)
		const keep = !whole && old !== undefined
		const { tried } = this
		tried.fill(0)
		let n = 0
		// the copies kept, of the cells that did not change
		if (keep) {
			const tufts = old.extras
			for (let i = 0; i < old.count; i++) {
				const local = tufts[i * EXTRA + 6]
				const lz = (local / size) | 0
				if (changed[(z0 + lz) * width + x0 + local - lz * size]) continue
				counts[(tufts[i * EXTRA + 5] * PARTS) | 0]++
				n++
			}
		}
		// the first pass: each cell laid anew, its tufts tried, where they stand and whether each grows
		let spot = 0
		if (cells)
			for (let cz = z0; cz < z1; cz++)
				for (let cx = x0; cx < x1; cx++) {
					const c = cz * width + cx
					const value = cells[c]
					if (!value || (keep && !changed[c])) continue
					const main = this.styleOf(value)
					if (!main || !this.grows(c, main)) continue
					// the style's tufts, then each kind of flowers mixed into it (`scatter`): those of this shape
					const kinds = main.scatter
					for (let p = -1, parts = kinds?.length ?? 0; p < parts; p++) {
						const style = p < 0 ? main : kinds![p]
						if (style.shape !== shape) continue
						const { tries, salt, jitter, grid, clump, thin, keep: share } = style
						if ((spot + tries) * SPOT > this.spots.length) {
							const grown = new Float32Array(Math.max(1024, (spot + tries) * SPOT * 2))
							grown.set(this.spots)
							this.spots = grown
						}
						const spots = this.spots
						const edged = style.reach > 0 && this.edgesAround(cx, cz, style.reach) > 0
						tried[(cz - z0) * size + cx - x0] += tries
						// scattered from a grid by `jitter`: the grass as it always was at 0.8, 0.1 to 0.9 of the cell
						const off = jitter === JITTER ? 0.1 : (1 - jitter) / 2
						const gridded = jitter < JITTER ? 1 - jitter / JITTER : 0
						for (let k = 0; k < tries; k++, spot++) {
							// (`cellHash` written out, the same numbers: a call that gives back a number makes one, a copy at a time)
							let s = Math.sin(c * 12.9898 + k * 78.233 + salt) * 43758.5453
							let x = cx + off + (s - Math.floor(s)) * jitter
							s = Math.sin(c * 12.9898 + (k + 17) * 78.233 + salt) * 43758.5453
							let z = cz + off + (s - Math.floor(s)) * jitter
							if (gridded > 0) {
								x += (((k % grid) + 0.5) / grid - 0.5) * gridded
								z += ((Math.floor(k / grid) + 0.5) / grid - 0.5) * gridded
							}
							const o = spot * SPOT
							spots[o] = x
							spots[o + 1] = z
							spots[o + 3] = edged ? this.edgeDistance(x, z) : Infinity
							// how likely it grows here: thicker and thinner in patches, thinner towards the edge, not on a slope it does not take
							let chance = share
							if (clump) chance *= 1 + clump.amount * (2 * foliageNoise(x, z, clump.scale, clump.seed) - 1)
							if (thin) chance *= thin.to + (1 - thin.to) * Math.min(spots[o + 3] / thin.cells, 1)
							if (style.slope) {
								const tan = this.slopeAt(x, z)
								if (tan < style.slope[0] || tan > style.slope[1]) chance = 0
							}
							if (chance < 1) {
								s = Math.sin(c * 12.9898 + (k + 163) * 78.233 + salt) * 43758.5453
								if (!(s - Math.floor(s) < chance)) {
									spots[o + 2] = -1
									continue
								}
							}
							let j = Math.imul(c ^ 0x5bd1e995, 0x85ebca6b) ^ Math.imul(k + 0x27d4eb2f, 0xc2b2ae35)
							j ^= j >>> 15
							j = Math.imul(j, 0x2c1b3c6d)
							j ^= j >>> 12
							const at = (k + (j >>> 0) / 4294967296) / tries
							spots[o + 2] = at
							counts[(at * PARTS) | 0]++
							n++
						}
					}
				}
		if (!n) {
			this.release(key, shape)
			return
		}
		const { pool } = this
		// into the arrays it had, where they have room: the copies kept read from a copy of them taken first
		const inPlace = old !== undefined && old.matrices.length >= n * 16 && old.extras.length >= n * EXTRA
		const matrices = inPlace ? old.matrices : pool.take(n, 16)
		// (a copy's colour, then its tuft's own: one array, as its batch reads them)
		const colors = inPlace ? old.extras : pool.take(n, EXTRA)
		const kept = keep ? this.keptCopies(old) : undefined
		const starts = old?.starts ?? new Uint32Array(PARTS + 1)
		const cursors = this.cursors
		let sum = 0
		for (let b = 0; b < PARTS; b++) {
			starts[b] = cursors[b] = sum
			sum += counts[b]
		}
		starts[PARTS] = sum
		let minX = Infinity
		let minY = Infinity
		let minZ = Infinity
		let maxX = -Infinity
		let maxY = -Infinity
		let maxZ = -Infinity
		let wide = 0
		if (kept) {
			const { matrices: om, extras: oe } = kept
			for (let i = 0; i < old!.count; i++) {
				const local = oe[i * EXTRA + 6]
				const lz = (local / size) | 0
				if (changed[(z0 + lz) * width + x0 + local - lz * size]) continue
				const at = cursors[(oe[i * EXTRA + 5] * PARTS) | 0]++
				const from = i * 16
				const to = at * 16
				for (let j = 0; j < 16; j++) matrices[to + j] = om[from + j]
				for (let j = 0; j < EXTRA; j++) colors[at * EXTRA + j] = oe[i * EXTRA + j]
				const x = om[from + 12]
				const y = om[from + 13]
				const z = om[from + 14]
				if (x < minX) minX = x
				if (x > maxX) maxX = x
				if (z < minZ) minZ = z
				if (z > maxZ) maxZ = z
				if (y < minY) minY = y
				if (y + om[from + 5] > maxY) maxY = y + om[from + 5]
				const across = Math.abs(om[from]) + Math.abs(om[from + 2]) + Math.abs(om[from + 4]) + Math.abs(om[from + 6])
				if (across > wide) wide = across
			}
		}
		// the second pass: the tufts that grow laid
		spot = 0
		const windX = this.layWind[0]
		const windZ = this.layWind[1]
		const blowing = this.layWind[2] > 0
		const ground = this.groundRgb
		if (cells)
			for (let cz = z0; cz < z1; cz++)
				for (let cx = x0; cx < x1; cx++) {
					const local = (cz - z0) * size + cx - x0
					if (!tried[local]) continue
					const c = cz * width + cx
					const value = cells[c]
					const main = this.styleOf(value)!
					// the style's tufts, then each kind of flowers mixed into it: those of this shape, in the order the first pass tried them
					const kinds = main.scatter
					for (let p = -1, parts = kinds?.length ?? 0; p < parts; p++) {
						const style = p < 0 ? main : kinds![p]
						if (style.shape !== shape) continue
						const { tries, tips, height, small, big, foot, tip: tipOf, salt, wide: widths, sizeNoise, shrink, lean, vary, patches, dry, tint } = style
						const tinted = style.ground > 0 || style.footFade > 0
						if (tinted) this.groundUnder(c)
						// the ground's colour laid with each copy where it fades into it at its foot: a byte a colour
						const under =
							style.footFade > 0 ? Math.round(ground[0] * 255) * 65536 + Math.round(ground[1] * 255) * 256 + Math.round(ground[2] * 255) : 0
						for (let k = 0; k < tries; k++, spot++) {
							const o = spot * SPOT
							const part = this.spots[o + 2]
							if (part < 0) continue
							const x = this.spots[o]
							const z = this.spots[o + 1]
							// the ground's height under it (`Terrain.heightAt` written out, the same numbers), and its slope
							const ix = x < width - 1 ? Math.floor(x) : width - 1
							const iz = z < depth - 1 ? Math.floor(z) : depth - 1
							const fx = x - ix
							const fz = z - iz
							const v = iz * vertsX + ix
							const h00 = heights[v]
							const h10 = heights[v + 1]
							const h01 = heights[v + vertsX]
							const h11 = heights[v + vertsX + 1]
							const lower = fx + fz <= 1
							const y = (lower ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz)) - 0.03
							let s = Math.sin(c * 12.9898 + (k + 31) * 78.233 + salt) * 43758.5453
							let each = small + (s - Math.floor(s)) * (big - small)
							if (sizeNoise) each *= Math.max(0, 1 + sizeNoise.amount * (2 * foliageNoise(x, z, sizeNoise.scale, sizeNoise.seed) - 1))
							if (shrink) each *= shrink.to + (1 - shrink.to) * Math.min(this.spots[o + 3] / shrink.cells, 1)
							s = Math.sin(c * 12.9898 + (k + 53) * 78.233 + salt) * 43758.5453
							let yaw = style.anyYaw ? (s - Math.floor(s)) * Math.PI * 2 : style.yaw[0] + (s - Math.floor(s)) * (style.yaw[1] - style.yaw[0])
							if (style.faceWind > 0 && blowing) {
								// turned towards facing downwind: its z the wind's way
								let turn = Math.atan2(windX, windZ) - yaw
								turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2
								yaw += turn * style.faceWind
							}
							let across = each * 1.4
							if (widths[0] !== widths[1]) {
								s = Math.sin(c * 12.9898 + (k + 101) * 78.233 + salt) * 43758.5453
								across *= widths[0] + (s - Math.floor(s)) * (widths[1] - widths[0])
							} else if (widths[0] !== 1) across *= widths[0]
							const tall = each * height
							const cos = Math.cos(yaw) * across
							const sin = Math.sin(yaw) * across
							const at = cursors[(part * PARTS) | 0]++
							// turned about its foot and sized, as `Matrix.Compose` makes it
							const m = at * 16
							matrices[m] = cos
							matrices[m + 1] = 0
							matrices[m + 2] = -sin
							matrices[m + 3] = 0
							// standing up, or leaning, or at right angles to the ground (its up leant over, its foot as it was)
							let ux = 0
							let uy = 1
							let uz = 0
							if (!style.upright) {
								const gx = lower ? h10 - h00 : h11 - h01
								const gz = lower ? h01 - h00 : h11 - h10
								ux = -gx
								uz = -gz
							}
							if (lean[1] > 0) {
								s = Math.sin(c * 12.9898 + (k + 113) * 78.233 + salt) * 43758.5453
								const tilt = Math.tan(lean[0] + (s - Math.floor(s)) * (lean[1] - lean[0]))
								let way = style.leanTo
								if (way === -2 && blowing) {
									ux += windX * tilt * uy
									uz += windZ * tilt * uy
								} else {
									if (way < 0) {
										s = Math.sin(c * 12.9898 + (k + 127) * 78.233 + salt) * 43758.5453
										way = (s - Math.floor(s)) * Math.PI * 2
									}
									// around from north (-z), as the wind's way is said
									ux += Math.sin(way) * tilt * uy
									uz -= Math.cos(way) * tilt * uy
								}
							}
							if (ux !== 0 || uz !== 0) {
								const length = Math.sqrt(ux * ux + uy * uy + uz * uz)
								matrices[m + 4] = (ux / length) * tall
								matrices[m + 5] = (uy / length) * tall
								matrices[m + 6] = (uz / length) * tall
							} else {
								matrices[m + 4] = 0
								matrices[m + 5] = tall
								matrices[m + 6] = 0
							}
							matrices[m + 7] = 0
							matrices[m + 8] = sin
							matrices[m + 9] = 0
							matrices[m + 10] = cos
							matrices[m + 11] = 0
							matrices[m + 12] = x
							matrices[m + 13] = y
							matrices[m + 14] = z
							matrices[m + 15] = 1
							// the tips' colour, a little lighter or darker tuft by tuft; the foot is darkened by the mesh's own colours
							s = Math.sin(c * 12.9898 + (k + 71) * 78.233 + salt) * 43758.5453
							const shade = 1 - vary + (s - Math.floor(s)) * 2 * vary
							const q = at * EXTRA
							// one of its tips colours, where it has several (flowers: `FoliageScatter.colors`)
							let tip: FoliageColor = tipOf
							if (tips) {
								s = Math.sin(c * 12.9898 + (k + 173) * 78.233 + salt) * 43758.5453
								tip = tips[Math.min(tips.length - 1, ((s - Math.floor(s)) * tips.length) | 0)]
							}
							if (style.gradient) {
								// the colours up the blade are the style table's, parts of this
								colors[q] = tip[0] * shade
								colors[q + 1] = tip[1] * shade
								colors[q + 2] = tip[2] * shade
							} else {
								s = Math.sin(c * 12.9898 + (k + 89) * 78.233 + salt) * 43758.5453
								const mix = (s - Math.floor(s)) * 0.35
								colors[q] = (tip[0] * (1 - mix) + foot[0] * mix) * shade
								colors[q + 1] = (tip[1] * (1 - mix) + foot[1] * mix) * shade
								colors[q + 2] = (tip[2] * (1 - mix) + foot[2] * mix) * shade
							}
							// how much of the copy is seen (`FoliageColor`'s fourth): its flower's, its patch's and dried's, the shader's to
							// draw by a pattern of pixels; the foot's, the tip's and the tint's are the style table's
							colors[q + 3] = tip.length > 3 ? opacityOf(tip) : 1
							if (style.hue > 0 || style.saturation > 0) {
								s = Math.sin(c * 12.9898 + (k + 139) * 78.233 + salt) * 43758.5453
								const turn = (s - Math.floor(s) - 0.5) * style.hue
								s = Math.sin(c * 12.9898 + (k + 151) * 78.233 + salt) * 43758.5453
								shiftColor(colors, q, turn, 1 + (2 * (s - Math.floor(s)) - 1) * style.saturation)
							}
							if (patches) {
								const t = (foliageNoise(x, z, patches.scale, patches.seed) - 0.35) / 0.3
								const f = patches.amount * (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
								for (let i = 0; i < 3; i++) colors[q + i] += (patches.to[i] - colors[q + i]) * f
								if (patches.to.length > 3) colors[q + 3] += (opacityOf(patches.to) - colors[q + 3]) * f
							}
							if (dry) {
								for (let i = 0; i < 3; i++) colors[q + i] += (dry.to[i] - colors[q + i]) * dry.amount
								if (dry.to.length > 3) colors[q + 3] += (opacityOf(dry.to) - colors[q + 3]) * dry.amount
							}
							if (style.ground > 0) for (let i = 0; i < 3; i++) colors[q + i] += (ground[i] - colors[q + i]) * style.ground
							if (tint) for (let i = 0; i < 3; i++) colors[q + i] *= tint[i]
							colors[q + 4] = value
							colors[q + 5] = part
							colors[q + 6] = local
							colors[q + 7] = under
							if (x < minX) minX = x
							if (x > maxX) maxX = x
							if (z < minZ) minZ = z
							if (z > maxZ) maxZ = z
							if (y < minY) minY = y
							if (y + tall > maxY) maxY = y + tall
							const reach = across + Math.abs(matrices[m + 4]) + Math.abs(matrices[m + 6])
							if (reach > wide) wide = reach
						}
					}
				}
		// every copy wholly seen by its own colour, or one partly (a patch's, a flower's): a pattern may be left out of it
		let allSeen = true
		for (let q = 3; q < n * EXTRA; q += EXTRA)
			if (colors[q] !== 1) {
				allSeen = false
				break
			}
		// its bounds: the feet and the tips, and what the shader may move them by
		const reach = wide + REACH
		const bounds = old?.bounds ?? new Float32Array(6)
		bounds[0] = minX - reach
		bounds[1] = minY - 0.5
		bounds[2] = minZ - reach
		bounds[3] = maxX + reach
		bounds[4] = maxY + 0.5
		bounds[5] = maxZ + reach
		const drawn = this.shapes[shape]
		if (old && inPlace) {
			// the batch it has, its arrays written as far as its copies go
			old.batch.touch(n)
			this.instances -= old.count
			old.count = old.drawn = n
			old.whole = allSeen
			old.batch.limit(n)
		} else {
			// a batch of its arrays, room and all, written again from now on
			// (by the shader that leaves no pixel out from the start where it may: a clearing over it is seen the frame after)
			const solid = old?.solid ?? (!this.neverSolid && drawn.solidable && allSeen && !seenThroughStyles(this.styleTable))
			const batch = this.context.renderer.batch(drawn.geometry, this.materialOf(drawn, solid), matrices, n, { extra: colors, box: bounds })
			if (drawn.lighter) batch.range(drawn.runs[0][0], drawn.runs[0][1])
			if (old) {
				old.batch.dispose()
				pool.give(old.matrices)
				pool.give(old.extras)
				this.instances -= old.count
				old.batch = batch
				old.matrices = matrices
				old.extras = colors
				old.count = old.drawn = n
				old.whole = allSeen
				old.level = FOLIAGE_LEVEL.near
			} else {
				this.grass[shape][key] = { batch, level: FOLIAGE_LEVEL.near, bounds, matrices, extras: colors, count: n, starts, drawn: n, whole: allSeen, solid }
				if (!solid) this.seenThrough++
			}
		}
		this.instances += n
	}

	/** The tangent of the ground's slope at a point, of the triangle it is in as `Terrain.heightAt` reads it */
	private slopeAt(x: number, z: number): number {
		const { width, depth, heights, vertsX } = this.context.terrain
		const ix = x < width - 1 ? Math.floor(x) : width - 1
		const iz = z < depth - 1 ? Math.floor(z) : depth - 1
		const v = iz * vertsX + ix
		const lower = x - ix + (z - iz) <= 1
		const gx = lower ? heights[v + 1] - heights[v] : heights[v + vertsX + 1] - heights[v + vertsX]
		const gz = lower ? heights[v + vertsX] - heights[v] : heights[v + vertsX + 1] - heights[v + 1]
		return Math.sqrt(gx * gx + gz * gz)
	}

	/** A chunk's copies as laid, copied aside: what a laying of its changed cells reads the copies it keeps from */
	private keptCopies(chunk: GrassChunk): { matrices: Float32Array; extras: Float32Array } {
		const { count } = chunk
		let { kept } = this
		if (kept.matrices.length < count * 16) {
			const { pool } = this
			pool.give(kept.matrices)
			pool.give(kept.extras)
			kept = this.kept = { matrices: pool.take(count, 16), extras: pool.take(count, EXTRA) }
		}
		kept.matrices.set(chunk.matrices.subarray(0, count * 16))
		kept.extras.set(chunk.extras.subarray(0, count * EXTRA))
		return kept
	}

	/** A chunk's copies of a shape, with nothing to draw: its batch let go of, its arrays given back */
	private release(key: number, shape: number): void {
		const old = this.grass[shape][key]
		if (!old) return
		old.batch.dispose()
		this.pool.give(old.matrices)
		this.pool.give(old.extras)
		this.instances -= old.count
		if (!old.solid) this.seenThrough--
		this.grass[shape][key] = undefined
	}

	/**
	 * Shakes the bushes at a place, as one moving through them would (`strength` 1): what the rules tell of one hidden
	 * in them (`rustle`), or a game's code (an explosion, a deer)
	 */
	disturb(x: number, z: number, strength = 1): void {
		if (this.parts.walked === false) return
		this.shake.disturb(x, z, strength)
		const cells = this.context.cells()
		if (this.walk && cells) this.walk.push(x, z, strength, cells)
		this.heardAt(x, z)
	}

	/** A rustle where it was shaken by what the player does not see: as loud as one moving through */
	private heardAt(x: number, z: number): void {
		const sound = this.parts.sound ?? false
		if (sound) this.context.play?.(sound, { x, z }, this.parts.volume ?? 0.7)
	}

	/** How far it is thinned and where it fades out, from its look (`levels`, or `far` said the old way), into the frame's state */
	private readLevels(): void {
		const { frameState } = this
		// (`far` said the old way is in `levels`: the look is read by its groups)
		const levels = this.parts.levels
		// the distances times the quality's level of detail, as the bushes' and every model's are (`WorldDetail.scale`:
		// half on low, three quarters on medium, as the look says on high)
		const scale = this.context.detail?.scale ?? 1
		const from = levels?.mid === undefined ? undefined : levels.mid * scale
		const to = levels?.far === undefined ? undefined : levels.far * scale
		const keep = levels?.farKeeps
		const far = frameState.far
		if (from !== undefined && to !== undefined && to > from) {
			far[0] = from
			far[1] = to
			far[2] = Math.min(Math.max(keep ?? 0.25, 0.02), 1)
		} else {
			far[0] = 0
			far[1] = 1
			far[2] = 1
		}
		// a part from mid to far where the look says one (`midKeeps`), faded to over `fade`: the far part no more than it
		const parts = frameState.levels
		const midKeeps = levels?.midKeeps
		parts[0] = midKeeps === undefined ? 1 : Math.min(Math.max(midKeeps, 0.02), 1)
		parts[1] = Math.max(levels?.fade ?? 4, 0.001)
		parts[2] = midKeeps === undefined ? 0 : 1
		if (parts[2] && far[0] > 0) far[2] = Math.min(far[2], parts[0])
		const cull = frameState.cull
		const at = levels?.cull === undefined ? undefined : levels.cull * scale
		if (at !== undefined && at > 0) {
			cull[0] = Math.max(0, at - (levels?.fade ?? 4))
			cull[1] = at
		} else cull[0] = cull[1] = 0
		const edges = this.edges
		const thinned = far[0] > 0
		edges[0] = thinned ? far[0] : Infinity
		edges[1] = thinned ? far[1] : Infinity
		// none drawn only where every copy has faded out, coming back as the nearest begins to show
		edges[2] = cull[1] > 0 ? cull[1] / DETAIL_HYSTERESIS : Infinity
	}

	/**
	 * Each chunk's level by its distance from the camera: those past where they fade out not drawn, of those far off
	 * only the first of their copies, those the shader keeps there (the rest it would leave out), and a shape that is
	 * lighter further off drawn with the tuft of its level
	 */
	private drawLevels(): void {
		const { chunks, grass, eye, shapes } = this
		if (!chunks) return
		const far = this.frameState.far
		const parts = this.frameState.levels
		chunks.measure(eye[0], eye[1], eye[2], this.edges)
		const { distances, levels } = chunks
		for (let s = 0; s < grass.length; s++) {
			const of = grass[s]
			const shape = shapes[s]
			for (let key = 0; key < of.length; key++) {
				const chunk = of[key]
				if (!chunk) continue
				const level = levels[key]
				if (level === FOLIAGE_LEVEL.none) {
					if (chunk.drawn) {
						chunk.drawn = 0
						chunk.batch.limit(0)
					}
					continue
				}
				// its tuft of the level it is at, where its shape has lighter ones
				if (shape.lighter && chunk.level !== level) {
					chunk.batch.range(shape.runs[level][0], shape.runs[level][1])
					chunk.level = level
				}
				const drawn = drawnAt(distances[key], chunk.count, chunk.starts, far, parts)
				if (drawn !== chunk.drawn) {
					chunk.drawn = drawn
					chunk.batch.limit(drawn)
				}
			}
		}
	}

	/**
	 * Each chunk of the grass drawn told whether it leaves no pixel out now: its shape's blades plain, no style of the
	 * layer seen through in part (the style table's opacity rows all none: then neither what is ruined, which turns to
	 * them), every copy of it wholly seen by its own colour, and nobody's clearing over its box. Its shader then has no
	 * `discard`, which costs where it is in reach though it leaves nothing out (0.9 ms of the card's 11 to 16 on the
	 * examples' Oathbound, the client measured). The same pixels
	 */
	private solidify(): void {
		const { grass, shapes, styleTable } = this
		const plain = !this.neverSolid && !seenThroughStyles(styleTable)
		const clearings = this.frameState.clearings
		for (let s = 0; s < grass.length; s++) {
			const of = grass[s]
			const shape = shapes[s]
			const can = plain && shape.solidable
			for (let key = 0; key < of.length; key++) {
				const chunk = of[key]
				if (!chunk || !chunk.drawn) continue
				const solid = can && chunk.whole && !clearedOver(chunk.bounds, clearings)
				if (solid === chunk.solid) continue
				chunk.solid = solid
				this.seenThrough += solid ? -1 : 1
				chunk.batch.use(this.materialOf(shape, solid))
			}
		}
	}

	/** The way the sun shines and how strongly, into the frame's state: what comes through the tips and shines */
	private readSun(): void {
		const { sun } = this.context.renderer
		const out = this.frameState.sun
		out[0] = sun.direction[0]
		out[1] = sun.direction[1]
		out[2] = sun.direction[2]
		out[3] = Math.min(this.sunStrength ?? Math.max(sun.colour[0], sun.colour[1], sun.colour[2]), 2)
	}

	/**
	 * The nearest where the camera looks of those in it, `most` at most, first first, into `nearby`: the walkers it is
	 * shaken by, or seen through around. How many
	 */
	private nearest(most: number, own: boolean, shake: BushShake | undefined): number {
		const { inside, focus, nearby: into } = this
		let count = 0
		for (let i = 0; i < this.insideCount; i++) {
			const walker = inside[i]
			if (own ? !walker.own : !shake!.counts(walker)) continue
			const fx = focus[0]
			const fz = focus[1]
			const d = (walker.x - fx) * (walker.x - fx) + (walker.z - fz) * (walker.z - fz)
			let at = count
			while (at > 0 && (into[at - 1].x - fx) * (into[at - 1].x - fx) + (into[at - 1].z - fz) * (into[at - 1].z - fz) > d) at--
			if (at >= most) continue
			if (count < most) count++
			for (let j = count - 1; j > at; j--) into[j] = into[j - 1]
			into[at] = walker
		}
		return count
	}

	/** Stepping in: a rustle at once, and leaves where the game has them */
	private readonly entered = (walker: CellWalker): void => {
		const look = this.parts
		const sound = look.sound ?? false
		if (sound) {
			this.context.play?.(sound, walker, look.volume ?? 0.7)
			this.heard.set(walker.id, this.clock)
		}
		const leaves = look.leaves || undefined
		if (leaves && this.context.effect && (this.context.sees?.(walker.x, walker.z) ?? true)) {
			this.context.effect(leaves, { at: walker })
			this.flew.set(walker.id, this.clock)
		}
	}

	/**
	 * Every frame: the wind moves on, the chunks waiting are laid as the budget allows and each is drawn at its level,
	 * and the bushes are shaken by who goes into them, the nearest the camera first; it is see-through around the
	 * player's own units in it, and rustles now and then as each moves through it. Nothing made that is let go of
	 */
	frame(frame: CellLayerFrame): void {
		const { frameState: state, heard, flew, times } = this
		times[1] = performance.now()
		times[2] = 0
		const look = this.parts
		this.clock = (this.clock + Math.round(frame.dt * 1000)) | 0
		// ruined grass as the look says, and what grows back on its way
		this.ruin.frame(this.clock)
		const fire = look.fire === false ? undefined : look.fire
		this.ruin.glow(look.fire === false ? undefined : (fire?.color ?? FIRE_GLOW), look.fire === false ? 0 : FIRE_BRIGHT * (fire?.bright ?? 1))
		if (this.ruinPaints) {
			this.ruinPaints.look(look.ruined?.paint, look.fire === false ? false : look.fire?.scorch)
			this.ruinPaints.frame(frame)
		}
		// flames, smoke, embers, lights and the crackle over what burns (`FoliageFireView`)
		this.fire?.frame(frame, look)
		// the wind of the map: the way it sways, how much and how fast, a lean downwind and the waves as it gets up, the
		// scene's local gusts. Without one, a little sway as there always was
		windFrame(state, frame.wind, this.context.wind, look, frame.dt, !!this.models && !this.chunks)
		// the camera, and how far tufts are thinned
		const eye = this.context.renderer.camera.position
		let x = eye[0]
		let y = eye[1]
		let z = eye[2]
		// as from further off, along the line the camera looks (`showAway`)
		const away = this.shownAway
		if (away !== undefined) {
			const fy = this.context.terrain.heightAt(frame.focus.x, frame.focus.z)
			const dx = x - frame.focus.x
			const dy = y - fy
			const dz = z - frame.focus.z
			const now = Math.hypot(dx, dy, dz) || 1
			x = frame.focus.x + (dx / now) * away
			y = fy + (dy / now) * away
			z = frame.focus.z + (dz / now) * away
		}
		state.eye[0] = this.eye[0] = x
		state.eye[1] = this.eye[1] = y
		state.eye[2] = this.eye[2] = z
		this.focus[0] = frame.focus.x
		this.focus[1] = frame.focus.z
		this.readLevels()
		this.readSun()
		if (!this.textures) return
		if (this.chunks) {
			if (this.chunks.pending) {
				times[2] = performance.now()
				this.layWaiting()
				times[2] = performance.now() - times[2]
			}
			this.walk!.advance(frame.dt)
			this.drawLevels()
		}
		this.state.upload()
		this.styleTable.upload()
		// the bushes: their chunks laid as the budget allows, each drawn at its level
		this.models?.frame(this.eye, this.focus, times, 2)
		// nothing drawn: nobody to shake, clear or hear, and nobody asked after
		if (!this.shown) {
			this.shake.update(frame.dt, NONE)
			this.walk?.retire()
			this.send()
			times[0] = performance.now() - times[1] - times[2]
			return
		}
		const cells = this.context.cells()
		const shake = look.walked === false ? undefined : this.shake
		const reach = shake ? Math.min(shake.radius * 0.4, 1) : 0
		const { inside, nearby } = this
		let insideCount = 0
		if (cells) {
			const walkers = frame.walkers()
			const { width, depth } = this.context.terrain
			// in a cell of the layer, or by one within `reach` (each way along the axes): no call a walker, no number made
			for (let i = 0; i < walkers.length; i++) {
				const walker = walkers[i]
				for (let p = 0; p < 5; p++) {
					const wx = walker.x + AROUND_X[p] * reach
					const wz = walker.z + AROUND_Z[p] * reach
					if (wx >= 0 && wz >= 0 && wx < width && wz < depth && cells[(wz | 0) * width + (wx | 0)] > 0) {
						inside[insideCount++] = walker
						break
					}
				}
			}
		}
		this.insideCount = insideCount
		if (shake) shake.update(frame.dt, nearby, this.entered, this.nearest(SHAKE_SLOTS, false, shake))
		// every one of them pushes the grass and lays it under foot, the nearest bent by the springs: no cap
		const { walk } = this
		if (walk) {
			if (shake && cells) walk.walk(inside, insideCount, cells, shake)
			walk.retire()
			walk.upload()
		}
		state.clearings.fill(0)
		if (look.seeThrough !== false) {
			const count = this.nearest(CLEARINGS, true, undefined)
			for (let n = 0; n < count; n++) {
				const walker = nearby[n]
				state.clearings[n * 4] = walker.x
				state.clearings[n * 4 + 1] = walker.z
				state.clearings[n * 4 + 2] = CLEAR_RADIUS
				state.clearings[n * 4 + 3] = 1
			}
		}
		// what a cinematic has out of its camera's way comes before anybody who walks in it
		const cleared = frame.cleared ?? NOWHERE
		for (let n = 0; n < cleared.length && n < CLEARINGS; n++) {
			state.clearings[n * 4] = cleared[n].x
			state.clearings[n * 4 + 1] = cleared[n].z
			state.clearings[n * 4 + 2] = cleared[n].radius
			state.clearings[n * 4 + 3] = 1
		}
		if (this.chunks) this.solidify()
		this.send()
		// a rustle now and then for each that moves through it, louder than its steps elsewhere; leaves now and then
		const sound = look.sound ?? false
		const volume = look.volume ?? 0.7
		const leaves = look.leaves || undefined
		const now = this.clock
		if (sound || leaves)
			for (let i = 0; i < insideCount; i++) {
				const walker = inside[i]
				if (!walker.moving) continue
				const rustled = heard.get(walker.id)
				if (sound && (rustled === undefined || now - rustled >= 550)) {
					heard.set(walker.id, now)
					this.context.play?.(sound, walker, volume)
				}
				const fell = flew.get(walker.id)
				if (leaves && this.context.effect && (fell === undefined || now - fell >= 1400) && (this.context.sees?.(walker.x, walker.z) ?? true)) {
					flew.set(walker.id, now)
					this.context.effect(leaves, { at: walker, params: { amount: 4 } })
				}
			}
		if (heard.size > 512) heard.forEach((at, id) => now - at > 5000 && heard.delete(id))
		if (flew.size > 512) flew.forEach((at, id) => now - at > 5000 && flew.delete(id))
		times[0] = performance.now() - times[1] - times[2]
	}

	/** The frame's state sent to the card: the layer's block of uniforms, once a frame */
	private send(): void {
		writeFoliageUniforms(this.uniforms.data, this.frameState, this.walk?.uniform ?? WALKED_NONE)
		this.uniforms.write()
	}

	/** The view's four sides, from the renderer's last frame: none (anywhere) before it drew one */
	private readonly viewPlanes = (): readonly FoliageFirePlane[] | undefined => {
		const sides = this.context.renderer.viewPlanes
		if (!sides || (sides[0] === 0 && sides[1] === 0 && sides[2] === 0)) return undefined
		const planes = this.firePlanes
		for (let i = 0; i < 4; i++) {
			const plane = planes[i]
			plane.normal.x = sides[i * 4]
			plane.normal.y = sides[i * 4 + 1]
			plane.normal.z = sides[i * 4 + 2]
			plane.d = sides[i * 4 + 3]
		}
		return planes
	}

	/**
	 * What its fire plays, made ahead (the warm-up, behind the loading screen): the effects its looks name, as played,
	 * the client's `warmFire`
	 */
	warmFire(): { effects: { name: string; effect: string | FxDef }[] } {
		this.fire?.look(this.parts)
		return { effects: this.fire?.effects() ?? [] }
	}

	/** What its fire costs and does now (`FoliageFireStats`): none where it has none */
	get fireStats(): FoliageFireStats | undefined {
		return this.fire?.stats
	}

	/** Its batches, materials' textures and uniforms let go of */
	dispose(): void {
		this.unwait?.()
		this.fire?.dispose()
		this.ruinPaints?.dispose()
		for (const of of this.grass) for (const chunk of of) chunk?.batch.dispose()
		this.grass.length = 0
		this.pool.clear()
		this.disposed = true
		for (const shape of this.shapes) shape.geometry.dispose()
		this.shapes.length = 0
		this.models?.dispose()
		this.state.dispose()
		this.styleTable.dispose()
		this.walk?.dispose()
		if (!this.walk) this.textures?.walk.dispose()
		this.uniforms.dispose()
	}
}

/** The glow of the burning edge where the look says none, and how bright it is: the client's fire's (`foliageFire.ts`) */
const FIRE_GLOW: Readonly<Rgb> = [1, 0.45, 0.12]
const FIRE_BRIGHT = 1.2

/**
 * Whether any style of a layer is seen through in part: the style table's opacity rows (foot, tip and whole, its stops',
 * and what is ruined turns to) not all none
 */
export function seenThroughStyles(table: { readonly data: Uint8Array }): boolean {
	const { data } = table
	for (let i = FOLIAGE_STYLE_ROW.opacity * 256 * 4, end = (FOLIAGE_STYLE_ROW.opacity + 2) * 256 * 4; i < end; i++) if (data[i] !== 0) return true
	return false
}

/**
 * Whether a clearing (x, z, how far around, on) reaches into a box (the least x, y, z and the greatest), a cell more
 * round it than the shader's own reach
 */
export function clearedOver(bounds: Float32Array, clearings: Float32Array): boolean {
	for (let i = 0; i < clearings.length; i += 4) {
		if (!(clearings[i + 3] > 0)) continue
		const x = clearings[i]
		const z = clearings[i + 1]
		const reach = clearings[i + 2] + 1
		const dx = Math.max(bounds[0] - x, 0, x - bounds[3])
		const dz = Math.max(bounds[2] - z, 0, z - bounds[5])
		if (dx * dx + dz * dz <= reach * reach) return true
	}
	return false
}
