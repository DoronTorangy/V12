/**
 * Bushes on `@v12-engine/render`: the game's own models drawn over a layer's cells, as a style of it says
 * (`FoliageLook.models`, a style's `draw: 'models'`), beside the grass of its other styles: the client's
 * `bushModels.ts` without Babylon. Laid by the same chunks of the map as the grass (`FoliageChunks`, of 32 cells: a
 * change of cells lays again only the chunks it is in, a whole map a few chunks a frame, the nearest the camera
 * first; the arrays the pool's), each chunk drawn at a level by its distance from the camera (the model, its lighter
 * files, none), and drawn a batch a model's look and level for the whole layer: what the chunks at that level hold,
 * put together, each copy culled by the renderer for each pass. The laying is the client's own code: the same bushes.
 *
 * Each copy is placed, sized, turned, leaned and tinted by its cell and its number in the cell alone, as its style
 * says. What happened to its cell is read by the shader from the layer's state texture: cut to a stump, charred as
 * it burns, its leaves gone once burnt; never laid flat (it shakes instead).
 *
 * The models are the scenery's (`SceneryModels`: its files read, its looks), each look drawn by the foliage's kind
 * of material for a model (`FOLIAGE_MODEL`). They cast the sun's shadow as the look says (`shadow`: all, the nearest
 * level alone, none), as what moves (`BatchOptions.moving`, the client's `staticShadows.moves` of the foliage's
 * shader): drawn every frame over the cascades' still layer, swaying as the view's pass sways them.
 */
import type { Batch, Material, Uniforms } from '@v12-engine/render'
import { FoliageChunks, FoliagePool } from '#client/client/foliageChunks'
import {
	type BushModel,
	type FoliageColor,
	foliageDraw,
	type FoliageLook,
	type FoliageLookParts,
	foliageLookParts,
	type FoliageRange,
	foliageStyleLook,
	opacityOf
} from '#client/client/foliageLook'
import { FoliageChunkStyles, knownValues, sameKnown, sameLook } from '#client/client/foliageRelook'
import type { Rgb } from '#client/client/render/kit'
import { mat4, Quat } from '../maths'
import type { DrawnModel, Look } from '../scenery/models'
import type { CellLayerContext } from './context'
import type { FoliageFrame } from './FoliageView'
import { FOLIAGE_MODEL, FOLIAGE_MODEL_PLAIN, MODEL_BINDINGS, MODEL_FLOATS, MODEL_PLAIN_BINDINGS } from './shaders'

/**
 * Cells across a chunk of bushes: where they are laid again as cells change, and the part of the map that is drawn at
 * one level. Twice the grass's: bushes are a cell's one or two, not its eight
 */
export const BUSH_CHUNK = 32

/** The levels a bush is drawn at: its model near, its lighter files further, none past the last */
const LEVELS = 3
/** The level of a chunk drawn at none */
const NONE = 3
/** A change of no more chunks than this is laid at once, whatever the budget */
const CHANGED_AT_ONCE = 8
/** A whole laying of no more cells with bushes than this is laid at once: a few clumps, as a map starts */
const AT_ONCE = 2_000
/** The part of its triangles each lighter file is taken for where the files do not say */
const DEFAULT_RATIOS = [0.4, 0.15]
/** How much closer a chunk comes back to a nearer level than it went (the client's `DETAIL_HYSTERESIS`) */
const HOLD = 0.8
/** The distances a chunk is measured at, with no level of the chunks' own: each variant has its own (`edges`) */
const UNSET = new Float64Array([Infinity, Infinity, Infinity])
/** How far a stump stands of the bush, and the colour of what is burnt, where the look says neither */
const STUBBLE = 0.15
const BURNT: Readonly<Rgb> = [0.05, 0.04, 0.035]

/** A model as loaded, drawn as bushes: its levels, how tall it was made, where its levels change */
interface Variant {
	src: string
	/** Near, mid, far: a level with no file of its own is the finer one's */
	levels: DrawnModel[]
	/** Its lowest and highest point, in its own units */
	bottom: number
	top: number
	/** The distances its levels change at: mid, far, none (Infinity for never), before the detail's scale */
	edges: Float64Array
	/** Whether they are the detail system's, and so times its scale (the player's Detail) */
	byDetail: boolean
	/** The edges as this frame has them */
	scaled: Float64Array
	/** The level each chunk is drawn at, as last measured */
	chunkLevels: Uint8Array
	/** The lighter files its levels were loaded from: a look that asks for others makes the part anew */
	files: (string | undefined)[]
}

/** A model a style may draw, by its weight among the style's and how much bigger than made (`BushModel`) */
interface Pick {
	variant: number
	weight: number
	scale: number
}

/** A style of the layer as its bushes are laid: from its look over the layer's (`foliageStyleLook`), at the detail asked */
interface BushStyle {
	value: number
	density: number
	height: number | undefined
	small: number
	big: number
	wide: readonly [number, number]
	/** Bigger and smaller by patches: how much (0 for not at all), how far across */
	sizeNoise: number
	sizeScale: number
	sizeEdge: { cells: number; to: number } | undefined
	/** Turned between these, radians */
	yaw0: number
	yaw1: number
	/** Leaned: at most `lean1` each way (as models always were: `plainLean`), or between the two towards `leanTo` */
	lean0: number
	lean1: number
	plainLean: boolean
	leanTo: 'random' | 'wind' | number
	upright: boolean
	faceWind: number
	jitter: number
	clump: number
	clumpScale: number
	placeEdge: { cells: number; to: number } | undefined
	slope: readonly [number, number] | undefined
	keepOff: { water: boolean; cliffs: boolean; doodads: boolean; buildings: boolean; road: number } | undefined
	/** The tiles of the ground it grows on alone, and those it never grows on, a byte a tile by its index (1 the tileset's first) */
	tiles: Uint8Array | undefined
	notTiles: Uint8Array | undefined
	/** What its hashes are moved by: another seed, other bushes */
	seed: number
	picks: Pick[]
	total: number
	/** The colour each is multiplied by before its own variation: the tint, dried */
	tint: readonly [number, number, number]
	/** How much of each is seen before its patch (`FoliageColor`'s fourth): the tint's, dried */
	seen: number
	vary: number
	hue: number
	patches: { to: FoliageColor; amount: number; scale: number } | undefined
}

/** A chunk's bushes as laid, by variant: their matrices and colours (the pool's) and how many */
interface BushChunk {
	matrices: (Float32Array | undefined)[]
	colors: (Float32Array | undefined)[]
	counts: Uint32Array
}

