/**
 * The game's layers of cells on the renderer of our own: the client's `CellLayerViews` (`client/cellLayerViews.ts`)
 * with its rules as they are (each layer's parts made, told of what changed and of every frame, and disposed; the
 * cells under the buildings kept count of, and the layers laid again there alone), over the parts of `lite/foliage`:
 * `FoliageView` for grass, reeds and bushes (`foliage`, here), the paint laid into the ground (`groundPaint`). What
 * fills `LiteWorldView`'s `LayersSlot`.
 *
 * A game says its layers' looks for this renderer beside its view's other lite parts
 * (`liteView(view, { layers: { reeds: foliage({ … }), tracks: groundPaint({ … }) } })`): a look of
 * `GameView.ground.cellLayers` is made for Babylon's scene and is not read here.
 *
 * What differs from the client's: a part is given `lite/foliage`'s context (no scene, no material to prepare; the
 * wind is the world's, told each frame), a part's effect is played on the world's effects where it has them
 * (`effect`), and there are no effects of the layers' own. Copied from `CellLayerViews` less Babylon: to be one file
 * again once the client is on the renderer.
 */
import { foliageLayerOfState, type Terrain, type Vec2 } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import type { CellGroundColors, CellStanding, CellWalker } from '#client/client/cellLayerViews'
import type { FoliageLook } from '#client/client/foliageLook'
import { foliage, foliageMade, foliagePart, foliageSourceOf } from '#client/client/foliageSource'
import type { FrameBudget } from '#client/client/frameBudget'
import { clientLog } from '#client/client/log'
import type { SoundLoop } from '#client/client/SoundPlayer'
import type { SceneWind, WindNow } from '#client/client/wind'
import { type CellLayerContext, type CellLayerFrame, type CellLayerView, type FoliageDetail, FoliageView } from '../foliage'
import type { GroundPaintSurface } from '../ground'
import type { SceneryModels } from '../scenery'

/** Makes a part of a layer's look on the renderer, for a layer (`LiteViewParts.layers`) @beta */
export type LiteLayerFactory = (context: CellLayerContext) => CellLayerView

/** What a layer is drawn with, as a game's view gives it: one part or several @beta */
export type LiteLayerFactories = LiteLayerFactory | readonly LiteLayerFactory[]

// what draws grass and bushes, said as this is loaded: the parts a game's `foliage` factories make (`foliageSource.ts`)
foliageMade((context, look) => new FoliageView(context, look))

export { foliage }

/** What the parts are given that the world has and they do not (the client's `CellLayerMeans`, less Babylon) */
export interface LiteLayerMeans {
	/** The ground's paints: none laid where there is none */
	ground?: GroundPaintSurface
	/** The scene's wind, one for every layer so their waves line up */
	wind?: SceneWind
	/** The models' files on the card, for a style's bushes */
	models?: SceneryModels
	modelLevels?(src: string): readonly { src: string; ratio?: number }[] | undefined
	play?(sound: string, at: Vec2, volume: number): void
	/** Plays an effect of the game's at a place (leaves flying off): nothing where the world plays none */
	effect?(effect: unknown, options: { at: Vec2; params?: Record<string, number> }): void
	asset?(path: string): string
	/** What the player sees now of a point: everything when left out */
	sees?(x: number, z: number): boolean
	log?(message: string): void
	/** The values the game names for a layer: every value when left out */
	values?(layer: string): readonly number[] | undefined
	/** Seconds between two workings out of a paint's edge (`Limits.groundPaintEvery`) */
	groundPaintEvery?: number
	/** The frame's budget the parts lay in pieces from: all at once when left out */
	budget?: FrameBudget
	detail?: FoliageDetail
	tileset?(): readonly string[]
	groundColors?(): CellGroundColors
	/** How long a style of a layer burns in the rules: nothing burns when left out */
	burns?(layer: string, value: number): number | undefined
	/** The effects a fire over burning grass plays through (`CellLayerContext.fx`): no fire drawn when left out */
	fx?: CellLayerContext['fx']
	/** The lights along a fire's front (`fireLights`) */
	lights?: CellLayerContext['lights']
	/** A sound that loops (a fire's crackle) */
	loop?(sound: string): SoundLoop | undefined
}

const asList = (look: LiteLayerFactories | null | undefined): readonly LiteLayerFactory[] => (!look ? [] : typeof look === 'function' ? [look] : look)

