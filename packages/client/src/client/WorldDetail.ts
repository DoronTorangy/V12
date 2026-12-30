import type { MapDetail, MapDetailLevel, MapDoodad } from '@v12-engine/engine'
import type { EntityView } from './GameState'
import type { ModelDef } from './looks'
import type { WorldLayer } from './view'
import { FrameBudget } from './frameBudget'

/**
 * One way a thing is drawn, and when (`ModelDef.detail`, `SceneryDef.detail`, `UnitLook.detail`, `GameView.world.detail`):
 * its full model, a lighter one, a picture of it, or nothing. A thing's levels are tried from the last (the lightest) to
 * the first, and the last that applies is drawn; the first is its full self, whatever it says. A level applies when any
 * of its conditions holds (`from`, `under`, `region`, `when`); one with none never does
 *
 * @beta
 */
export interface DetailLevel extends Omit<MapDetailLevel, 'draw'> {
	/**
	 * What is drawn: a model (its file and its options), a picture of the model (`impostor`: scenery, and trees and
	 * mines as entities; a unit or a building is drawn at its finer level), a unit among the copies of
	 * its baked crowd (`baked`: its own skeleton at the levels before, `UnitLook.baked`), or nothing (`none`). The
	 * thing's own model (or `model`, by its path; or `ratio` of it) when left out
	 */
	draw?: ModelDef | 'impostor' | 'baked' | 'none'
	/** Or: in code, given everything the picker knows (`DetailContext`). True takes this level */
	when?: (context: DetailContext) => boolean
}

/**
 * What a thing drawn by levels is, as its drawer hands it to the picker (`WorldDetail.track`): what it is, where its
 * middle is and how tall it is, what is said of its levels, and what its drawer can draw
 *
 * @beta
 */
export interface DetailTarget {
	/** Which kind of thing it is: what the stats count apart and the map's `cull` reaches */
	kind: DetailKind
	/** Its model, by its path in `models/`: what the game's and the map's levels by model go by */
	model: string
	/** The entity it is (a unit, a building, a tree), or the doodad */
	entity?: EntityView
	/** The doodad it is, where it is scenery of the map and not an entity */
	doodad?: MapDoodad
	/** Where its middle is, in the world, and how tall it is: the distance and the pixels go by them */
	x: number
	/** The height of its middle, in cells */
	y: number
	/** The other ground axis of its middle, in cells */
	z: number
	/** How tall it is, in cells */
	height: number
	/** Its full model, as drawn: what its levels' files are found from, and what keeps them loaded while drawn */
	full?: ModelDef
	/** Its model's own levels (`ModelDef.detail`, `SceneryDef.detail`): the first say */
	modelLevels?: readonly DetailLevel[]
	/** Its own, over everything said of its model (`MapDoodad.detail.levels`, `UnitLook.detail`) */
	ownLevels?: readonly (DetailLevel | MapDetailLevel)[]
	/** What it has where nothing, not the model, the game, the map nor itself, says levels: a baked type's `near` (`draw: 'baked'`) */
	fallbackLevels?: readonly DetailLevel[]
	/** Always at this level, by its index (`MapDoodad.detail.level`) */
	pinned?: number
	/**
	 * Whether it is held now, whatever the distance: at full (`full`: a unit casting, struck this second), or at the level
	 * it is at (`level`: one falling, which does not change its model mid-fall). Nothing or false lets it be picked
	 */
	hold?: () => 'full' | 'level' | false | undefined
	/** Whether its drawer can draw a level now: one it cannot (not made, not loaded) is drawn at the nearest finer that it can */
	can?: (level: DetailLevel, index: number) => boolean
	/** Its triangles at a level, for the stats: none known when left out */
	triangles?: (index: number) => number
	/**
	 * Told when the level it is drawn at changes, the one it would be at (`DetailThing.wanted`), or the one of its shadow
	 * (`DetailThing.shadow`): the drawer draws it so
	 */
	switched?: (level: number, from: number) => void
}

/**
 * What kind of thing is drawn by levels: what the stats count apart, and what the map's `cull` reaches (`scenery` and
 * `tree`: trees, mines and other statics)
 *
 * @beta
 */
export type DetailKind = 'unit' | 'building' | 'scenery' | 'tree'

/**
 * Every kind, in order
 *
 * @internal
 */
export const DETAIL_KINDS: readonly DetailKind[] = ['unit', 'building', 'scenery', 'tree']

/**
 * Everything the picker knows of a thing as it picks its level: for `DetailLevel.when` and `DetailLook.pick`. One
 * object, filled again for each thing: keep nothing of it
 *
 * @beta
 */