/** What a model draws at a level for the whole layer: the copies of the chunks at that level, put together, a batch a look of the model */
interface Group {
	batches?: Batch[]
	/** The looks its batches draw, one each */
	looks?: Look[]
	matrices?: Float32Array
	colors?: Float32Array
	count: number
	dirty: boolean
	/** Whether its batches cast the sun's shadow */
	casts: boolean
	/** Whether every copy of it is wholly seen by its own colour */
	whole: boolean
	/** Whether it is drawn by the materials that leave no pixel out */
	solid: boolean
}

const scaling = { x: 1, y: 1, z: 1 }
const translation = { x: 0, y: 0, z: 0 }
const rotation = new Quat()
const turned = new Quat()
const leaning = new Quat()
const axis = { x: 0, y: 0, z: 0 }

/** `a` times `b` into `out` (Babylon's `a.multiplyToRef(b, out)`): the three may be the same */
function multiplyToRef(a: Quat, b: Quat, out: Quat): Quat {
	const x = a.x * b.w + a.y * b.z - a.z * b.y + a.w * b.x
	const y = -a.x * b.z + a.y * b.w + a.z * b.x + a.w * b.y
	const z = a.x * b.y - a.y * b.x + a.z * b.w + a.w * b.z
	const w = -a.x * b.x - a.y * b.y - a.z * b.z + a.w * b.w
	return out.set(x, y, z, w)
}

/** A number of 0 to 1 that is the same for the same cell and tuft (the client's `cellHash`) */
export function cellHash(c: number, k: number): number {
	const s = Math.sin(c * 12.9898 + k * 78.233) * 43758.5453
	return s - Math.floor(s)
}

/**
 * What a layer's look draws: tall grass (`grass`) for a value of its cells, the game's models (`models`) for another,
 * the layer's look and each of its styles'. A value with no style of its own is drawn as the layer
 */
export function foliageDraws(parts: FoliageLookParts): { grass: boolean; models: boolean } {
	const draws = { grass: false, models: false }
	const note = (style: Omit<FoliageLookParts, 'styles'> | false) => {
		if (style === false) return
		if (foliageDraw(style) === 'models') draws.models ||= !!style.models?.length
		else draws.grass = true
	}
	note(foliageStyleLook(parts, 0))
	for (const value of Object.keys(parts.styles ?? {})) note(foliageStyleLook(parts, Number(value)))
	return draws
}

/** One number for all, or between two: in degrees, as radians */
function radians(range: FoliageRange | undefined, fallback: readonly [number, number]): [number, number] {
	const [a, b] = range === undefined ? fallback : typeof range === 'number' ? [range, range] : range
	return [(a * Math.PI) / 180, (b * Math.PI) / 180]
}

/** A byte a tile of the terrain's paint (its index: 1 the tileset's first), 1 for those named; none for no list */
function tileMask(ids: readonly string[] | undefined, tileset: readonly string[] | undefined): Uint8Array | undefined {
	if (!ids) return undefined
	const mask = new Uint8Array(256)
	if (tileset) for (let i = 0; i < tileset.length && i < 255; i++) if (ids.includes(tileset[i]!)) mask[i + 1] = 1
	return mask
}

/** A number of 0 to 1 from two whole numbers and a seed: integer arithmetic alone, the same on every machine */
function hash2(x: number, z: number, seed: number): number {
	let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	h ^= h >>> 16
	return (h >>> 0) / 4294967296
}

/**
 * Smooth noise of 0 to 1 over the ground, a patch about `scale` cells across: value noise, eased
 */
export function bushNoise(x: number, z: number, scale: number, seed: number): number {
	const fx = x / Math.max(scale, 0.001)
	const fz = z / Math.max(scale, 0.001)
	const ix = Math.floor(fx)
	const iz = Math.floor(fz)
	const tx = fx - ix
	const tz = fz - iz
	const sx = tx * tx * (3 - 2 * tx)
	const sz = tz * tz * (3 - 2 * tz)
	const a = hash2(ix, iz, seed)
	const b = hash2(ix + 1, iz, seed)
	const c = hash2(ix, iz + 1, seed)
	const d = hash2(ix + 1, iz + 1, seed)
	return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz
}

/**
 * Turns `into` (a rotation already) over towards a way on the ground (`dx`, `dz`), by `angle` radians: what was up
 * leans that way
 */
export function leanToward(dx: number, dz: number, angle: number, into: Quat): Quat {
	const length = Math.hypot(dx, dz)
	if (!(length > 1e-9) || !angle) return into
	// about the line across the way it leans, on the ground: up turns towards (dx, dz)
	axis.x = dz / length
	axis.y = 0
	axis.z = -dx / length
	Quat.RotationAxisToRef(axis, angle, leaning)
	return multiplyToRef(leaning, into, into)
}

/** What the layer hands its bushes: the state of each cell on the card, its block of uniforms, how many cells burn or are burnt */
export interface BushMeans {
	readonly state: unknown
	readonly uniforms: unknown
	charred(): number
}

/**
 * The game's own models drawn as bushes over a layer's cells: see the file's comment
 */
export class BushModels {
	private variants: Variant[] = []
	/** Each value's style as laid: undefined until asked, null for a value whose bushes are not drawn */
	private readonly styles: (BushStyle | null | undefined)[] = new Array(256)
	/** The look by its groups */
	private parts: FoliageLookParts
	/** The chunks: which wait to be laid, where each is, how far from the camera. None until the models have loaded */
	chunks?: FoliageChunks
	private laid: (BushChunk | undefined)[] = []
	/** Which styles each chunk holds: what a change of a style's look lays again (`take`) */
	private held?: FoliageChunkStyles
	/** The values the game names: none where it says nothing */
	private known?: Uint8Array
	/** Each variant's batches, a level each */
	private groups: Group[][] = []
	private readonly pool = new FoliagePool()
	/** Copies of a chunk being laid, by variant, before they go into the pool's arrays: grown, never made again */
	private scratchMatrices: Float32Array[] = []
	private scratchColors: Float32Array[] = []
	private readonly scratchCounts: number[] = []
	/** The bushes' materials, by the model's look and shape, the one that leaves no pixel out and the one that may */
	private readonly materials = new Map<string, Material>()
	private readonly blocks: Uniforms[] = []
	/** Whether any style tints its bushes: their copies' colours are their own, else white and whole */
	private colored = false
	/** Whether the batches cast the sun's shadow: all, the nearest level's alone, none (`FoliageLook.shadow`) */
	private shadow: boolean | 'near' = false
	private amount = 1
	private loaded = false
	private disposed = false
	private unwait?: () => void
	/** Chunks told of a change of cells, once each */
	private touched = new Int32Array(0)
	private touchedStamp = new Uint32Array(0)
	private stamp = 0
	/** Where the stumps stand and the burnt's colour, as the shader reads them: the layer's frame's */
	private readonly ruin: Float32Array
	/** Whether the bushes may be drawn leaving no pixel out now: nothing of the layer burns, nobody is seen through to */
	private plain = true
	/** Settles once the models (and their lighter files) have loaded and the bushes are laid out (or failed, said in the log) */
	readonly ready: Promise<void>

