/**
 * The scenery of a map (`MapDoodad`: rocks, trees as models, props) drawn on `@v12-engine/render`: the client's
 * `DoodadView` as far as scenery that stands still goes, without Babylon.
 *
 * A doodad is drawn one of two ways, as the client draws it:
 * - a **copy** of its model's geometry among the others (a forest of one tree: one draw a look of the model, the
 *   renderer keeping for each pass the copies the pass sees);
 * - **merged** with what stands near it into one geometry a look a chunk of the map, whatever models they are of (a
 *   model with few doodads, or one the game says: the grass, the boulders), drawn in parts: each pass the runs of
 *   the parts it sees.
 *
 * Each is drawn at a **level of detail** by its distance from the eye (`levels.ts`): its model, a lighter file of
 * it, a picture of it on a card (`impostorBake.ts`), or nothing; its shadow at a level of its own. A tenth of the
 * doodads are looked at a frame, all of them after the camera jumped. A copy that changes level fades from the one
 * to the other, dithered, the one drawn on the pixels the other is not; a chunk fades whole. Only what is fading is
 * drawn by a shader that leaves pixels out: a copy is moved to its model's fading batch for the fade and back.
 *
 * What a frame costs is what changed in it: a doodad is written into its batch when it comes, goes, or changes
 * level, and stepped while it fades (its share alone, sent without a copy culled again); nothing is allocated.
 *
 * What may be merged is decided again whenever what it goes by changes (`recheck`): a model's doodads counted past a
 * forest's (`instanced`) or back under it, the game's batching set again (`batching`, a chunk of another size, batching
 * off), its code's say (`batches`), what it says of a model (`SceneryModelLook.batch`, read each time). What stands with
 * the map is drawn as copies until its chunk is merged (a frame's budget merges the nearest first: nothing pops in);
 * what stands on ground that changes is drawn as copies until it has been still a while. A tinted doodad is merged with
 * what is tinted alike in its chunk, a mesh a tint drawn in it. A doodad is lifted out of its chunk onto a copy of its
 * own for code (`lift`: outlined, `outline`) and let go again (`letGo`), and while it stands in the way of a unit seen
 * through it (`seeThrough`: drawn in its model's fading batch, by the share it is told, the holes cut through it).
 *
 * A doodad that plays a clip (`play`, or one it or its model declares) is drawn on a skeleton of its own while it
 * does and after, until `settle`: a prop of the units' view (`props`), the scenery drawing no copy of it.
 *
 * What a model's file asks the wind to move sways with it (`sway.ts`), its shadow standing still.
 *
 * A gate the rules open (`openGate`) plays its model's clip `open` with its shadow, or goes down into the ground where
 * the file has none (`swing.ts`); shut, it is drawn as the rest.
 *
 * Not here, with the tasks they belong to: its lights; picking (the data is kept: a
 * batch's `ids`, a chunk's `ranges`).
 */
import { errorFields, type Logger, type MapDetail, type MapDetailLevel, type MapDoodad } from '@v12-engine/engine'
import type { Batch, Geometry, Outline, Renderer } from '@v12-engine/render'
import type { SceneryBatchLook } from '#client/client/DoodadView'
import { clientLog } from '#client/client/log'
import type { DetailContext, DetailLook, DetailTarget } from '#client/client/WorldDetail'
import { fadeIn, fadeOut, isNone, type LevelFile, levelFiles, PICTURE, pickLevelIn, resolveLevels, shadowLevel } from './levels'
import type { ModelDef, ModelLightDef } from '#client/client/looks'
import type { LightDef, LightHandle } from '#client/client/lights'
import type { SceneWind } from '#client/client/wind'
import { glowColour } from './glow'
import { type DrawnImpostor, type DrawnModel, type Look, type SceneryAssets, SceneryModels, streamsOf } from './models'
import { cardView, lookOf, mergeSources, type MergeSource, partOf, placeCard, placeDoodad } from './place'
import type { SurfacesLook } from './surfaces'
import type { WitherLook } from '../../client/wither'
import { SWAY_REACH, writeSwayWind } from './sway'
import { type ModelSwing, OPENED, OPENING, SINKS, type SwingWay, timesAt } from './swing'

/** The ground scenery stands on */
export interface SceneryGround {
	heightAt(x: number, z: number): number
}

/** What the game says of a model of scenery (the client's `SceneryDef`, as far as it is drawn here) */
export interface SceneryModelLook {
	/** Merged with what is near it however many there are (true), or never (false) */
	batch?: boolean
	/** The clip its doodads play over and over (`SceneryDef.animation`): a doodad's own (`MapDoodad.animation`) over it */
	animation?: string
	detail?: readonly MapDetailLevel[]
}

export interface SceneryOptions {
	assets: SceneryAssets
	/** How scenery is batched (`GameView.world.sceneryBatching`): chunks, the fade's seconds */
	batching?: SceneryBatchLook
	/** What the game says of a model */
	scenery?: (model: string) => SceneryModelLook | undefined
	/**
	 * The levels of detail: the map's (`MapEnvironment.detail`) over the game's (`GameView.world.detail`: its levels may
	 * say `when` in code; `simplify`, lighter levels made in the page; `budgetMB`, what the levels' files may take)
	 */
	detail?: { map?: MapDetail; game?: MapDetail & Pick<DetailLook, 'simplify' | 'budgetMB'>; quality?: number }
	/** Which small things stop casting far from the eye (`MapShadows`): a thing is small up to `small` cells on its longest side */
	shadows?: { small?: number; near?: number; smallFade?: number }
	/** How a model of scenery glows, as the game says (`SceneryDef.glow`): as made when it says nothing */
	glow?: (model: string) => ModelDef['glow']
	/**
	 * The lights scenery gives (the client's `DoodadView.lights`): where they are added (`renderer.lamps` through the
	 * world's lamps), and what each doodad gives (`GameView.ground.scenery[model].lights`, `sceneryLights`, its own
	 * `MapDoodad.light`: the world's `sceneryLightsOf`)
	 */
	lights?: { lamps: { add(def: LightDef): LightHandle }; of(doodad: MapDoodad): readonly ModelLightDef[] | undefined }
	/** The scene's wind: what a model's file asks it to move (`extras.sway`) sways. None, and all of it stands still */
	wind?: SceneWind
	/** The see-through's holes (`Uniforms.resource` of `SEE_HOLE_FLOATS`), bound by the fading batches (`seeThrough`): none, and they are cut through nothing */
	holes?: unknown
	/** The repeating pictures what a model's file says so of is laid over with, seen from close (`GameView.world.surfaces`, `surfaces.ts`): none, and nothing is */
	surfaces?: SurfacesLook
	/** How what stands on dead land is drained, some of it by itself (`GameView.world.wither.drain`) */
	drain?: WitherLook['drain']
	log?: Logger
}

/**
 * What the levels go by beside a doodad's distance, as the client's picker of levels has it (`WorldDetail`): the regions
 * of the map the camera is over, the screen's height in pixels, how high the camera is, the hour
 */
export interface SceneryDetailSense {
	regions: readonly string[]
	/** The screen's height in CSS pixels: how many pixels tall a thing is goes by it (`under`) */
	screen: number
	zoom?: number
	hour?: number
}

/**
 * A model drawn on a skeleton of its own for a doodad that plays a clip (the units' view's `prop`: `LiteProp`): the
 * clips of its model, a clip played (once, told as it ends, or over and over), held still where it is, taken away
 */
export interface SceneryProp {
	/** What `SceneryProps.seeThrough` knows it by */
	readonly id?: number
	readonly clips: readonly string[]
	play(clip: string, loop?: boolean, options?: { onEnd?: (how: string) => void; from?: number; seconds?: number }): boolean
	hold(): void
	remove(): void
}

/** What draws a doodad playing a clip (the units' view: `UnitsView.prop`) */
export interface SceneryProps {
	prop(model: ModelDef, at: { x: number; z: number }, options: { facing?: number; scale?: number }): Promise<SceneryProp | undefined>
	/** How much of one is drawn while it stands in the way (`SceneryView.seeThrough`) */
	seeThrough?(id: number, share: number, hole?: boolean): void
}

/** What is drawn now, for a panel or a test */
export interface SceneryStats {
	doodads: number
	/** Doodads drawn as copies, merged into chunks, and not drawn (a level of nothing, or their model not there yet) */
	copies: number
	merged: number
	hidden: number
	/** Of the copies, those drawn as pictures */
	pictures: number
	fading: number
	/** Doodads at each level */
	levels: number[]
	chunks: number
	/** The renderer's batches the view holds */
	batches: number
	models: number
	/** The levels' files (and those made in the page): on their way, there, and the bytes those take on the card */
	files: { loading: number; loaded: number; bytes: number }
}

const BATCHING = { enabled: true, chunk: 32, instanced: 16, settle: 2, fade: 0 }
const SHADOWS = { small: 2, near: 70, smallFade: 10 }
/** A tenth of the doodads are looked at a frame */
const ROUNDS = 10
/** The eye moved more than this share of its height in a frame: everything is looked at now */
const JUMP = 0.25
/** A turn of the camera, or of the sun, this big lays the pictures out again */
const TURNED = (3 * Math.PI) / 180
/** Milliseconds a frame chunks may take to be merged, past the first */
const MERGE_MS = 2
/** Bytes of merged geometry kept for levels not drawn now, at most */
const KEPT_BYTES = 64 * 1024 * 1024
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const WHITE = [1, 1, 1] as const
const LIGHT_PLACE = new Float32Array(16)

const now = (): number => performance.now() / 1000
/** A level is loaded once within its distance over this (the client's `LEAD`: half again as near) */
const LEAD = 1.5
/** Seconds between looks at what the levels' files take (the client's `SWEEP`), and nothing drawing a file for this long lets it go over the budget (`idleSeconds`) */
const SWEEP = 2
const IDLE = 60
const MB = 1024 * 1024

/** The copies of one file of a model in one role: their arrays, written in place, and the batches that draw them */
interface CopyList {
	entry: ModelEntry
	file: string
	role: 'view' | 'cast'
	fading: boolean
	/** The doodads, a copy each: the copy at an index of it is at that index of the arrays (a pick finds one by it) */
	ids: number[]
	states: State[]
	capacity: number
	/** Floats a copy carries beside its matrix: 4 (its tint and its share), 8 for a picture (then its view) */
	floats: number
	matrices: Float32Array
	/** Of a gate that is not shut: how its model opens, and the matrices of each part that moves, laid as `matrices` are */
	swing?: ModelSwing
	parts: Float32Array[]
	extra: Float32Array
	batches: Batch[]
	impostor?: DrawnImpostor
	/** Copies came, went or moved since the batches were told: those from one to before another */
	touched: boolean
	movedFrom: number
	movedTo: number
	/** Its arrays were made again, bigger: its batches are to be made on them */
	remake: boolean
	/** What the copies carry changed alone, from a copy to before another */
	extraFrom: number
	extraTo: number
}

