/**
 * The units and buildings of a game on `@v12-engine/render`: the client's `UnitModels` with no Babylon, as far as
 * it draws them. One record a unit or a building, living or dying; each frame it is placed where it stands between
 * the last two snapshots (`motion.ts`), and what it is drawn with follows:
 *
 * - its **parts** where its look has no model, or not yet (`parts.ts`): each a copy of a plain solid in a batch of
 *   all the map's;
 * - its **model** once its files are read (`models.ts`, `bodies.ts`): moved by a skeleton of its own up close and in
 *   view, a copy of its baked clips otherwise, each a copy in the model's batches, at the level of detail its
 *   distance says; its parts gone but for what it carries.
 *
 * What the client's does that is here: units hidden in the fog of war leave their batches (`entity.hidden`), and
 * what the fog darkens is darkened by the world's terms of the shader; a part shown only while its unit carries
 * something; a lunge at a blow, a nudge, a throw, a leap, a boat's rocking, what flies bobbing; a unit unseen by its
 * enemies drawn two fifths there, dithered; a building going up (`construction.ts`: its stages, its nodes shown by
 * stage, a clip along with its progress; grown, risen, faded in or revealed behind a glowing edge); what it plays
 * as the simulation says it swings, casts and works (`actions.ts`), and a clip of the game's (`playClip`); how it
 * dies (`deaths.ts`); the owner's colour, on its parts and in its model's picture; its box in the pick index, turned
 * as it stands (`picks`); the rally flag of a selected building and the ball over a unit that carries a buff.
 *
 * In the renderer's layers (`shaders.ts`): what moves is in the velocity's, with its pose of the frame before; a unit
 * is outlined by `outline(id, style)`, every copy of it marked wherever it stands from then on (its parts, its
 * model's pieces and what it holds, as a skeleton or as a baked copy); a model's material that shines glows.
 * A building that stands between the camera and a unit to see is dithered while it does (`seeThrough.ts`).
 *
 * Not here, each marked where it would go:
 * TODO(ink): the hull of `kit.ink`; TODO(outline glow): an outline's `glow` style.
 * What breaks into pieces of itself (`shatter`, a building's collapse that crumbles or explodes: `shatter.ts`) and of
 * what it is made of flies (`debris.ts`), with no physics.
 * What a death, a stage, a cast and a clip's marks set off (effects, sounds, decals, what is left) is told to whoever
 * listens (`onMark`, `onStage`): the lite client plays a clip's marks (`LiteGameClient` `playMark`). The lights a model
 * carries ride its points (`lamps`: `lightUp`).
 */
import { errorFields, illusion } from '@v12-engine/engine'
import type { Outline, Renderer } from '@v12-engine/render'
import type { EntityView, GameState, StateChanges } from '#client/client/GameState'
import { clientLog } from '#client/client/log'
import type { Feel } from '#client/client/feel'
import type { LightDef, LightHandle } from '#client/client/lights'
import type { AnimationFileDef, CastLook, ConstructionLook, ConstructionStage, DeathEvent, DeathLook, MaterialDef, ModelLightDef } from '#client/client/looks'
import { withMaterials } from '#client/client/materialDefs'
import type { DetailLevel, DetailTarget, DetailThing } from '#client/client/WorldDetail'
import { act, type Acting, attack, attackCancelled, casting } from './actions'
import { type Animator, type ClipOptions, hitAtOf } from './Animator'
import { clipsOfLook } from './attackLooks'
import type { BakedAnimator } from './bake'
import { type BodyCarried, type BodyHold, type ModelBody, type PartSay, UnitBodies } from './bodies'
import { BoneHandle, type LiteBones } from './bones'
import type { Skeleton } from './skeleton'
import { type Rising, type RisingState, risesPosed, risingOf, scrubbedFrame, stageAt, StageModels, stageNodes } from './construction'
import { LiteDebris, type ShardLook } from './debris'
import { cutShards, posedTriangles } from './shatter'
import { LiteUnitFeel, type UnitFeelHost } from './feel'
import { beginDeath, beginResourceDeath, cancelledLook, deathLookOf, KEPT_TIME, stepDeath, type UnitDying } from './deaths'
import { isNone, levelFiles, type LevelFile, PICTURE, pickLevel, shadowLevel } from '../scenery/levels'
import type { ModelDef, Rgb, ShapeDef, UnitVisual } from './looks'
import { type BuffMarkerLook, type RallyFlagLook, UnitMarks } from './marks'
import { modelKey, type UnitAssets, type UnitModel, UnitModels } from './models'
import { type Moving, RISE_TIME, type UnitGround, UnitMotion } from './motion'
import { PoseRows } from './pose'
import { PART_SHADOWS, type PartCarried, type PartsBody, type PartShadows, UnitParts } from './parts'
import { type PickedUnits, UnitPicks } from './picks'
import { EntityCards } from './cards'
import { placementInto, toppledInto } from './place'

/** Units per second above which a unit is drawn walking */
const WALKING = 0.4
/** How far a unit got in its last tick for it to be walking, by the simulation: what cuts an attack short to the walk */
const STEPPED = 0.01
/** How much of a unit its enemies cannot see is drawn, for whoever still can */
const UNSEEN_SHARE = 0.4
/** The band under a building's cut as it is revealed: its colour and its height (`revealPlugin`'s) */
const REVEAL_COLOUR: Rgb = [1, 0.75, 0.35]
const REVEAL_EDGE = 0.25
/** Milliseconds a unit keeps a skeleton of its own after something asked for its bones (`ownSkeleton`) */
export const SKELETON_LEASE = 5000
/** A thing that just stands there is placed and levelled again one frame in so many */
const STILL_EVERY = 8
/** Milliseconds after a blow that a unit is counted up close, where its reaction to it shows */
const STRUCK_HOLD = 1000

/** A level of detail as the units read one: a map's, or a look's (whose `draw` may be a model, or `baked`) */
export interface UnitLevel {
	draw?: unknown
	model?: string
	ratio?: number
	from?: number
	shadow?: number
}

export interface UnitsOptions {
	/** The ground the units stand on: the session's terrain */
	ground: UnitGround
	/** The game as the screen knows it: its entities are drawn as they come and go (`sync`) */
	state: GameState
	/** What an entity looks like: nothing for one that is not drawn here */
	visualOf(entity: EntityView): UnitVisual | undefined
	/** How many copies a batch of parts holds from the start (4096): eight parts a unit; one that fills is made again twice as long */
	capacity?: number
	/** How small things leave the shadows (the client's defaults) */
	shadows?: Partial<PartShadows>
	/** Told of each model built (the first-seen report's `model`): its file, and the milliseconds from its ask to its batches */
	onModelBuilt?: (src: string, ms: number) => void
	/** The see-through's holes (`Uniforms.resource` of `SEE_HOLE_FLOATS`), bound by what is drawn with them cut through it: none, and the `cutout` style dithers nothing */
	holes?: unknown
	/** Where the models' files are. Without it every unit is drawn by its parts */
	assets?: UnitAssets
	/**
	 * How the types whose looks say nothing of it are baked (`GameView.units.baked`): copies of their baked clips
	 * past `near` cells of the camera (25), a skeleton of their own within, the nearest `most` of them at most (no
	 * cap when left out); `false`: a skeleton always
	 */
	baked?: false | { near?: number; most?: number }
	/** @deprecated What is in view is the renderer's own word now (`Renderer.viewPlanes`): not read */
	aspect?: () => number
	/** The most joints a model's rig may have (32), and the most units drawn with skeletons of their own at once (512) */
	joints?: number
	skeletons?: number
	/** How many copies a model's batches hold from the start: of skeletons (128) and of baked copies (256) */
	modelCapacity?: { skeletons?: number; copies?: number }
	/**
	 * Told each mark of a clip as a unit reaches it (`hit`, `foot`, `fx:<name>`, the model's own). `blow`: this `hit`
	 * is the blow of a swing whose clip has such a mark and whose weapon shoots nothing (the client's `claimBlow`)
	 */
	onMark?: (id: number, mark: string, clip: string, blow: boolean) => void
	/** Told that the blow of the swing a unit has begun is sounded by its clip's `hit` mark (the client's `claimBlow`): the audio does not sound it as well */
	claimBlow?: (id: number) => void
	/** Told each stage of a building's going up as it begins (`ConstructionStage`: its effect, its sound) */
	onStage?: (id: number, stage: ConstructionStage, upgrade: boolean) => void
	/** How anything dies, decided by the game over what its type says (`GameView.units.deathFor`) */
	deathFor?: (entity: EntityView, death: DeathEvent) => DeathLook | undefined
	/** An ability's own look of casting (`AbilityLook.cast`, `abilityLookFor`): the unit's is laid over it */
	castLookOf?: (ability: string, cast: { caster: EntityView; level?: number }) => CastLook | undefined
	/**
	 * How a model's units are drawn by their distance where neither the look nor the model says (the game's and the
	 * map's say), each `from` times `scale` (the quality's), a shadow cast by a level `shadowBias` coarser
	 */
	detail?: {
		levels?: (entity: EntityView, model: ModelDef) => readonly UnitLevel[] | undefined
		scale?: number
		shadowBias?: number
		/**
		 * The picker of levels (the client's `WorldDetail`, `client.detail`): each unit with a model handed to it
		 * (`track`), its levels as everything says (its model's, the game's, the map's, its look's) and the level it is
		 * drawn at its say (by distance and pixels on the screen, by region and in code, the frame's budget of switches,
		 * at full while selected, hovered, important, casting or struck; `levels`, `scale` and `shadowBias` above
		 * unread). Each unit's own rule by its distance where left out
		 */
		picker?: { track(target: DetailTarget): DetailThing }
	}
	/** Whether what moves is in the velocity's layer, for the temporal blend to follow it (true): false to see the blend without */
	velocity?: boolean
	/** Where the units are written for a pick: each by the box it is drawn in, turned as it stands (`picking/PickIndex`) */
	picks?: PickedUnits
	/** What just stands there (a tree, a mine) drawn here too, as any building is: left to a view of statics when left out */
	resources?: boolean
	/** The units and buildings drawn here (true): false where a game's own draws them (`GameView.replace.units`, C16), what stands still alone then */
	units?: boolean
	/**
	 * Whether the parts of a model that move with one skeleton are merged into one mesh where the model does not say
	 * (the game's `GameView.units.merge`; `ModelDef.merge` has the last word): true when left out; false keeps every
	 * part by its name, for code that hides or recolours one
	 */
	merge?: boolean
	/**
	 * Where the lights a unit's model carries are lit (`ModelDef.lights`, or what its look decides: `UnitLook.lights`):
	 * the world's lamps. Each rides the point of the model it names (a hand: a torch, a staff), or the unit's feet, by its
	 * offset in the model's own units, moving and turning with it; out while it is not seen. None lit where left out
	 */
	lamps?: { add(def: LightDef): LightHandle }
	/** Whether an entity is selected: a selected building's rally point is flagged */
	selected?: (id: number) => boolean
	/** The view's rally flag (`GameView.units.rallyFlag`, as data; `{}`: the pole and cloth): none when left out, as the client's */
	rallyFlag?: RallyFlagLook
	/** The colour of the ball over a unit that carries a buff (`AbilityLook.color`): nothing for a buff that shows none, or draws itself */
	buffColour?: (buff: string, entity: EntityView) => Rgb | undefined
	/** The view's buff marker (`GameView.units.buffMarker`, as data; `{}`: the ball): none when left out, as the client's */
	buffMarker?: BuffMarkerLook
	/**
	 * How the struck flashes (`GameView.feel`'s, as the client resolves it: `resolveFeel`): a colour laid over a unit hit,
	 * fading, stronger for a critical strike (the client's `UnitFeel.flash`). None when left out; `feel`'s where it is given
	 */
	flash?: Feel['flash']
	/**
	 * How hits feel (`GameView.feel`, as the client resolves it: `resolveFeel`): the flash, the flinch or the nudge, the
	 * hit-stop, the swings' streaks, the attacks' impact looks, a crit's and a kill's shake, sound and words (`feel.ts`).
	 * Only the flash (`flash`) when left out
	 */
	feel?: Feel
	/** What the feel plays outside the units: the shake, the sounds, the words, the effects, the trails (`UnitFeelHost`) */
	feelHost?: UnitFeelHost
}