	constructor(
		private readonly context: CellLayerContext,
		look: FoliageLook,
		private readonly frameState: FoliageFrame,
		private readonly means: BushMeans
	) {
		this.parts = foliageLookParts(look)
		this.ruin = frameState.modelRuin
		this.known = knownValues(context.values?.())
		this.ready = this.load()
	}

	/** The models of each style that draws them, by their files: the layer's look first, then each style's in order */
	private wanted(): Map<string, BushModel> {
		const out = new Map<string, BushModel>()
		const take = (style: Omit<FoliageLookParts, 'styles'> | false) => {
			if (style === false || foliageDraw(style) !== 'models') return
			for (const model of style.models ?? []) if (!out.has(model.src)) out.set(model.src, model)
		}
		take(foliageStyleLook(this.parts, 0))
		for (const value of Object.keys(this.parts.styles ?? {})) take(foliageStyleLook(this.parts, Number(value)))
		return out
	}

	private readRuin(): void {
		const { ruined } = this.parts
		this.ruin[0] = Math.min(Math.max(ruined?.stubble ?? STUBBLE, 0), 1)
		const burnt = ruined?.burnt ?? BURNT
		this.ruin[1] = burnt[0]
		this.ruin[2] = burnt[1]
		this.ruin[3] = burnt[2]
	}

	private async load(): Promise<void> {
		const library = this.context.models
		if (!library) return
		const variants: Variant[] = []
		this.shadow = this.parts.shadow ?? false
		this.readRuin()
		for (const model of this.wanted().values()) {
			try {
				const source = await library.load(model.src)
				if (this.disposed) return
				const levels: DrawnModel[] = [source]
				const { files, edges, byDetail } = this.levelsOf(model.src)
				for (let level = 1; level < LEVELS; level++) {
					const file = files[level - 1]
					let made: DrawnModel | undefined
					if (file)
						try {
							// a lighter file is drawn with its model's materials, by their names (made without pictures)
							made = await library.load(file, source)
							if (this.disposed) return
						} catch (error) {
							this.context.log?.(
								`The lighter level "${file}" of the bush model "${model.src}" could not be drawn: ${error instanceof Error ? error.message : error}`
							)
						}
					levels.push(made ?? levels[level - 1])
				}
				variants.push({
					src: model.src,
					levels,
					bottom: source.min[1],
					top: source.max[1],
					edges,
					byDetail,
					scaled: new Float64Array(edges),
					chunkLevels: new Uint8Array(0),
					files
				})
			} catch (error) {
				this.context.log?.(`The bush model "${model.src}" could not be drawn: ${error instanceof Error ? error.message : error}`)
			}
		}
		if (this.disposed) return
		this.variants = variants
		const { terrain } = this.context
		const chunks = (this.chunks = new FoliageChunks(terrain.width, terrain.depth, BUSH_CHUNK))
		this.touched = new Int32Array(chunks.count)
		this.touchedStamp = new Uint32Array(chunks.count)
		this.held = new FoliageChunkStyles(chunks)
		this.laid = new Array(chunks.count)
		for (const variant of variants) variant.chunkLevels = new Uint8Array(chunks.count)
		this.groups = variants.map(() =>
			Array.from({ length: LEVELS }, (_, level) => ({
				count: 0,
				dirty: false,
				casts: this.shadow === true || (this.shadow === 'near' && level === 0),
				whole: true,
				solid: false
			}))
		)
		this.scratchMatrices = variants.map(() => new Float32Array(16 * 64))
		this.scratchColors = variants.map(() => new Float32Array(4 * 64))
		this.colored = this.anyTinted()
		this.unwait = this.context.budget?.waiting('foliage', () => chunks.pending > 0)
		this.loaded = true
		this.lay()
	}

	/**
	 * A look of a model as the bushes draw it: the foliage's material of a model, with the model's shape (the lowest
	 * and the highest of its vertices), the one that leaves no pixel out or the one that may. Once for each
	 */
	private materialOf(look: Look, variant: Variant, solid: boolean): Material {
		// (a look with a picture that cuts can never leave no pixel out)
		const full = solid && !look.cutout
		const key = `${look.key}|${variant.bottom}|${variant.top}|${full ? 's' : 'd'}`
		let material = this.materials.get(key)
		if (!material) {
			const { renderer } = this.context
			const data = new Float32Array(MODEL_FLOATS)
			data.set([variant.bottom, variant.top, 0, 0, look.colour[0], look.colour[1], look.colour[2], look.colour[3]])
			const block = renderer.uniforms(data)
			this.blocks.push(block)
			const flags = [full ? 'solid' : '', look.cutout ? 'cutout' : '', look.twoSided ? 'twosided' : ''].filter(Boolean).join(' ')
			material = renderer.kindMaterial(look.plain ? FOLIAGE_MODEL_PLAIN : FOLIAGE_MODEL, {
				flags,
				bindings: look.plain ? MODEL_PLAIN_BINDINGS : MODEL_BINDINGS,
				resources: {
					uniforms: this.means.uniforms,
					foliageState: this.means.state,
					model: block.resource,
					...(look.picture && { picture: look.picture.resource, pictureSampler: renderer.samplers.picture })
				},
				// leaves are seen from both sides
				backFaceCulling: false
			})
			this.materials.set(key, material)
		}
		return material
	}