interface ModelEntry {
	src: string
	/** Its model, once loaded; null where it could not be */
	full?: DrawnModel | null
	/** The files of its levels there to draw, by their paths; the model's own by `''`, a gate's that is not shut by `OPENED` and `OPENING` */
	variants: Map<string, DrawnModel>
	impostor?: DrawnImpostor
	/** Files and the picture asked for and not there yet */
	asked: Set<string>
	levels: readonly MapDetailLevel[]
	files: LevelFile[]
	ids: Set<number>
	/** Whether its model is made to shine: its doodads are copies, its glow its batches' (`glow.ts`) */
	glows: boolean
	lists: Map<string, CopyList>
	look?: SceneryModelLook
}

interface Fade {
	/** The lists it is in while it fades: out of the one, into the other */
	from?: CopyList
	to?: CopyList
	start: number
	/** What casts its shadow from the fade's middle */
	cast: LevelFile
	crossed: boolean
}

/** How one doodad is drawn now */
interface State {
	doodad: MapDoodad
	entry: ModelEntry
	/** Its place among all, for the round of looks */
	order: number
	/** Its middle, and how tall it is */
	y: number
	tall?: number
	/** The longest side of what it is drawn in, in cells */
	size: number
	/** Whether it was looked at since it came */
	looked: boolean
	/** The level it wants by its distance, and its shadow's (-1: none) */
	wanted: number
	shadow: number
	/** What it is drawn from as a copy: undefined where it is not laid out as one */
	src: LevelFile | undefined
	cast: LevelFile
	fade?: Fade
	/** The lists its copies are in, and where in each */
	lists: CopyList[]
	slots: number[]
	/** The chunk it is merged into */
	chunk?: Chunk
	/** Until when it is drawn as a copy before it is merged (again): it came or changed */
	settles?: number
	/** Merged into its chunk's meshes as they are drawn now: its copies go */
	merged?: boolean
	/** Lifted out of its chunk for code (`lift`): a copy until it is let go */
	lifted?: boolean
	/** The clip it plays: one its model or it declares (`declared`), or one code plays (`play`) */
	playing?: { clip: string; loop: boolean; speed: number; onEnd?: () => void; declared?: boolean }
	/** Drawn on a skeleton of its own while it plays and after, until `settle` (`props`): no copy of it, merged in no chunk */
	own?: { prop?: SceneryProp }
	/**
	 * How much of it is drawn while it stands in the way of a unit seen through it (`seeThrough`): a copy of its own
	 * in its model's fading batch while it is said, merged again once it is whole and has been still a while
	 */
	through?: number
	/** Seen through with the holes cut through it */
	holed?: boolean
	/** Of a gate: whether it is to be open, how far it is (0 shut, 1 open), and the clip it goes by */
	gate?: { open: boolean; share: number; way: SwingWay }
}

/** One look's triangles of a chunk at a level, on the card */
interface ChunkMesh {
	look: Look
	geometry: Geometry
	parts: { starts: Uint32Array; boxes: Float32Array }
	/** Which doodad each triangle is (`pickedOf`) */
	ranges: Int32Array
	small: boolean
	/** The tint of the doodads merged into it (a mesh a tint), drawn in its batch */
	tint: readonly [number, number, number]
	bytes: number
}

interface ChunkLevel {
	meshes: ChunkMesh[]
	bytes: number
	used: number
}

interface ChunkDrawn {
	level: ChunkLevel
	batches: Batch[]
	/** What each batch's one copy carries: its mesh's tint, and how much of it is there */
	extras: Float32Array[]
}

interface Chunk {
	key: string
	x: number
	z: number
	members: Set<number>
	/** Its members changed: what was merged of it is merged again */
	stale: boolean
	/** A member's level changed: its own is looked at again */
	levelled: boolean
	/** The levels it is drawn at (its finest member's), and its shadow's: -1 nothing */
	level: number
	castLevel: number
	built: Map<number, ChunkLevel>
	view?: ChunkDrawn
	cast?: ChunkDrawn
	fade?: { from?: ChunkDrawn; to?: ChunkDrawn; start: number; castLevel: number; crossed: boolean }
}

/**
 * The scenery of a map on this renderer, the client's `DoodadView` for scenery that stands still: each doodad a copy
 * or merged by chunk, at a level of detail by its distance (see the top of this file)
 *
 * @beta
 */
export class SceneryView {
	private readonly models: SceneryModels
	private readonly doodads = new Map<number, MapDoodad>()
	private readonly states = new Map<number, State>()
	private readonly order: State[] = []
	private readonly entries = new Map<string, ModelEntry>()
	private readonly chunks = new Map<string, Chunk>()
	private readonly loading = new Set<Promise<unknown>>()
	private readonly fading = new Set<State>()
	private readonly fadingChunks = new Set<Chunk>()
	private readonly settling = new Set<State>()
	/** The gates opening or shutting now */
	private readonly swinging = new Set<State>()
	private readonly touchedLists = new Set<CopyList>()
	private readonly pictureLists = new Set<CopyList>()
	private readonly staleChunks = new Set<Chunk>()
	private readonly levelledChunks = new Set<Chunk>()
	private look: typeof BATCHING
	private readonly shadows: typeof SHADOWS
	private readonly log: Logger
	private readonly identity = new Float32Array(IDENTITY)
	private keptBytes = 0
	/** What every `from` is multiplied by and how many levels coarser shadows are, as the frame began */
	private fromScale = 1
	private shadowBias = 0
	private readonly forward = [0, 0, 1]
	private used = 0
	private cursor = 0
	/** Frames the eye has not moved in */
	private stillFor = 0
	private dueAll = true
	private readonly last = [NaN, NaN, NaN]
	/** The camera's way round and down as the pictures were laid out for, and the sun's way */
	private readonly seen = { yaw: 0, pitch: 0 }
	private readonly looking = { yaw: 0, pitch: 0 }
	private readonly sunSeen = [0, -1, 0]
	private changes = 0
	private disposed = false
	/** How bright the pictures are lit (the client's `WorldDetail.pictureLight`) */
	pictureLight = 1

	constructor(
		private readonly renderer: Renderer,
		private readonly ground: SceneryGround,
		private readonly options: SceneryOptions
	) {
		this.models = new SceneryModels(renderer, options.assets, options.holes, options.surfaces, options.drain)
		this.look = { ...BATCHING, ...options.batching }
		this.shadows = { ...SHADOWS, ...options.shadows }
		this.log = options.log ?? clientLog
	}

	/** Counts up whenever the scenery changes: what draws from it (a minimap) knows to draw again */
	get version(): number {
		return this.changes
	}

	/** What every `from` of a level is multiplied by: the quality's, times the map's or else the game's */
	get scale(): number {
		const { detail } = this.options
		return (detail?.quality ?? 1) * (detail?.map?.scale ?? detail?.game?.scale ?? 1)
	}

	/** The scenery of a map: what is not in `doodads` goes, what is new or changed comes */
	set(doodads: readonly MapDoodad[]): void {
		const kept = new Set<number>()
		for (const doodad of doodads) {
			kept.add(doodad.id)
			this.add(doodad)
		}
		for (const id of [...this.doodads.keys()]) if (!kept.has(id)) this.remove(id)
	}

	/** Adds a doodad, or changes the one of its id: drawn on its own at once, merged once it has been still a while */
	add(doodad: MapDoodad): void {
		const had = this.doodads.get(doodad.id)
		if (had && JSON.stringify(had) === JSON.stringify(doodad)) return
		// (one set again, moved or tinted, keeps what code said of it: lifted onto a copy of its own, its outline)
		const lifted = had ? this.states.get(doodad.id)?.lifted : undefined
		const through = had ? this.states.get(doodad.id)?.through : undefined
		// (a clip code plays goes on playing on it, where it is now)
		const played = had ? this.states.get(doodad.id)?.playing : undefined
		const outlined = had ? this.outlined.get(doodad.id) : undefined
		if (had) this.remove(doodad.id)
		this.doodads.set(doodad.id, doodad)
		const entry = this.entryOf(doodad.model)
		entry.ids.add(doodad.id)
		const state: State = {
			doodad,
			entry,
			order: this.order.length,
			y: 0,
			size: 0,
			looked: false,
			wanted: 0,
			shadow: 0,
			src: undefined,
			cast: null,
			lists: [],
			slots: [],
			lifted,
			through,
			gate: doodad.gate ? { open: !!doodad.open, share: doodad.open ? 1 : 0, way: 'open' } : undefined
		}
		if (outlined) this.outlined.set(doodad.id, outlined)
		this.order.push(state)
		this.states.set(doodad.id, state)
		this.changes++
		if (played && !played.declared) state.playing = played
		this.declare(state)
		if (state.playing) this.ownUp(state)
		// (its lights at once: they do not wait for its model)
		this.light(state)
		if (entry.full) this.stand(state, true)
		// (as many as a forest's now: its doodads are copies from here on)
		if (entry.full && entry.ids.size === this.look.instanced) this.recheck(doodad.model)
	}

	/** Takes the doodad with an id away, its lights and its place in a chunk with it: nothing where there is none */
	remove(id: number): void {
		const state = this.states.get(id)
		if (!state) return
		// (its own model taken away with it, and no copy laid in its place)
		state.own?.prop?.remove()
		state.own = undefined
		this.leaveChunk(state)
		this.unlay(state)
		this.settling.delete(state)
		this.swinging.delete(state)
		const last = this.order.pop()!
		if (last !== state) {
			this.order[state.order] = last
			last.order = state.order
		}
		state.entry.ids.delete(id)
		this.states.delete(id)
		this.doodads.delete(id)
		this.outlined.delete(id)
		this.unlight(id)
		this.changes++
		// (fewer than a forest's now: its doodads are merged again)
		if (state.entry.full && state.entry.ids.size === this.look.instanced - 1) this.recheck(state.doodad.model)
	}

	/** The doodad of an id, as the map has it */
	get(id: number): MapDoodad | undefined {
		return this.doodads.get(id)
	}

	/** The doodad with a name */
	named(name: string): MapDoodad | undefined {
		for (const doodad of this.doodads.values()) if (doodad.name === name) return doodad
		return undefined
	}

	/** Every doodad drawn, a new list */
	get all(): MapDoodad[] {
		return [...this.doodads.values()]
	}

	/** A model's size as it was made (across, up, deep), once it has loaded */
	sizeOf(model: string): readonly [number, number, number] | undefined {
		return this.entries.get(model)?.full?.size
	}

	/**
	 * A model as it was read, once it has loaded: its box and its triangles as numbers, which a pick by ray tries
	 * (`lite/world/picks.ts`). Null where its file could not be read; nothing while it is on its way
	 */
	modelOf(model: string): DrawnModel | null | undefined {
		return this.entries.get(model)?.full
	}

	/**
	 * A gate's model with its moving parts apart (`DrawnPiece.part`), once one of its gates stands: a pick by ray tries
	 * an open gate's by it (`openShape`). Nothing while it is on its way, or where the model has no clip to open by
	 */
	openedOf(model: string): DrawnModel | undefined {
		return this.entries.get(model)?.variants.get(OPENED)
	}