/**
 * The game's layers of cells on this renderer, the client's `CellLayerViews` with its rules: each layer's parts made,
 * told of what changed and of every frame, and disposed (what fills `LiteWorldView`'s `LayersSlot`)
 *
 * @beta
 */
export class LiteCellLayers {
	private readonly parts = new Map<string, CellLayerView[]>()
	/** How many buildings stand over each cell (`standing`): what grass keeps off */
	private readonly coveredCells: Uint8Array
	/** The cells under each building told of, by its id: what is uncovered as it goes */
	private readonly footprints = new Map<number, Int32Array>()
	private readonly factories = new Map<string, readonly LiteLayerFactory[]>()
	/** Each layer's parts' context, for a look given as a function of it, taken in place */
	private readonly contexts = new Map<string, CellLayerContext>()
	private readonly listeners = new Set<(layer: string) => void>()
	private detail = 1
	private walkerList: readonly CellWalker[] | undefined
	private walkersOf: () => readonly CellWalker[] = () => []
	/** The frame told to the parts: one object, written again each frame */
	private readonly told: { dt: number; focus: Vec2; wind: WindNow; walkers: () => readonly CellWalker[]; cleared?: CellLayerFrame['cleared'] } = {
		dt: 0,
		focus: { x: 0, z: 0 },
		wind: { blowing: false, strength: 0, x: 0, z: 0 },
		walkers: () => (this.walkerList ??= this.walkersOf())
	}

	constructor(
		private readonly renderer: Renderer,
		/** The ground the layers are drawn on */
		readonly terrain: Terrain,
		looks: Record<string, LiteLayerFactories> | undefined,
		private readonly means: LiteLayerMeans = {}
	) {
		this.coveredCells = new Uint8Array(terrain.width * terrain.depth)
		for (const [layer, look] of Object.entries(looks ?? {})) this.set(layer, look)
	}

	/** How many buildings stand over each cell, a byte a cell, row by row (`standing`) */
	get covered(): Uint8Array {
		return this.coveredCells
	}