	/**
	 * A model's lighter files and the distances its levels change at: as the look says (`levels`: the lighter files
	 * from `mid` and `far`, none past `cull`), else as the detail says of the model (its levels by `ratio` and `from`,
	 * none where one is of nothing), else its model at every distance
	 */
	private levelsOf(src: string): { files: (string | undefined)[]; edges: Float64Array; byDetail: boolean } {
		const edges = new Float64Array([Infinity, Infinity, Infinity])
		const ratios: number[] = []
		const said = this.parts.levels
		let byDetail = false
		if (said && (said.mid !== undefined || said.far !== undefined || said.cull !== undefined)) {
			edges[0] = said.mid ?? Infinity
			edges[1] = said.far ?? Infinity
			edges[2] = said.cull ?? Infinity
			ratios.push(...DEFAULT_RATIOS)
		} else if (this.context.detail?.levelsOf) {
			byDetail = true
			for (const level of this.context.detail.levelsOf(src)) {
				if (level.none) edges[2] = Math.min(edges[2], level.from)
				else if (level.ratio !== undefined && ratios.length < LEVELS - 1) {
					edges[ratios.length] = level.from
					ratios.push(level.ratio)
				}
			}
		}
		const made = this.context.modelLevels?.(src)
		const files = ratios.map((ratio) => {
			if (!made?.length) return undefined
			// the nearest in what it keeps; one that does not say, by its place among them
			let best = made[0]
			let off = Infinity
			made.forEach((each, i) => {
				const away = Math.abs((each.ratio ?? DEFAULT_RATIOS[i] ?? 0) - ratio)
				if (away < off) {
					off = away
					best = each
				}
			})
			return best.src
		})
		return { files, edges, byDetail }
	}

	/** Whether any style that draws models tints them (`colors`: `tint`, `vary`, `hue`, `patches`, `dry`) */
	private anyTinted(): boolean {
		const tinted = (style: Omit<FoliageLookParts, 'styles'> | false) => {
			if (style === false || foliageDraw(style) !== 'models') return false
			const colors = style.colors
			return !!(colors && (colors.tint || colors.vary || colors.hue || colors.patches || colors.dry))
		}
		if (tinted(foliageStyleLook(this.parts, 0))) return true
		return Object.keys(this.parts.styles ?? {}).some((value) => tinted(foliageStyleLook(this.parts, Number(value))))
	}

	/** How much of the density is drawn, 0 to 1 */
	setDetail(amount: number): void {
		if (amount === this.amount) return
		this.amount = amount
		this.styles.fill(undefined)
		if (this.loaded) this.lay()
	}

	/** How many bushes are laid */
	get drawn(): number {
		let count = 0
		for (const groups of this.groups) for (const group of groups) count += group.count
		return count + this.atNone()
	}

	/** Bushes laid in chunks drawn at none: counted as laid */
	private atNone(): number {
		let count = 0
		const { laid } = this
		for (let v = 0; v < this.variants.length; v++) {
			const levels = this.variants[v]!.chunkLevels
			for (let key = 0; key < laid.length; key++) if (levels[key] === NONE) count += laid[key]?.counts[v] ?? 0
		}
		return count
	}

	/** How many batches they are drawn with: a model's look and level each, those with any */
	get meshes(): number {
		let count = 0
		for (const groups of this.groups) for (const group of groups) if (group.batches && group.count) count += group.batches.length
		return count
	}

	/** Bushes in chunks at a level drawn: those the renderer culls copy by copy */
	get shownCount(): number {
		let count = 0
		for (const groups of this.groups) for (const group of groups) count += group.count
		return count
	}

	/** Chunks waiting to be laid: none once a laying is done */
	get pending(): number {
		return this.chunks?.pending ?? 0
	}

	/** The chunks with bushes in them */
	get chunksLaid(): number {
		let count = 0
		for (const chunk of this.laid) if (chunk && this.chunkCount(chunk) > 0) count++
		return count
	}

	/** How many bushes at each level are laid now, near, mid, far, none: what a test counts */
	levelCounts(): number[] {
		const out = [0, 0, 0, 0]
		const { laid } = this
		for (let v = 0; v < this.variants.length; v++) {
			const levels = this.variants[v]!.chunkLevels
			for (let key = 0; key < laid.length; key++) out[levels[key]!] += laid[key]?.counts[v] ?? 0
		}
		return out
	}

	private chunkCount(chunk: BushChunk): number {
		let count = 0
		for (let v = 0; v < chunk.counts.length; v++) count += chunk.counts[v]!
		return count
	}

	/** The chunks of these cells laid out again (every chunk, when left out): at once where they are few, else a few a frame */
	lay(changed?: readonly number[]): void {
		const chunks = this.chunks
		if (!this.loaded || !chunks) return
		const budget = this.context.budget
		chunks.startLaying()
		this.held!.touch(changed)
		if (changed) {
			if (!changed.length) return
			chunks.markCells(changed)
			const stamp = ++this.stamp
			let count = 0
			for (let i = 0; i < changed.length && count <= CHANGED_AT_ONCE; i++) {
				const cell = changed[i]!
				if (!(cell >= 0 && cell < chunks.changed.length)) continue
				const key = chunks.keyOf(cell)
				if (this.touchedStamp[key] === stamp) continue
				this.touchedStamp[key] = stamp
				this.touched[count++] = key
			}
			if (count <= CHANGED_AT_ONCE || !budget) chunks.layNow((key) => this.touchedStamp[key] === stamp || !budget, this.layChunk, budget)
			this.rebuild()
			return
		}
		this.styles.fill(undefined)
		chunks.markAll()
		if (!budget || budget.free || this.cellsToLay() <= AT_ONCE) chunks.layNow(() => true, this.layChunk, budget)
		// what is near where the camera looks at once where none was drawn yet; the rest a few chunks a frame, the nearest first
		else if (!this.drawn) chunks.layNow((key) => this.nearFocus(key), this.layChunk, budget)
		this.rebuild()
	}

	/** Cells whose bushes are drawn */
	private cellsToLay(): number {
		const cells = this.context.cells()
		if (!cells) return 0
		let count = 0
		for (let c = 0; c < cells.length; c++) if (cells[c] && this.styleOf(cells[c]!)) count++
		return count
	}