	/** How far from its middle a doodad reaches on the ground, in cells */
	reach(doodad: MapDoodad): number {
		const size = this.sizeOf(doodad.model)
		if (!size) return doodad.radius ?? 0.5
		return Math.max(size[0] * Math.abs(doodad.scale[0]), size[2] * Math.abs(doodad.scale[2])) / 2
	}

	/**
	 * What is drawn at which level now, for the debug views (`detail`): each doodad laid out, its foot, how far it
	 * reaches, the level its distance picks and whether that is its picture
	 */
	levels(visit: (thing: { x: number; y: number; z: number; reach: number }, level: number, picture: boolean) => void): void {
		for (const state of this.order) {
			if (!state.looked || !this.drawnAs(state.doodad.id)) continue
			const { doodad, entry, wanted } = state
			const picture = entry.files[Math.min(wanted, entry.files.length - 1)] === PICTURE && !!entry.impostor
			visit({ x: doodad.x, y: this.ground.heightAt(doodad.x, doodad.z), z: doodad.z, reach: Math.max(0.3, state.size / 2) }, wanted, picture)
		}
	}

	/** How a doodad is drawn now */
	drawnAs(id: number): 'chunk' | 'copies' | 'own' | undefined {
		const state = this.states.get(id)
		if (state?.own) return 'own'
		return state?.chunk?.view || state?.chunk?.fade ? 'chunk' : state?.lists.length ? 'copies' : undefined
	}

	/**
	 * What draws a doodad playing a clip on a skeleton of its own (the units' view's props, the world's): none, and no
	 * doodad plays one (`play` is false)
	 */
	props?: SceneryProps
	/** The clips of each model, by their names, once one of its doodads has played: what `play` refuses one not among */
	private readonly clipNames = new Map<string, readonly string[]>()

	/**
	 * Plays a clip of a doodad's model on it (the client's `DoodadView.play`): over and over (`loop`, yes when left
	 * out), once (`onEnd` told as it ends, held at its last frame after: a chest opened stays open). It is drawn on a
	 * skeleton of its own while it plays and after (a prop of the units' view: no copy of it, no chunk), until `settle`.
	 * False where the model is known not to have the clip, or nothing draws props
	 */
	play(id: number, clip: string, options: { loop?: boolean; speed?: number; onEnd?: () => void } = {}): boolean {
		const state = this.states.get(id)
		if (!state || !this.props) return false
		const clips = this.clipNames.get(state.doodad.model)
		if (clips && !clips.includes(clip)) return false
		state.playing = { clip, loop: options.loop ?? true, speed: options.speed ?? 1, onEnd: options.onEnd }
		this.ownUp(state)
		return true
	}

	/** Stops the clip a doodad plays, where it is: it stays as it stopped, on its own, until `settle` */
	stop(id: number): void {
		const state = this.states.get(id)
		if (!state?.playing) return
		state.playing = undefined
		state.own?.prop?.hold()
	}

	/** The clip a doodad plays now, by its name */
	playing(id: number): string | undefined {
		return this.states.get(id)?.playing?.clip
	}

	/** The clips a model has, by their names, once one of its doodads has played one: none until then */
	clipsOf(model: string): string[] {
		return [...(this.clipNames.get(model) ?? [])]
	}

	/**
	 * A doodad drawn as the rest again (the client's `DoodadView.settle`: merged once it has been still a while), but
	 * for a clip its model or it declares, which it goes on playing
	 */
	settle(id: number): void {
		const state = this.states.get(id)
		if (!state) return
		if (state.playing && !state.playing.declared) state.playing = undefined
		this.declare(state)
		if (state.playing) this.ownUp(state)
		else this.disown(state)
	}

	/** The clip a doodad's model or it declares (`MapDoodad.animation`, `SceneryModelLook.animation`): played, or no longer */
	private declare(state: State): void {
		const declared = state.doodad.animation ?? this.options.scenery?.(state.doodad.model)?.animation
		if (declared && (!state.playing || (state.playing.declared && state.playing.clip !== declared))) {
			state.playing = { clip: declared, loop: true, speed: 1, declared: true }
			if (state.own) this.start(state)
		} else if (!declared && state.playing?.declared) state.playing = undefined
	}

	/** A doodad drawn on a skeleton of its own from now (a prop of the units' view), its clip played on it once that is made */
	private ownUp(state: State): void {
		const { props } = this
		if (!props || !state.playing) return
		if (state.own) return this.start(state)
		const own: NonNullable<State['own']> = {}
		state.own = own
		this.settling.delete(state)
		state.settles = undefined
		this.leaveChunk(state)
		this.unlay(state)
		const { doodad } = state
		// (its model at the doodad's size: the scenery draws it times its scale, as a unit's model is times the entity's)
		void props
			.prop({ src: doodad.model, scale: 1 }, { x: doodad.x, z: doodad.z }, { facing: doodad.yaw, scale: Math.abs(doodad.scale[0]) })
			.then((prop) => {
				if (this.disposed || state.own !== own || this.states.get(doodad.id) !== state) {
					prop?.remove()
					return
				}
				if (!prop) {
					// (no model on a skeleton of it: drawn as it was, still)
					state.playing = undefined
					this.disown(state)
					return
				}
				own.prop = prop
				if (state.through !== undefined) this.thinOwn(state)
				this.clipNames.set(doodad.model, prop.clips)
				this.start(state)
			})
	}

	/** The clip a doodad is to play, played on its own model: once, held at its end after, or over and over */
	private start(state: State): void {
		const prop = state.own?.prop
		const playing = state.playing
		if (!prop || !playing) return
		const ended = (how: string) => {
			if (how !== 'ended' || state.playing !== playing) return
			// (held at its last frame: a chest opened stays open)
			prop.play(playing.clip, true, { from: Infinity })
			prop.hold()
			playing.onEnd?.()
		}
		if (!prop.play(playing.clip, playing.loop, playing.loop ? {} : { onEnd: ended })) {
			this.log.info('assets', `the doodad model ${state.doodad.model} has no clip ${playing.clip}`, { model: state.doodad.model, clip: playing.clip })
			state.playing = undefined
		}
	}

	/** A doodad's own model taken away: drawn as the rest again, merged once still */
	private disown(state: State): void {
		const { own } = state
		if (!own) return
		state.own = undefined
		own.prop?.remove()
		this.lookAt(state, this.renderer.camera.position, false)
		this.release(state)
	}

	// ---- the gates

	/**
	 * Opens or shuts a gate by its name, as the rules did (`gateChanged`): by the clip `open` of its model, its shadow
	 * with it, and back by `shut` (`close`) or `open` backwards; down into the ground where the model has no such clip.
	 * One that is moving is turned round where it is. At once, with no movement, before the first frame is drawn
	 */
	openGate(name: string, open: boolean): void {
		for (const state of this.order) {
			const { gate, doodad } = state
			if (!gate || doodad.name !== name || gate.open === open) continue
			gate.open = open
			state.doodad = { ...doodad, open }
			this.doodads.set(doodad.id, state.doodad)
			this.changes++
			if (Number.isNaN(this.last[0])) gate.share = open ? 1 : 0
			else {
				// (the clip it shuts by is taken up from wide open alone: turned round on its way it goes back as it came)
				if (gate.share === 1) gate.way = state.entry.full?.swing?.shuts ? 'shut' : 'open'
				else if (gate.share === 0) gate.way = 'open'
				this.swinging.add(state)
			}
			this.stirred(state)
		}
	}

	/** The gates on their way, `dt` seconds on */
	private stepGates(dt: number): void {
		for (const state of this.swinging) {
			const gate = state.gate!
			const seconds = state.entry.full?.swing?.seconds(gate.way) ?? SINKS
			gate.share = Math.min(Math.max(gate.share + ((gate.open ? 1 : -1) * dt) / seconds, 0), 1)
			if (gate.share === (gate.open ? 1 : 0)) this.swinging.delete(state)
			this.stirred(state)
		}
	}

	/** A gate moved: drawn from what it is drawn from now, where its parts are now */
	private stirred(state: State): void {
		if (!state.entry.full) return
		this.lookAt(state, this.renderer.camera.position, false)
		for (let i = 0; i < state.lists.length; i++) this.write(state.lists[i], state.slots[i], state)
		if (!state.entry.full.swing) this.light(state)
	}

	/** How far down in the ground a gate is, 0 to 1: one whose model has no clip to open by */
	private down({ gate, entry }: State): number {
		if (!gate || entry.full?.swing) return 0
		return gate.share * gate.share * (3 - 2 * gate.share)
	}

	/** What a gate's model is drawn from while it is not shut: read again with its parts apart, or as it is where it has no clip */
	private readyGate(entry: ModelEntry): void {
		const full = entry.full!
		if (entry.asked.has(OPENED)) return
		entry.asked.add(OPENED)
		const ready = (opened: DrawnModel) => {
			if (this.disposed || this.entries.get(entry.src) !== entry) return
			entry.variants.set(OPENING, opened)
			if (opened.swing) entry.variants.set(OPENED, opened)
			for (const id of entry.ids) {
				const state = this.states.get(id)
				if (state?.gate) this.stirred(state)
			}
			this.changes++
		}
		if (!full.swing) {
			ready(full)
			return
		}
		this.wait(
			this.models.load(entry.src + OPENED).then(ready, (error) => {
				if (this.disposed) return
				this.log.warn('assets', `the gate ${entry.src} could not be read with its parts apart: it goes into the ground as it opens`, {
					model: entry.src,
					error: errorFields(error)
				})
				full.swing = undefined
				ready(full)
			})
		)
	}

	/** The ground changed (all of it, or a rectangle of cells): what stands there stands on it again */
	groundChanged(area?: { x: number; z: number; width: number; depth: number }): void {
		for (const state of this.order) {
			const { doodad } = state
			if (area && (doodad.x < area.x - 1 || doodad.z < area.z - 1 || doodad.x > area.x + area.width + 1 || doodad.z > area.z + area.depth + 1))
				continue
			this.light(state)
			if (!state.entry.full) continue
			this.measure(state)
			// (merged: a copy until the ground has been still a while, then merged again where it stands: an editor's brush
			// merges nothing at every stroke)
			if (this.look.settle > 0 && (state.chunk || state.settles)) {
				this.leaveChunk(state)
				state.settles = now() + this.look.settle
				this.settling.add(state)
				this.lookAt(state, this.renderer.camera.position, false)
			} else if (state.chunk) this.stale(state.chunk)
			for (let i = 0; i < state.lists.length; i++) this.write(state.lists[i], state.slots[i], state)
		}
		this.changes++
	}

	/** Everything looked at again in the next frame: the levels said changed (`options.detail`, the quality) */
	relevel(): void {
		for (const entry of this.entries.values()) this.levelsOf(entry)
		this.dueAll = true
	}