/** A model placed for a cinematic alone (`UnitsView.prop`): what the client's `PlacedProp` is, its root a stand-in of a node's */
export interface LiteProp {
	/** Its id among the units' (below every entity's) */
	readonly id: number
	/** Where it is (in cells: its height the ground's, read) and which way it faces, as a node's position and rotation */
	readonly root: { position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void }; rotation: { y: number } }
	play(clip: string, loop?: boolean, options?: Omit<ClipOptions, 'marks' | 'loop'> & { marks?: { at: number | 'hit'; run: () => void }[] }): boolean
	/** The clips its model has, by their names */
	readonly clips: readonly string[]
	/** Held still where it is now, whatever it plays (a scenery's doodad stopped: `SceneryView.stop`), until a clip is played */
	hold(): void
	/** How big it is drawn, times its model's size (an effect's model part grows and shrinks) */
	scale: number
	/** How much of it is there, 0 to 1: less is dithered (an effect's model part fading) */
	alpha: number
	/** Whether it is drawn: one put away for the next is not */
	visible: boolean
	/** How far it is sunk under where it stands, in cells (rubble going into the ground: an effect's model part) */
	under: number
	/** How tall it stands as drawn now, in cells (what an effect's model part sinks by): its box's, 0 until it is drawn */
	readonly tall: number
	place(at: { x: number; z: number }, facing?: number): void
	remove(): void
}

/** How often a unit's look is asked again what lights it carries (the client's `LIGHTS_ASKED`), in seconds */
const LIGHTS_ASKED = 0.2
/** Where a light's point is found */
const LIGHT_AT = { x: 0, y: 0, z: 0 }

/** A unit or a building as it is drawn */
export interface UnitRecord extends Moving, Acting {
	owner: number
	/** The unit's own matrix in the world, as last placed */
	matrix: Float32Array
	/** Whether it is drawn: not hidden by the fog of war, nor by the game */
	visible: boolean
	hiddenByGame: boolean
	/** The lights its model carries, as last asked (`lamps`): what was wanted, when to ask again, the lamps lit */
	lit?: { key: string; next: number; defs: readonly ModelLightDef[]; handles: LightHandle[] }
	/** Not drawn at its distance: a level of nothing */
	hiddenByLevel?: boolean
	/** How much of it the game says is there (`setAlpha`) */
	alpha: number
	/** The colour laid over it and how much: the game's (`tint`), or a flash's while one plays */
	over: [number, number, number, number]
	/** The colour the game laid over it and how much (`tint`), laid again as a flash is over: none for none */
	tinted?: readonly [number, number, number, number]
	/** A flash as it plays (`UnitsOptions.flash`): its colour, how strong at first, its length and what is left of it */
	flash?: { colour: Rgb; strength: number; time: number; left: number }
	/** What its model's copies carry changed since they were last written */
	overChanged?: boolean
	/** What its parts carry, as last written */
	carried: PartCarried & { team: [number, number, number] }
	parts?: PartsBody
	/** The model its look is drawn with, and its body of it once the model's files are read */
	model?: ModelDef
	body?: ModelBody
	/** Its levels of detail, where it has any beside its full self: as said, the file of each, and the one it is at */
	levels?: { list: readonly UnitLevel[]; files: LevelFile[]; at: number }
	/** What the picker of levels (`UnitsOptions.detail.picker`) has of it: its levels and the one it is drawn at */
	detail?: DetailThing
	/** Its own materials laid over its model's, by name (`setMaterial`): its model with them (`withMaterials`), drawn and baked as one */
	materials?: Record<string, MaterialDef>
	/** Dead and on its way out (`deaths.ts`): none while it lives */
	dying?: UnitDying
	/** How it goes if its construction is called off (`ConstructionLook.cancelled`), as it was told */
	cancelled?: NonNullable<ConstructionLook['cancelled']>
	/** Its going up as it was last drawn, and how it comes up this frame */
	rising?: RisingState
	going?: { motion: string; progress: number; look?: Rising['look']; tall: number }
	/** Something needs its bones: drawn with a skeleton of its own; until when (milliseconds), where it was leased */
	skeletal?: boolean
	skeletalUntil?: number
	/** A game's turns of its bones each frame after the clips (`afterClips`), and its bones as they are handed to it */
	boneTurns?: (bones: LiteBones, dt: number) => void
	bones?: BoneHandle
	/** Until when it counts as struck (milliseconds) */
	struck?: number
	/** 1 right after a worker struck it (a resource whose look sways, `worked`), down to 0 */
	shake?: number
	/** The colour its visual decided for it as last laid (`tintFor`, an illusion's): '' for none */
	decided?: string
	/** The snapshot it was last asked again at */
	refreshed?: number
	/** The style it is outlined in */
	outlined?: Outline
	/** What code said of its model's parts by their names (`setPart`): kept for every body it is drawn with */
	partSay?: Map<string, PartSay>
	/** How much of it is drawn while it is seen through (`seeThrough`), and whether the holes are cut through it */
	through?: number
	holed?: boolean
	/** A prop's stance (`UnitsView.prop`): what it keeps doing, told and not decided */
	stance?: 'idle' | 'walk' | 'sleep'
}

const NOT_LAID: readonly [number, number, number, number] = [0, 0, 0, 0]
/** Blue, over an illusion its side sees for what it is (the client's): `UnitLook.illusion` where the type does not say */
const ILLUSION_TINT: Rgb = [0.45, 0.65, 1]
/** A flash's colour and how much of it this frame, as it is laid */
const FLASH: [number, number, number, number] = [0, 0, 0, 0]
/** The colour laid over an entity: the game's code's, else its type's for an illusion (none for `false`) */
const tintOf = (visual: UnitVisual, entity: EntityView): Rgb | undefined =>
	visual.tintFor?.(entity) ?? (entity.state.components?.[illusion.id] && visual.illusion !== false ? (visual.illusion ?? ILLUSION_TINT) : undefined)
/** Whether a visual decides what an entity looks like from more than its state: asked again every snapshot */
const decidesInCode = (visual: UnitVisual) => !!visual.modelFor || !!visual.tintFor
const WHITE: Rgb = [1, 1, 1]
const PLACED = new Float32Array(16)

/**
 * The units and buildings of a game on the renderer: one record each, placed every frame between the last two
 * snapshots and drawn with its parts or its model
 *
 * @beta
 */
export class UnitsView {
	private readonly records = new Map<number, UnitRecord>()
	private readonly dying: UnitRecord[] = []
	/** The units a flash plays on */
	private readonly flashing: UnitRecord[] = []
	private readonly parts: UnitParts
	private readonly motion: UnitMotion
	private readonly state: GameState
	private readonly options: UnitsOptions
	private readonly visualOf: (entity: EntityView) => UnitVisual | undefined
	private readonly poses?: PoseRows
	private readonly models?: UnitModels
	private readonly bodies?: UnitBodies
	private readonly picks?: UnitPicks
	private readonly marks: UnitMarks
	private readonly stageModels = new StageModels()
	/** How hits feel (`feel.ts`) */
	private readonly feel: LiteUnitFeel
	private readonly renderer: Renderer
	/** The parts of a look that show only while its unit carries something: all a unit with a model keeps of them */
	private readonly carriedParts = new WeakMap<readonly ShapeDef[], ShapeDef[]>()
	/** The clips each model's looks swing and cast with, beside its kinds': baked with them */
	private readonly looksClips = new Map<ModelDef, string[]>()
	/** The units outlined, by id: kept for one drawn anew (another model, another owner) */
	private readonly outlined = new Map<number, Outline>()
	/** The records whose visual decides in code (`decidesInCode`), asked again every snapshot */
	private readonly asked = new Set<UnitRecord>()
	/** The records to ask again this snapshot */
	private readonly asking: UnitRecord[] = []
	/** The snapshots taken in so far: which one a record was last asked again at */
	private syncs = 0
	private stillTurn = 0
	private disposed = false
	/** The rates the units' clips are asked to play at, by who asked (`animationRate`), and all of them multiplied */
	private readonly rates = new Map<string, number>()
	private rateNow = 1
	/** Units stand in the first frame of their loop (a map nobody plays): `still`; or play it where they stand: `idle` */
	unitsStand?: 'still' | 'idle'

	constructor(
		renderer: Renderer,
		options: UnitsOptions
	) {
		this.options = options
		this.state = options.state
		this.renderer = renderer
		this.feel = new LiteUnitFeel(
			options.feel ?? { flash: options.flash },
			{
				state: options.state,
				record: (id) => this.records.get(id),
				flash: (record, colour, strength, time) => this.flashOn(record, colour, strength, time),
				finishWith: (record, clip) => {
					const animator = record.body?.animator
					if (animator && 'has' in animator && !animator.has(clip)) this.replay(record, () => record.body?.animator.finishWith(clip))
					else animator?.finishWith(clip)
				},
				point: (id, name, out, offset) => this.point(id, name, out, offset),
				eye: () => this.renderer.camera.position
			},
			options.feelHost
		)
		this.visualOf = options.visualOf
		const shadows = { ...PART_SHADOWS, ...options.shadows }
		this.parts = new UnitParts(renderer, options.capacity ?? 4096, shadows, options.velocity ?? true, options.holes)
		this.motion = new UnitMotion(options.ground, options.state)
		this.motion.goUp = (record) => this.goUp(record as UnitRecord)
		this.marks = new UnitMarks(this.parts, options.ground)
		if (options.picks) this.picks = new UnitPicks(options.picks)
		if (options.assets) {
			this.poses = new PoseRows(renderer, options.joints ?? 32, options.skeletons ?? 512)
			this.models = new UnitModels(renderer, options.assets, this.poses, {
				skeletons: options.modelCapacity?.skeletons ?? 128,
				copies: options.modelCapacity?.copies ?? 256,
				shadows,
				velocity: options.velocity,
				holes: options.holes
			})
			this.models.extraClips = (def) => this.looksClips.get(def) ?? []
			this.models.onBuilt = options.onModelBuilt
			this.bodies = new UnitBodies(renderer, this.poses, options.baked)
			this.bodies.most = options.baked ? options.baked.most : undefined
			const assets = options.assets
			this.makeCards = () => new EntityCards(renderer, assets, { casts: true })
		}
		for (const entity of options.state.entities.values()) this.add(entity)
	}