	/**
	 * Every frame, from the camera (`eye`) and where it looks (`focus`): the chunks waiting laid as the budget allows,
	 * each chunk's level by its distance for each model, the batches of the levels that changed put together again,
	 * and each drawn by the material that leaves no pixel out where it may. Milliseconds of it spent laying added to
	 * `times[at]`. Nothing made
	 */
	frame(eye: ArrayLike<number>, focus: ArrayLike<number>, times?: Float64Array, at = 0): void {
		const chunks = this.chunks
		if (!chunks) return
		if (chunks.pending) {
			const started = performance.now()
			chunks.layWaiting(focus[0], focus[1], this.context.budget, this.layChunk)
			if (times) times[at] += performance.now() - started
		}
		chunks.measure(eye[0], eye[1], eye[2], UNSET)
		const { distances } = chunks
		const scale = this.context.detail?.scale ?? 1
		const { laid, groups } = this
		for (let v = 0; v < this.variants.length; v++) {
			const variant = this.variants[v]
			const { edges, scaled, chunkLevels } = variant
			const by = variant.byDetail ? scale : 1
			scaled[0] = edges[0] * by
			scaled[1] = edges[1] * by
			scaled[2] = edges[2] * by
			for (let key = 0; key < laid.length; key++) {
				const chunk = laid[key]
				if (!chunk || !chunk.counts[v]) continue
				const distance = distances[key]
				const was = chunkLevels[key]
				let level = 0
				if (distance >= scaled[0] * (was > 0 ? HOLD : 1)) level = 1
				if (distance >= scaled[1] * (was > 1 ? HOLD : 1)) level = 2
				if (distance >= scaled[2] * (was > 2 ? HOLD : 1)) level = 3
				if (level === was) continue
				chunkLevels[key] = level
				if (was < NONE) groups[v][was].dirty = true
				if (level < NONE) groups[v][level].dirty = true
			}
		}
		this.rebuild()
		this.solidify()
	}

	/**
	 * Each group told whether it leaves no pixel out now: nothing of the layer burning or burnt (its leaves are left out
	 * by a pattern then), nobody seen through to, and every copy of it wholly seen. A look whose picture cuts keeps
	 * its cut either way. The client's bushes always draw with the pattern in reach; the same pixels
	 */
	private solidify(): void {
		let clearings = 0
		const { clearings: places } = this.frameState
		for (let i = 3; i < places.length; i += 4) if (places[i] > 0) clearings++
		const plain = (this.plain = !clearings && !this.means.charred())
		for (let v = 0; v < this.groups.length; v++)
			for (const group of this.groups[v]) {
				const solid = plain && group.whole
				if (!group.batches || solid === group.solid) continue
				group.solid = solid
				for (let i = 0; i < group.batches.length; i++) group.batches[i].use(this.materialOf(group.looks![i], this.variants[v], solid))
			}
	}

	/**
	 * The values the game names read again (`CellLayerContext.values`): whether they changed, its styles then worked out
	 * again as the next `take` lays them (a value named now drawn as its style, one no longer named as the layer)
	 */
	readKnown(): boolean {
		const known = knownValues(this.context.values?.())
		if (sameKnown(known, this.known)) return false
		this.known = known
		return true
	}

	/** Whether the game names a value of the layer: one it does not is drawn as the layer (the grass says so once) */
	private isKnown(value: number): boolean {
		return !this.known || this.known[value] === 1
	}

	/**
	 * The look by its groups to draw from now on, in place (`FoliageLayer.relook`, a style changed by
	 * `client.foliage(layer).setStyle`): the stumps' share and the burnt's colour at once, the shadows cast as it says, the
	 * levels' distances from the next frame, and the chunks holding a style whose bushes are laid otherwise now (which
	 * models, how many, how big, turned, tinted, where) laid again, at once where they are few, else a few a frame; every
	 * chunk where tinting starts or stops. Whether it could: not while the models load, nor where the look wants a model
	 * or a lighter file it has not loaded (a part is made anew for those)
	 */
	take(next: FoliageLookParts): boolean {
		const chunks = this.chunks
		if (!this.loaded || !chunks) return false
		const before = this.parts
		this.parts = next
		const loaded = new Set(this.variants.map((variant) => variant.src))
		const levels = this.variants.map((variant) => this.levelsOf(variant.src))
		const same = (a: (string | undefined)[], b: (string | undefined)[]) => a.length === b.length && a.every((file, i) => file === b[i])
		if ([...this.wanted().keys()].some((src) => !loaded.has(src)) || this.variants.some((variant, v) => !same(levels[v]!.files, variant.files))) {
			this.parts = before
			return false
		}
		this.variants.forEach((variant, v) => {
			variant.edges.set(levels[v]!.edges)
			variant.byDetail = levels[v]!.byDetail
		})
		const { shadow } = next
		this.readRuin()
		if ((shadow ?? false) !== this.shadow) {
			this.shadow = shadow ?? false
			for (const groups of this.groups)
				groups.forEach((group, level) => {
					const casts = this.shadow === true || (this.shadow === 'near' && level === 0)
					if (casts === group.casts) return
					group.casts = casts
					// (a batch casts or does not from its making: made again)
					this.unmake(group)
				})
		}
		const was = this.styles.slice()
		this.styles.fill(undefined)
		const colored = this.anyTinted()
		if (colored !== this.colored) {
			// a colour a copy, or none: every chunk again, into buffers made anew
			this.colored = colored
			for (const groups of this.groups) for (const group of groups) group.dirty = true
			this.lay()
			return true
		}
		const stale = new Uint8Array(256)
		let count = 0
		for (let value = 1; value < 256; value++) {
			const old = was[value]
			if (old === undefined) continue
			if (!sameLook(old, this.styleOf(value))) {
				stale[value] = 1
				count++
			}
		}
		if (!count) return true
		const keys = this.held!.holding(stale, this.context.cells())
		if (!keys.length) return true
		const stamp = ++this.stamp
		for (const key of keys) {
			chunks.mark(key)
			this.touchedStamp[key] = stamp
		}
		chunks.startLaying()
		const budget = this.context.budget
		if (keys.length <= CHANGED_AT_ONCE || !budget) chunks.layNow((key) => this.touchedStamp[key] === stamp || !budget, this.layChunk, budget)
		this.rebuild()
		return true
	}

	/** A group's batches let go of, to be made again as it is next put together */
	private unmake(group: Group): void {
		if (group.batches) for (const batch of group.batches) batch.dispose()
		this.pool.give(group.matrices)
		this.pool.give(group.colors)
		group.batches = group.looks = group.matrices = group.colors = undefined
		group.dirty = true
	}