	/**
	 * Behind the loading screen: waits for the models, their levels' files and their pictures, then lays everything
	 * out at the level it is seen at from where the camera is, with nothing fading and every chunk merged
	 */
	async prepare(): Promise<void> {
		while (this.loading.size) await Promise.all([...this.loading])
		if (this.disposed) return
		this.follow()
		this.lookAtAll(false)
		// (what the first look asked for: the files and pictures of the levels in sight; then those said to be loaded at once)
		for (const entry of this.entries.values()) entry.files.forEach((_, index) => entry.levels[index]?.load === 'eager' && this.drawable(entry, index))
		while (this.loading.size) await Promise.all([...this.loading])
		if (this.disposed) return
		this.lookAtAll(false)
		for (const state of this.settling) this.joinChunk(state)
		this.settling.clear()
		this.mergeStale(Infinity)
		this.flush()
	}

	/** What it draws now: doodads by how they are drawn and at what level, chunks, batches, models */
	get stats(): SceneryStats {
		let bytes = 0
		for (const each of this.fileBytes.values()) bytes += each
		const stats: SceneryStats = {
			doodads: this.order.length,
			copies: 0,
			merged: 0,
			hidden: 0,
			pictures: 0,
			fading: this.fading.size,
			levels: [],
			chunks: 0,
			batches: 0,
			models: 0,
			files: { loading: this.filesLoading, loaded: this.fileBytes.size, bytes }
		}
		for (const state of this.order) {
			stats.levels[state.wanted] = (stats.levels[state.wanted] ?? 0) + 1
			if (state.chunk) stats.merged++
			else if (state.src === PICTURE) {
				stats.pictures++
				stats.copies++
			} else if (state.src !== undefined && state.src !== null) stats.copies++
			else stats.hidden++
		}
		for (const entry of this.entries.values()) {
			if (entry.full) stats.models++
			for (const list of entry.lists.values()) stats.batches += list.batches.length
		}
		for (const chunk of this.chunks.values()) {
			if (chunk.view?.batches.length) stats.chunks++
			stats.batches += (chunk.view?.batches.length ?? 0) + (chunk.cast?.batches.length ?? 0)
		}
		return stats
	}

	/**
	 * Once a frame, before the renderer culls: the levels looked at, what fades stepped, the pictures turned, the batches
	 * told, and the wind `dt` seconds on for what sways
	 */
	frame(dt = 0): void {
		if (this.disposed) return
		const { wind } = this.options
		if (wind && this.models.swaying) {
			writeSwayWind(this.models.windUniforms.data, wind, dt)
			this.models.windUniforms.write()
		}
		const eye = this.renderer.camera.position
		const moved = Math.hypot(eye[0] - this.last[0], eye[1] - this.last[1], eye[2] - this.last[2])
		if (!(moved <= Math.max(1, JUMP * Math.abs(eye[1])))) this.dueAll = true
		this.last[0] = eye[0]
		this.last[1] = eye[1]
		this.last[2] = eye[2]
		const time = now()
		this.said()

		this.follow()

		// the levels: everything after a jump, else a tenth of them
		// (the eye still for a whole round of looks: every doodad has been looked at from where it is)
		this.stillFor = moved === 0 ? this.stillFor + 1 : 0
		if (this.dueAll) this.lookAtAll(false)
		else if (this.stillFor <= ROUNDS) {
			const count = Math.min(this.order.length, Math.ceil(this.order.length / ROUNDS))
			for (let i = 0; i < count; i++) {
				if (this.cursor >= this.order.length) this.cursor = 0
				this.lookAt(this.order[this.cursor++], eye, true, false)
			}
		}
		// what came or changed and has been still a while is merged
		for (const state of this.settling)
			if (time >= (state.settles ?? 0)) {
				this.settling.delete(state)
				this.joinChunk(state)
			}
		for (const chunk of this.levelledChunks) this.relevelChunk(chunk, true)
		this.levelledChunks.clear()
		this.mergeStale(MERGE_MS)
		this.stepFades(time)
		if (this.swinging.size) this.stepGates(dt)
		this.sweep(time)
		this.flush()
	}