	/** A snapshot came in: what it added, removed and said happened */
	sync(changes: StateChanges): void {
		const { records } = this
		const died = new Map<number, DeathEvent>()
		for (const event of changes.events) {
			if (event.type === 'death') died.set(event.id, event as DeathEvent)
			else if (event.type === 'attack') {
				const record = records.get(event.id)
				if (!record) continue
				const weapon = event.weapon ?? 0
				const animator = record.body?.animator
				const clip = attack(record, animator, event.target === undefined ? undefined : this.state.entities.get(event.target), weapon)
				// a clip its copy has not got baked is played with its bones
				if (clip && animator && 'has' in animator && !animator.has(clip)) this.replay(record, () => attack(record, record.body?.animator, undefined, weapon))
				// (its blow sounded by its clip's mark: the audio told before it hears the attack)
				if (record.blow) this.options.claimBlow?.(event.id)
			} else if (event.type === 'attackCancelled') {
				const record = records.get(event.id)
				if (record) attackCancelled(record, record.body?.animator)
			} else if (event.type === 'work' || event.type === 'chop') {
				const record = records.get(event.id)
				if (record) act(record, record.body?.animator, 'work')
				// what was struck, as its look says: sways (a tree), nothing, or the game's own code
				const struck = event.type === 'chop' ? records.get(event.target) : undefined
				const worked = struck && (struck.visual.worked ?? 'sway')
				if (typeof worked === 'function') worked(struck!.entity)
				else if (worked === 'sway') struck!.shake = 1
			} else if (event.type === 'constructionCancelled') {
				const record = records.get(event.id)
				if (record) record.cancelled = record.visual.construction?.cancelled ?? (record.visual.construction ? {} : undefined)
			} else if (event.type === 'windup' || event.type === 'cast') {
				const record = event.id === undefined ? undefined : records.get(event.id)
				if (!record) continue
				const windup = event.type === 'windup' ? event.duration : undefined
				const general = this.options.castLookOf?.(event.ability, { caster: record.entity, level: event.level })
				const animator = record.body?.animator
				const before = record.cast
				const clip = casting(record, animator, event.ability, windup, event.level, this.motion.now, general)
				if (clip && animator && 'has' in animator && !animator.has(clip))
					this.replay(record, () => {
						record.cast = before
						casting(record, record.body?.animator, event.ability, windup, event.level, this.motion.now, general)
					})
			} else if (event.type === 'damage') {
				const record = records.get(event.id)
				if (record) record.struck = performance.now() + STRUCK_HOLD
			}
		}
		// how the hits feel (the flash, the flinch, the hit-stop, the crit clip, the streaks), while the dead are still here
		this.feel.sync(changes)
		for (const entity of changes.removed) this.remove(entity.id, died.get(entity.id))
		for (const entity of changes.added) this.add(entity)
		// what the visual decides from the entity's state, asked again for what has another state now; a visual that
		// decides from more than its state (code for its model or its tint, an illusion's tint) is asked every time
		const { asking } = this
		const stamp = ++this.syncs
		for (const entity of changes.changed) {
			const record = records.get(entity.id)
			if (!record) continue
			record.refreshed = stamp
			asking.push(record)
		}
		for (const record of this.asked) if (record.refreshed !== stamp) asking.push(record)
		// (a copy to go through, as asking again can draw one anew)
		for (let i = 0; i < asking.length; i++) this.refresh(asking[i])
		asking.length = 0
	}

	/** Asks the visual again, now the entity's state came in: another owner, type or model draws it anew, else its tint */
	private refresh(record: UnitRecord): void {
		const { entity } = record
		if (this.records.get(entity.id) !== record) return
		if (record.owner !== entity.owner || this.visualOf(entity) !== record.visual || this.drawnModelOf(record) !== record.model) this.redraw(record)
		else this.tintAsDecided(record)
	}

	/** The colour its visual decides for it (`tintFor`), or its look's for an illusion, laid over it: asked where either says */
	private tintAsDecided(record: UnitRecord): void {
		const { visual, entity } = record
		if (!visual.tintFor && !entity.state.components?.[illusion.id]) return
		const colour = tintOf(visual, entity)
		const key = colour ? colour.join(',') : ''
		if (key === (record.decided ?? '')) return
		record.decided = key
		this.tint(entity.id, colour ?? null)
	}

	/** What was just played on a copy played again on a skeleton of its own: a clip the copy has not got baked */
	private replay(record: UnitRecord, again: () => void): void {
		const { body } = record
		if (!body || !this.bodies) return
		this.lease(record)
		const { place, entity } = record
		this.bodies.choose(body, record.visual, place.x, place.y, place.z, entity.scale, entity.def.radius ?? 0.5, 'skeleton')
		if (body.kind === 'skeleton') again()
	}

	/** The model an entity is drawn with now: its stage's while it goes up, its look's code's, its look's own */
	private modelOf(entity: EntityView, visual: UnitVisual): ModelDef | undefined {
		if (!this.models) return undefined
		const rising = visual.construction?.stages ? risingOf(entity, visual.construction) : undefined
		return this.stageModels.modelOf(rising, visual.model) ?? visual.modelFor?.(entity) ?? visual.model
	}

	/** The model a unit is drawn with now: its visual's, with its own materials laid over it (`setMaterial`) */
	private drawnModelOf(record: UnitRecord): ModelDef | undefined {
		const model = this.modelOf(record.entity, record.visual)
		return model && withMaterials(this.mergedAs(model), record.materials)
	}

	/**
	 * A model as the game's word on merging its parts has it (`merge`, `GameView.units.merge`) where the model says
	 * nothing (`ModelDef.merge` has the last word): one def for each, the same each time
	 */
	private mergedAs(model: ModelDef): ModelDef {
		const merge = this.options.merge
		if (merge === undefined || model.merge !== undefined) return model
		let made = this.merged.get(model)
		if (!made) this.merged.set(model, (made = { ...model, merge }))
		return made
	}
	private readonly merged = new WeakMap<ModelDef, ModelDef>()