	/** A value's style as its bushes are laid, worked out the first time it is asked; null for one with no bushes drawn */
	private styleOf(value: number): BushStyle | null {
		const known = this.styles[value]
		if (known !== undefined) return known
		// a value the game does not name is drawn as the layer (`CellLayerContext.values`)
		const look = foliageStyleLook(this.isKnown(value) ? this.parts : { ...this.parts, styles: undefined }, value)
		let laid: BushStyle | null = null
		if (look !== false && foliageDraw(look) === 'models' && look.models?.length) {
			const picks: Pick[] = []
			let total = 0
			for (const model of look.models) {
				const variant = this.variants.findIndex((each) => each.src === model.src)
				if (variant < 0) continue
				const weight = Math.max(model.weight ?? 1, 0)
				picks.push({ variant, weight, scale: model.scale ?? 1 })
				total += weight
			}
			const { sizes, rotation, colors, placing } = look
			const noise = look.noise ?? 8
			const [small, big] = sizes?.each ?? [0.8, 1.25]
			const [yaw0, yaw1] = radians(rotation?.yaw, [0, 360])
			const lean = rotation?.lean ?? 6
			const leanTo = rotation?.leanTo ?? 'random'
			const plainLean = typeof lean === 'number' && leanTo === 'random'
			const [lean0, lean1] = typeof lean === 'number' ? radians(plainLean ? lean : [0, lean], [0, 0]) : radians(lean, [0, 0])
			const tint = colors?.tint ?? [1, 1, 1]
			const dry = colors?.dry
			const dried = dry ? Math.min(Math.max(dry.amount, 0), 1) : 0
			const keepOff = placing?.keepOff
			const tileset = this.context.tileset?.()
			if (picks.length && total > 0)
				laid = {
					value,
					density: Math.max(0, (look.density ?? 0.7) * this.amount),
					height: look.height,
					small,
					big,
					wide: sizes?.width ?? [1, 1],
					sizeNoise: sizes?.noise?.amount ?? 0,
					sizeScale: sizes?.noise?.scale ?? noise,
					sizeEdge: sizes?.edge,
					yaw0,
					yaw1,
					lean0,
					lean1,
					plainLean,
					leanTo,
					upright: rotation?.upright !== false,
					faceWind: rotation?.faceWind ?? 0,
					jitter: placing?.jitter ?? 0.7,
					clump: placing?.clump?.amount ?? 0,
					clumpScale: placing?.clump?.scale ?? noise,
					placeEdge: placing?.edge,
					slope: placing?.slope,
					keepOff: keepOff && {
						water: keepOff.water !== false,
						cliffs: keepOff.cliffs !== false,
						doodads: keepOff.doodads !== false,
						buildings: keepOff.buildings !== false,
						road: keepOff.roads !== true || !tileset ? 0 : tileset.indexOf('road') + 1
					},
					tiles: tileMask(placing?.tiles, tileset),
					notTiles: tileMask(placing?.notTiles, tileset),
					seed: (look.seed ?? 0) * 7919,
					picks,
					total,
					tint: dry
						? [tint[0] * (1 - dried) + dry.to[0] * dried, tint[1] * (1 - dried) + dry.to[1] * dried, tint[2] * (1 - dried) + dry.to[2] * dried]
						: [tint[0], tint[1], tint[2]],
					seen: opacityOf(tint) * (dry ? 1 + (opacityOf(dry.to) - 1) * dried : 1),
					vary: colors?.vary ?? 0,
					hue: colors?.hue ?? 0,
					patches: colors?.patches && { to: colors.patches.to, amount: colors.patches.amount, scale: colors.patches.scale ?? noise }
				}
		}
		this.styles[value] = laid
		return laid
	}

	/** How far a cell is from the nearest cell not of its value (another style, or none), in cells: `most` at most */
	private edgeOf(cells: Uint8Array, c: number, most: number): number {
		const { width, depth } = this.context.terrain
		const value = cells[c]
		const cx = c % width
		const cz = (c - cx) / width
		const reach = Math.min(Math.ceil(most), 8)
		let least = most
		for (let dz = -reach; dz <= reach; dz++)
			for (let dx = -reach; dx <= reach; dx++) {
				const x = cx + dx
				const z = cz + dz
				if (x < 0 || z < 0 || x >= width || z >= depth || cells[z * width + x] === value) continue
				const d = Math.hypot(dx, dz) - 0.5
				if (d < least) least = d
			}
		return Math.max(0, least)
	}