	/**
	 * What stands on the ground came and went (the entities a snapshot added and removed): the cells under each building
	 * are covered as it comes and uncovered as it goes, and the layers laid again there alone. Nothing for the rest
	 */
	standing(added: readonly CellStanding[], removed: readonly CellStanding[]): void {
		let changed: number[] | undefined
		const covered = this.coveredCells
		for (let i = 0; i < removed.length; i++) {
			const cells = this.footprints.get(removed[i].id)
			if (!cells) continue
			this.footprints.delete(removed[i].id)
			for (let k = 0; k < cells.length; k++) if (covered[cells[k]] > 0) covered[cells[k]]--
			;(changed ??= []).push(...cells)
		}
		const { width, depth } = this.terrain
		for (let i = 0; i < added.length; i++) {
			const thing = added[i]
			if (!thing.isBuilding || this.footprints.has(thing.id)) continue
			const { x, z, hw, hd } = thing.rect
			// the cells whose middles are under it
			const x0 = Math.max(0, Math.ceil(x - hw - 0.5))
			const x1 = Math.min(width - 1, Math.floor(x + hw - 0.5))
			const z0 = Math.max(0, Math.ceil(z - hd - 0.5))
			const z1 = Math.min(depth - 1, Math.floor(z + hd - 0.5))
			if (x1 < x0 || z1 < z0) continue
			const cells = new Int32Array((x1 - x0 + 1) * (z1 - z0 + 1))
			let n = 0
			for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) cells[n++] = cz * width + cx
			this.footprints.set(thing.id, cells)
			for (let k = 0; k < cells.length; k++) if (covered[cells[k]] < 255) covered[cells[k]]++
			;(changed ??= []).push(...cells)
		}
		if (changed) this.layCells(changed)
	}

	/**
	 * A layer's look, in place of the one it had: none takes it away (the client's `CellLayerViews.set`). Where the parts
	 * it has can each take the look of the new one in its place (grass for grass: `FoliageView.relook`) they do, laying
	 * again only what changed; else they are made anew, and laid. A part of grass made by a `foliage` factory of the
	 * client's (a game's code, its file laid over it, a map's bushes) is drawn by `FoliageView` with that look; another
	 * of the client's (made for Babylon's scene) is not drawn, said once. Those who watch are told
	 */
	set(layer: string, look: LiteLayerFactories | null | undefined): void {
		const factories = asList(look)
		const had = this.parts.get(layer) ?? []
		const was = this.contexts.get(layer)
		if (factories.length && was && had.length === factories.length && had.every((part, i) => this.relook(part, factories[i], was))) {
			this.factories.set(layer, factories)
			return this.tellSet(layer)
		}
		for (const part of had) part.dispose()
		this.parts.delete(layer)
		this.factories.delete(layer)
		this.contexts.delete(layer)
		if (!factories.length) return this.tellSet(layer)
		const { renderer, terrain, means } = this
		const covered = this.coveredCells
		const context: CellLayerContext = {
			layer,
			renderer,
			terrain,
			cells: () => terrain.cells[layer],
			ground: means.ground,
			wind: means.wind,
			models: means.models,
			modelLevels: means.modelLevels && ((src) => means.modelLevels!(src)),
			play: (sound, at, volume = 1) => means.play?.(sound, at, volume),
			effect: means.effect && ((effect, options) => means.effect!(effect, options)),
			asset: means.asset && ((path) => means.asset!(path)),
			sees: (x, z) => means.sees?.(x, z) ?? true,
			log: (message) => (means.log ? means.log(message) : clientLog.warn('cellLayers', message)),
			values: () => means.values?.(layer),
			groundPaintEvery: means.groundPaintEvery,
			budget: means.budget,
			detail: means.detail,
			tileset: means.tileset && (() => means.tileset!()),
			groundColors: means.groundColors && (() => means.groundColors!()),
			burns: means.burns && ((value) => means.burns!(layer, value)),
			fx: means.fx,
			lights: means.lights,
			loop: means.loop && ((sound) => means.loop!(sound)),
			covered
		}
		const made = factories.flatMap((factory) => this.make(factory, context))
		this.parts.set(layer, made)
		this.factories.set(layer, factories)
		this.contexts.set(layer, context)
		for (const part of made) {
			part.setDetail?.(this.detail)
			part.lay()
		}
		this.tellSet(layer)
	}

	/** A part of a layer: grass of a `foliage` factory's look (ours or the client's), or what a factory of ours makes */
	private make(factory: LiteLayerFactory, context: CellLayerContext): CellLayerView[] {
		const source = foliageSourceOf(factory as never) as FoliageLook | ((context: CellLayerContext) => FoliageLook) | undefined
		if (source !== undefined) {
			const part = new FoliageView(context, typeof source === 'function' ? source(context) : source)
			// (what a screen's handle reaches: `client.foliage(layer)`)
			foliagePart(part as never)
			return [part]
		}
		try {
			const part = factory(context)
			if (part && typeof part.lay === 'function') return [part]
		} catch (error) {
			this.said(context, `a part of the layer "${context.layer}"'s look threw as it was made (${error instanceof Error ? error.message : String(error)}): not drawn`)
			return []
		}
		this.said(context, `a part of the layer "${context.layer}"'s look made for Babylon's scene: not drawn on this renderer`)
		return []
	}

	private readonly saidOnce = new Set<string>()
	private said(context: CellLayerContext, message: string): void {
		if (this.saidOnce.has(message)) return
		this.saidOnce.add(message)
		context.log?.(message)
	}

	/** Whether a part takes the look a factory makes in its place: grass for grass, from a `foliage` factory */
	private relook(part: CellLayerView, factory: LiteLayerFactory, context: CellLayerContext): boolean {
		if (!(part instanceof FoliageView)) return false
		const source = foliageSourceOf(factory as never) as FoliageLook | ((context: CellLayerContext) => FoliageLook) | undefined
		if (source === undefined) return false
		return part.relook(typeof source === 'function' ? source(context) : source)
	}

	/** Told of each layer whose look was set (`set`): its parts made anew, or taking the new look in place. Gives back what stops it */
	watch(listener: (layer: string) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	private tellSet(layer: string): void {
		for (const listener of [...this.listeners]) listener(layer)
	}

	/** The parts a layer is drawn with now */
	of(layer: string): readonly CellLayerView[] {
		return this.parts.get(layer) ?? []
	}

	/** What a layer's parts are made from, as it was last given (`set`) */
	looks(layer: string): readonly LiteLayerFactory[] {
		return this.factories.get(layer) ?? []
	}

	/** Shakes what a layer draws at a place, as one moving through it would (`strength` 1) */
	disturb(layer: string, at: Vec2, strength = 1): void {
		for (const part of this.parts.get(layer) ?? []) part.disturb?.(at.x, at.z, strength)
	}

	/**
	 * A layer's cells changed: these, or all of them. Those of a state layer (`foliageStateLayer`) are told to the parts
	 * of the layer it is the state of (`layState`), with the seconds the rules said they ease in over (`over`), and
	 * whether they came into sight as they are (`seen`)
	 */
	lay(layer: string, changed?: readonly number[], over?: number, seen?: boolean): void {
		for (const part of this.parts.get(layer) ?? []) part.lay(changed)
		const of = foliageLayerOfState(layer)
		if (of) for (const part of this.parts.get(of) ?? []) part.layState?.(changed, over, seen)
	}

	/** What changed of the ground, in cells, laid again over it alone; the whole of every layer for `all` */
	layArea(area: { x: number; z: number; width: number; depth: number } | 'all'): void {
		if (area === 'all') return this.layAll()
		const { width, depth } = this.terrain
		const cells: number[] = []
		for (let z = Math.max(0, area.z); z < Math.min(depth, area.z + area.depth); z++)
			for (let x = Math.max(0, area.x); x < Math.min(width, area.x + area.width); x++) cells.push(z * width + x)
		if (!cells.length) return
		for (const parts of this.parts.values()) for (const part of parts) part.lay(cells)
	}

	/** Cells of every layer laid again, by index: what is kept off them came or went (a building, a doodad that blocks) */
	layCells(cells: readonly number[]): void {
		if (!cells.length) return
		for (const parts of this.parts.values()) for (const part of parts) part.lay(cells)
	}

	/** Every layer laid again: the ground under them changed */
	layAll(): void {
		for (const parts of this.parts.values()) for (const part of parts) part.lay()
	}

	/** How much detail the graphics settings ask for, 0 to 1, for every part */
	setDetail(amount: number): void {
		this.detail = amount
		for (const parts of this.parts.values()) for (const part of parts) part.setDetail?.(amount)
	}

	/** How many things the parts draw, all together */
	get drawn(): number {
		let count = 0
		for (const parts of this.parts.values()) for (const part of parts) count += part.drawn ?? 0
		return count
	}

	/** Whether any layer is drawn at all: nothing to tell each frame where none is */
	get empty(): boolean {
		return this.parts.size === 0
	}

	/** Every frame: the parts hear of it, and of who walks about when they ask (`walkers`, worked out once at most) */
	frame(dt: number, focus: Vec2, walkers: () => readonly CellWalker[], wind: WindNow, cleared?: CellLayerFrame['cleared']): void {
		this.walkerList = undefined
		this.walkersOf = walkers
		const frame = this.told
		frame.dt = dt
		frame.focus = focus
		frame.wind = wind
		frame.cleared = cleared
		const told: CellLayerFrame = frame
		for (const parts of this.parts.values()) for (const part of parts) part.frame?.(told)
	}

	/** Removes every layer's parts */
	dispose(): void {
		for (const layer of [...this.parts.keys()]) this.set(layer, null)
	}
}