	private add(entity: EntityView, own?: UnitVisual, materials?: Record<string, MaterialDef>): void {
		// what just stands there (a tree, a mine) is the statics'
		if ((entity.isResource ? !this.options.resources : this.options.units === false) || this.records.has(entity.id)) return
		const visual = own ?? this.visualOf(entity)
		if (!visual) return
		const team = this.state.player(entity.likeness?.owner ?? entity.owner).color
		const record: UnitRecord = {
			entity,
			visual,
			owner: entity.owner,
			place: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1 },
			matrix: new Float32Array(16),
			animated: false,
			visible: false,
			hiddenByGame: false,
			alpha: 1,
			over: [0, 0, 0, 0],
			carried: { team: [team[0], team[1], team[2]], share: 1, over: NOT_LAID },
			speed: 0,
			lunge: 0,
			thrown: 0,
			altitude: visual.altitude ?? 0,
			lift: 0
		}
		this.records.set(entity.id, record)
		if (decidesInCode(visual)) this.asked.add(record)
		record.outlined = this.outlined.get(entity.id)
		record.materials = materials
		const model = this.drawnModelOf(record)
		record.model = model
		// (the clips its looks swing and cast with are baked with its kinds': said before its model is read)
		if (model && !this.looksClips.has(model)) this.looksClips.set(model, clipsOfLook(visual, Object.values(visual.casts ?? {})))
		const loaded = model && this.models!.loaded(model)
		if (loaded) this.dress(record, loaded)
		else {
			if (visual.shapes.length) record.parts = this.parts.body(visual.shapes)
			if (record.parts && record.outlined) this.parts.outline(record.parts, record.outlined, entity.id)
			// its model's files read: every unit of it still drawn by its parts takes its body
			if (model && !this.models!.missing(model))
				this.models!.load(model).then(
					(made) => {
						const now = this.records.get(entity.id)
						if (!this.disposed && now === record && !record.body) this.dress(record, made)
					},
					(error) => clientLog.warn('models', `The model ${model.src} could not be drawn: its units keep their parts`, { error: errorFields(error) })
				)
		}
		this.tintAsDecided(record)
	}

	/** A unit takes its model's body: its parts go, but for what it carries */
	private dress(record: UnitRecord, model: UnitModel): void {
		const { visual, entity } = record
		if (record.parts) this.parts.stand(record.parts, false, undefined, record.parts.variant)
		let carried = this.carriedParts.get(visual.shapes)
		if (!carried) this.carriedParts.set(visual.shapes, (carried = visual.shapes.filter((part) => part.carrying)))
		record.parts = carried.length ? this.parts.body(carried) : undefined
		const def = record.model!
		const body = this.bodies!.body(model, def)
		record.body = body
		if (record.outlined) {
			if (record.parts) this.parts.outline(record.parts, record.outlined, entity.id)
			this.bodies!.outline(body, record.outlined, entity.id)
		}
		record.animated = true
		body.onMark = (mark, clip) => this.reached(record, mark, clip)
		body.animator.onMark = body.onMark
		// its levels of detail: the picker's (`WorldDetail`: as everything says, worked out again as it is told), else its
		// look's own, else the game's and the map's for it, else its model's
		record.detail?.untrack()
		record.detail = undefined
		const picker = this.options.detail?.picker
		if (picker) {
			record.levels = undefined
			record.detail = picker.track(this.detailTarget(record, def))
		} else {
			const said = (visual.detail as readonly UnitLevel[] | undefined) ?? this.options.detail?.levels?.(entity, def) ?? (def.detail as readonly UnitLevel[] | undefined)
			record.levels = said && said.length > 1 ? { list: said, files: levelFiles(def.src, said as Parameters<typeof levelFiles>[1], this.options.assets?.levelsOf?.(def.src)), at: 0 } : undefined
		}
		// (drawn from where it stands at once: its copies stood the next time it is placed)
		record.visible = false
		record.rising = undefined
	}

	/** A unit as the picker of levels has it (`DetailTarget`): its kind, its model and its levels, where it stands, what holds it */
	private detailTarget(record: UnitRecord, def: ModelDef): DetailTarget {
		const { entity, visual } = record
		const height = (visual.height || 1) * entity.scale
		return {
			kind: entity.isUnit ? 'unit' : entity.isResource ? 'tree' : 'building',
			model: def.src,
			full: def,
			entity,
			x: record.place.x,
			y: record.place.y + height / 2,
			z: record.place.z,
			height,
			modelLevels: def.detail as readonly DetailLevel[] | undefined,
			ownLevels: visual.detail as readonly DetailLevel[] | undefined,
			// (every level: one whose file is not read yet, a picture not made, is drawn at the finer before it here, `level`)
			can: () => true,
			// at full while it casts, and for a second after a blow; as it is while it dies. One on a skeleton of its own (a
			// clip of the game's) is at its level, its clip going on, but where its levels have its crowd's (`baked`), as the
			// client's `bakedDriven`
			hold: () => {
				const hold = this.holdOf(record, performance.now())
				if (hold !== 'skeleton') return hold
				return record.detail?.levels.some((level) => level.draw === 'baked') ? 'full' : undefined
			}
		}
	}

	/**
	 * A unit's levels as the picker has them now, where it stands now: its files worked out again where its levels
	 * changed (`client.detail.relevel`, another look, the map's say), none where it has but its full self
	 */
	private followDetail(record: UnitRecord, thing: DetailThing): void {
		const target = thing.target
		const height = target.height
		target.x = record.place.x
		target.y = record.place.y + height / 2
		target.z = record.place.z
		const list = thing.levels as readonly UnitLevel[]
		if (record.levels?.list === list) return
		if (list.length <= 1) {
			if (record.levels && record.body) this.bodies!.atLevel(record.body, 0)
			record.levels = undefined
			return
		}
		const src = record.model!.src
		record.levels = { list, files: levelFiles(src, list as Parameters<typeof levelFiles>[1], this.options.assets?.levelsOf?.(src)), at: record.levels?.at ?? 0 }
	}

	/** A mark of a clip a unit plays is reached: told, the blow of its swing said once */
	private reached(record: UnitRecord, mark: string, clip: string): void {
		const blow = mark === 'hit' && !!record.blow
		if (mark === 'hit') record.blow = false
		this.options.onMark?.(record.entity.id, mark, clip, blow)
	}

	private remove(id: number, death?: DeathEvent): void {
		const record = this.records.get(id)
		if (!record) return
		this.records.delete(id)
		this.unlight(record)
		this.materialsAsked.delete(id)
		this.asked.delete(record)
		this.marks.forget(record)
		this.picks?.remove(id)
		// (gone from the game: its outline with it, whatever is left of it to see)
		if (this.outlined.delete(id)) this.mark(record, undefined)
		if (!death || !record.visible) {
			this.drop(record)
			return
		}
		const { entity, visual, body } = record
		// a resource (a tree, a mine) as the client's statics: felled over, sunk, or gone at once; no clip
		if (entity.isResource) {
			const felled = beginResourceDeath(record, death, this.options.deathFor)
			// broken into what it is made of: gone in pieces that fly
			if (felled?.pieces) {
				const { x, z } = record.place
				this.debrisOf().burst({ x, z }, felled.pieces, { from: death.from, strength: felled.look.strength, height: visual.height })
				this.drop(record)
			} else if (!felled) this.drop(record)
			else {
				record.dying = felled
				this.dying.push(record)
			}
			return
		}
		const look = cancelledLook(record.cancelled, visual, entity, death) ?? deathLookOf(visual, entity, death, this.options.deathFor)
		// broken into pieces of itself (`shatter`, a building's collapse that crumbles or explodes) and of what it is made
		// of (`debris`): gone at once in them, as the client's (TODO(effects): its effects, its sound, the mark under its
		// body, the dust, what is left)
		const collapse = look.collapse && (typeof look.collapse === 'string' ? look.collapse : look.collapse.look)
		const breaks = !entity.isUnit && (collapse === 'crumble' || collapse === 'explode')
		const pieces = look.shatter ?? (breaks ? ((typeof look.collapse === 'object' ? look.collapse.pieces : undefined) ?? (collapse === 'explode' ? 32 : 24)) : 0)
		const shatters = !look.keep && pieces > 0 && !!body && !!this.models
		if ((look.debris?.length || shatters) && !look.keep) {
			const strength = look.strength ?? (collapse === 'explode' ? 2.5 : breaks || collapse === 'crumble' ? 0.4 : undefined)
			const { x, z } = record.place
			if (look.debris?.length) this.debrisOf().burst({ x, z }, look.debris, { from: death.from, strength, height: visual.height * 0.8 })
			if (!shatters) {
				this.drop(record)
				return
			}
			// it stands, still, until it is cut (its file read again the first time: a few frames), then is gone in its pieces
			record.dying = { time: 0, look, kept: true, way: entity.isUnit ? 'body' : 'collapse', share: 1 }
			this.dying.push(record)
			void this.shatter(record, pieces, { from: death.from, strength }).finally(() => {
				const at = this.dying.indexOf(record)
				if (at < 0) return
				this.dying.splice(at, 1)
				this.drop(record)
			})
			return
		}
		const dying = beginDeath(record, look, !!body, death)
		if (!dying) {
			this.drop(record)
			return
		}
		record.dying = dying
		if (body && !dying.kept) {
			// its death clip: on its bones where its copy has not got the look's own baked
			const clip = look.clip
			if (clip && 'has' in body.animator && !body.animator.has(clip)) this.lease(record)
			if (record.skeletal) this.bodies!.choose(body, visual, record.place.x, record.place.y, record.place.z, entity.scale, entity.def.radius ?? 0.5, 'skeleton')
			body.animator.play('death', undefined, undefined, clip)
		}
		this.dying.push(record)
	}

	/** The last change of its own materials asked of each unit, and its materials as asked: one asked again while the one before loads is the one drawn */
	private readonly materialsAsked = new Map<number, { asked: number; materials: Record<string, MaterialDef> | undefined }>()

	/**
	 * The parts of a unit's model by their names, where its model is kept in parts (its look's `ModelDef.merge: false`,
	 * or the game's `units.merge`): what code may hide or recolour alone (`setPart`, the client's
	 * `UnitModels.model(id).meshes` by name). None where it is merged, or not drawn yet
	 */
	partsOf(id: number): string[] {
		const pieces = this.records.get(id)?.body?.model.pieces ?? []
		return [...new Set(pieces.map((piece) => piece.part).filter((part): part is string => part !== undefined))]
	}

	/**
	 * A part of a unit's model, by its name (`partsOf`), hidden or shown, or recoloured (its colour times `tint`), alone,
	 * as code hid or recoloured one of the client's meshes; `undefined` gives it back as its model draws it. Kept as the
	 * unit is drawn again (another level, its own skeleton or its crowd's). Whether its model has such a part
	 */
	setPart(id: number, name: string, say: PartSay | undefined): boolean {
		const record = this.records.get(id)
		if (!record) return false
		const said = (record.partSay ??= new Map())
		if (say && (say.hidden || say.tint)) said.set(name, { hidden: say.hidden, tint: say.tint && [say.tint[0], say.tint[1], say.tint[2]] })
		else said.delete(name)
		if (record.body) record.body.partsChanged = true
		return this.partsOf(id).includes(name)
	}

	/**
	 * Lays a material over one of a unit's model's for it alone, by its name in the file (`'*'`: every one): a colour, a
	 * picture, what shines (`MaterialDef`, as a look's `ModelDef.material` says them for every copy); `null` takes it
	 * off. Its own copy up close and its baked copies alike: its model with them (`withMaterials`, another model, a
	 * crowd of its own far off), drawn once that is read, what it was doing going on. Undone as it is drawn anew for
	 * another reason (another look, another owner), as the client's (`kit.setMaterial`)
	 */
	setMaterial(id: number, name: string, def: MaterialDef | null): void {
		const record = this.records.get(id)
		if (!record || record.dying) return
		const waiting = this.materialsAsked.get(id)
		const materials: Record<string, MaterialDef> = { ...(waiting ? waiting.materials : record.materials) }
		if (def) materials[name] = def
		else delete materials[name]
		const now = Object.keys(materials).length ? materials : undefined
		const asked = (waiting?.asked ?? 0) + 1
		this.materialsAsked.set(id, { asked, materials: now })
		const base = this.modelOf(record.entity, record.visual)
		const model = base && withMaterials(base, now)
		const draw = () => {
			if (this.disposed || this.materialsAsked.get(id)?.asked !== asked || this.records.get(id) !== record) return
			this.materialsAsked.delete(id)
			const state = record.body?.animator.state()
			this.redraw(record, now)
			const body = this.records.get(id)?.body
			if (state && body) body.animator.resume(state as never)
		}
		if (!model || !this.models || this.models.loaded(model)) draw()
		else this.models.load(model).then(draw, draw)
	}

	/**
	 * How the types whose looks say nothing of it are baked (`UnitsOptions.baked`, the game's `kit.looks.baked`), changed
	 * as the game runs: units drawn from now on (and those that change how they are drawn) go by it
	 */
	get baked(): false | { near?: number; most?: number } | undefined {
		return this.bodies?.game as false | { near?: number; most?: number } | undefined
	}
	set baked(baked: false | { near?: number; most?: number } | undefined) {
		if (!this.bodies) return
		this.bodies.game = baked
		this.bodies.most = baked ? baked.most : undefined
	}

	/**
	 * What unit types look like changed (`client.looks.set`): every unit whose look is another now drawn anew with it,
	 * its levels as its new look says
	 */
	redrawLooks(): void {
		for (const record of [...this.records.values()]) if (!record.dying) this.refresh(record)
	}

	/** Draws a unit anew (its own materials as given: none where left out, as the client's dressing anew) */
	private redraw(record: UnitRecord, materials?: Record<string, MaterialDef>): void {
		const { entity } = record
		this.records.delete(entity.id)
		this.asked.delete(record)
		this.marks.forget(record)
		this.picks?.remove(entity.id)
		this.drop(record)
		this.add(entity, undefined, materials)
	}

	/** A record out of its batches */
	private drop(record: UnitRecord): void {
		record.detail?.untrack()
		record.detail = undefined
		this.cards?.hide(record.entity.id)
		if (record.parts) this.parts.stand(record.parts, false, undefined, record.parts.variant)
		if (record.body) this.bodies!.drop(record.body)
		record.body = undefined
		record.visible = false
	}

	/** A record out of sight for now (the fog of war, the game, its distance): out of its batches, what it is kept */
	private unshow(record: UnitRecord): void {
		this.cards?.hide(record.entity.id)
		if (record.parts) this.parts.stand(record.parts, false, undefined, record.parts.variant)
		if (record.body) this.bodies!.leave(record.body)
		this.picks?.hide(record.entity.id)
		record.visible = false
	}

	/** The record of an entity, living or dying */
	private find(id: number): UnitRecord | undefined {
		return this.records.get(id) ?? this.dying.find((record) => record.entity.id === id)
	}

	/**
	 * Outlines a unit in a style of the renderer's (`renderer.outlines.style`), or no longer (`undefined`): every
	 * copy it is drawn with is marked as one thing, by its id (its parts, its model's pieces and what its hands hold),
	 * and marked again wherever its copies stand after: a part that comes and goes, a skeleton given or taken, another
	 * level, another variant, a model read later. The flag and the ball over it are not of its shape. A unit of
	 * parts is outlined too (the client's line took a model's own meshes alone)
	 */
	outline(id: number, style: Outline | undefined): void {
		if (style) this.outlined.set(id, style)
		else this.outlined.delete(id)
		const record = this.records.get(id)
		if (record) this.mark(record, style)
	}

	/** Whether a unit is outlined, and in which style */
	outlineOf(id: number): Outline | undefined {
		return this.outlined.get(id)
	}

	private mark(record: UnitRecord, style: Outline | undefined): void {
		record.outlined = style
		if (record.parts) this.parts.outline(record.parts, style, record.entity.id)
		if (record.body) this.bodies!.outline(record.body, style, record.entity.id)
	}

	/**
	 * How far into the night it is, 0 by day to 1 once the lamps are fully up (the client's `nightOf`): what a model
	 * whose look glows by the hour glows with
	 */
	set night(night: number) {
		if (this.models) this.models.night = night
	}

	/** Every unit in its owner's colour as it is now: the player chose other colours */
	recolor(): void {
		for (const record of this.records.values()) {
			const team = this.state.player(record.entity.likeness?.owner ?? record.entity.owner).color
			record.carried.team[0] = team[0]
			record.carried.team[1] = team[1]
			record.carried.team[2] = team[2]
			record.overChanged = true
			if (record.parts) this.parts.carry(record.parts, record.carried)
			this.marks.recolor(record, team)
		}
	}

	/** A colour laid over a unit (`kit.tint`): null for none. `amount`: how much of it (the client's 0.45) */
	tint(id: number, colour: Rgb | null, amount = 0.45): void {
		const record = this.find(id)
		if (!record) return
		record.tinted = colour ? [colour[0], colour[1], colour[2], amount] : undefined
		// (under a flash: laid as it ends)
		if (!record.flash) this.lay(record, record.tinted)
	}

	/** What is laid over a unit's copies and parts now: a colour and how much of it, or nothing */
	private lay(record: UnitRecord, over: readonly [number, number, number, number] | undefined): void {
		record.over[0] = over?.[0] ?? 0
		record.over[1] = over?.[1] ?? 0
		record.over[2] = over?.[2] ?? 0
		record.over[3] = over?.[3] ?? 0
		record.carried.over = over ? record.over : NOT_LAID
		record.overChanged = true
		if (record.parts) this.parts.carry(record.parts, record.carried)
	}

	/** A colour laid over a unit hit, fading over `time` seconds (the client's `UnitFeel.flash`): the feel's, stronger and warmer for a critical strike */
	private flashOn(record: UnitRecord, colour: Rgb, strength: number, time: number): void {
		if (!(strength > 0) || !(time > 0)) return
		if (!record.flash) this.flashing.push(record)
		record.flash = { colour, strength, time, left: time }
	}

	/** The flashes faded a frame on, the colour the game laid over each laid again as its flash ends */
	private fadeFlashes(dt: number): void {
		const { flashing } = this
		for (let i = flashing.length - 1; i >= 0; i--) {
			const record = flashing[i]
			const flash = record.flash!
			flash.left -= dt
			if (flash.left <= 0) {
				record.flash = undefined
				flashing.splice(i, 1)
				this.lay(record, record.tinted)
				continue
			}
			FLASH[0] = flash.colour[0]
			FLASH[1] = flash.colour[1]
			FLASH[2] = flash.colour[2]
			FLASH[3] = (flash.strength * flash.left) / flash.time
			this.lay(record, FLASH)
		}
	}

	/** How much of a unit is there (`kit.setAlpha`): less than all of it is dithered */
	setAlpha(id: number, alpha: number): void {
		const record = this.find(id)
		if (record) record.alpha = alpha
	}

	/**
	 * How much of a unit or a building is drawn while it stands in the way of what is seen through it
	 * (`seeThrough.ts`): 1 whole. Less is the `dither` variant, for as long as it is less and no longer; `hole`, in
	 * front of a unit cut round (`cutout`), the `hole` variant, the holes cut through it
	 */
	seeThrough(id: number, share: number, hole = false): void {
		const record = this.find(id)
		if (!record) return
		record.through = share
		record.holed = hole
	}

	/** Hidden or shown by the game (`kit.hide`) */
	hide(id: number, hidden: boolean): void {
		const record = this.find(id)
		if (record) record.hiddenByGame = hidden
	}

	/** The game lets go of a death it kept (`DeathLook` `keep`, `kit.letGo`) */
	letGo(id: number): void {
		const index = this.dying.findIndex((record) => record.entity.id === id)
		if (index < 0) return
		this.drop(this.dying[index])
		this.dying.splice(index, 1)
	}

	/**
	 * Plays a clip of the game's on a unit (`kit.playClip`), by its name in its model's files: on its own skeleton,
	 * which it is given for it. False where it is not drawn by a model, or its model has no such clip
	 */
	playClip(id: number, clip: string, options?: ClipOptions): boolean {
		const record = this.records.get(id)
		const body = record?.body
		if (!record || !body || !this.bodies) return false
		this.lease(record)
		const { place, entity } = record
		this.bodies.choose(body, record.visual, place.x, place.y, place.z, entity.scale, entity.def.radius ?? 0.5, 'skeleton')
		return body.animator.playClip(clip, options)
	}

	/** A clip of the game's held on a unit is let go of: it plays out (`Animator.release`) */
	releaseClip(id: number): void {
		this.records.get(id)?.body?.animator.release()
	}

	/** A clip of the game's on a unit stopped at once. False where it played none */
	stopClip(id: number): boolean {
		return this.records.get(id)?.body?.animator.stopClip() ?? false
	}

	/** The clips a unit's model can play, by name */
	clipsOf(id: number): string[] {
		return this.records.get(id)?.body?.animator.clips ?? []
	}

	/** Seconds its attack's clip takes at its own pace, where a clip of its model marks its blow: nothing otherwise */
	swing(id: number): number | undefined {
		const record = this.records.get(id)
		const marked = Object.values(record?.model?.clips ?? {}).some((each) => each.marks?.some((one) => one.name === 'hit'))
		return marked ? (record?.body?.animator.seconds('attack') ?? 0) : undefined
	}

	/** Seconds from now to each mark still to come in what a unit does once, by name */
	marksOf(id: number): Record<string, number> {
		return this.records.get(id)?.body?.animator.pendingMarks() ?? {}
	}

	/**
	 * A model placed for a cinematic alone (the client's `placeProp`, `Stage.prop`): no entity of the game's, drawn as a
	 * unit of the model is (on a skeleton of its own throughout, its clips by the units' `Animator`), on the ground at a
	 * spot, turned and sized; standing, walking at the pace it is moved by the model's stride, or asleep (`play` of
	 * `idle`, `walk`, `sleep` looped), or playing a clip of its model blended, its marks told (`'hit'`: where its blow
	 * lands). Once its model is read; none where the units draw no models, or the model could not be read
	 */
	async prop(model: ModelDef, at: { x: number; z: number }, options: { facing?: number; scale?: number; clip?: string; loop?: boolean } = {}): Promise<LiteProp | undefined> {
		const { models } = this
		if (!models || this.disposed) return undefined
		const loaded = await models.load(model).catch((error: unknown) => {
			clientLog.warn('models', `The prop ${model.src} could not be drawn`, { error: errorFields(error) })
			return undefined
		})
		if (!loaded || this.disposed) return undefined
		const id = --this.propIds
		const pos = { x: at.x, z: at.z }
		const facing = options.facing ?? 0
		// (what the units' view reads of an entity: where, which way, how big, and nothing of the game's)
		const entity = {
			id,
			pos,
			prevPos: pos,
			facing,
			prevFacing: facing,
			owner: 0,
			scale: options.scale ?? 1,
			state: { id, type: 'prop', owner: 0, x: at.x, z: at.z, facing },
			def: { stats: {}, radius: 0.5 },
			hidden: false,
			isResource: false,
			isUnit: false,
			at: (_alpha: number, out: { x: number; z: number }) => ((out.x = pos.x), (out.z = pos.z), out)
		}
		this.add(entity as unknown as EntityView, { shapes: [], model } as unknown as UnitVisual)
		// (none where the units are a game's own: `units: false`)
		const record = this.records.get(id)
		if (!record) return undefined
		record.skeletal = true
		record.skeletalUntil = Infinity
		const stances = new Set(['idle', 'walk', 'sleep'])
		record.stance = 'idle'
		const play = (clip: string, loop = true, clipOptions: Omit<ClipOptions, 'marks' | 'loop'> & { marks?: { at: number | 'hit'; run: () => void }[] } = {}): boolean => {
			const animator = record.body?.animator
			if (!animator) return false
			// a stance kept up as a unit's is (walking as it is moved), where the model has no clip of that name
			if (stances.has(clip) && loop && !animator.clips.includes(clip)) {
				animator.release()
				record.stance = clip as 'idle' | 'walk' | 'sleep'
				return true
			}
			const marks = clipOptions.marks?.map((mark) => ({ at: mark.at === 'hit' ? hitAtOf(model, clip) : mark.at, run: mark.run }))
			return this.playClip(id, clip, { ...clipOptions, loop, marks })
		}
		if (options.clip) play(options.clip, options.loop ?? true)
		const boxOfProp = () => this.boxOf(id)
		const place = (to: { x: number; z: number }, turned?: number) => {
			pos.x = to.x
			pos.z = to.z
			if (turned !== undefined) entity.facing = entity.prevFacing = turned
		}
		return {
			id,
			root: {
				position: {
					get x() {
						return pos.x
					},
					set x(x: number) {
						pos.x = x
					},
					get y() {
						return record.place.y
					},
					// (raised off the ground by so much: a ghost rising, the client's \`root.position.y\`)
					set y(y: number) {
						record.raised = Math.max(0, (record.raised ?? 0) + y - record.place.y)
					},
					get z() {
						return pos.z
					},
					set z(z: number) {
						pos.z = z
					},
					set: (x: number, _y: number, z: number) => place({ x, z })
				},
				rotation: {
					get y() {
						return entity.facing
					},
					set y(y: number) {
						entity.facing = entity.prevFacing = y
					}
				}
			},
			play,
			get clips() {
				return record.body?.animator.clips ?? []
			},
			hold: () => record.body?.animator.hold(Number.MAX_VALUE),
			get scale() {
				return entity.scale
			},
			set scale(scale: number) {
				entity.scale = scale
			},
			get alpha() {
				return record.alpha
			},
			set alpha(alpha: number) {
				record.alpha = alpha
			},
			get visible() {
				return !record.hiddenByGame
			},
			get under() {
				return record.under ?? 0
			},
			set under(depth: number) {
				record.under = Math.max(0, depth)
			},
			set visible(visible: boolean) {
				record.hiddenByGame = !visible
			},
			get tall() {
				const box = boxOfProp()
				return box ? box.max[1] - box.min[1] : 0
			},
			place,
			remove: () => this.remove(id)
		}
	}
	/** The ids of props, below every entity's */
	private propIds = -1_000_000

	/**
	 * Turns a unit's bones in code each frame once its clips have posed them, before its pose is drawn (Babylon's
	 * `scene.onAfterAnimationsObservable` with the model's nodes, `kit.model(id)`): `turn` is handed its bones
	 * (`LiteBones`: find a node, where it is, turn it about a way of the world) and the frame's seconds. A turn is laid
	 * over the clips' pose of the frame, not the last frame's turns. The unit is drawn on a skeleton of its own while it
	 * is turned. Until what it gives back is called (one turn a unit: another asked takes its place)
	 */
	afterClips(id: number, turn: (bones: LiteBones, dt: number) => void): () => void {
		const record = this.find(id)
		if (!record) return () => {}
		record.boneTurns = turn
		record.skeletal = true
		record.skeletalUntil = Infinity
		const { body } = record
		if (body && this.bodies) {
			const { place, entity } = record
			this.bodies.choose(body, record.visual, place.x, place.y, place.z, entity.scale, entity.def.radius ?? 0.5, 'skeleton')
		}
		return () => {
			if (record.boneTurns !== turn) return
			record.boneTurns = undefined
			record.bones = undefined
			record.skeletalUntil = performance.now() + SKELETON_LEASE
			record.body?.skeleton?.turning(false)
		}
	}

	/** The turns of a unit's bones of the game's, as the bodies' pose step runs them: none where nothing turns them */
	private turnsOf(record: UnitRecord): ((skeleton: Skeleton, dt: number) => void) | undefined {
		const turn = record.boneTurns
		const body = record.body
		if (!turn || !body) return undefined
		return (skeleton, dt) => {
			if (record.bones?.skeleton !== skeleton) record.bones = new BoneHandle(skeleton, body.matrix)
			const bones = record.bones
			bones.facing = record.place.yaw
			try {
				turn(bones, dt)
			} catch (error) {
				// (said once: the game's turns let go of, the clips' pose drawn)
				clientLog.error('units', `The turns of the bones of ${record.entity.id} threw: they are let go of`, { error: errorFields(error) })
				record.boneTurns = undefined
				skeleton.turning(false)
			}
		}
	}

	/** Draws a unit with a skeleton of its own for a while (`SKELETON_LEASE`): something needs its bones exactly */
	ownSkeleton(id: number): void {
		const record = this.find(id)
		if (record) this.lease(record)
	}

	private lease(record: UnitRecord): void {
		record.skeletal = true
		record.skeletalUntil = performance.now() + SKELETON_LEASE
	}

	/**
	 * Where a place of a unit's model is in the world now (`kit.point`): a point its model declares (`ModelDef.points`),
	 * else a node of its file by that name (`handslot.r`), as the pose it is drawn in has it, a skeleton's or a baked
	 * copy's frame. Nothing for one not drawn, with no model, or with no such place
	 */
	point(
		id: number,
		name: string,
		out: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 },
		offset?: readonly [number, number, number]
	): { x: number; y: number; z: number } | undefined {
		const record = this.find(id)
		if (!record?.visible || !record.body) return undefined
		return this.bodies!.point(record.body, name, out, offset) ? out : undefined
	}

	/** Where an entity is drawn right now */
	drawn(id: number): { x: number; y: number; z: number; visible: boolean } | undefined {
		const record = this.records.get(id)
		return record && { x: record.place.x, y: record.place.y, z: record.place.z, visible: record.visible }
	}

	/** How far above where it stands an entity is drawn right now: thrown up, or on a leap */
	liftOf(id: number): number {
		return this.records.get(id)?.lift ?? 0
	}

	/**
	 * The box an entity is drawn in now, in the world, its sides along the world's axes (the client's `drawnBox`):
	 * around the box it is picked by, which is turned as it stands. Nothing for one that is not drawn
	 */
	boxOf(id: number): { min: [number, number, number]; max: [number, number, number] } | undefined {
		const record = this.records.get(id)
		if (!record?.visible || !this.localBox(record, UnitBodies.BOX)) return undefined
		const box = UnitBodies.BOX
		const min: [number, number, number] = [Infinity, Infinity, Infinity]
		const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
		const m = record.matrix
		for (let corner = 0; corner < 8; corner++) {
			const x = box[corner & 1 ? 3 : 0]
			const y = box[corner & 2 ? 4 : 1]
			const z = box[corner & 4 ? 5 : 2]
			for (let axis = 0; axis < 3; axis++) {
				const value = x * m[axis] + y * m[4 + axis] + z * m[8 + axis] + m[12 + axis]
				if (value < min[axis]) min[axis] = value
				if (value > max[axis]) max[axis] = value
			}
		}
		return { min, max }
	}

	/**
	 * The box a unit is drawn in now, in its own space (under its matrix): round its model's joints as posed, or
	 * round its parts; as tall as its look says, at least. False where it has neither
	 */
	private localBox(record: UnitRecord, out: Float32Array): boolean {
		const { body, place } = record
		if (body) {
			if (!this.bodies!.localBox(body, place.sx, out)) return false
		} else {
			const box = record.parts?.look.box
			if (!box) return false
			out.set(box)
		}
		// as tall as its look says, at least: a hat or a helmet above its head's joint
		out[4] = Math.max(out[4], (record.visual.height + (record.visual.altitude ?? 0)) / (Math.abs(place.sy) || 1))
		return true
	}

	/** How a building goes up this frame, on its placement (`UnitMotion.place` asks, before the look's own pose) */
	private goUp(record: UnitRecord): void {
		const { entity, visual, place, body } = record
		record.going = undefined
		const rising = risingOf(entity, visual.construction)
		if (!rising) {
			if (record.rising) {
				// done going up: every node drawn, its clip let go of
				if (body) {
					this.bodies!.show(body, undefined)
					this.bodies!.unscrub(body)
				}
				record.rising = undefined
			}
			const progress = entity.construction
			if (progress === undefined) return
			// no look of its own: grown from a fifth of its height, unless how it moves says another way
			const going = visual.motion?.construction ?? 'grow'
			if (going === 'grow') place.sy *= 0.2 + 0.8 * progress
			else if (typeof going === 'function') going(progress, place)
			else if (going === 'reveal') record.going = { motion: going, progress, tall: visual.height * place.sy }
			return
		}
		const { look, progress, upgrade } = rising
		if (!record.rising || record.rising.upgrade !== upgrade) record.rising = { stage: -1, upgrade }
		const state = record.rising
		const stage = stageAt(look, progress)
		if (stage !== state.stage) {
			// each stage begun since the last frame is told as it begins
			if (this.options.onStage) for (let i = Math.max(state.stage + 1, 0); i <= stage; i++) this.options.onStage(entity.id, look.stages![i], upgrade)
			state.stage = stage
			if (body && look.stages?.some((each) => each.show?.length || each.hide?.length)) this.bodies!.show(body, stageNodes(look, stage))
		}
		// how tall it stands, from what it is drawn with, measured once: what it rises by and is revealed over
		state.tall ??= body ? Math.max(0.5, this.bodies!.tall(body) * entity.scale) : visual.height * entity.scale
		const motion = look.motion ?? (upgrade ? 'none' : 'grow')
		if (motion === 'grow') place.sy *= 0.2 + 0.8 * progress
		else if (motion === 'rise') place.y -= state.tall * (1 - progress)
		record.going = { motion, progress, look, tall: state.tall }
	}

	/** The variant of the shaders a unit is drawn by now, and what its copies carry for it */
	private variantOf(record: UnitRecord): string {
		const { entity, carried, going } = record
		let share = record.alpha * (entity.unseen ? UNSEEN_SHARE : 1) * (record.dying?.share ?? 1) * (record.through ?? 1)
		let variant = ''
		carried.reveal = undefined
		if (going?.motion === 'fade') share *= 0.15 + 0.85 * going.progress
		else if (going?.motion === 'reveal') {
			// cut from a little under its foot to a little over its head as it goes up (`UnitConstruction.reveal`)
			carried.reveal = {
				height: record.place.y - 0.05 + (going.tall + 0.1) * going.progress,
				edge: going.look?.revealEdge ?? REVEAL_EDGE,
				colour: going.look?.revealColor ?? REVEAL_COLOUR
			}
			variant = 'reveal'
		}
		carried.share = share
		if (record.holed) variant = variant ? `dither hole ${variant}` : 'dither hole'
		else if (share < 1) variant = variant ? `dither ${variant}` : 'dither'
		return variant
	}

	/** What holds a unit as it is drawn, whatever its distance says (`BodyHold`) */
	private holdOf(record: UnitRecord, now: number): BodyHold {
		if (record.dying) return record.skeletal ? 'skeleton' : 'level'
		if (record.skeletal) {
			// (a clip of the game's still playing keeps its bones: the client lets them go when the lease is up)
			if (record.skeletalUntil !== undefined && now > record.skeletalUntil && !(record.body && 'playingClip' in record.body.animator && record.body.animator.playingClip)) {
				record.skeletal = false
				record.skeletalUntil = undefined
			} else return 'skeleton'
		}
		// a clip along with its progress, its nodes shown by stage: its bones
		if (record.rising && risesPosed(risingOf(record.entity, record.visual.construction))) return 'skeleton'
		// at full while it casts, and for a second after a blow, where its hit shows
		if ((record.cast && this.motion.now < record.cast.until) || (record.struck !== undefined && now < record.struck)) return 'full'
		return undefined
	}

	/**
	 * The level of its model a unit is drawn at now, by its distance: the last that applies, held a fifth nearer once
	 * at it; a level whose file is not read yet, a picture, another model wholly, the finer before it. False where
	 * it is not drawn at all (a level of nothing)
	 */
	private level(record: UnitRecord, body: ModelBody, hold: BodyHold): boolean | 'card' {
		const levels = record.levels!
		const { list, files } = levels
		const bodies = this.bodies!
		const { place } = record
		const thing = record.detail
		const picked = thing
			? Math.min(thing.level, list.length - 1)
			: hold === 'level'
				? levels.at
				: hold
					? 0
					: pickLevel(list as Parameters<typeof pickLevel>[0], levels.at, bodies.distance(place.x, place.y, place.z), this.options.detail?.scale ?? 1)
		levels.at = picked
		if (isNone(list[picked] as Parameters<typeof isNone>[0])) return false
		// a picture's level: its card, once its picture is made (the finer level till then); not for a model lying on its
		// back (`up: 'z'`), nor one tinted, which a picture takes no colour of (the client's statics: its lightest model)
		if (files[picked] === PICTURE && this.makeCards && record.model && record.model.up !== 'z' && !record.over[3] && this.cardsOf().ready(record.model.src)) return 'card'
		const drawnAt = (index: number): number => {
			for (let at = index; at > 0; at--) {
				const file = files[at]
				if (file === '') return 0
				if (file === null || file === PICTURE || typeof list[at].draw === 'object') continue
				const read = body.model.level(file)
				if (read !== undefined) return read
			}
			return 0
		}
		const casts = thing ? Math.min(thing.shadow, list.length - 1) : shadowLevel(list as Parameters<typeof shadowLevel>[0], picked, this.options.detail?.shadowBias ?? 0)
		const drawn = drawnAt(picked)
		bodies.atLevel(body, drawn, casts < 0 ? -1 : casts === picked ? drawn : drawnAt(casts))
		return true
	}

	/** A frame: every unit placed between the last two snapshots (`alpha`), `dt` seconds on */
	frame(alpha: number, dt: number): void {
		const { motion, parts, marks } = this
		motion.advance(dt)
		if (this.flashing.length) this.fadeFlashes(dt)
		motion.still = this.unitsStand === 'still'
		if (this.bodies) {
			this.bodies.stats.skeletons = this.bodies.stats.copies = 0
			this.bodies.watch(dt)
		}
		const now = performance.now()
		const { selected, buffColour } = this.options
		const turn = this.stillTurn++
		for (const record of this.records.values()) {
			const { entity } = record
			// what just stands there (a tree, a mine) and is drawn as it stands is looked at again one frame in
			// `STILL_EVERY` (its level by its distance), and at once when the fog of war takes or gives it: a forest of
			// thousands costs a frame an eighth of itself
			if (entity.isResource && !record.shake && record.visible === (!entity.hidden && !record.hiddenByGame) && (!record.visible || record.body) && (turn + entity.id) % STILL_EVERY) continue
			// (a building's model of another stage, or its own again once it is built: drawn anew)
			if (record.visual.construction?.stages && this.drawnModelOf(record) !== record.model) {
				this.redraw(record)
				continue
			}
			if (selected) marks.flag(record, selected(entity.id) ? entity.rally : undefined, this.options.rallyFlag)
			const visible = !entity.hidden && !record.hiddenByGame
			if (!visible) {
				if (record.visible) this.unshow(record)
				marks.marker(record, undefined, undefined)
				continue
			}
			const fallen = motion.updateBuffed(record, dt)
			if (fallen === 'fell') record.body?.animator.fall()
			else if (fallen === 'rose') record.body?.animator.rise(record.visual.motion?.rise ?? RISE_TIME)
			if (record.lunge > 0) record.lunge = Math.max(record.lunge - dt * 4, 0)
			motion.place(record, alpha, dt)
			if (record.shake) this.sway(record, dt)
			const hold = record.body ? this.holdOf(record, now) : undefined
			if (record.detail) this.followDetail(record, record.detail)
			if (record.body && record.levels) {
				const level = this.level(record, record.body, hold)
				// drawn as its picture: its card where it stands, its body out of its batches, its box still picked
				if (level === 'card') {
					// (out of its batches as `unshow` takes it, but for its box: picked still as what it is)
					if (record.visible) {
						if (record.parts) this.parts.stand(record.parts, false, undefined, record.parts.variant)
						this.bodies!.leave(record.body)
						record.visible = false
					}
					this.showCard(record)
					if (record.hiddenByLevel) record.hiddenByLevel = false
					continue
				}
				if (this.cards?.has(entity.id)) {
					this.cards.hide(entity.id)
					record.visible = false
				}
				const hidden = !level
				if (hidden !== !!record.hiddenByLevel) {
					record.hiddenByLevel = hidden
					if (hidden && record.visible) this.unshow(record)
				}
				if (hidden) continue
			}
			this.draw(record, !record.visible, hold)
			if (record.body) this.animate(record, record.body, dt)
			record.visible = true
			if (this.picks && entity.isUnit) this.pick(record)
			if (buffColour) {
				// the ball over one that carries a buff with a colour
				const buff = entity.state.buffs?.find((id) => buffColour(id, entity))
				marks.marker(record, buff, buff ? buffColour(buff, entity) : undefined, this.options.buffMarker)
			}
		}
		// the dying: moved along the way each goes, or gone
		for (let i = this.dying.length - 1; i >= 0; i--) {
			const record = this.dying[i]
			const dying = record.dying!
			dying.time += dt
			// kept for the game's code: as it is, until it lets go, or half a minute at most
			if (dying.kept && dying.time < KEPT_TIME) continue
			if (dying.kept || !stepDeath(record, dt, this.state.corpses.has(record.entity.id))) {
				this.drop(record)
				this.dying.splice(i, 1)
				continue
			}
			if (record.hiddenByGame) {
				if (record.visible) this.unshow(record)
				continue
			}
			this.draw(record, !record.visible, record.body ? this.holdOf(record, now) : undefined)
			record.visible = true
			if (record.body) {
				record.body.animator.update(dt * this.clipRate)
				this.bodies!.pose(record.body, dt * this.clipRate, this.turnsOf(record))
			}
		}
		// the lights the models carry, where they stand now: out for what is not seen
		if (this.options.lamps) for (const record of this.records.values()) this.lightUp(record, dt)
		this.debris?.frame(dt)
		this.feel.frame(dt)
		this.cards?.frame()
		parts.flush()
		this.models?.flush()
		this.poses?.flush()
	}

	/**
	 * The lights a unit's model carries (the client's `UnitAppearance.lightUp`): what its model declares, or what its
	 * look decides of them (asked a few times a second), lit while it is seen, on the point each names or its feet, by
	 * its offset in the model's own units (`body.matrix`: the unit's matrix times the model's own); out while unseen
	 */
	private lightUp(record: UnitRecord, dt: number): void {
		const declared = record.model?.lights
		const decide = record.visual.lights
		if (!declared?.length && !decide && !record.lit) return
		const seen = record.visible && !record.hiddenByLevel
		if (!seen) {
			this.unlight(record)
			return
		}
		const lit = (record.lit ??= { key: '', next: 0, defs: [], handles: [] })
		lit.next -= dt
		if (lit.next <= 0 || !lit.handles.length) {
			lit.next = LIGHTS_ASKED
			const wanted = (decide ? decide(record.entity, declared ?? []) : undefined) ?? declared ?? []
			const key = JSON.stringify(wanted)
			if (key !== lit.key) {
				for (const handle of lit.handles) handle.dispose()
				lit.key = key
				lit.defs = wanted
				lit.handles = wanted.map(({ at: _at, offset: _offset, ...def }) => this.options.lamps!.add({ ...def, x: record.place.x, y: record.place.y, z: record.place.z }))
			}
		}
		const m = record.body?.matrix ?? record.matrix
		for (let i = 0; i < lit.handles.length; i++) {
			const { at, offset, direction } = lit.defs[i]
			const [ox, oy, oz] = offset ?? [0, 0, 0]
			const from = at && record.body && this.bodies!.point(record.body, at, LIGHT_AT) ? LIGHT_AT : undefined
			const x = (from ? from.x : m[12]) + m[0] * ox + m[4] * oy + m[8] * oz
			const y = (from ? from.y : m[13]) + m[1] * ox + m[5] * oy + m[9] * oz
			const z = (from ? from.z : m[14]) + m[2] * ox + m[6] * oy + m[10] * oz
			const def = lit.handles[i].def
			if (def.x === x && def.y === y && def.z === z && !direction) continue
			if (!direction) {
				lit.handles[i].set({ x, y, z })
				continue
			}
			// (a spot's way turned with the unit)
			const wx = m[0] * direction[0] + m[4] * direction[1] + m[8] * direction[2]
			const wy = m[1] * direction[0] + m[5] * direction[1] + m[9] * direction[2]
			const wz = m[2] * direction[0] + m[6] * direction[1] + m[10] * direction[2]
			const length = Math.hypot(wx, wy, wz) || 1
			lit.handles[i].set({ x, y, z, direction: [wx / length, wy / length, wz / length] })
		}
	}

	/** A unit's lights out: lit again from nothing as it is seen again */
	private unlight(record: UnitRecord): void {
		if (!record.lit) return
		for (const handle of record.lit.handles) handle.dispose()
		record.lit = undefined
	}

	/** A struck resource sways, less and less (the client's statics): over its pitch and a little round */
	private sway(record: UnitRecord, dt: number): void {
		const shake = (record.shake = Math.max(record.shake! - dt * 1.6, 0))
		const sway = Math.sin(shake * Math.PI * 5) * 0.09 * shake
		record.place.pitch += sway
		record.place.roll += sway * 0.6
	}

	/**
	 * Breaks something into pieces of what it is made of at a place, which fly and land (the client's
	 * `RenderKit.breakApart`, with no physics on this renderer: `debris.ts`): whether it did
	 */
	breakApart(at: Parameters<LiteDebris['burst']>[0], pieces: Parameters<LiteDebris['burst']>[1], options?: Parameters<LiteDebris['burst']>[2]): boolean {
		if (!pieces.length) return false
		this.debrisOf().burst(at, pieces, options)
		return true
	}

	/**
	 * A unit's model cut into about `count` pieces of itself where it stands, in the pose it is drawn in (`shatter.ts`),
	 * which fly and settle as debris does (`LiteDebris.shards`): the client's `Debris.shatter`. Each of its pieces'
	 * share of the count by how much of the model it is; drawn with its picture and colour. Settles once they fly
	 */
	async shatter(record: UnitRecord, count: number, options: Parameters<LiteDebris['shards']>[1] = {}, random = Math.random): Promise<void> {
		const { body } = record
		if (!body || !this.models || !this.bodies) return
		// (the pose and the place as it died: what is cut, whatever the frames meanwhile)
		const { row, at } = this.bodies.palette(body)
		const pose = row && row.slice(at, at + body.model.rig.joints.length * 16)
		const matrix = body.matrix.slice()
		const surface = await this.models.surfaceOf(body.model).catch(() => [])
		if (this.disposed || !surface.length) return
		const all = surface.reduce((sum, { skinned }) => sum + skinned.indices.length / 3, 0)
		const shards: ShardLook[] = []
		for (const { piece, skinned } of surface) {
			const share = Math.max(1, Math.round((count * skinned.indices.length) / 3 / all))
			const colour = piece.uniforms.data
			for (const shard of cutShards(posedTriangles(skinned, pose, 0, matrix), share, random))
				shards.push({ shard, colour: [colour[0], colour[1], colour[2]], picture: piece.picture })
		}
		this.debrisOf().shards(shards, options, random)
	}

	/** The pieces of what broke apart (`debris.ts`), made the first time something does */
	private debrisOf(): LiteDebris {
		return (this.debris ??= new LiteDebris(this.parts, this.options.ground, this.renderer))
	}
	private debris?: LiteDebris

	/** A unit's box in the pick index, where it moved or its pose's box changed by more than a little */
	private pick(record: UnitRecord): void {
		const picks = this.picks!
		const moved = picks.movedOf(record.entity.id, record.matrix)
		// (a copy's box changes with the rows it is between, a skeleton's with its pose: looked at when either did)
		if (this.localBox(record, UnitBodies.BOX)) picks.write(record.entity.id, record.matrix, UnitBodies.BOX, moved)
	}

	/** A unit's copies put where it stands, in the batches of its variant, carrying what it carries now */
	private draw(record: UnitRecord, appeared: boolean, hold: BodyHold): void {
		const { matrix, carried } = record
		const topple = record.dying?.topple
		if (topple) toppledInto(PLACED, 0, record.place, topple.x, topple.z, topple.angle)
		else placementInto(PLACED, 0, record.place)
		let moved = appeared
		for (let k = 0; k < 16; k++)
			if (matrix[k] !== PLACED[k]) {
				matrix[k] = PLACED[k]
				moved = true
			}
		const shareBefore = carried.share
		const cutBefore = carried.reveal?.height
		const variant = this.variantOf(record)
		const changed = carried.share !== shareBefore || carried.reveal?.height !== cutBefore
		const parts = record.parts
		if (parts) {
			const load = record.entity.load
			const stood = this.parts.stand(parts, true, load && load.carrying > 0 ? (load.kind ?? undefined) : undefined, variant)
			if (stood || moved) this.parts.follow(parts, matrix)
			if (stood || changed) this.parts.carry(parts, carried)
		}
		const body = record.body
		if (body) {
			const { place, entity } = record
			const bodies = this.bodies!
			// a skeleton of its own up close and in view, a baked copy otherwise, unless something holds it
			const far = !!record.levels && record.levels.list[record.levels.at]?.draw === 'baked'
			bodies.choose(body, record.visual, place.x, place.y, place.z, entity.scale, entity.def.radius ?? 0.5, hold, far)
			// a clip held along with its progress, as it goes up
			const clip = record.going?.look?.clip
			if (clip && record.rising) {
				const { progress } = record.going!
				bodies.scrub(body, clip, (from, to) => scrubbedFrame(from, to, progress))
			}
			this.bodyCarried.tint = body.def.tint ?? WHITE
			this.bodyCarried.team = carried.team
			this.bodyCarried.share = carried.share
			this.bodyCarried.over = carried.over
			this.bodyCarried.reveal = carried.reveal
			const parts = record.partSay?.size ? record.partSay : undefined
			if (body.parts !== parts) {
				body.parts = parts
				body.partsChanged = true
			}
			bodies.place(body, matrix, variant, this.bodyCarried, moved, changed || record.overChanged === true)
			record.overChanged = false
		}
	}
	private readonly bodyCarried: BodyCarried = { tint: WHITE, share: 1, over: NOT_LAID }

	/**
	 * What a unit with a model plays this frame (the client's `UnitMotion.animate`): walking when it moves, else
	 * standing or sleeping; its clips held still out of view, unless it is near it and blending in
	 */
	private animate(record: UnitRecord, body: ModelBody, dt: number): void {
		const animator: Animator | BakedAnimator = body.animator
		const { unitsStand } = this
		if (unitsStand !== 'still') animator.setVisible(this.bodies!.plays(body))
		const { x, z } = record.place
		const { entity, visual } = record
		if (unitsStand) {
			if (record.last) {
				record.last.x = x
				record.last.z = z
			} else record.last = { x, z }
			record.speed = 0
			const kind = entity.asleep ? 'sleep' : 'idle'
			const clip = visual.loop?.(entity, { speed: 0, walking: false })
			if (unitsStand === 'still') animator.stand(kind, clip)
			else animator.keep(kind, 0, clip)
		} else {
			const moved = record.last && dt > 0 ? Math.hypot(x - record.last.x, z - record.last.z) / dt : 0
			if (record.last) {
				record.last.x = x
				record.last.z = z
			} else record.last = { x, z }
			// evened out: frames come at uneven times, ticks do not line up with them
			record.speed += (moved - record.speed) * Math.min(dt * 12, 1)
			// while it swings, walking is what the simulation says (it moved in its last tick)
			const { pos, prevPos } = entity
			const walking = record.speed > WALKING && (!animator.swinging || Math.abs(pos.x - prevPos.x) + Math.abs(pos.z - prevPos.z) > STEPPED)
			const clip = visual.loop?.(entity, { speed: record.speed, walking })
			// a prop keeps the stance it is told, its walk at the pace it was moved this frame (the client's `placeProp`)
			if (record.stance) animator.keep(record.stance, record.stance === 'walk' ? moved : 0)
			else if (walking) animator.keep('walk', record.speed, clip)
			else animator.keep(entity.asleep ? 'sleep' : 'idle', 0, clip)
		}
		animator.update(dt * this.clipRate)
		this.bodies!.pose(body, dt * this.clipRate, this.turnsOf(record))
	}

	/**
	 * How fast the units' clips play, for one who asks (`who`: a cinematic's slow motion, the game frozen), or its rate
	 * let go of with `null`: they play at every rate asked, one times another (the client's `setAnimationRate`), so
	 * one does not undo another
	 */
	animationRate(who: string, rate: number | null): void {
		if (rate === null) this.rates.delete(who)
		else this.rates.set(who, rate)
		let scale = 1
		for (const each of this.rates.values()) scale *= each
		this.rateNow = scale
	}

	/** How fast the units' clips play now: every rate asked, multiplied (`animationRate`) */
	get clipRate(): number {
		return this.rateNow
	}

	/** What is drawn now */
	get stats(): Record<string, unknown> {
		return {
			units: this.records.size,
			dying: this.dying.length,
			parts: this.parts.stats,
			models: this.models?.stats,
			bodies: this.bodies && { ...this.bodies.stats },
			rows: this.poses?.slots.count,
			picks: this.picks && { ...this.picks.stats },
			marks: this.marks.stats,
			cards: this.cards?.stats
		}
	}

	/**
	 * What is drawn at which level now, for the debug views (`detail`): each unit seen, its box in the world and the
	 * level its distance picks; one drawn as its picture by its foot
	 */
	levels(visit: (thing: { min: readonly number[]; max: readonly number[] } | { x: number; y: number; z: number; reach: number }, level: number, picture: boolean) => void): void {
		for (const record of this.records.values()) {
			const id = record.entity.id
			if (this.cards?.has(id)) {
				const { place } = record
				visit({ x: place.x, y: place.y, z: place.z, reach: Math.max(0.5, (record.visual.height ?? 1) / 2) }, record.levels?.at ?? 0, true)
				continue
			}
			const box = record.visible ? this.boxOf(id) : undefined
			if (box) visit(box, record.body && record.levels ? record.levels.at : 0, false)
		}
	}

	/** The cards of what is drawn at a picture's level (`cards.ts`), made the first time something is */
	private cardsOf(): EntityCards {
		return (this.cards ??= this.makeCards!())
	}
	private cards?: EntityCards
	private makeCards?: () => EntityCards

	/** A unit drawn as its model's picture: its card at its foot, turned and sized as its model is drawn */
	private showCard(record: UnitRecord): void {
		const { place, entity } = record
		const def = record.model!
		this.cards!.show(entity.id, def.src, { x: place.x, y: place.y, z: place.z, yaw: place.yaw + (def.turn ?? 0), scale: def.scale * Math.max(place.sx, place.sy, place.sz) })
	}

	/**
	 * Model files changed on disk (`hotFiles`): every model read from them read anew (`UnitModels.reload`), and every
	 * unit drawn with one drawn again with the new, its old body let go of; a unit dying in the old is gone with it. A
	 * file that does not load leaves what there was
	 */
	async reloadModels(files: readonly string[]): Promise<void> {
		await this.redrawRead(await this.models?.reload(files))
	}

	/**
	 * Lays a file of clips on a model's file again (the client's `ModelLibrary.setClips`, the editor's as it writes a
	 * model's `clipsFile`): the file as it is now, the bytes given (a preview of what is not written yet), or with `null`
	 * none of it; every unit drawn with a model of the file drawn again with its clips as they are now
	 */
	async setClips(src: string, file: string, data?: Uint8Array | null): Promise<void> {
		await this.redrawRead(await this.models?.setClips(src, file, data))
	}

	/**
	 * Lays an animation file on a model's file at run time, or takes it off with `null` (the client's `applyAnimation`):
	 * every unit of it drawn again with it. Settles when they are
	 */
	async setAnimation(src: string, file: string, how: AnimationFileDef | null = {}): Promise<void> {
		await this.redrawRead(await this.models?.setAnimation(src, file, how))
	}

	/** The units drawn with models read anew drawn again, the old models let go of */
	private async redrawRead(reloaded: { keys: Set<string>; retire(): void } | undefined): Promise<void> {
		if (!reloaded || this.disposed) return
		const { keys } = reloaded
		const drawnWithOld = (record: UnitRecord) => !!record.model && keys.has(modelKey(record.model))
		for (const record of [...this.records.values()]) if (drawnWithOld(record)) this.redraw(record)
		for (let i = this.dying.length - 1; i >= 0; i--)
			if (drawnWithOld(this.dying[i])) {
				this.drop(this.dying[i])
				this.dying.splice(i, 1)
			}
		reloaded.retire()
	}

	/**
	 * Lets go of a model no unit is drawn with (`UnitModels.release`, the client's `ModelLibrary.release`): its batches
	 * and the pictures no other model shows. Whether it did: not while a unit, living or dying, is drawn with it
	 */
	release(def: ModelDef): boolean {
		if (!this.models) return false
		const key = modelKey(def)
		const uses = (record: UnitRecord) => !!record.model && modelKey(record.model) === key
		if ([...this.records.values()].some(uses) || this.dying.some(uses)) return false
		return this.models.release(def)
	}

	/** The models of looks read ahead (a loading screen's): resolves once each is there to draw, or could not be */
	async prepare(models: readonly ModelDef[]): Promise<void> {
		if (!this.models) return
		await Promise.all(models.map((def) => this.models!.load(def).catch(() => undefined)))
		for (const record of this.records.values()) {
			const loaded = record.model && !record.body ? this.models.loaded(record.model) : undefined
			if (loaded) this.dress(record, loaded)
		}
	}

	/** Takes away every unit, its picks, its parts' and models' batches and the poses' texture */
	dispose(): void {
		this.disposed = true
		for (const record of this.records.values()) this.unlight(record)
		for (const id of this.records.keys()) this.picks?.remove(id)
		this.records.clear()
		this.asked.clear()
		this.debris?.dispose()
		this.cards?.dispose()
		this.feel.dispose()
		this.dying.length = 0
		this.marks.dispose()
		this.parts.dispose()
		this.models?.dispose()
		this.poses?.dispose()
	}
}