	/**
	 * A chunk laid: every cell of it, its copies by model into its arrays (the pool's), and the meshes of the levels it
	 * is drawn at put together again with them (`rebuild`)
	 */
	private readonly layChunk = (key: number): void => {
		const chunks = this.chunks!
		const { variants } = this
		const { terrain } = this.context
		const { width, heights, vertsX, levels: cellLevels, water, blocked } = terrain
		const cells = this.context.cells()
		const counts = this.scratchCounts
		for (let v = 0; v < variants.length; v++) counts[v] = 0
		let minX = Infinity
		let minY = Infinity
		let minZ = Infinity
		let maxX = -Infinity
		let maxY = -Infinity
		let maxZ = -Infinity
		const windX = this.frameState.wind[2]
		const windZ = this.frameState.wind[3]
		if (cells)
			for (let cz = chunks.z0(key), z1 = chunks.z1(key); cz < z1; cz++)
				for (let cx = chunks.x0(key), x1 = chunks.x1(key); cx < x1; cx++) {
					const c = cz * width + cx
					const value = cells[c]!
					if (!value) continue
					const style = this.styleOf(value)
					if (!style) continue
					const { seed } = style
					// where it grows: off the water, cliffs and blocking scenery where the look keeps it off; on the slopes it says
					if (style.tiles && !style.tiles[terrain.tiles[c]!]) continue
					if (style.notTiles?.[terrain.tiles[c]!]) continue
					if (style.keepOff) {
						const { keepOff } = style
						if (keepOff.water && water[c]) continue
						if (keepOff.doodads && blocked[c]) continue
						if (keepOff.buildings && this.context.covered?.[c]) continue
						if (keepOff.road && terrain.tiles[c] === keepOff.road) continue
						if (keepOff.cliffs) {
							const level = cellLevels[c]
							if (
								(cx > 0 && cellLevels[c - 1] !== level) ||
								(cx < width - 1 && cellLevels[c + 1] !== level) ||
								(cz > 0 && cellLevels[c - width] !== level) ||
								(cz < terrain.depth - 1 && cellLevels[c + width] !== level)
							)
								continue
						}
					}
					const v00 = cz * vertsX + cx
					const gx = (heights[v00 + 1]! - heights[v00]! + heights[v00 + vertsX + 1]! - heights[v00 + vertsX]!) / 2
					const gz = (heights[v00 + vertsX]! - heights[v00]! + heights[v00 + vertsX + 1]! - heights[v00 + 1]!) / 2
					if (style.slope) {
						const degrees = (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI
						if (degrees < style.slope[0] || degrees > style.slope[1]) continue
					}
					let density = style.density
					if (style.clump) density *= 1 + style.clump * (2 * bushNoise(cx + 0.5, cz + 0.5, style.clumpScale, seed + 11) - 1)
					const edge = style.placeEdge ?? style.sizeEdge
					const fromEdge = edge ? this.edgeOf(cells, c, Math.max(style.placeEdge?.cells ?? 0, style.sizeEdge?.cells ?? 0)) : Infinity
					if (style.placeEdge) {
						const { cells: over, to } = style.placeEdge
						density *= to + (1 - to) * Math.min(fromEdge / Math.max(over, 0.001), 1)
					}
					const whole = Math.floor(density)
					const count = whole + (cellHash(c, 7 + seed) < density - whole ? 1 : 0)
					// bigger and smaller by patches and towards the edge, the same for every bush of the cell
					let sized = 1
					if (style.sizeNoise) sized *= 1 + style.sizeNoise * (2 * bushNoise(cx + 0.5, cz + 0.5, style.sizeScale, seed + 23) - 1)
					if (style.sizeEdge) {
						const { cells: over, to } = style.sizeEdge
						sized *= to + (1 - to) * Math.min(fromEdge / Math.max(over, 0.001), 1)
					}
					const patch = style.patches ? style.patches.amount * bushNoise(cx + 0.5, cz + 0.5, style.patches.scale, seed + 37) : 0
					for (let k = 0; k < count; k++) {
						const n = k * 13 + seed
						let pick = cellHash(c, n + 3) * style.total
						let p = 0
						const { picks } = style
						while (p < picks.length - 1 && pick >= picks[p]!.weight) pick -= picks[p++]!.weight
						const { variant: v, scale } = picks[p]!
						const variant = variants[v]!
						const x = cx + 0.5 + (cellHash(c, n + 5) - 0.5) * style.jitter
						const z = cz + 0.5 + (cellHash(c, n + 6) - 0.5) * style.jitter
						// sized to the look's height where it says one, else as the model was made
						const made = Math.max(variant.top - variant.bottom, 0.001)
						const base = style.height ? style.height / made : scale
						const size = base * (style.small + cellHash(c, n + 8) * (style.big - style.small)) * sized
						const wide = style.wide[0] === 1 && style.wide[1] === 1 ? 1 : style.wide[0] + cellHash(c, n + 4) * (style.wide[1] - style.wide[0])
						scaling.x = scaling.z = size * wide
						scaling.y = size
						if (size > this.biggest) this.biggest = size
						let yaw = style.yaw0 + cellHash(c, n + 9) * (style.yaw1 - style.yaw0)
						if (style.faceWind && (windX || windZ)) {
							const toward = Math.atan2(windX, windZ)
							yaw += Math.atan2(Math.sin(toward - yaw), Math.cos(toward - yaw)) * style.faceWind
						}
						if (style.plainLean && style.upright) {
							// as models always were: each way at most `lean`
							Quat.RotationYawPitchRollToRef(
								yaw,
								(cellHash(c, n + 10) - 0.5) * 2 * style.lean1,
								(cellHash(c, n + 11) - 0.5) * 2 * style.lean1,
								rotation
							)
						} else {
							Quat.RotationYawPitchRollToRef(yaw, 0, 0, turned)
							rotation.copyFrom(turned)
							// at right angles to the ground under it, then leaned
							if (!style.upright) leanToward(-gx, -gz, Math.atan(Math.hypot(gx, gz)), rotation)
							if (style.plainLean) {
								Quat.RotationYawPitchRollToRef(
									0,
									(cellHash(c, n + 10) - 0.5) * 2 * style.lean1,
									(cellHash(c, n + 11) - 0.5) * 2 * style.lean1,
									leaning
								)
								multiplyToRef(leaning, rotation, rotation)
							} else {
								const angle = style.lean0 + cellHash(c, n + 1) * (style.lean1 - style.lean0)
								const { leanTo } = style
								if (leanTo === 'wind') leanToward(windX, windZ, angle, rotation)
								else if (typeof leanTo === 'number')
									leanToward(Math.sin((leanTo * Math.PI) / 180), -Math.cos((leanTo * Math.PI) / 180), angle, rotation)
								else {
									const way = cellHash(c, n + 2) * Math.PI * 2
									leanToward(Math.cos(way), Math.sin(way), angle, rotation)
								}
							}
						}
						const y = terrain.heightAt(x, z) - variant.bottom * size - 0.04
						translation.x = x
						translation.y = y
						translation.z = z
						const at = counts[v]!
						let into = this.scratchMatrices[v]!
						if (into.length < (at + 1) * 16) {
							const grown = new Float32Array(into.length * 2)
							grown.set(into)
							this.scratchMatrices[v] = into = grown
							const colors = new Float32Array(this.scratchColors[v]!.length * 2)
							colors.set(this.scratchColors[v]!)
							this.scratchColors[v] = colors
						}
						mat4.composeAt(scaling, rotation, translation, into, at * 16)
						if (this.colored) {
							// the tint, towards the patches' colour, lighter or darker and of another hue each
							let r = style.tint[0]
							let g = style.tint[1]
							let b = style.tint[2]
							if (patch) {
								const to = style.patches!.to
								r += (to[0] - r) * patch
								g += (to[1] - g) * patch
								b += (to[2] - b) * patch
							}
							if (style.vary) {
								const shade = 1 - style.vary + cellHash(c, n + 12) * 2 * style.vary
								r *= shade
								g *= shade
								b *= shade
							}
							if (style.hue) {
								const turn = cellHash(c, n + 14) * Math.PI * 2
								r *= 1 + style.hue * Math.cos(turn)
								g *= 1 + style.hue * Math.cos(turn - 2.0944)
								b *= 1 + style.hue * Math.cos(turn + 2.0944)
							}
							const colors = this.scratchColors[v]!
							colors[at * 4] = r
							colors[at * 4 + 1] = g
							colors[at * 4 + 2] = b
							// how much of it is seen: the tint's, towards its patch's (drawn by a pattern of pixels: `FoliagePlugin`)
							colors[at * 4 + 3] = patch ? style.seen + (opacityOf(style.patches!.to) - style.seen) * patch : style.seen
						}
						counts[v] = at + 1
						// its bounds: as far each way as it is tall, from its foot to its top
						const reach = (variant.top - variant.bottom) * size
						if (x - reach < minX) minX = x - reach
						if (x + reach > maxX) maxX = x + reach
						if (z - reach < minZ) minZ = z - reach
						if (z + reach > maxZ) maxZ = z + reach
						if (y + variant.bottom * size < minY) minY = y + variant.bottom * size
						if (y + variant.top * size > maxY) maxY = y + variant.top * size
					}
				}
		// into the chunk's arrays, the pool's: its own where they have room
		const { pool } = this
		let chunk = this.laid[key]
		let total = 0
		for (let v = 0; v < variants.length; v++) total += counts[v]!
		if (!total && !chunk) {
			chunks.empty(key)
			return
		}
		if (!chunk) this.laid[key] = chunk = { matrices: [], colors: [], counts: new Uint32Array(variants.length) }
		for (let v = 0; v < variants.length; v++) {
			const n = counts[v]!
			const had = chunk.counts[v]!
			if (n || had) {
				// the level it is drawn at is put together again
				const level = variants[v]!.chunkLevels[key]!
				if (level < NONE) this.groups[v]![level]!.dirty = true
			}
			chunk.counts[v] = n
			if (!n) continue
			let matrices = chunk.matrices[v]
			if (!matrices || matrices.length < n * 16) {
				pool.give(matrices)
				chunk.matrices[v] = matrices = pool.take(n, 16)
			}
			matrices.set(this.scratchMatrices[v]!.subarray(0, n * 16))
			if (this.colored) {
				let colors = chunk.colors[v]
				if (!colors || colors.length < n * 4) {
					pool.give(colors)
					chunk.colors[v] = colors = pool.take(n, 4)
				}
				colors.set(this.scratchColors[v]!.subarray(0, n * 4))
			}
		}
		if (!total) {
			chunks.empty(key)
			return
		}
		const bounds = chunks.bounds
		bounds[key * 6] = minX
		bounds[key * 6 + 1] = minY
		bounds[key * 6 + 2] = minZ
		bounds[key * 6 + 3] = maxX
		bounds[key * 6 + 4] = maxY
		bounds[key * 6 + 5] = maxZ
	}

	/**
	 * The batches of the levels that changed (a chunk laid, a chunk at another level) put together again: the copies of
	 * every chunk at that level, into the arrays the batches had where they have room (told `touch`), into new batches
	 * where not
	 */
	private rebuild(): void {
		const { groups, laid, variants, pool, colored } = this
		for (let v = 0; v < variants.length; v++) {
			const variant = variants[v]
			const { chunkLevels } = variant
			for (let level = 0; level < LEVELS; level++) {
				const group = groups[v][level]
				if (!group.dirty) continue
				group.dirty = false
				let n = 0
				for (let key = 0; key < laid.length; key++) if (chunkLevels[key] === level) n += laid[key]?.counts[v] ?? 0
				if (!n) {
					if (group.batches) for (const batch of group.batches) batch.touch(0)
					group.count = 0
					continue
				}
				const inPlace = !!group.batches && !!group.matrices && group.matrices.length >= n * 16 && !!group.colors && group.colors.length >= n * 4
				const matrices = inPlace ? group.matrices! : pool.take(n, 16)
				const colors = inPlace ? group.colors! : pool.take(n, 4)
				let at = 0
				let whole = true
				for (let key = 0; key < laid.length; key++) {
					const chunk = laid[key]
					if (chunkLevels[key] !== level || !chunk) continue
					const count = chunk.counts[v]
					if (!count) continue
					matrices.set(chunk.matrices[v]!.subarray(0, count * 16), at * 16)
					// (a layer that tints none of its bushes: each white and whole)
					if (colored) colors.set(chunk.colors[v]!.subarray(0, count * 4), at * 4)
					else colors.fill(1, at * 4, (at + count) * 4)
					at += count
				}
				if (colored)
					for (let q = 3; q < n * 4; q += 4)
						if (colors[q] !== 1) {
							whole = false
							break
						}
				group.whole = whole
				if (inPlace) for (const batch of group.batches!) batch.touch(n)
				else {
					if (group.batches) for (const batch of group.batches) batch.dispose()
					pool.give(group.matrices)
					pool.give(group.colors)
					group.matrices = matrices
					group.colors = colors
					const model = variant.levels[level]
					const solid = (group.solid = this.plain && whole)
					group.looks = model.pieces.map((piece) => piece.look)
					// (as far past its vertices as a shake bends it: `MODEL_REACH` of its height, at its biggest)
					const margin = 0.5 + 0.4 * (variant.top - variant.bottom) * this.biggest
					group.batches = model.pieces.map((piece) =>
						this.context.renderer.batch(piece.geometry, this.materialOf(piece.look, variant, solid), matrices, n, {
							extra: colors,
							castsShadows: group.casts,
							// (it sways: its shadow drawn every frame over the cascades' still layer, as the client's foliage moved)
							moving: true,
							velocity: false,
							margin
						})
					)
				}
				group.count = n
			}
		}
	}
	/** How much bigger than made the biggest bush laid is: what a copy's sphere is widened by, with its sway */
	private biggest = 1

	/** Whether a chunk is near where the camera looks: what a first laying lays at once */
	private nearFocus(key: number): boolean {
		const chunks = this.chunks!
		const { eye } = this.frameState
		const [fx, fz] = [this.context.renderer.camera.target[0], this.context.renderer.camera.target[2]]
		const reach = Math.hypot(eye[0] - fx, eye[2] - fz) + 2 * chunks.size
		const dx = Math.max(chunks.x0(key) - fx, 0, fx - chunks.x1(key))
		const dz = Math.max(chunks.z0(key) - fz, 0, fz - chunks.z1(key))
		return dx * dx + dz * dz <= reach * reach
	}

	/** Its batches and materials' blocks let go of; the models stay the scenery's */
	dispose(): void {
		this.disposed = true
		this.unwait?.()
		for (const groups of this.groups) for (const group of groups) if (group.batches) for (const batch of group.batches) batch.dispose()
		this.groups = []
		this.laid = []
		this.pool.clear()
		for (const block of this.blocks) block.dispose()
		this.blocks.length = 0
		this.materials.clear()
		this.variants = []
	}
}