/**
 * The units on the ground a player sees, where they are between ticks (`alpha`), whether each moved since the frame
 * before (`walked`, by id) and whether it is a friend: into `into`, the same objects filled in anew. The client's
 * `cellWalkers`, which is in a file that loads Babylon's effects
 */
export function liteWalkers(
	state: {
		readonly entities: ReadonlyMap<number, { id: number; isUnit: boolean; hidden: boolean; def: { flying?: boolean; radius: number }; at(alpha: number, into: Vec2): Vec2 }>
		isFriend(entity: never): boolean
	},
	alpha: number,
	into: CellWalker[],
	walked: Map<number, Vec2>,
	at: Vec2
): CellWalker[] {
	let count = 0
	for (const entity of state.entities.values()) {
		if (!entity.isUnit || entity.hidden || entity.def.flying) continue
		const now = entity.at(alpha, at)
		const was = walked.get(entity.id)
		const moving = !!was && (was.x - now.x) ** 2 + (was.z - now.z) ** 2 > 1e-6
		if (was) {
			was.x = now.x
			was.z = now.z
		} else walked.set(entity.id, { x: now.x, z: now.z })
		const walker = (into[count] ??= { id: 0, x: 0, z: 0, moving: false, own: false, radius: 0.5 })
		walker.id = entity.id
		walker.x = now.x
		walker.z = now.z
		walker.moving = moving
		walker.own = state.isFriend(entity as never)
		walker.radius = entity.def.radius
		count++
	}
	into.length = count
	if (walked.size > count * 2 + 64) for (const id of walked.keys()) if (!state.entities.has(id)) walked.delete(id)
	return into
}