export interface DetailContext {
	/** The thing: an entity (a unit, a building, a tree) or a doodad, its model and kind */
	target: DetailTarget
	/** How far its middle is from the camera, in cells, and how tall it is on the screen, in pixels at the screen's size */
	distance: number
	/** How tall the thing is on the screen, in pixels */
	pixels: number
	/** How high the camera is over the ground, and the regions it is over, by name */
	zoom: number
	/** The names of the map's regions the camera is over */
	regions: readonly string[]
	/** Whether the thing is selected, hovered, or marked important by the game (`DetailLook.important`) */
	selected: boolean
	/** Whether the pointer is over the thing */
	hovered: boolean
	/** Whether the game marked the thing important (`DetailLook.important`), which keeps it at full */
	important: boolean
	/** What every `from` is multiplied by now (the quality's, the map's or the game's `scale`), and the hour */
	scale: number
	/** The hour of the day, as the daylight has it */
	hour: number
}

/**
 * How much detail things are drawn with by their distance, as a game says (`GameView.world.detail`): levels for every model
 * that says none of its own, levels by model, a scale, and code that picks thing by thing. The map's say is over it
 * (`MapEnvironment.detail`), a doodad's and a unit type's look over that (`MapDoodad.detail`, `UnitLook.detail`), the
 * game's `pick` over all
 *
 * @beta
 */
export interface DetailLook {
	/** The levels of every model that has none said of it: `[{}, { draw: 'none', from: 220 }]` draws nothing past 220 cells */
	levels?: DetailLevel[]
	/** A model's levels, by its path in `models/`, over its own (`ModelDef.detail`) */
	models?: Record<string, DetailLevel[]>
	/** Every `from` times this: under 1 lighter sooner. 1 when left out */
	scale?: number
	/** Past this far from the camera, in cells, no scenery, tree or mine is drawn at all. None when left out */
	cull?: number
	/**
	 * How many cells past the edges of the view what is there is drawn already (`MapDetail.preload`): its pictures and
	 * shaders made and its scenery merged before the camera brings it in, so that trees do not come in as the view moves.
	 * Costs drawing a little more off the screen. 0 (what is in view alone) when left out
	 */
	preload?: number
	/**
	 * How many levels coarser than it is drawn at a thing casts its shadow, where its level does not say
	 * (`DetailLevel.shadow`): 1 draws a tree's shadow at its next lighter level. 0 when left out
	 */
	shadowBias?: number
	/**
	 * The level a thing is drawn at, in code: given what the picker knows and what it picked, the index of the level
	 * wanted, or nothing to keep what was picked. Asked for every thing as it is looked at (about six times a second)
	 */
	pick?: (context: DetailContext, picked: number) => number | undefined
	/** Whether an entity is always at full, as what is selected and hovered are: heroes, a boss */
	important?: (entity: EntityView) => boolean
	/**
	 * Whether what is selected, hovered, casting or just struck is at full (when left out, as pictures and crowds need it).
	 * `false` keeps it at the level of its size on the screen, for levels nobody can tell apart there: a selected army, a
	 * battle, costs what any crowd does. What is `important` is at full either way
	 */
	closer?: boolean
	/**
	 * How much the levels' files and the pictures of the distance may take on the graphics card, in megabytes, before what
	 * nothing has wanted for a minute is let go, the farthest first: 256 when left out
	 */
	budgetMB?: number
	/**
	 * A lighter level (`ratio`) of a model with no file made of it (`npm run lod`) is made in the page: its triangles
	 * simplified as the game runs, kept in the browser. No when left out: those draw at full. A game ships its levels as
	 * files; this is for its own models dropped on the editor, a map's own, what has none yet
	 */
	simplify?: boolean
}

/**
 * How many things are drawn at which level now, by kind (`WorldDetail.stats`), and what that costs
 *
 * @beta
 */
export interface DetailStats {
	/** Things drawn by levels */
	things: number
	/** How many of each kind are at each level, by its index: `[at full, at level 1, ...]` */
	levels: Record<DetailKind, number[]>
	/** Of them, those not drawn at all (at a `none` level), by kind */
	hidden: Record<DetailKind, number>
	/** Their triangles as drawn now, in view or not, and what they would be all at full */
	triangles: number
	/** What their triangles would add up to if every one were drawn at full */
	fullTriangles: number
	/** Their shadows' triangles, as cast now (into each part of the shadows that takes them) */
	shadowTriangles: number
	/** Levels changed in the last second: many tell a threshold sits where the camera rests */
	switches: number
	/**
	 * The levels' files: loaded, still loading (drawn at the nearest level there is meanwhile), and those that did not
	 * load; the impostors made, and their atlases' bytes
	 */
	files: {
		loaded: number
		loading: number
		failed: number
		bytes: number
		impostors: number
		impostorBytes: number
		budget: number
		/** Models with no picture made for want of room under the budget: drawn at their nearest finer level */
		refused: number
	}
}