	/** Takes away its batches, its chunks' geometries, its models and its lights */
	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		for (const entry of this.entries.values()) for (const list of entry.lists.values()) for (const batch of list.batches) batch.dispose()
		for (const chunk of this.chunks.values()) {
			for (const drawn of [chunk.view, chunk.cast, chunk.fade?.from, chunk.fade?.to]) for (const batch of drawn?.batches ?? []) batch.dispose()
			for (const level of chunk.built.values()) for (const mesh of level.meshes) mesh.geometry.dispose()
		}
		this.models.dispose()
		for (const id of [...this.lit.keys()]) this.unlight(id)
		this.entries.clear()
		this.chunks.clear()
		this.states.clear()
		this.doodads.clear()
		this.order.length = 0
	}

	/** The pictures face the camera, and the cards of their shadows the sun: laid out again where either turned */
	private follow(): void {
		const { camera, sun } = this.renderer
		const eye = camera.position
		const { forward } = this
		for (let k = 0; k < 3; k++) forward[k] = camera.target[k] - eye[k]
		const look = lookOf(forward, this.looking)
		const uniforms = this.models.impostorUniforms
		if (uniforms.data[0] !== look.yaw || uniforms.data[1] !== this.pictureLight) {
			uniforms.data[0] = look.yaw
			uniforms.data[1] = this.pictureLight
			uniforms.write()
		}
		const turned =
			Math.abs(Math.atan2(Math.sin(look.yaw - this.seen.yaw), Math.cos(look.yaw - this.seen.yaw))) > TURNED ||
			Math.abs(look.pitch - this.seen.pitch) > TURNED
		const way = sun.direction
		const sunTurned =
			way[0] * this.sunSeen[0] + way[1] * this.sunSeen[1] + way[2] * this.sunSeen[2] <
			Math.cos(TURNED) * Math.hypot(way[0], way[1], way[2]) * Math.hypot(this.sunSeen[0], this.sunSeen[1], this.sunSeen[2])
		if (turned) {
			this.seen.yaw = look.yaw
			this.seen.pitch = look.pitch
		}
		if (sunTurned) for (let k = 0; k < 3; k++) this.sunSeen[k] = way[k]
		if (turned || sunTurned)
			for (const list of this.pictureLists) {
				if (list.role === 'view' ? !turned : !sunTurned) continue
				for (let slot = 0; slot < list.ids.length; slot++) this.write(list, slot, list.states[slot])
			}
	}

	// ---- the lights scenery gives

	/** The lights one doodad gives as it stands now: in its model's own units, turned, stretched and lifted with it */
	private light(state: State): void {
		const lighting = this.options.lights
		const { doodad } = state
		const wanted = lighting?.of(doodad)
		if (!lighting || !wanted?.length) {
			this.unlight(doodad.id)
			return
		}
		placeDoodad(doodad, this.ground.heightAt(doodad.x, doodad.z), state.entry.full?.size[1] ?? 0, LIGHT_PLACE, 0, this.down(state))
		const m = LIGHT_PLACE
		const placed: LightDef[] = wanted.map(({ offset, at: _at, ...def }) => {
			const [ox, oy, oz] = offset ?? [0, 0, 0]
			const x = m[0] * ox + m[4] * oy + m[8] * oz + m[12]
			const y = m[1] * ox + m[5] * oy + m[9] * oz + m[13]
			const z = m[2] * ox + m[6] * oy + m[10] * oz + m[14]
			const way = def.direction
			if (!way) return { ...def, x, y, z }
			const wx = m[0] * way[0] + m[4] * way[1] + m[8] * way[2]
			const wy = m[1] * way[0] + m[5] * way[1] + m[9] * way[2]
			const wz = m[2] * way[0] + m[6] * way[1] + m[10] * way[2]
			const length = Math.hypot(wx, wy, wz) || 1
			return { ...def, x, y, z, direction: [wx / length, wy / length, wz / length] as [number, number, number] }
		})
		// as many as before: the same lights, moved and changed in place; else made again
		const had = this.lit.get(doodad.id)
		if (had && had.length === placed.length) {
			placed.forEach((def, i) => had[i].set(def))
			return
		}
		this.unlight(doodad.id)
		this.lit.set(
			doodad.id,
			placed.map((def) => lighting.lamps.add(def))
		)
	}

	private unlight(id: number): void {
		for (const handle of this.lit.get(id) ?? []) handle.dispose()
		this.lit.delete(id)
	}

	/** The lights each doodad gives, by its id */
	private readonly lit = new Map<number, LightHandle[]>()

	/** The lights of every doodad worked out again: what the game says of them changed */
	relight(): void {
		for (const state of this.order) this.light(state)
	}

	// ---- the models

	private entryOf(model: string): ModelEntry {
		let entry = this.entries.get(model)
		if (entry) return entry
		entry = {
			src: model,
			variants: new Map(),
			asked: new Set(),
			levels: [{}],
			files: [''],
			ids: new Set(),
			glows: false,
			lists: new Map(),
			look: this.options.scenery?.(model)
		}
		this.entries.set(model, entry)
		const made = entry
		this.levelsOf(made)
		this.wait(
			this.models.load(model).then(
				(full) => {
					if (this.disposed || this.entries.get(model) !== made) return
					made.full = full
					made.variants.set('', full)
					// (what is made to shine is not merged, as the client's: its glow is its model's, a batch of its own)
					made.glows = full.pieces.some((piece) => piece.look.emissive)
					for (const id of made.ids) this.stand(this.states.get(id)!, false)
					this.changes++
				},
				(error) => {
					made.full = null
					// (a view let go of meanwhile draws nothing, and says nothing of it)
					if (this.disposed) return
					this.log.warn('assets', `the doodad model ${model} could not be drawn`, { model, error: errorFields(error) })
				}
			)
		)
		return entry
	}

	private wait(work: Promise<unknown>): void {
		this.loading.add(work)
		void work.finally(() => this.loading.delete(work))
	}

	/** A model's levels as everything says, and the file each is drawn from */
	private levelsOf(entry: ModelEntry): void {
		const { map, game } = this.options.detail ?? {}
		entry.levels = resolveLevels(
			{ mapModel: map?.models?.[entry.src], gameModel: game?.models?.[entry.src] ?? entry.look?.detail, map: map?.levels, game: game?.levels },
			map?.cull ?? game?.cull
		)
		entry.files = levelFiles(entry.src, entry.levels, this.options.assets.levelsOf(entry.src), game?.simplify === true)
	}

	/**
	 * What a level of a model is drawn from now: its file where that is there, its picture where that is baked, else
	 * the nearest finer level there is (asking for what is not: its doodads are looked at again once it comes)
	 */
	private drawable(entry: ModelEntry, level: number, picture = true): LevelFile {
		for (let index = Math.min(level, entry.files.length - 1); index > 0; index--) {
			const file = entry.files[index]
			if (file === null) return null
			if (file === '') return ''
			if (file === PICTURE) {
				if (!picture) continue
				if (entry.impostor) return PICTURE
				this.ask(entry, PICTURE)
				continue
			}
			if (entry.variants.has(file)) {
				this.wanted.set(file, now())
				return file
			}
			// (a level said to be loaded by code alone, `load: 'never'`, is not asked for until code asks: `load`)
			if (entry.levels[index]?.load !== 'never' || this.coded.has(file)) this.ask(entry, file)
		}
		return ''
	}

	/** Levels' files code asked for (`load`), those said to be loaded by code alone among them */
	private readonly coded = new Set<string>()
	/** When each level's file loaded was last drawn from, in seconds, and the bytes it takes */
	private readonly wanted = new Map<string, number>()
	private readonly fileBytes = new Map<string, number>()
	private readonly fileOf = new Map<string, ModelEntry>()
	private filesLoading = 0
	private swept = 0

	/**
	 * Loads a model's levels' files now, whatever wants them (a cutscene about to show a far city: the client's
	 * `WorldDetail.load`): all its lighter levels' files, or `files` by their paths, those said to be loaded by code alone
	 * (`load: 'never'`) too. Settles once they have loaded (or could not)
	 */
	async load(model: string, files?: readonly string[]): Promise<void> {
		const entry = this.entryOf(model)
		while (entry.full === undefined && this.loading.size) await Promise.all([...this.loading])
		if (!entry.full) return
		for (const file of entry.files) {
			if (file === null || file === '' || file === PICTURE || (files && !files.includes(file))) continue
			this.coded.add(file)
			this.ask(entry, file)
		}
		while (this.loading.size) await Promise.all([...this.loading])
		this.dueAll = true
	}

	/**
	 * Every few seconds: the levels' files nothing has drawn from for a minute let go of, the longest unwanted first,
	 * while what is kept takes more than the budget (the game's `budgetMB`, 256): asked for again when wanted (the
	 * client's `DetailModels.sweep`). What a doodad is drawn or cast from now is wanted now
	 */
	private sweep(time: number): void {
		if (time - this.swept < SWEEP) return
		this.swept = time
		for (const state of this.order) {
			for (const file of [state.src, state.cast, state.entry.files[state.wanted], state.entry.files[state.shadow]])
				if (typeof file === 'string' && this.wanted.has(file)) this.wanted.set(file, time)
		}
		const budget = (this.options.detail?.game?.budgetMB ?? 256) * MB
		let bytes = 0
		for (const each of this.fileBytes.values()) bytes += each
		if (bytes <= budget) return
		const idle = [...this.wanted].filter(([, at]) => time - at >= IDLE).sort((a, b) => a[1] - b[1])
		for (const [file] of idle) {
			if (bytes <= budget) break
			if (!this.unused(file)) continue
			bytes -= this.fileBytes.get(file) ?? 0
			this.letGoOf(file)
		}
	}

	/** A level's file let go of: its batches (no copy in them), its geometries; asked for again the next time it is wanted */
	private letGoOf(file: string): void {
		const entry = this.fileOf.get(file)
		this.wanted.delete(file)
		this.fileBytes.delete(file)
		this.fileOf.delete(file)
		if (!entry) return
		entry.variants.delete(file)
		entry.asked.delete(file)
		for (const [key, list] of entry.lists) {
			if (list.file !== file) continue
			this.dropList(list)
			entry.lists.delete(key)
		}
		this.models.release(file)
		this.released.push(file)
	}

	/** A list's batches let go of, and the list forgotten wherever it waited to be told of a change: made again by nobody, on triangles that are gone */
	private dropList(list: CopyList): void {
		for (const batch of list.batches) batch.dispose()
		list.batches = []
		this.pictureLists.delete(list)
		this.touchedLists.delete(list)
		this.marked.delete(list)
	}

	/**
	 * Whether a level's file may be let go of: no copy is drawn from it (one that fades out of it among them), and no
	 * other model has it, as a level of its own or as its own file
	 */
	private unused(file: string): boolean {
		const entry = this.fileOf.get(file)
		const model = entry?.variants.get(file)
		for (const other of this.entries.values()) {
			if (other === entry) for (const list of other.lists.values()) if (list.file === file && list.ids.length) return false
			if (other !== entry && model) for (const variant of other.variants.values()) if (variant === model) return false
		}
		return true
	}

	/** The levels' files let go of over the budget, in order: for a panel or a test */
	readonly released: string[] = []

	/** A level's file read and counted: on its way, then its bytes, until it is let go of */
	private async loadLevel(entry: ModelEntry, file: string, full: DrawnModel): Promise<DrawnModel> {
		this.filesLoading++
		try {
			const model = await this.models.load(file, full)
			this.fileBytes.set(file, this.models.bytesOf(model))
			this.fileOf.set(file, entry)
			this.wanted.set(file, now())
			return model
		} finally {
			this.filesLoading--
		}
	}

	/** The triangles of a level made in the page (`MADE_HERE`, where the game says `simplify`): nothing for one not made */
	madeInPage(file: string): number | undefined {
		return this.models.madeInPage(file)
	}

	private ask(entry: ModelEntry, file: string): void {
		const { full } = entry
		if (!full || entry.asked.has(file)) return
		entry.asked.add(file)
		const came = () => {
			if (this.disposed) return
			// its doodads are looked at again: those that wanted it are drawn from it
			for (const id of entry.ids) {
				const state = this.states.get(id)
				if (state?.chunk) this.stale(state.chunk)
				else if (state) this.lookAt(state, this.renderer.camera.position, false)
			}
		}
		this.wait(
			file === PICTURE
				? this.models.impostor(full).then(
						(impostor) => {
							entry.impostor = impostor
							came()
						},
						(error) =>
							this.log.warn('assets', `no picture of ${entry.src} was made: it is drawn at the nearest level there is`, {
								model: entry.src,
								error: errorFields(error)
							})
					)
				: this.loadLevel(entry, file, full).then(
						(model) => {
							entry.variants.set(file, model)
							came()
						},
						(error) =>
							this.log.info('assets', `the level ${file} of ${entry.src} did not load: it is drawn at the nearest level there is`, {
								model: entry.src,
								level: file,
								error: errorFields(error)
							})
					)
		)
	}

	// ---- a doodad

	/** Where a doodad's middle is and how big it is, once its model is known */
	private measure(state: State): void {
		const { doodad, entry } = state
		const size = entry.full!.size
		const tall = size[1] * Math.abs(doodad.scale[1])
		state.y = this.ground.heightAt(doodad.x, doodad.z) + (doodad.y ?? 0) + tall / 2
		state.tall = tall
		state.size = Math.max(size[0] * Math.abs(doodad.scale[0]), tall, size[2] * Math.abs(doodad.scale[2]))
	}

	/** A doodad whose model is there stands: drawn as a copy now; merged at once (`settled`: with the map) or once it has been still */
	private stand(state: State, came: boolean): void {
		this.measure(state)
		if (state.gate) {
			this.readyGate(state.entry)
			// (its lights were laid before it was known how tall it is, and so how far down one that begins open is)
			if (state.gate.share > 0) this.light(state)
		}
		if (this.mergeable(state)) {
			if (came && this.look.settle > 0) {
				state.settles = now() + this.look.settle
				this.settling.add(state)
			} else {
				// (drawn as a copy until its chunk is merged: a frame's budget merges the nearest first)
				this.joinChunk(state)
				this.lookAt(state, this.renderer.camera.position, false)
				return
			}
		}
		this.lookAt(state, this.renderer.camera.position, false)
	}

	/**
	 * Whether a doodad can be merged now, as everything says (the client's `DoodadView.mergeable`): batching on, its
	 * model there and not made to shine, it neither a gate nor lifted nor seen through; a model with as many doodads as a forest's
	 * (`instanced`) is copies unless the game says its model is merged (`SceneryModelLook.batch` true); no where the
	 * doodad or its model says no; then the game's code (`batches`)
	 */
	private mergeable(state: State): boolean {
		const { doodad, entry } = state
		if (!this.look.enabled || !entry.full || entry.glows || doodad.gate || state.lifted || state.own || state.through !== undefined) return false
		const said = this.options.scenery?.(entry.src)?.batch
		if (entry.ids.size >= this.look.instanced && said !== true) return false
		if (doodad.batch === false || said === false) return false
		return this.decide?.(doodad) ?? true
	}

	/**
	 * What may be merged worked out again (of one model's doodads, or all): what may be is merged (drawn as copies until
	 * its chunk is), what may no longer be leaves its chunk for copies
	 */
	recheck(model?: string): void {
		const eye = this.renderer.camera.position
		for (const state of this.order) {
			if ((model !== undefined && state.doodad.model !== model) || !state.entry.full) continue
			const merges = this.mergeable(state)
			if (merges === (!!state.chunk || this.settling.has(state))) continue
			if (merges) this.joinChunk(state)
			else {
				this.settling.delete(state)
				state.settles = undefined
				this.leaveChunk(state)
			}
			this.lookAt(state, eye, false)
		}
		this.changes++
	}

	/**
	 * Model files changed on disk (`hotFiles`): a model or a level's file read before read anew (`SceneryModels.reload`),
	 * and every doodad of such a model laid again from it (its copies, its chunk merged again, its picture baked again),
	 * the old let go of once they are; a file that does not load leaves what there was (the client's `doodads.reload`)
	 */
	async reload(files: readonly string[]): Promise<void> {
		const changed = new Set(files)
		const of = (entry: ModelEntry, among: ReadonlySet<string>) =>
			among.has(entry.src) || entry.files.some((file) => !!file && file !== PICTURE && among.has(file))
		if (![...this.entries.values()].some((entry) => of(entry, changed))) return
		const reloaded = await this.models.reload(changed)
		if (this.disposed) return
		for (const entry of [...this.entries.values()]) {
			if (!of(entry, reloaded.files)) continue
			const doodads = [...entry.ids].map((id) => this.doodads.get(id)).filter((doodad): doodad is MapDoodad => !!doodad)
			for (const doodad of doodads) this.remove(doodad.id)
			for (const list of entry.lists.values()) this.dropList(list)
			this.entries.delete(entry.src)
			for (const doodad of doodads) this.add(doodad)
		}
		reloaded.retire()
		this.changes++
	}

	/** How scenery is merged now: the game's say over the defaults */
	get batching(): Readonly<Required<SceneryBatchLook>> {
		return this.look as Required<SceneryBatchLook>
	}
	/** Changes how scenery is merged: what is merged and what is not worked out again, the chunks made again at another size */
	set batching(look: SceneryBatchLook) {
		const next = { ...BATCHING, ...look }
		const left: State[] = []
		if (next.chunk !== this.look.chunk)
			for (const state of this.order)
				if (state.chunk) {
					this.leaveChunk(state)
					left.push(state)
				}
		this.look = next
		this.recheck()
		// (out of chunks of another size and merged no more: copies)
		for (const state of left) if (!state.chunk) this.lookAt(state, this.renderer.camera.position, false)
	}

	/**
	 * Whether a doodad is merged, in code, over what is said of its model and of it: true it is (as far as it can be),
	 * false it is drawn as a copy, nothing as the rest say. Set it again (or `recheck`) when what it goes by changes
	 */
	get batches(): ((doodad: MapDoodad) => boolean | undefined) | undefined {
		return this.decide
	}
	set batches(decide: ((doodad: MapDoodad) => boolean | undefined) | undefined) {
		this.decide = decide
		this.recheck()
	}
	private decide?: (doodad: MapDoodad) => boolean | undefined

	/**
	 * A doodad taken out of its chunk onto a copy of its own for code (an outline round it): never merged until it is
	 * let go (`letGo`). False for one not drawn
	 */
	lift(id: number): boolean {
		const state = this.states.get(id)
		if (!state) return false
		if (!state.lifted) {
			state.lifted = true
			this.unmerge(state)
		}
		return !!state.entry.full
	}

	/** A lifted doodad let go: drawn as the rest again, merged once it has been still a while */
	letGo(id: number): void {
		const state = this.states.get(id)
		if (!state?.lifted) return
		state.lifted = false
		this.release(state)
	}

	/** A doodad taken out of its chunk: drawn as a copy from now on, at its level */
	private unmerge(state: State): void {
		this.settling.delete(state)
		state.settles = undefined
		this.leaveChunk(state)
		this.lookAt(state, this.renderer.camera.position, false)
	}

	/** A doodad nothing holds out of its chunk any more: merged again once it has been still a while */
	private release(state: State): void {
		if (state.entry.full && this.mergeable(state)) {
			state.settles = now() + this.look.settle
			this.settling.add(state)
		}
	}

	/**
	 * How much of a doodad is drawn while it stands in the way of a unit seen through it (`lite/units/seeThrough.ts`):
	 * 1 whole; less, a copy of its own (out of its chunk, as `lift` takes it) in its model's fading batch, its pixels
	 * left out by the share as a level's fade leaves them (`levelFadeOut`); `hole`, in front of a unit cut round
	 * (`cutout`), the same with the see-through's holes cut through it (the fading batch's `hole` variant, where the
	 * scenery was given the holes: `SceneryOptions.holes`). While it is seen through it fades between levels at once
	 */
	seeThrough(id: number, share: number, hole = false): void {
		const state = this.states.get(id)
		if (!state) return
		const through = share < 1 || hole ? Math.min(Math.max(share, 0), 1) : undefined
		const was = state.through
		if (through === was) return
		// (its fade ended and its level looked at as it is drawn still: a copy leaves the batch it is in, not the one it goes to)
		if (state.fade) this.endFade(state)
		if (was === undefined) this.unmerge(state)
		state.through = through
		state.holed = hole
		if (state.own) this.thinOwn(state)
		if (was === undefined) this.redraw(state, false)
		else if (through === undefined) {
			this.redraw(state, true, was === 0)
			if (!state.lifted) this.release(state)
		} else if (was === 0 || through === 0) this.redraw(state, true, was === 0)
		else {
			const list = state.src !== undefined && state.src !== null ? this.listOf(state.entry, state.src, 'view', true) : undefined
			if (list && state.lists.includes(list)) this.share(state, list, through)
		}
	}

	/** The same of one drawn on a skeleton of its own: a lamp that swings */
	private thinOwn(state: State): void {
		const id = state.own?.prop?.id
		if (id !== undefined) this.props?.seeThrough?.(id, state.through ?? 1, !!state.holed && state.through !== undefined)
	}

	/** A doodad's copy in the view moved between its plain batch and its fading one, as it is seen through or not (`gone`: it was drawn in none) */
	private redraw(state: State, wasThrough: boolean, gone = false): void {
		const { src } = state
		if (src === undefined || src === null) return
		const from = this.listOf(state.entry, src, 'view', wasThrough)
		if (!gone && !state.lists.includes(from)) return
		this.leave(state, from)
		this.joinView(state, src)
	}

	/**
	 * A doodad's copy put in the view's batch of a file: its fading one at its share while it is seen through, and none
	 * where nothing of it is left (its lamps would glow on: a glow knows no share)
	 */
	private joinView(state: State, src: string): void {
		const { through } = state
		if (through === 0) return
		this.join(state, this.listOf(state.entry, src, 'view', through !== undefined), through ?? 1)
	}

	/**
	 * Outlines a doodad in a style of the renderer's (`renderer.outlines.style`), or no longer (`undefined`): lifted
	 * onto a copy of its own while it is (`lift`), every copy it is drawn with in the view marked as one thing by its id
	 */
	outline(id: number, style: Outline | undefined): void {
		if (style) {
			this.outlined.set(id, style)
			this.lift(id)
		} else if (this.outlined.delete(id)) this.letGo(id)
		for (const list of this.states.get(id)?.lists ?? []) this.touchedLists.add(list)
		for (const list of this.marked.keys()) this.touchedLists.add(list)
	}
	private readonly outlined = new Map<number, Outline>()
	/** The slots of each list marked with a line (`outline`): unmarked and marked again as the copies move */
	private readonly marked = new Map<CopyList, number[]>()

	/** The lines on a list's copies marked again where they are now */
	private remark(list: CopyList, remade: boolean): void {
		const before = this.marked.get(list)
		if (before && !remade) for (const slot of before) for (const batch of list.batches) batch.outline(slot, undefined)
		const now: number[] = []
		if (list.role === 'view' && this.outlined.size)
			for (let slot = 0; slot < list.ids.length; slot++) {
				const style = this.outlined.get(list.ids[slot])
				if (!style) continue
				for (const batch of list.batches) batch.outline(slot, style, list.ids[slot])
				now.push(slot)
			}
		if (now.length) this.marked.set(list, now)
		else this.marked.delete(list)
	}

	/** Looks at one doodad: the level it should be at by its distance, and drawn there where that changed */
	private lookAt(state: State, eye: readonly number[], fades: boolean, again = true): void {
		const { entry, doodad } = state
		// (drawn on a skeleton of its own: no copy of it)
		if (!entry.full || state.own) return
		const { levels } = entry
		let wanted = 0
		if (levels.length > 1) {
			const distance = Math.hypot(doodad.x - eye[0], state.y - eye[1], doodad.z - eye[2])
			const context = this.contextOf(state, distance)
			wanted = doodad.detail?.level ?? pickLevelIn(levels, state.wanted, context)
			wanted = Math.max(0, Math.min(levels.length - 1, Math.floor(wanted)))
			// the next level loaded before it is wanted: once within half again its distance, or the camera over its region
			this.ahead(entry, wanted, context)
		}
		// (the round's look at one that wants what it has: nothing more to work out)
		if (!again && wanted === state.wanted && state.looked) return
		state.looked = true
		const shadow = shadowLevel(levels, wanted, this.shadowBias)
		const changed = wanted !== state.wanted || shadow !== state.shadow
		state.wanted = wanted
		state.shadow = shadow
		// (merged: its chunk's level; one waiting for its chunk to be merged is drawn as a copy meanwhile)
		if (state.chunk) {
			if (changed) this.levelled(state.chunk)
			if (!state.settles && state.merged) return
		}
		let src = this.drawable(entry, wanted)
		let cast = shadow < 0 ? null : shadow === wanted ? src : this.drawable(entry, shadow)
		// a gate that is not shut: its parts apart, and its shadow with what moves while it does (never its picture, which
		// is of it shut)
		if (state.gate && (state.gate.share > 0 || state.gate.open)) {
			const opened = entry.variants.has(OPENED) ? OPENED : undefined
			if (src !== null) src = opened ?? (src === PICTURE ? '' : src)
			if (cast !== null) cast = this.swinging.has(state) && entry.variants.has(OPENING) ? OPENING : (opened ?? (cast === PICTURE ? '' : cast))
		}
		this.drawAs(state, src, cast, fades)
	}

	/** What the levels go by now, as everything says */
	private said(): void {
		const { map, game } = this.options.detail ?? {}
		this.fromScale = this.scale
		this.shadowBias = map?.shadowBias ?? game?.shadowBias ?? 0
		const sense = this.sense?.()
		const context = this.context
		context.regions = sense?.regions ?? []
		context.zoom = sense?.zoom ?? this.renderer.camera.position[1]
		context.hour = sense?.hour ?? 12
		context.scale = this.fromScale
		// pixels a cell tall at a distance of one cell
		this.perCell = (sense?.screen ?? 720) / (2 * Math.tan((this.renderer.camera.fov || 0.8) / 2))
	}

	/**
	 * What the levels go by beside the distance (the client's picker's: the regions the camera is over, the screen):
	 * the lite client's `client.detail` as it has them; the distance alone, the regions none, when left out
	 */
	sense?: () => SceneryDetailSense
	private perCell = 720 / (2 * Math.tan(0.4))
	private readonly target: DetailTarget = { kind: 'scenery', model: '', x: 0, y: 0, z: 0, height: 0 }
	private readonly context: DetailContext = {
		target: this.target,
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

	/** What a level's `when` is given of a doodad, its distance and its pixels on the screen: one object, written again for each */
	private contextOf(state: State, distance: number): DetailContext {
		const { target, context } = this
		const { doodad } = state
		target.model = doodad.model
		target.doodad = doodad
		target.x = doodad.x
		target.y = state.y
		target.z = doodad.z
		target.height = state.tall ?? 1
		context.distance = distance
		context.pixels = distance > 0 ? (target.height * this.perCell) / distance : Infinity
		return context
	}

	/** Starts loading what a model's doodad will soon want (the client's `WorldDetail.ahead`): the next level from its distance, the levels of the regions the camera is over */
	private ahead(entry: ModelEntry, level: number, context: DetailContext): void {
		const { levels, files } = entry
		for (let index = level + 1; index < levels.length; index++) {
			const next = levels[index]
			if (next.load === 'never' || isNone(next)) continue
			const region = typeof next.load === 'object' ? next.load.region : undefined
			const near = next.from !== undefined && context.distance >= (next.from * context.scale) / LEAD
			if ((region === undefined && near) || (region !== undefined && context.regions.includes(region))) this.askLevel(entry, files[index])
			break
		}
	}

	/** A level's file asked for, as `drawable` asks for what it would draw */
	private askLevel(entry: ModelEntry, file: LevelFile): void {
		if (file === null || file === '' || entry.variants.has(file)) return
		if (file === PICTURE) {
			if (!entry.impostor) this.ask(entry, PICTURE)
		} else this.ask(entry, file)
	}

	private lookAtAll(fades: boolean): void {
		this.dueAll = false
		this.said()
		const eye = this.renderer.camera.position
		for (const state of this.order) this.lookAt(state, eye, fades)
		for (const chunk of this.levelledChunks) this.relevelChunk(chunk, fades)
		this.levelledChunks.clear()
	}

	/** A doodad's copy drawn from another file, its shadow from another: at once, or fading from what it was */
	private drawAs(state: State, src: LevelFile, cast: LevelFile, fades: boolean): void {
		if (state.fade) {
			if (src === state.src) {
				state.fade.cast = cast
				if (state.fade.crossed) this.castAs(state, cast)
				return
			}
			// (a fade is not turned round half way: it ends where it was going, and the next begins there)
			this.endFade(state)
		}
		if (src === state.src) {
			this.castAs(state, cast)
			return
		}
		const from = state.src
		if (from !== undefined && from !== null) this.leave(state, this.listOf(state.entry, from, 'view', state.through !== undefined))
		state.src = src
		if (fades && this.look.fade > 0 && from !== undefined && state.through === undefined) {
			const fade: Fade = { start: now(), cast, crossed: false }
			if (from !== null) this.join(state, (fade.from = this.listOf(state.entry, from, 'view', true)), fadeOut(0))
			if (src !== null) this.join(state, (fade.to = this.listOf(state.entry, src, 'view', true)), fadeIn(0))
			state.fade = fade
			this.fading.add(state)
			return
		}
		if (src !== null) this.joinView(state, src)
		this.castAs(state, cast)
	}

	private castAs(state: State, cast: LevelFile): void {
		if (cast === state.cast) return
		if (state.cast !== null) this.leave(state, this.listOf(state.entry, state.cast, 'cast', false))
		state.cast = cast
		if (cast !== null) this.join(state, this.listOf(state.entry, cast, 'cast', false), 1)
	}

	private endFade(state: State): void {
		const { fade } = state
		if (!fade) return
		if (fade.from) this.leave(state, fade.from)
		if (fade.to) this.leave(state, fade.to)
		state.fade = undefined
		this.fading.delete(state)
		if (state.src !== null && state.src !== undefined) this.joinView(state, state.src)
		this.castAs(state, fade.cast)
	}

	/** A doodad's copies taken out of every list: it is drawn no more as a copy */
	private unlay(state: State): void {
		if (state.fade) {
			state.fade = undefined
			this.fading.delete(state)
		}
		while (state.lists.length) this.leave(state, state.lists[state.lists.length - 1])
		state.src = undefined
		state.cast = null
	}

	private stepFades(time: number): void {
		const seconds = this.look.fade
		for (const state of this.fading) {
			const fade = state.fade!
			const done = seconds > 0 ? (time - fade.start) / seconds : 1
			if (done >= 1) {
				this.endFade(state)
				continue
			}
			if (fade.from) this.share(state, fade.from, fadeOut(done))
			if (fade.to) this.share(state, fade.to, fadeIn(done))
			// its shadow changes at the fade's middle
			if (done >= 0.5 && !fade.crossed) {
				fade.crossed = true
				this.castAs(state, fade.cast)
			}
		}
		for (const chunk of this.fadingChunks) {
			const fade = chunk.fade!
			const done = seconds > 0 ? (time - fade.start) / seconds : 1
			if (done >= 0.5 && !fade.crossed) {
				fade.crossed = true
				this.castChunk(chunk, fade.castLevel)
			}
			if (done >= 1) {
				this.endChunkFade(chunk)
				continue
			}
			if (fade.from) this.shareChunk(fade.from, fadeOut(done))
			if (fade.to) this.shareChunk(fade.to, fadeIn(done))
		}
	}

	private shareChunk(drawn: ChunkDrawn, share: number): void {
		for (const extra of drawn.extras) extra[3] = share
		for (const batch of drawn.batches) batch.touchExtra()
	}

	// ---- the lists of copies

	private listOf(entry: ModelEntry, file: string, role: 'view' | 'cast', fading: boolean): CopyList {
		const key = `${file}|${role}${fading ? '|fading' : ''}`
		let list = entry.lists.get(key)
		if (!list) {
			const impostor = file === PICTURE ? entry.impostor : undefined
			const floats = impostor ? 8 : 4
			const swing = file === OPENED || file === OPENING ? entry.variants.get(file)?.swing : undefined
			list = {
				entry,
				file,
				role,
				fading,
				ids: [],
				states: [],
				capacity: 0,
				floats,
				matrices: new Float32Array(0),
				swing,
				parts: Array.from({ length: swing?.parts ?? 0 }, () => new Float32Array(0)),
				extra: new Float32Array(0),
				batches: [],
				impostor,
				touched: false,
				movedFrom: Infinity,
				movedTo: 0,
				remake: false,
				extraFrom: Infinity,
				extraTo: 0
			}
			entry.lists.set(key, list)
			if (impostor) this.pictureLists.add(list)
		}
		return list
	}

	/** What a list's batches glow with: each piece's that is made to shine, as the game says of its model (`glow.ts`) */
	private glowOf(list: CopyList): void {
		const pieces = list.entry.variants.get(list.file)?.pieces
		if (!pieces || list.impostor) return
		for (let i = 0; i < list.batches.length; i++) {
			const emissive = pieces[i]?.look.emissive
			if (emissive) list.batches[i].glow(glowColour(emissive, this.options.glow?.(list.entry.src), this.nightNow))
		}
	}

	/**
	 * How far into the night it is, 0 by day to 1 once the lamps are fully up (the client's `nightOf`): what a model
	 * that glows by the hour glows with (`ModelGlow.night`)
	 */
	get night(): number {
		return this.nightNow
	}
	set night(night: number) {
		if (night === this.nightNow) return
		this.nightNow = night
		for (const entry of this.entries.values()) for (const list of entry.lists.values()) if (list.role === 'view') this.glowOf(list)
	}
	private nightNow = 0

	/** Room for a list's copies: its arrays grown by half again; its batches are made again on them before the frame is drawn (`flush`) */
	private fit(list: CopyList, count: number): void {
		if (count <= list.capacity) return
		const capacity = Math.max(8, count, Math.ceil(list.capacity * 1.5))
		const matrices = new Float32Array(capacity * 16)
		const extra = new Float32Array(capacity * list.floats)
		matrices.set(list.matrices)
		extra.set(list.extra)
		list.matrices = matrices
		list.extra = extra
		list.parts = list.parts.map((had) => {
			const part = new Float32Array(capacity * 16)
			part.set(had)
			return part
		})
		list.capacity = capacity
		list.remake = true
		list.touched = true
		this.touchedLists.add(list)
	}

	/** A list's batches on its arrays as they are now: one a look of its file, or its picture's card */
	private batchesOf(list: CopyList): void {
		for (const batch of list.batches) batch.dispose()
		const { entry, role, fading, matrices, extra } = list
		const seen = role === 'view'
		// (a small thing far from the eye casts no shadow: its copies leave the cascades one by one, `MapShadows`)
		const small = !seen && this.smallest(entry) ? { near: this.shadows.near, fade: this.shadows.smallFade } : undefined
		// (the doodad each copy is, for the game's code that decides what casts: `Renderer.casters.casts`)
		const one: number[] = [0]
		const caster = { doodads: (copy: number) => ((one[0] = list.ids[copy]), one) }
		const given = { extra, seen, castsShadows: !seen, smallCasts: small, caster, ...(list.file === OPENING && { moving: true }) }
		if (list.impostor) list.batches = [this.renderer.batch(list.impostor.card, list.impostor.material, matrices, 0, given)]
		else {
			const model = entry.variants.get(list.file)!
			list.batches = model.pieces.map((piece) =>
				this.renderer.batch(
					piece.geometry,
					piece.look.material(fading),
					piece.part ? list.parts[piece.part - 1] : matrices,
					0,
					seen && piece.swayReach ? { ...given, margin: piece.swayReach * SWAY_REACH } : given
				)
			)
			if (seen) this.glowOf(list)
		}
		list.remake = false
	}

	/** Whether every doodad of a model is small as the shadows count it */
	private smallest(entry: ModelEntry): boolean {
		if (!(this.shadows.small > 0)) return false
		for (const id of entry.ids) if ((this.states.get(id)?.size ?? 0) > this.shadows.small) return false
		return true
	}

	private join(state: State, list: CopyList, share: number): void {
		const slot = list.ids.length
		this.fit(list, slot + 1)
		list.ids.push(state.doodad.id)
		list.states.push(state)
		state.lists.push(list)
		state.slots.push(slot)
		this.write(list, slot, state, share)
	}

	private leave(state: State, list: CopyList): void {
		const at = state.lists.indexOf(list)
		if (at < 0) return
		const slot = state.slots[at]
		state.lists.splice(at, 1)
		state.slots.splice(at, 1)
		const last = list.ids.length - 1
		if (slot !== last) {
			// the last copy takes its place
			const moved = list.states[last]
			list.ids[slot] = list.ids[last]
			list.states[slot] = moved
			list.matrices.copyWithin(slot * 16, last * 16, last * 16 + 16)
			for (const part of list.parts) part.copyWithin(slot * 16, last * 16, last * 16 + 16)
			list.extra.copyWithin(slot * list.floats, last * list.floats, (last + 1) * list.floats)
			moved.slots[moved.lists.indexOf(list)] = slot
			this.moved(list, slot)
		}
		list.ids.pop()
		list.states.pop()
		list.touched = true
		this.touchedLists.add(list)
	}

	/** One copy written at its slot: where it stands (a picture: its card, turned), its tint, how much of it is there */
	private write(list: CopyList, slot: number, state: State, share?: number): void {
		const { doodad, entry } = state
		const ground = this.ground.heightAt(doodad.x, doodad.z)
		const { impostor, floats, extra } = list
		if (impostor) {
			placeCard(doodad, ground, impostor.size, impostor.middle, this.seen, list.role === 'cast' ? this.sunSeen : undefined, list.matrices, slot * 16)
			extra[slot * floats + 4] = cardView(this.seen.pitch, doodad.yaw)
		} else placeDoodad(doodad, ground, entry.full!.size[1], list.matrices, slot * 16, this.down(state))
		// (a gate that is not shut: each part that moves where it is now, in the gate's own place)
		if (list.swing && state.gate) {
			if (this.posed.length < list.swing.parts * 16) this.posed = new Float32Array(list.swing.parts * 16)
			list.swing.pose(state.gate.way, state.gate.share, this.posed)
			for (let part = 0; part < list.parts.length; part++) timesAt(list.matrices, slot * 16, this.posed, part * 16, list.parts[part], slot * 16)
		}
		const tint = doodad.tint
		// (put out, `MapDoodad.light`: what shines in its model is out as well, said by its red's sign)
		const red = tint?.[0] ?? 1
		extra[slot * floats] = doodad.light?.on === false ? -Math.max(red, 0.001) : red
		extra[slot * floats + 1] = tint?.[1] ?? 1
		extra[slot * floats + 2] = tint?.[2] ?? 1
		if (share !== undefined) extra[slot * floats + 3] = share
		this.moved(list, slot)
	}

	private posed = new Float32Array(32)

	private moved(list: CopyList, slot: number): void {
		if (slot < list.movedFrom) list.movedFrom = slot
		if (slot + 1 > list.movedTo) list.movedTo = slot + 1
		list.touched = true
		this.touchedLists.add(list)
	}

	/** A fading copy's share written, and nothing else of it */
	private share(state: State, list: CopyList, share: number): void {
		const slot = state.slots[state.lists.indexOf(list)]
		list.extra[slot * list.floats + 3] = share
		if (slot < list.extraFrom) list.extraFrom = slot
		if (slot + 1 > list.extraTo) list.extraTo = slot + 1
		this.touchedLists.add(list)
	}

	/** The renderer told what changed of the lists: their copies, or what the copies carry alone */
	private flush(): void {
		for (const list of this.touchedLists) {
			const whole = list.remake
			if (whole) this.batchesOf(list)
			if (list.touched) for (const batch of list.batches) batch.touch(list.ids.length, whole ? 0 : list.movedFrom, whole ? undefined : list.movedTo)
			else if (list.extraFrom < list.extraTo) for (const batch of list.batches) batch.touchExtra(list.extraFrom, list.extraTo)
			if (this.outlined.size || this.marked.has(list)) this.remark(list, whole)
			list.touched = false
			list.movedFrom = Infinity
			list.movedTo = 0
			list.extraFrom = Infinity
			list.extraTo = 0
		}
		this.touchedLists.clear()
	}

	// ---- the chunks of what is merged

	private chunkOf(x: number, z: number): Chunk {
		const size = this.look.chunk
		const cx = Math.floor(x / size)
		const cz = Math.floor(z / size)
		const key = `${cx},${cz}`
		let chunk = this.chunks.get(key)
		if (!chunk) {
			chunk = {
				key,
				x: (cx + 0.5) * size,
				z: (cz + 0.5) * size,
				members: new Set(),
				stale: false,
				levelled: false,
				level: -1,
				castLevel: -1,
				built: new Map()
			}
			this.chunks.set(key, chunk)
		}
		return chunk
	}

	/** A doodad joins its chunk: merged with the next merge, drawn as a copy until then */
	private joinChunk(state: State): void {
		state.settles = undefined
		if (!this.states.has(state.doodad.id) || state.chunk || !this.mergeable(state)) return
		const chunk = this.chunkOf(state.doodad.x, state.doodad.z)
		chunk.members.add(state.doodad.id)
		state.chunk = chunk
		this.stale(chunk)
	}

	private leaveChunk(state: State): void {
		const { chunk } = state
		if (!chunk) return
		chunk.members.delete(state.doodad.id)
		state.chunk = undefined
		state.merged = false
		this.stale(chunk)
	}

	private stale(chunk: Chunk): void {
		chunk.stale = true
		this.staleChunks.add(chunk)
	}

	private levelled(chunk: Chunk): void {
		chunk.levelled = true
		this.levelledChunks.add(chunk)
	}

	/** The level a chunk is merged at: the finest any doodad in it wants; its shadow's as many coarser as the least any doodad's is */
	private finest(chunk: Chunk): [number, number] {
		let finest = Infinity
		let coarser = Infinity
		for (const id of chunk.members) {
			const state = this.states.get(id)
			if (!state) continue
			finest = Math.min(finest, state.wanted)
			if (state.shadow >= 0) coarser = Math.min(coarser, state.shadow - state.wanted)
		}
		const level = Number.isFinite(finest) ? finest : 0
		return [level, Number.isFinite(coarser) ? level + coarser : -1]
	}

	/** A chunk whose members' levels changed: drawn at its finest's, fading from what it was */
	private relevelChunk(chunk: Chunk, fades: boolean): void {
		chunk.levelled = false
		if (chunk.stale) return
		const [level, castLevel] = this.finest(chunk)
		if (level === chunk.level && castLevel === chunk.castLevel) return
		this.showChunk(chunk, level, castLevel, fades)
	}

	/** The stale chunks merged again, the nearest the eye first, until the frame's time for it is spent (one at least) */
	private mergeStale(ms: number): void {
		if (!this.staleChunks.size) return
		const eye = this.renderer.camera.position
		const start = performance.now()
		const near = [...this.staleChunks].sort((a, b) => Math.hypot(a.x - eye[0], a.z - eye[2]) - Math.hypot(b.x - eye[0], b.z - eye[2]))
		for (const chunk of near) {
			this.staleChunks.delete(chunk)
			chunk.stale = false
			// what was merged of it is of other members: gone
			this.dropChunk(chunk)
			const [level, castLevel] = this.finest(chunk)
			this.showChunk(chunk, level, castLevel, false)
			// its members are in it now: their own copies go
			for (const id of chunk.members) {
				const state = this.states.get(id)
				if (!state) continue
				state.merged = true
				if (state.lists.length) this.unlay(state)
			}
			if (!chunk.members.size) this.chunks.delete(chunk.key)
			if (performance.now() - start >= ms) break
		}
	}

	private dropChunk(chunk: Chunk): void {
		if (chunk.fade) this.endChunkFade(chunk)
		this.undraw(chunk.view)
		this.undraw(chunk.cast)
		chunk.view = chunk.cast = undefined
		for (const level of chunk.built.values()) {
			this.keptBytes -= level.bytes
			for (const mesh of level.meshes) mesh.geometry.dispose()
		}
		chunk.built.clear()
		chunk.level = chunk.castLevel = -1
	}

	private undraw(drawn: ChunkDrawn | undefined): void {
		for (const batch of drawn?.batches ?? []) batch.dispose()
	}

	/** A chunk's doodads at a level, merged a look at a time: made once and kept */
	private build(chunk: Chunk, level: number, casting: boolean): ChunkLevel {
		const key = casting ? -1 - level : level
		let built = chunk.built.get(key)
		if (built) {
			built.used = ++this.used
			return built
		}
		const buckets = new Map<string, { look: Look; small: boolean; tint: readonly [number, number, number]; sources: MergeSource[] }>()
		for (const id of chunk.members) {
			const state = this.states.get(id)
			if (!state?.entry.full) continue
			const { entry, doodad } = state
			const { full } = entry
			if (!full || (casting && state.shadow < 0)) continue
			let index = Math.min(level, entry.levels.length - 1)
			// a shadow is never nothing for being coarser
			if (casting) while (index > 0 && isNone(entry.levels[index])) index--
			// (a picture is not merged: the nearest finer model is)
			const file = this.drawable(entry, index, false)
			if (file === null) continue
			const model = entry.variants.get(file) ?? full
			const place = new Float32Array(16)
			placeDoodad(doodad, this.ground.heightAt(doodad.x, doodad.z), full.size[1], place)
			const small = this.shadows.small > 0 && state.size <= this.shadows.small
			// (a tint is its mesh's: what is tinted alike in the chunk merged together, a draw a tint)
			const tint = doodad.tint ?? WHITE
			for (const piece of model.pieces) {
				const name = `${piece.look.key}:${small ? 's' : 'b'}:${tint.join(',')}`
				let bucket = buckets.get(name)
				if (!bucket) buckets.set(name, (bucket = { look: piece.look, small, tint, sources: [] }))
				bucket.sources.push({
					id,
					place,
					part: partOf(doodad.x, doodad.z),
					positions: piece.positions,
					normals: piece.normals,
					uvs: piece.uvs,
					colours: piece.colours,
					sways: piece.sways,
					surfaces: piece.surfaces,
					indices: piece.indices
				})
			}
		}
		const meshes: ChunkMesh[] = []
		let bytes = 0
		for (const { look, small, tint, sources } of buckets.values()) {
			const merged = mergeSources(sources)
			const geometry = this.renderer.geometry({
				positions: merged.positions,
				indices: merged.indices,
				normals: merged.normals,
				uvs: merged.uvs,
				streams: streamsOf(merged)
			})
			const size =
				merged.positions.byteLength * 2 +
				(merged.uvs?.byteLength ?? 0) +
				(merged.colours?.byteLength ?? 0) +
				(merged.sways?.byteLength ?? 0) +
				(merged.surfaces?.byteLength ?? 0) +
				merged.indices.byteLength
			bytes += size
			meshes.push({ look, geometry, parts: merged.parts, ranges: merged.ranges, small, tint, bytes: size })
		}
		built = { meshes, bytes, used: ++this.used }
		chunk.built.set(key, built)
		this.keptBytes += bytes
		this.keepUnder(built)
		return built
	}

	/** The merged geometry no chunk draws now let go of, the longest unused first, down to what may be kept */
	private keepUnder(but: ChunkLevel): void {
		if (this.keptBytes <= KEPT_BYTES) return
		const unused: { chunk: Chunk; key: number; level: ChunkLevel }[] = []
		for (const chunk of this.chunks.values())
			for (const [key, level] of chunk.built)
				if (level !== but && ![chunk.view, chunk.cast, chunk.fade?.from, chunk.fade?.to].some((drawn) => drawn?.level === level))
					unused.push({ chunk, key, level })
		unused.sort((a, b) => a.level.used - b.level.used)
		for (const { chunk, key, level } of unused) {
			if (this.keptBytes <= KEPT_BYTES) break
			chunk.built.delete(key)
			this.keptBytes -= level.bytes
			for (const mesh of level.meshes) mesh.geometry.dispose()
		}
	}

	/** The batches that draw a chunk's level: in the view (whole, or the variant that fades), or into the shadows */
	private draw(level: ChunkLevel, role: 'view' | 'cast', fading: boolean, share: number, chunk?: Chunk): ChunkDrawn {
		const extras = level.meshes.map((mesh) => new Float32Array([mesh.tint[0], mesh.tint[1], mesh.tint[2], share]))
		const seen = role === 'view'
		// (the doodads merged into it, for the game's code that decides what casts)
		const caster = chunk && { doodads: [...chunk.members] }
		const batches = level.meshes.map((mesh, i) =>
			this.renderer.batch(mesh.geometry, mesh.look.material(fading), this.identity, 1, {
				extra: extras[i],
				seen,
				castsShadows: !seen,
				parts: mesh.parts,
				smallCasts: !seen && mesh.small ? { near: this.shadows.near, fade: this.shadows.smallFade } : undefined,
				caster
			})
		)
		return { level, batches, extras }
	}

	/** A chunk drawn at a level, its shadow at another: at once, or fading from what it was drawn at */
	private showChunk(chunk: Chunk, level: number, castLevel: number, fades: boolean): void {
		if (chunk.fade) this.endChunkFade(chunk)
		const fading = fades && this.look.fade > 0 && chunk.level >= 0 && level !== chunk.level
		if (level !== chunk.level || !chunk.view) {
			const before = chunk.view
			const built = this.build(chunk, level, false)
			this.undraw(before)
			chunk.view = undefined
			if (fading) {
				chunk.fade = {
					from: before && this.draw(before.level, 'view', true, fadeOut(0)),
					to: this.draw(built, 'view', true, fadeIn(0)),
					start: now(),
					castLevel,
					crossed: false
				}
				this.fadingChunks.add(chunk)
			} else chunk.view = this.draw(built, 'view', false, 1)
			chunk.level = level
		}
		if (!fading) this.castChunk(chunk, castLevel)
	}

	private castChunk(chunk: Chunk, castLevel: number): void {
		if (castLevel === chunk.castLevel && (chunk.cast || castLevel < 0)) return
		this.undraw(chunk.cast)
		chunk.cast = castLevel < 0 ? undefined : this.draw(this.build(chunk, castLevel, true), 'cast', false, 1, chunk)
		chunk.castLevel = castLevel
	}

	private endChunkFade(chunk: Chunk): void {
		const { fade } = chunk
		if (!fade) return
		chunk.fade = undefined
		this.fadingChunks.delete(chunk)
		this.undraw(fade.from)
		this.undraw(fade.to)
		if (fade.to) chunk.view = this.draw(fade.to.level, 'view', false, 1)
		this.castChunk(chunk, fade.castLevel)
	}
}