/**
 * A level of a model as the picker has it, for `WorldDetail.levelsOf`: the level said, whether it can be drawn now, and its
 * triangles where known
 *
 * @beta
 */
export interface DetailLevelInfo {
	/** The level as it was said */
	level: DetailLevel
	/** Its position among the model's levels: 0 is full */
	index: number
	/** Whether the drawer can draw it now: made and loaded */
	available: boolean
	/** Its triangles, where known */
	triangles?: number
}

/**
 * A thing the picker looks at (`WorldDetail.track`): the level it is drawn at, and its target, which its drawer may
 * change (where it is, how tall) as it changes
 *
 * @beta
 */
export interface DetailThing {
	/** What the thing is, and where: the target the drawer handed to `WorldDetail.track` */
	readonly target: DetailTarget
	/** The level it is drawn at now, by index: 0 at full */
	readonly level: number
	/** The level it would be at, could its drawer draw every level: more than `level` while a level's file is not there */
	readonly wanted: number
	/** The level its shadow is drawn at (`DetailLevel.shadow`, `DetailLook.shadowBias`): -1 for none */
	readonly shadow: number
	/** The level its shadow would be drawn at from the level it wants, could its drawer draw every level */
	readonly wantedShadow: number
	/** Its levels, as everything says: worked out again with `WorldDetail.relevel` */
	readonly levels: readonly DetailLevel[]
	/** Looks at it again on the next frame, its levels worked out again: it moved, or what is said of it changed */
	due(): void
	/** No longer looked at */
	untrack(): void
}

/**
 * The camera the picker goes by, of either renderer (`WorldDetail`'s first argument): where the eye is and how wide
 * it sees, and how tall the screen is in pixels at its own size. Babylon's scene is one as it is (its active camera,
 * its engine's canvas); lite's is the renderer's camera (`lite/client`'s `liteDetailCamera`)
 *
 * @beta
 */
export interface DetailCamera {
	/** Where the eye is, and its field of view up and down in radians: none while there is no camera */
	eye(): { readonly x: number; readonly y: number; readonly z: number; readonly fov?: number } | undefined
	/** How tall the screen is, in pixels at its own size (CSS pixels) */
	height(): number
}

/**
 * How much closer a thing comes back than it went: a level's `from` going out, `from * 0.8` coming back
 *
 * @internal
 */
export const DETAIL_HYSTERESIS = 0.8

/** A tenth of the things are looked at a frame: each about six times a second */
const ROUNDS = 10

/** A camera that moved further than this part of its height over the ground, in one frame, jumped: everything is looked at */
const JUMP = 0.25

const FULL: readonly DetailLevel[] = [{}]

/** A level's file is loaded once a thing is within this many times its distance */
const LEAD = 1.5

/**
 * The models levels are drawn with, loaded as they are wanted and let go of over a budget (`WorldDetail.models`): the
 * drawers' own
 *
 * @internal
 */
export interface DetailModels {
	/** Whether the levels made in the page (`simplify`) are made */
	simplify: boolean
	/** Megabytes of levels kept before what nothing draws is let go of */
	budgetMB: number
	/** Everything made forgotten, to be made again */
	forget(): void
	/** The model a level of a full model is drawn with, where it is made */
	modelOf(full: ModelDef, levels: readonly DetailLevel[], index: number): ModelDef | undefined
	/** Whether a level's model is loaded, to be drawn now (asking starts its load) */
	ready(def: ModelDef, full: ModelDef): boolean
	/** What is drawn now, by the files' paths: the rest let go of over the budget */
	sweep(inUse: ReadonlySet<string>): void
	/** A model's levels' files loaded now (`files` by their paths, or all its made levels) */
	load(model: ModelDef, files?: readonly string[]): Promise<void>
	/** What is loaded, loading and failed, and how much of the budget it holds */
	readonly counts: DetailStats['files']
	dispose(): void
}

/** Milliseconds between two looks at what is loaded and wanted (`DetailModels.sweep`) */
const SWEEP = 2000

/**
 * Whether a level is one of drawing nothing
 *
 * @beta
 */
export const isNone = (level: DetailLevel | undefined): boolean => level?.draw === 'none'

/**
 * Whether a thing's shadow can be drawn at a level: the one it is drawn at, or one its drawer can draw now. Anything, for a
 * level asked about without its drawer (`drawable` false). A function of its own, not a closure a call: it is asked
 * twice a thing looked at, thousands a frame
 */
const canShadow = (thing: Thing, at: number, drawable: boolean): boolean =>
	!drawable || at === thing.shadow || (thing.target.can?.(thing.levels[at], at) ?? false)

/** The nearer first, as what waits is looked at again */
const nearer = (a: Thing, b: Thing): number => a.away - b.away

class Thing implements DetailThing {
	level = 0
	wanted = 0
	shadow = 0
	wantedShadow = 0
	levels: readonly DetailLevel[] = FULL
	/** Where it is in the picker's list: -1 once untracked */
	index = -1
	/** How far it is from the camera, squared, as what waits is sorted (`WorldDetail.lookAtWaiting`) */
	away = 0
	/** Its levels are to be worked out again before it is looked at */
	stale = true
	constructor(
		readonly target: DetailTarget,
		private readonly mark: (thing: Thing) => void,
		private readonly forget: (thing: Thing) => void
	) {}
	due(): void {
		this.stale = true
		this.mark(this)
	}
	untrack(): void {
		this.forget(this)
	}
}

/**
 * Levels of detail for everything on the map (`client.detail`, the editor's too): the level each thing is drawn at,
 * picked from its distance to the camera and its size on the screen, as its model, the game, the map, the thing itself
 * and the game's code say, in that order (`DetailLevel`, `DetailLook`, `MapDetail`). Drawers hand it what they draw
 * (`track`) and draw each thing at the level it tells them (`DetailTarget.switched`); it picks once a frame (`frame`),
 * a tenth of the things a frame, all of them after the camera jumped, with hysteresis on every threshold so nothing
 * flickers on the line. `freeze` holds every level, `full` draws everything at full. Detail is only drawn: the rules,
 * the saves and the replays never see it
 *
 * @beta
 */
export class WorldDetail {
	/** The game's (`GameView.world.detail`) */
	look: DetailLook = {}
	/** The map's (`MapEnvironment.detail`): over the game's. Set it with `relevel` after */
	map: MapDetail | undefined
	/** The quality's multiplier on every `from` (`detail`: low 0.5, medium 0.75, high 1) */
	quality = 1
	/**
	 * How bright the pictures of the distance are (`draw: 'impostor'`), times the light the scene's lights give them as they
	 * give their models (B32). 1 when left out
	 */
	pictureLight = 1
	/**
	 * How many cells farther the view is than where the map is looked at from (`RtsCamera.overview`): what is left out by
	 * its distance (`draw: 'none'`, `cull`) is left out that much farther off, the other levels as they are, so an
	 * editor's view from far has the whole map, at its lightest. 0 for a game's
	 */
	overview = 0
	/** Holds every level where it is: the editor's preview, screenshots, tests */
	freeze = false
	/**
	 * The frame's budget its drawers' switches draw from (`DetailTarget.switched`: a unit's new level is a copy of its
	 * model made then), as `switches`: past their room, the other things due a level wait for the next frames, the nearest
	 * first, drawn a frame or two longer at the one they are at. A zoom takes many units over a line at once, and made
	 * each frame of it wait on all of them (frames of 30 to 75 ms). The client's (`RenderKit.budget`), shared with the
	 * other work done in pieces; one of its own, begun with each `frame`, where it is made alone
	 */
	readonly budget: FrameBudget
	/** Whether the budget is its own, begun with each of its frames */
	private readonly ownBudget: boolean
	/** What waits for its level for want of time in a frame: looked at first in the next, the nearest first */
	private readonly deferred = new Set<Thing>()
	/** Whether the editor or a test asked for everything at full, as made */
	private everything = false
	/** The regions of the map the camera is over, by name: none when the client says nothing */
	regionsAt?: (x: number, z: number) => readonly string[]
	/** Where the camera looks on the ground: under the camera when the client says nothing */
	focus?: () => { x: number; z: number }
	/** How high the camera is over the ground: its height when the client says nothing */
	zoom?: () => number
	/** The hour of the day */
	hour?: () => number
	/** Whether a thing is selected, or hovered: entities, as the client says */
	selected?: (target: DetailTarget) => boolean
	/** Whether a thing is hovered, as the client says: the pointer is over it. Not hovered when left out */
	hovered?: (target: DetailTarget) => boolean
	/** The screen's height in pixels, at its own size (CSS pixels): the canvas's when left out */
	screen?: () => number
	/** The models levels are drawn with, loaded as wanted: the drawers' @internal */
	models?: DetailModels
	private readonly things: Thing[] = []
	/** The levels worked out, by what they were worked out from and the distance past which nothing is drawn */
	private resolved = new WeakMap<object, Map<number | undefined, DetailLevel[]>>()
	private readonly urgent = new Set<Thing>()
	private cursor = 0
	private dueAll = true
	private readonly listeners = new Set<(thing: DetailThing, level: number, from: number) => void>()
	/** Changes of level in this second and the last */
	private switchesNow = 0
	private switchesLast = 0
	private second = 0
	/** Things by the entity or the doodad they are */
	private readonly byEntity = new Map<number, Thing>()
	private readonly byDoodad = new Map<number, Thing>()
	private readonly last = { x: NaN, y: NaN, z: NaN }
	private readonly context: DetailContext = {
		target: undefined!,
		distance: 0,
		pixels: 0,
		zoom: 0,
		regions: [],
		selected: false,
		hovered: false,
		important: false,
		scale: 1,
		hour: 12
	}

	/** The camera it goes by (`DetailCamera`) */
	private readonly camera: DetailCamera

	/**
	 * `view`: the camera it goes by (`DetailCamera`: the renderer's view, which grows nothing by `preloadMargin`)
	 */
	constructor(view: DetailCamera, budget?: FrameBudget) {
		this.budget = budget ?? new FrameBudget()
		this.ownBudget = !budget
		this.budget.waiting('switches', () => this.deferred.size > 0)
		// `?detail=full` in the page's address: everything as made (pictures to the pixel, the browser tests)
		if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('detail') === 'full') this.everything = true
		this.camera = view
		this.unpreload = () => undefined
	}

	/** Lets go of the view grown as the scene picks what it draws (`preloadMargin`) */
	private readonly unpreload: () => void
	/** What code said of the preload, over the map's and the game's: none said when undefined */
	private preloadSaid: number | undefined

	/**
	 * How many cells past the edges of the view what is there is drawn already, so that it is ready before the camera
	 * brings it in: what code set here, else the map's (`MapDetail.preload`), else the game's (`DetailLook.preload`), else 0.
	 * Set it to override both while the game runs; `undefined` gives them back
	 */
	get preloadMargin(): number {
		return Math.max(0, this.preloadSaid ?? this.map?.preload ?? this.look.preload ?? 0)
	}
	set preloadMargin(cells: number | undefined) {
		this.preloadSaid = cells
	}

	/** Everything at full, as made, whatever is said (the editor's View › Full detail); as said again once false */
	get full(): boolean {
		return this.everything
	}
	set full(full: boolean) {
		if (full === this.everything) return
		this.everything = full
		this.dueAll = true
	}

	/** The game's code picking thing by thing (`DetailLook.pick`), while the game runs */
	get pick(): DetailLook['pick'] {
		return this.look.pick
	}
	set pick(pick) {
		this.look = { ...this.look, pick }
		this.dueAll = true
	}

	/** Starts looking at a thing a drawer draws: at full until it is first looked at, on the next frame */
	track(target: DetailTarget): DetailThing {
		const thing = new Thing(
			target,
			(one) => this.mark(one),
			(one) => this.forget(one)
		)
		thing.index = this.things.length
		this.things.push(thing)
		this.urgent.add(thing)
		if (target.doodad) this.byDoodad.set(target.doodad.id, thing)
		else if (target.entity) this.byEntity.set(target.entity.id, thing)
		return thing
	}

	private mark(thing: Thing): void {
		if (thing.index >= 0) this.urgent.add(thing)
	}

	private forget(thing: Thing): void {
		if (thing.index < 0) return
		const last = this.things.pop()!
		if (last !== thing) {
			this.things[thing.index] = last
			last.index = thing.index
		}
		thing.index = -1
		this.urgent.delete(thing)
		const { doodad, entity } = thing.target
		if (doodad && this.byDoodad.get(doodad.id) === thing) this.byDoodad.delete(doodad.id)
		else if (entity && this.byEntity.get(entity.id) === thing) this.byEntity.delete(entity.id)
	}

	/** The things of a model looked at again on the next frame: a level of it has loaded */
	dueModel(model: string): void {
		for (const thing of this.things) if (thing.target.model === model) this.urgent.add(thing)
	}

	/** Every thing's levels worked out again, and looked at on the next frame: after the game, the map or a model changed what it says */
	relevel(): void {
		this.resolved = new WeakMap()
		if (this.models && this.models.simplify !== !!this.look.simplify) {
			this.models.simplify = !!this.look.simplify
			this.models.forget()
		}
		for (const thing of this.things) thing.stale = true
		this.dueAll = true
	}

	/** Every thing looked at, as it is now */
	get all(): readonly DetailThing[] {
		return this.things
	}

	/** The level an entity or a doodad is drawn at now, by index: nothing for what is not drawn by levels */
	levelOf(of: { entity: number } | { doodad: number }): number | undefined {
		return ('entity' in of ? this.byEntity.get(of.entity) : this.byDoodad.get(of.doodad))?.level
	}

	/** Listens to every change of level: the thing, its level and the one before. What it gives back stops listening */
	onSwitch(listener: (thing: DetailThing, level: number, from: number) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/**
	 * A model's levels as everything says, for a kind of thing (scenery when left out): each with whether it can be drawn
	 * and its triangles, as the drawer of a thing of it tells
	 */
	levelsOf(model: string, kind: DetailKind = 'scenery'): DetailLevelInfo[] {
		const sample = this.things.find((thing) => thing.target.model === model && thing.target.kind === kind)
		const levels = sample ? this.resolve(sample.target) : this.resolve({ kind, model, x: 0, y: 0, z: 0, height: 1 })
		return levels.map((level, index) => ({
			level,
			index,
			available: index === 0 || isNone(level) || (sample?.target.can?.(level, index) ?? false),
			...(sample?.target.triangles && { triangles: sample.target.triangles(index) })
		}))
	}

	/** The levels of a target as everything says: its model's, the game's, the map's, its own; and nothing past `cull` */
	private resolve(target: DetailTarget): DetailLevel[] {
		const { look, map } = this
		let levels: readonly (DetailLevel | MapDetailLevel)[] | undefined = target.modelLevels
		levels = look.models?.[target.model] ?? levels
		levels = map?.models?.[target.model] ?? levels
		levels = target.ownLevels ?? levels
		levels ??= map?.levels ?? look.levels ?? target.fallbackLevels ?? FULL
		const cull = target.kind === 'scenery' || target.kind === 'tree' ? (map?.cull ?? look.cull) : undefined
		// one list for all that say the same: what draws them goes by it
		let made = this.resolved.get(levels)
		if (!made) this.resolved.set(levels, (made = new Map()))
		const known = made.get(cull)
		if (known) return known
		// (a map's level is a client's: a model by its path is drawn with its full model's options, `DetailModels`)
		const resolved = [...((levels.length ? levels : FULL) as readonly DetailLevel[])]
		if (cull !== undefined) {
			// nothing past it, unless it is nothing nearer already
			const sooner = resolved.some((level, index) => index > 0 && isNone(level) && level.from !== undefined && level.from <= cull)
			if (!sooner) resolved.push({ draw: 'none', from: cull })
		}
		made.set(cull, resolved)
		return resolved
	}

	/** What every `from` is multiplied by now: the quality's, times the map's or else the game's */
	get scale(): number {
		return this.quality * (this.map?.scale ?? this.look.scale ?? 1)
	}

	/**
	 * Once a frame, before the drawers draw: a tenth of the things looked at (all of them once the camera jumped, or
	 * `relevel`), each drawn at the level it should be from now
	 */
	frame(): void {
		const eye = this.camera.eye()
		if (!eye || this.freeze) return
		const zoom = this.zoom?.() ?? eye.y
		// a jump (the minimap, `lookAt`): everything, now
		const moved = Math.hypot(eye.x - this.last.x, eye.y - this.last.y, eye.z - this.last.z)
		if (!(moved <= Math.max(1, JUMP * Math.abs(zoom)))) this.dueAll = true
		this.last.x = eye.x
		this.last.y = eye.y
		this.last.z = eye.z
		const context = this.context
		context.zoom = zoom
		context.scale = this.scale
		context.hour = this.hour?.() ?? 12
		const focus = this.focus?.() ?? eye
		context.regions = this.regionsAt?.(focus.x, focus.z) ?? []
		const height = this.screen?.() ?? this.camera.height()
		const fov = eye.fov ?? 0.8
		// pixels a cell tall at a distance of one cell
		const perCell = height / (2 * Math.tan(fov / 2))
		const things = this.things
		if (this.ownBudget) this.budget.frame()
		this.sweep()
		if (this.dueAll) {
			this.dueAll = false
			this.urgent.clear()
			this.deferred.clear()
			for (const thing of things) this.look1(thing, eye, perCell)
			return
		}
		for (const thing of this.urgent) if (thing.index >= 0) this.look1(thing, eye, perCell)
		this.urgent.clear()
		// what waited for want of time, the nearest first
		if (this.deferred.size) this.lookAtWaiting(eye, perCell)
		const count = Math.min(things.length, Math.ceil(things.length / ROUNDS))
		for (let i = 0; i < count; i++) {
			if (this.cursor >= things.length) this.cursor = 0
			this.look1(things[this.cursor++], eye, perCell)
		}
	}

	/**
	 * What waited for want of time looked at again, the nearest first, until the frame's switches have had their time:
	 * the rest wait on, not looked at (each would only be refused again: a zoom out left thousands waiting, looked at
	 * and sorted every frame for a dozen frames). Looked at after what is due this frame, as before
	 */
	private lookAtWaiting(eye: { x: number; y: number; z: number }, perCell: number): void {
		const waits = this.waits
		waits.length = 0
		for (const thing of this.deferred) {
			if (thing.index < 0) continue
			const { x, y, z } = thing.target
			thing.away = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2
			waits.push(thing)
		}
		this.deferred.clear()
		waits.sort(nearer)
		let at = 0
		while (at < waits.length) {
			const thing = waits[at++]
			this.look1(thing, eye, perCell)
			// refused: no room left this frame for any
			if (this.deferred.has(thing)) break
		}
		while (at < waits.length) this.deferred.add(waits[at++])
		waits.length = 0
	}

	/** What waits, as it is looked at again (`lookAtWaiting`): kept from one frame to the next */
	private readonly waits: Thing[] = []

	/** Looks at one thing: the level it should be at, and its drawer told where that changed */
	private look1(thing: Thing, eye: { x: number; y: number; z: number }, perCell: number): void {
		// (a switch's time from here: what working out its level and its shadow took is the switch's, not only its drawer's)
		const began = performance.now()
		// its levels again: the one it is at may be another now
		const fresh = thing.stale
		if (fresh) {
			thing.levels = this.resolve(thing.target)
			thing.stale = false
			// what is loaded with the model, at once
			thing.levels.forEach((each, index) => index > 0 && each.load === 'eager' && thing.target.can?.(each, index))
		}
		const { target, levels } = thing
		const held = target.hold?.()
		if (held === 'level') return
		let level = 0
		let wanted = 0
		if (!this.everything && (levels.length > 1 || this.look.pick || target.pinned !== undefined)) {
			const context = this.context
			const dx = target.x - eye.x
			const dy = target.y - eye.y
			const dz = target.z - eye.z
			const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
			context.target = target
			context.distance = distance
			context.pixels = distance > 0 ? (target.height * perCell) / distance : Infinity
			context.selected = this.selected?.(target) ?? false
			context.hovered = this.hovered?.(target) ?? false
			context.important = !!(target.entity && this.look.important?.(target.entity))
			level = target.pinned ?? this.picked(levels, thing.level, context)
			// what is looked at closely is at full, unless the game says otherwise
			const closer = this.look.closer !== false && (context.selected || context.hovered || held === 'full')
			if (closer || context.important) level = 0
			if (this.look.pick) level = this.look.pick(context, level) ?? level
			level = Math.max(0, Math.min(levels.length - 1, Math.floor(level)))
			wanted = level
			// the next level loaded before it is wanted: once within half again its distance, or the camera over its region
			this.ahead(thing, level, context)
			// one its drawer cannot draw: the nearest finer it can (what it is drawn at now, it can)
			while (level > 0 && (fresh || level !== thing.level) && !isNone(levels[level]) && !(target.can?.(levels[level], level) ?? false)) level--
		}
		// the shadow it would have at the level it wants, and at the level it is drawn at: the same where those are one and the
		// shadow is no coarser than its level (the drawer is asked about nothing else then), which is nearly every thing
		const wantedShadow = this.everything ? 0 : this.shadowAt(thing, wanted, false)
		const shadow = this.everything ? 0 : level === wanted && wantedShadow === level ? wantedShadow : this.shadowAt(thing, level)
		if (level === thing.level && wanted === thing.wanted && shadow === thing.shadow && wantedShadow === thing.wantedShadow) return
		const from = thing.level
		// the frame's time for switches spent: the next frame's
		if (level !== from && !this.budget.may('switches')) {
			this.deferred.add(thing)
			return
		}
		thing.level = level
		thing.wanted = wanted
		thing.shadow = shadow
		thing.wantedShadow = wantedShadow
		target.switched?.(level, from)
		if (level !== from) this.budget.spend('switches', performance.now() - began)
		if (level === from) return
		this.counted()
		this.switchesNow++
		for (const listener of this.listeners) listener(thing, level, from)
	}

	/** Starts loading what a thing will soon want: the next level from its distance, the levels of the regions the camera is over */
	private ahead(thing: Thing, level: number, context: DetailContext): void {
		const { levels, target } = thing
		for (let index = level + 1; index < levels.length; index++) {
			const next = levels[index]
			if (next.load === 'never' || isNone(next)) continue
			const region = typeof next.load === 'object' ? next.load.region : undefined
			const near = next.from !== undefined && context.distance >= (next.from * context.scale) / LEAD
			if ((region === undefined && near) || (region !== undefined && context.regions.includes(region))) target.can?.(next, index)
			break
		}
	}

	/**
	 * The level a thing's shadow is drawn at, drawn at `level`: as its level says, or as many coarser as the bias, never
	 * nothing by the bias, and one its drawer can draw (else the nearest finer, down to its own). -1 for none
	 */
	private shadowAt(thing: Thing, level: number, drawable = true): number {
		const { levels } = thing
		if (isNone(levels[level])) return -1
		const said = levels[level].shadow
		if (said !== undefined) {
			const at = Math.max(0, Math.min(levels.length - 1, Math.floor(said)))
			if (isNone(levels[at])) return -1
			return at === level || canShadow(thing, at, drawable) ? at : level
		}
		// a picture casts its card's, turned to the sun (`faceSun`), or as the level says by which (`shadow`, above)
		if (levels[level].draw === 'impostor') return level
		const bias = this.map?.shadowBias ?? this.look.shadowBias ?? 0
		let at = Math.min(levels.length - 1, level + Math.max(0, Math.floor(bias)))
		while (at > level && (isNone(levels[at]) || levels[at].draw === 'impostor' || !canShadow(thing, at, drawable))) at--
		return at
	}

	private swept = 0

	/** Every few seconds: what is drawn now told to the levels' files, which let go of what nothing wants over the budget */
	private sweep(): void {
		const models = this.models
		const time = performance.now()
		if (!models || time - this.swept < SWEEP) return
		this.swept = time
		models.budgetMB = this.look.budgetMB ?? 256
		const inUse = new Set<string>()
		const use = (full: ModelDef, levels: readonly DetailLevel[], index: number) => {
			if (index <= 0) return
			if (levels[index]?.draw === 'impostor') inUse.add(`${full.src}#impostor`)
			else {
				const made = models.modelOf(full, levels, index)
				if (made) inUse.add(made.src)
			}
		}
		for (const { target, level, shadow, levels } of this.things) {
			if (!target.full) continue
			use(target.full, levels, level)
			use(target.full, levels, shadow)
		}
		models.sweep(inUse)
	}

	/**
	 * Loads a model's levels' files now, whatever wants them (a cutscene about to show a far city): all its made levels, or
	 * `files` by their paths, those said to be loaded by code alone (`load: 'never'`) too. Settles once they have loaded
	 */
	load(model: string | ModelDef, files?: readonly string[]): Promise<void> {
		return this.models?.load(typeof model === 'string' ? { src: model, scale: 1 } : model, files) ?? Promise.resolve()
	}

	/** Loads every made level of these models now (`load`): what a scene is about to show from far */
	preload(models: readonly (string | ModelDef)[]): Promise<void> {
		return Promise.all(models.map((model) => this.load(model))).then(() => undefined)
	}

	/** The last level that applies, with hysteresis: a level it is at or past holds until 20% nearer (or bigger) */
	private picked(levels: readonly DetailLevel[], current: number, context: DetailContext): number {
		for (let index = levels.length - 1; index > 0; index--) {
			const level = levels[index]
			const held = index <= current
			const distance = isNone(level) ? context.distance - this.overview : context.distance
			if (level.from !== undefined && distance >= level.from * context.scale * (held ? DETAIL_HYSTERESIS : 1)) return index
			if (level.under !== undefined && context.pixels <= level.under / (held ? DETAIL_HYSTERESIS : 1)) return index
			if (level.region !== undefined) {
				const not = level.region.startsWith('!')
				if (context.regions.includes(not ? level.region.slice(1) : level.region) !== not) return index
			}
			if (level.when?.(context)) return index
		}
		return 0
	}

	/** How many things are at which level now, and what they cost */
	get stats(): DetailStats {
		const levels = {} as Record<DetailKind, number[]>
		const hidden = {} as Record<DetailKind, number>
		for (const kind of DETAIL_KINDS) {
			levels[kind] = []
			hidden[kind] = 0
		}
		let triangles = 0
		let fullTriangles = 0
		let shadowTriangles = 0
		for (const { target, level, shadow, levels: own } of this.things) {
			const counts = levels[target.kind]
			while (counts.length <= level) counts.push(0)
			counts[level]++
			if (isNone(own[level])) hidden[target.kind]++
			if (target.triangles) {
				triangles += target.triangles(level)
				fullTriangles += target.triangles(0)
				if (shadow >= 0) shadowTriangles += target.triangles(shadow)
			}
		}
		this.counted()
		return {
			things: this.things.length,
			levels,
			hidden,
			triangles,
			fullTriangles,
			shadowTriangles,
			switches: this.switchesLast,
			files: this.models?.counts ?? { loaded: 0, loading: 0, failed: 0, bytes: 0, impostors: 0, impostorBytes: 0, budget: 0, refused: 0 }
		}
	}

	/** The switches of the second before, once a second is over */
	private counted(): void {
		const second = Math.floor(performance.now() / 1000)
		if (second === this.second) return
		this.switchesLast = second === this.second + 1 ? this.switchesNow : 0
		this.switchesNow = 0
		this.second = second
	}

	/** Lets go of every thing tracked, the preloads and the levels' models */
	dispose(): void {
		this.unpreload()
		for (const thing of this.things) thing.index = -1
		this.things.length = 0
		this.urgent.clear()
		this.listeners.clear()
		this.byEntity.clear()
		this.byDoodad.clear()
		this.models?.dispose()
	}
}

/**
 * A game's detail (`GameView.world.detail`) given to a scene's: its look, or its function called once. What it gives back
 * takes what it did away again
 *
 * @internal
 */
export function withDetail(detail: WorldDetail, own: WorldLayer<DetailLook, WorldDetail> | undefined): (() => void) | undefined {
	if (typeof own === 'function') return own(detail) ?? undefined
	detail.look = { ...own }
	detail.relevel()
	return undefined
}
