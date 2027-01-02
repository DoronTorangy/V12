/**
 * How unit types look. Kept apart from the simulation data so the engine never
 * depends on rendering. An entity is described by primitive shapes, and can have a
 * model that takes their place once it has loaded.
 */

import type { BoneMap } from './retargetRig'
import type { SessionEvent } from '@v12-engine/engine'
import type { EntityView, ProjectileView } from './GameState'
import type { LiteRenderKit } from '../lite/kit/kit'
import type { LightDef } from './lights'
import type { DebrisPiece } from './render/debris'
import type { UnitHudSource } from './game/unitHud'
import type { DetailLevel } from './WorldDetail'
import type { RallyFlagLook } from './render/unitAppearance'
import type { PortraitLook } from './cinematics/portrait'
import type { FxDef, FxDecal, FxParams } from './fx/types'

/**
 * A death, as the screen is told of it: who killed, with what, how (see `SessionEvent` `death`)
 *
 * @beta
 */
export type DeathEvent = Extract<SessionEvent, { type: 'death' }>

/**
 * How something dies on the screen: falls over (its death clip, then it lies there and sinks), breaks into pieces of
 * itself (`shatter`), into pieces of what it is made of (`debris`), is gone at once (`none`), or stays as it is for the
 * game's code to do with as it likes (`keep`: `kit.model(id)` reaches it, `kit.letGo(id)` takes it away). Or the whole
 * sequence of it (`DeathDef`): its clip, its effects and sound, how it breaks, how a unit's body lies and a building
 * comes down, and what is left of it
 *
 * @beta
 */
export type DeathLook = 'fall' | 'shatter' | 'debris' | 'none' | 'keep' | DeathDef

/**
 * An effect at a death (`DeathDef.fx`): by name or as it is, at a point of the model, a moment after it, with knobs
 *
 * @beta
 */
export interface DeathFx {
	/** The effect to play, by name in `GameView.fx.defs` or as a definition */
	fx: string | FxDef
	/** A point of its model (`ModelDef.points`): its feet when left out */
	point?: string
	/** Seconds after the death it plays */
	delay?: number
	/** Knobs given to the effect, over its own defaults */
	params?: FxParams
	/** How far from there, in world units: up is y */
	offset?: [number, number, number]
}

/**
 * How a building comes down (`DeathDef.collapse`): sinks into the ground in one piece (`sink`), breaks into pieces of
 * itself that slump where it stood (`crumble`), is blown apart (`explode`), or falls over one way, away from what
 * killed it (`topple`)
 *
 * @beta
 */
export type CollapseLook = 'sink' | 'crumble' | 'explode' | 'topple'

/**
 * The sequence of a death on the screen (`UnitLook.death`, `onDeath`, `GameView.units.deathFor`), view only: nothing of it
 * decides anything in the game
 *
 * @beta
 */
export interface DeathDef {
	/** The clip it falls with: the model's `death` when left out */
	clip?: string
	/** Effects played as it dies (`DeathFx`): an explosion, fire, dust. None when left out */
	fx?: string | DeathFx | readonly (string | DeathFx)[]
	/** A sound of the game's, heard from where it died */
	sound?: string
	/** Breaks its own model into about this many pieces, which fly away from what killed it and settle */
	shatter?: number
	/** Breaks into pieces of what it is made of, which fly and settle */
	debris?: DebrisPiece[]
	/** How hard it breaks: 1 a blow, 2 a blast */
	strength?: number
	/**
	 * Effects on its pieces as they break (`shatter`, `debris`, `crumble`, `explode`): on each piece as it flies (smoke
	 * trailing it), on a share of them (`share`, a third when left out), and where each lands
	 */
	pieces?: { fx?: string | FxDef; share?: number; landed?: string | FxDef; params?: FxParams }
	/**
	 * How a unit's body lies (one with a death clip): `lie` seconds on the ground (2.5), then `sink` seconds into it (1.5),
	 * or faded out over `fade` seconds in place of sinking; a mark on the ground under it while it lies (`decal`)
	 */
	corpse?: { lie?: number; sink?: number; fade?: number; decal?: FxDecal }
	/**
	 * How a building comes down (`CollapseLook`): `sink` when left out; over `time` seconds (1.2), with dust where it
	 * stood (`dust`: the ready-made `dust`, or an effect of the game's), and as many pieces as `pieces` (for `crumble` and
	 * `explode`)
	 */
	collapse?: CollapseLook | { look?: CollapseLook; time?: number; dust?: boolean | string | FxDef; pieces?: number }
	/**
	 * What is left where it stood, view only (rubble, ruins, a crater): a model under `models/`, lying `time` seconds (60)
	 * and sinking away over `fade` (3), and a mark on the ground under it (`decal`). What blocks the way or is cleared by
	 * workers is the rules' (a thing spawned in the `death` hook)
	 */
	remains?: { model: string; time?: number; fade?: number; scale?: number; decal?: FxDecal }
	/** Kept as it is for the game's code: `kit.model(id)` reaches it, `kit.letGo(id)` takes it away */
	keep?: boolean
	/** Gone at once */
	none?: boolean
	/** Said otherwise for a death of a `how` (`'burnt'`, `'crushed'`): over this, by the word the rules give it */
	how?: Record<string, DeathDef>
}

/**
 * The kinds of solid a unit's shape can be drawn as
 *
 * @beta
 */
export type ShapeKind = 'box' | 'cylinder' | 'cone' | 'sphere' | 'pyramid'

/**
 * One part of a unit drawn from a plain solid when it has no model: its kind, size, place and colour
 *
 * @beta
 */
export interface ShapeDef {
	/** Which solid the part is */
	shape: ShapeKind
	/** Width, height, depth */
	size: [number, number, number]
	/** Center of the part relative to the ground under the entity */
	offset: [number, number, number]
	/** 'team' takes the color of the owning player */
	color: 'team' | [number, number, number]
	/** Rotation around the x axis, in radians */
	tilt?: number
	/** Rotation around the y axis, in radians */
	turn?: number
	/** Only shown while the unit carries this resource, like a sack of gold on a worker's back */
	carrying?: string
}

/**
 * What a unit is doing, as far as the animation it plays goes
 *
 * @beta
 */
export type AnimationKind = 'idle' | 'walk' | 'attack' | 'cast' | 'channel' | 'work' | 'death' | 'sleep'

/**
 * A moment of a clip, by name (`ClipDef.marks`): where the blow lands (`hit`), a foot comes down (`foot`), an effect
 * plays (`fx`, or `fx:<name>`), or any word of the game's own. `at` is a share of the clip, 0 to 1, as `ClipOptions.marks`
 * say theirs: a mark keeps its place in the clip however fast the clip is played. Model Setup's Animation tab puts them
 * on the ruler
 *
 * @beta
 */
export interface ClipMark {
	/** The mark's name: `hit`, `foot`, `fx`, `fx:<name>` or a word of the game's own */
	name: string
	/** Where in the clip it falls, as a share of it from 0 to 1 */
	at: number
}

/**
 * What a model says of one of its clips, by the clip's name (`ModelDef.clips`): its marks, and the part of it that is
 * looped. An attack clip's blow is its `hit` mark (two fifths in when it has none). Model Setup's Animation tab writes it
 * to `looks.json`
 *
 * @beta
 */
export interface ClipDef {
	/** Its moments by name: `hit`, `foot`, `fx`, the game's own */
	marks?: ClipMark[]
	/**
	 * The part of it played over and over where it is a loop (idle, walk, sleep, a clip held), as shares of it, 0 to 1,
	 * so a lead-in is played out of: the whole clip when left out. A clip played once (an attack, a death) is played whole
	 */
	loop?: { from: number; to: number }
	/**
	 * The part of the body it plays on (`ClipMask`): the upper body for a swing or a cast, so the legs keep walking
	 * under it; the whole body when left out. A copy among a crowd plays it whole: layering needs the unit's own skeleton
	 */
	mask?: ClipMask
	/**
	 * A loop each unit starts somewhere of its own in (by its id), so that a group standing about does not look round, or
	 * shift its weight, all at once: for a long idle with things happening in it. From its start when left out
	 */
	scatter?: boolean
}

/**
 * The bones a clip plays on, the rest of the body left to what it keeps doing (`ClipDef.mask`, `ClipOptions.mask`):
 * `upper` is the spine and everything that hangs from it (the chest, the arms, the head, what the hands hold), `lower`
 * everything else (the hips, the legs, the root: what walks); or bones by name, each with what hangs from it, spelled as
 * the model or the file spells them (`Spine`, `mixamorig:Spine`, `spine.001`: all one)
 *
 * @beta
 */
export type ClipMask = 'upper' | 'lower' | string[]

/**
 * Seconds one clip takes to give way to another (`ModelDef.blends`): the pose melts into the next over them rather than
 * jumping to it. `from` and `to` are each a clip's name or a kind's word (`'attack'`: what the model maps it to), either
 * left out for any; the row that names the most of the two wins, and the first of those alike. 0.16 where no row says
 *
 * @beta
 */
export interface BlendDef {
	/** The clip, or the kind of animation, the blend leaves; any when left out */
	from?: string
	/** The clip, or the kind of animation, the blend goes to; any when left out */
	to?: string
	/** Seconds the pose takes to melt from `from` to `to` */
	seconds: number
}

/**
 * A place on a model, by its name in `ModelDef.points`: where a shot leaves from, where something is held, where code
 * puts an effect (`kit.point`). On a node of the model, a bone mostly, it moves with the clips
 *
 * @beta
 */
export interface PointDef {
	/**
	 * The node of the model it is on, a bone mostly, by its name in the file. The model's origin, at its feet, when left
	 * out, or when the model is drawn without its nodes, as buildings are
	 */
	at?: string
	/** How far from there, in the model's own units: turned with the bone, for one on a bone */
	offset?: [number, number, number]
	/**
	 * How it is turned from there, in radians about x, y and z: what is held at it (`ModelDef.hold`) turned with it, a
	 * sword made for one hand set right in another's
	 */
	turn?: [number, number, number]
	/** How big what is held at it is drawn, over its own size: 1 when left out */
	scale?: number
}

/**
 * A light a model gives (`ModelDef.lights`, `SceneryDef.lights`): a `LightDef` without a place of its own, at a point of
 * the model or a node of its file (`at`), and from there (`offset`, in the model's own units, turned with it)
 *
 * @beta
 */
export interface ModelLightDef extends Omit<LightDef, 'x' | 'y' | 'z' | 'follow'> {
	/** A point of the model (`ModelDef.points`) or a node of its file, by name: its origin, at its feet, when left out */
	at?: string
	/** How far from there, in the model's own units */
	offset?: [number, number, number]
	/** What it is called, for the editor and for code that picks one of several */
	name?: string
}

/**
 * How a model's materials are drawn: as the client's own shapes are (`standard`), or as their maker made them (`pbr`)
 *
 * @beta
 */
export type ModelMaterials = 'standard' | 'pbr'

/**
 * One of a model's materials as its look says (`ModelDef.material`): the material of its file, lit as `materials` says,
 * with what is given here over it (`docs/world/materials.md`)
 *
 * @beta
 */
export interface MaterialDef {
	/** Its colour, 0..1 each: the diffuse colour of a standard one, the albedo of a PBR one. Its picture's is multiplied by it */
	color?: [number, number, number]
	/** What it shines of itself, 0..1 each, in the dark too: glows past its edges as `ModelDef.glow` says */
	emissive?: [number, number, number]
	/** Its picture in place of the file's, by its path in `textures/` (or an address) */
	texture?: string
	/** A picture of what shines, by its path in `textures/` */
	emissiveTexture?: string
	/** A normal map, by its path in `textures/`: the model's tangents, where it has them, cost WebGPU three outputs (`varyingBudget`) */
	normalTexture?: string
	/** How opaque it is, 0..1: 1 as made */
	alpha?: number
	/** Its highlights' colour, a standard material's: black (none) as the client makes them */
	specular?: [number, number, number]
	/** How metal it is, 0..1, a PBR one's */
	metallic?: number
	/** How rough it is, 0..1, a PBR one's */
	roughness?: number
	/** Both sides of its faces drawn and lit (a leaf, a cape), or one (`false`): as the file says when left out */
	backFaces?: boolean
	/**
	 * An edge of light round a unit's model, as of a light behind and above it, whatever the light it stands in: what is black
	 * is told from a black ground by it. Of a unit's model; nothing else has it
	 */
	rim?: MaterialRim
	/**
	 * Its picture's alpha blended over what is behind it (smoke, a wisp of mist, a veil), its faces fading out as they turn
	 * aside, instead of cut out: of a unit's model whose file has a picture with alpha (glTF's `BLEND`)
	 */
	soft?: boolean
}

/**
 * An edge of light round a model (`MaterialDef.rim`)
 *
 * @beta
 */
export interface MaterialRim {
	/** Its colour, 0..1 each */
	color: [number, number, number]
	/** How bright, 1 when left out */
	strength?: number
	/** How far in from the edge it reaches, 0 (a line) to 1 (half the body): 0.35 when left out */
	width?: number
}

/**
 * How units are told from the land they stand on (`ViewUnits.standOut`)
 *
 * @beta
 */
export interface StandOutLook {
	/**
	 * How much light falls on them in the sun, on every map: a land brighter than this bleaches them less, a darker one hides
	 * them less. 1 shows a colour as it is painted; 1.5 to 2 suits dark, painted models. The land's own light when left out
	 */
	light?: number
	/** An edge of light round them, but for a model that has one of its own (`MaterialDef.rim`): none when left out */
	rim?: MaterialRim
}

/**
 * How a model glows past its edges, by the hour (`ModelDef.glow`)
 *
 * @beta
 */
export interface ModelGlow {
	/** How much by day: 1 as made (when left out), 0 none */
	day?: number
	/** How much at night, once the lights are fully on: as by day when left out. A lamp's glass is 0 by day, 1 at night */
	night?: number
	/** Its glow in a colour of its own, 0..1 each, times what it is made to shine: as made when left out */
	color?: [number, number, number]
}

/**
 * A model made elsewhere, a glTF file in public/models
 *
 * @public
 */
export interface ModelDef {
	/** Path under public/models, like 'characters/knight.glb' */
	src: string
	/** Only this node of the file, for files that hold a collection of models */
	node?: string
	/** How much bigger or smaller it is drawn than it was made */
	scale: number
	/** Rotation around the y axis, in radians, for models that do not face the way the entity does */
	turn?: number
	/**
	 * Which way is up in its file: `'z'` for one made Z-up (a Blender export with +Y Up off), stood upright wherever it is
	 * drawn. Left out for the usual, glTF's Y. Model Setup's Turn upright sets it; `modelAnatomy(...).up` tells which a file is
	 */
	up?: 'y' | 'z'
	/**
	 * How much higher it is drawn, in world units, for a model whose origin is not at its feet: one made around its
	 * middle, or a boat that sits too deep. Down when less than 0
	 */
	raise?: number
	/** Meshes of the file that are left out, by name. Characters come with every weapon they could hold */
	hide?: string[]
	/**
	 * Whether a copy of it with a skeleton of its own (a unit up close, a portrait, a cinematic's prop) has the parts that
	 * move with one skeleton and are painted alike merged into one mesh: one draw rather than one a part (nine for the
	 * knight), in the view and in every shadow pass. `false` keeps its parts, each a mesh of its own by its name in the
	 * file (`kit.model(id).meshes`), for code that hides, recolours or swaps one of them. The game's
	 * (`GameView.units.merge`, `true`) when left out. Decided as each copy is built; the copies of a baked crowd are one
	 * mesh either way. `client.looks.set` with another says so to the units up close, each built again a frame with room
	 */
	merge?: boolean
	/**
	 * Other models held by a point of this one (`points`) or a node of it, like a sword in `handslot.r`. `team`: the
	 * cells of its own picture that take the owner's colour (as the model's `team`): a shield's face, a banner
	 */
	hold?: { src: string; at: string; team?: [number, number][] }[]
	/**
	 * Places on it by name, like `launch` (where its shots leave from), `hand.right` or `overhead`: on a bone, they move
	 * with the clips. Code finds them in the world with `kit.point`
	 */
	points?: Record<string, PointDef>
	/**
	 * The light it gives (`ModelLightDef`): a lamp's glass, a torch, a forge's mouth. Every copy of it, a unit's or a
	 * building's or the scenery's, gives it where it is, turned and scaled with it; on a point of it (`points`), or a
	 * node of the file, moving with the clips. Out while a unit cannot be seen
	 */
	lights?: ModelLightDef[]
	/**
	 * How what its maker made emissive glows past its edges (`WorldGlow`): 1 as made (when left out), more or less,
	 * `false` none; or by day and by night and in a colour of its own (`ModelGlow`). Nothing of a model glows that was
	 * not made to shine
	 */
	glow?: number | false | ModelGlow
	/** Cells of the texture, counted from the top left of a grid of 8 by 4, that take the colour of the owner */
	team?: [number, number][]
	/**
	 * How much of its picture's own colours those cells keep under the owner's (and those of what it holds), 0 to 1: none
	 * when left out, a coat of paint whose middle is always the owner's colour pure. At 1 it is as dull and as dark as the
	 * cloth it is on: a grey of 0.66 takes it pure, a darker one as much darker, and keeps a third of its grey; and what has
	 * a colour of its own there (mud, a burn, a seam) stays as it was painted
	 */
	teamWorn?: number
	/**
	 * Its colours multiplied by this, 0 to 1 each, once, as it is made: a building borrowed from another side and
	 * darkened, a winter skin. Every copy of it alike, the shared models of buildings too (`tintFor` is per unit)
	 */
	tint?: [number, number, number]
	/**
	 * The colour a material of its file multiplies its picture by is drawn too, as scenery's is: a tree whose leaves are one
	 * pale picture in every green. Its pictures alone when left out
	 */
	fileColours?: boolean
	/**
	 * How its materials are drawn: `standard` (lit as the client's own shapes are, which every model of the example's
	 * is made for) or `pbr`, as the model's maker made them (metal, roughness, normal maps), lit by the scene's
	 * environment too. The game's (`GameView.units.materials`) when left out, `pbr` for a file the map brought
	 */
	materials?: ModelMaterials
	/**
	 * Its materials as the look would have them (`MaterialDef`), by their names in the file, `'*'` for every one (a name's
	 * own is laid over it): a colour, a picture, what shines. Every copy of it
	 * alike, a crowd's and an impostor's too as far as they can be (`docs/world/materials.md`). One unit's alone:
	 * `kit.setMaterial`. The editor's Material panel writes it
	 */
	material?: Record<string, MaterialDef>
	/**
	 * A file of more clips for it, by its path under public/models like `src`: `<model>.clips.glb`, written beside it by
	 * Model Setup's Import clips (`makeClipsFile` of `@v12-engine/editor`, `editor.importClips`). Its clips play on the
	 * model's nodes by their names, ahead of its own where a name is both's. A file that does not load is said, and the
	 * model is drawn without them
	 */
	clipsFile?: string
	/**
	 * Which clip each animation is, when it is not the usual one: a clip's name, or an animation file by its path
	 * (`animations/walk.anim.glb`, saved from the Animation panel): that file is laid on the model as `animationFiles` says
	 */
	animations?: Partial<Record<AnimationKind, string>>
	/** Animations for casting this or that ability, by its id, where the one for casting anything is not it: a clip's name, or an animation file; `''` for none, the ability goes off without a gesture */
	casts?: Record<string, string>
	/**
	 * Animation files laid on it, by their paths (`animations/<name>.anim.glb`), with how (`AnimationFileDef`): each is a
	 * clip of the model's named by that path, whatever else names it (`animations`, `casts`, `client.playClip`). A file that
	 * `animations` or `casts` names needs a line here only for a table of its bones. `client.applyAnimation` is the same at run time
	 */
	animationFiles?: Record<string, AnimationFileDef>
	/** Seconds the animation of an ability is played over, by its id, when that is not the time until it goes off: a leap lasts as long as the flight */
	castTimes?: Record<string, number>
	/** How far it gets in a second with the walk played at normal speed, so the feet keep to the ground */
	stride?: number
	/**
	 * What it says of its clips, by their names (`ClipDef`): their marks (the attack clip's `hit`, where the blow lands;
	 * `foot`, `fx`, the game's own) and the part of each that is looped. Model Setup's Animation tab writes them
	 */
	clips?: Record<string, ClipDef>
	/** Seconds one clip takes to give way to another, by the two (`BlendDef`): 0.16 for any it does not name */
	blends?: BlendDef[]
	/**
	 * How it is drawn by its distance from the camera (`DetailLevel`): its full self first, then lighter ones, a picture,
	 * nothing. The game's and the map's say over it (`GameView.world.detail`, `MapEnvironment.detail`). At full always when left out
	 */
	detail?: DetailLevel[]
	/**
	 * What hangs from it and swings by itself: hair, a beard, a braid. While a unit has a skeleton of its own (up close, in a
	 * cinematic, on a portrait) those joints come after its body, swing past it and take the wind; from further away
	 * they move as its clips say
	 */
	hangs?: ModelHangs
}

/**
 * What hangs from a model (`ModelDef.hangs`)
 *
 * @beta
 */
export interface ModelHangs {
	/**
	 * How it swings, by the joint it hangs from the body by: that joint and those under it are its links. A name that ends in
	 * `*` is every joint whose name begins so (`'tress*'`)
	 */
	joints: Record<string, HangLook>
	/**
	 * What it is kept out of: round the line from one joint to another, as thick as that, in the file's units
	 * (`['neck', 'head', 0.12]`). What the clips have closer to it already is let be
	 */
	off?: [from: string, to: string, radius: number][]
}

/**
 * How one thing that hangs swings
 *
 * @beta
 */
export interface HangLook {
	/** Swings a second, 1.5 when left out: long and heavy hair fewer, a short plait more */
	swing?: number
	/** How soon a swing dies away: 0 never, 1 at once; 0.18 when left out */
	damping?: number
	/** How much the air holds it back as its unit runs, and the wind takes it: 1.2 when left out, 0 not at all */
	air?: number
	/** Degrees a link bends at most from the way its clips have it: 70 when left out */
	bends?: number
}

/**
 * How an animation file is laid on a model (`ModelDef.animationFiles`)
 *
 * @beta
 */
export interface AnimationFileDef {
	/** Which of the model's bones each of the file's is, where their names differ. By their names when left out; a bone not in it is not used */
	bones?: BoneMap
}

/**
 * Whether a name of a clip is an animation file, by its path
 *
 * @beta
 */
export const isAnimationFile = (name: string): boolean => /\.anim\.glb$/i.test(name)

/**
 * How one unit type looks on the screen: its model or shapes, effects, death, construction and more, as data or code
 *
 * @public
 */
export interface UnitLook {
	/** Where the health bar goes */
	height: number
	/** How high above the ground it is, for what flies */
	altitude?: number
	/**
	 * Drawn instead of the shapes once it has loaded. Shapes that are only shown in a situation, like what a
	 * worker carries, are still drawn along with it
	 */
	model?: ModelDef
	/**
	 * Other models it can be drawn with, by name, for things that come in kinds like trees. An entity is drawn
	 * with the one its look names, one without a look with one of `mix`, always the same for the same entity
	 */
	looks?: Record<string, ModelDef>
	/** The looks an entity without one of its own gets. All of them when left out */
	mix?: string[]
	/** The solids it is drawn from when it has no model, or while one loads */
	shapes: ShapeDef[]
	/** What it shoots, when that is not the usual */
	shot?: ShotDef
	/**
	 * A look for each of its attacks, by place (`UnitTypeDef.attacks`): the clips it swings with (in turn or at random,
	 * never the same twice running), the clip of a critical strike, how fast they play, what it shoots, the effects as it
	 * shoots and where it strikes, the sounds, the streak behind a swing, and all of it otherwise while it carries a buff
	 * (`AttackLook`). What one leaves out is the unit's own (`shot`, its sounds); `attackClip` and `shotFor` decide over
	 * it in code
	 *
	 * @beta
	 */
	attacks?: readonly AttackLook[]
	/**
	 * How it casts each ability, by the ability's id (`CastLook`, the Model view's Attack tab): its clip, how fast, an
	 * effect on its hands, a sound, over the ability's own (`AbilityLook.cast`) field by field, for this unit alone
	 *
	 * @beta
	 */
	casts?: Readonly<Record<string, CastLook>>
	/**
	 * How it dies (`DeathLook`, `DeathDef`): falls, breaks, burns, comes down, what is left of it. What `shatter` and
	 * `debris` say, or falling over, when left out. Decided per death in code with `onDeath`, and for the whole game with
	 * `GameView.units.deathFor`
	 *
	 * @beta
	 */
	death?: DeathLook
	/**
	 * How it dies, decided for each death, from who killed it, with what and how (`death`): exploding only when a
	 * cannon killed it, a death clip of its own for a critical strike. Its fields go over `death`'s; nothing leaves it to
	 * `death`
	 */
	onDeath?: (entity: EntityView, death: DeathEvent) => DeathLook | undefined
	/**
	 * How it looks as it is hurt, by the share of its health left (`DamagedStage`): smoke from the roof under half,
	 * fire under a quarter, started and stopped as its health crosses each, both ways (a repaired building stops
	 * smoking). Or decided in code, again whenever its health changes: the stages on now
	 *
	 * @beta
	 */
	damaged?: readonly DamagedStage[] | ((entity: EntityView, health: number) => readonly DamagedStage[] | undefined)
	/**
	 * How it looks while it burns, in a game with the burning pack (`BurningLook`): the effect at points of its model,
	 * a sound as it catches, the colour it chars to, said again for another kind of burning (`how`: a blight, frost).
	 * The game's for every type (`GameView.units.burning`), then the client's fire, where it says nothing. How it comes
	 * down once burnt is its `death` for that kind (`death.how.burnt`)
	 *
	 * @beta
	 */
	burning?: BurningLook
	/**
	 * How it reacts when hit (`HitLook`): an effect where it is struck, a flash, a shake, a sound. Or decided for each
	 * hit in code, from the hit (how much, of what, by whom): sparks off armour only from a weapon
	 *
	 * @beta
	 */
	onHit?: HitLook | ((entity: EntityView, hit: HitEvent) => HitLook | undefined)
	/**
	 * What a resource does as it is worked (a worker's blow, the `chop` event): sways, as a tree does (`sway`, when left
	 * out), nothing (`none`), or what the game does in code: a mine that rumbles, a crystal that flashes
	 */
	worked?: 'sway' | 'none' | ((entity: EntityView) => void)
	/** How it moves besides its clips, where the client moves it (`MotionLook`): today's when left out */
	motion?: MotionLook
	/**
	 * How a building looks as it goes up (`ConstructionLook`: stages of models and of its own nodes, a birth clip scrubbed
	 * by progress, how it rises, what plays while builders work, when it is done or called off, an upgrade's look); one
	 * of the game's own in code is its `pose`, reading `entity.construction`. Growing up out of the ground
	 * (`motion.construction`) when left out. `GameView.units.constructionFor` for every type of a game
	 *
	 * @beta
	 */
	construction?: ConstructionLook
	/**
	 * A building's own rally flag, as data (`RallyFlagLook`: a model, a colour, a size), over the view's
	 * (`GameView.units.rallyFlag`); `false` none for it (RV64). What the Model view's Rally flag tab writes
	 *
	 * @beta
	 */
	rallyFlag?: RallyFlagLook | false
	/**
	 * Placed by the game's code, every frame, after the client has placed it (where it stands, turned, as big as it is):
	 * a wobble, a lean into a turn, a building rising out of the ground its own way
	 */
	pose?: (entity: EntityView, place: Placement, frame: { dt: number; time: number }) => void
	/**
	 * The lights a unit gives now, of those its model declares (`ModelDef.lights`), or others: a mage's staff only while
	 * it casts, a forge's mouth only while it works, a house's windows once it is built. Asked a few times a second;
	 * what it gives back is matched to what was lit, and lit again only when it differs. Its model's, when left out
	 *
	 * @beta
	 */
	lights?: (entity: EntityView, declared: readonly ModelLightDef[]) => readonly ModelLightDef[] | undefined
	/**
	 * The model it is drawn with, decided again whenever its state comes in: a buff's form, an elite skin, a skin a
	 * component names. What `model`, `looks` and `mix` say, when it gives nothing
	 */
	modelFor?: (entity: EntityView) => ModelDef | undefined
	/**
	 * Its ink: a line drawn around its model, as a cel-shaded game has. `false` for none, a look for one even when ink
	 * is off for the game, or decided in code whenever its state comes in: a hero's in gold, an enemy's in red, none for
	 * what hides. As the game's ink is (`GameView.units.ink`, when the player has it on) when it gives nothing
	 */
	ink?: boolean | InkLook | ((entity: EntityView) => InkLook | boolean | undefined)
	/**
	 * Its blood, where it is hit (by a weapon, or what deals physical damage) and where it dies: `false` for none (a
	 * machine, a skeleton), `true` for the client's red, a look of its own, or decided for every hit and death in code:
	 * green for a slime, more on a critical strike. As the game's blood is (`GameView.units.blood`; none where the game
	 * says nothing) when it gives nothing. Drawn while the player has blood on (`client.blood`)
	 */
	blood?: boolean | BloodLook | ((entity: EntityView, event: BloodEvent) => BloodLook | boolean | null | undefined)
	/**
	 * Large armies (S41): its units drawn as copies of one mesh, their animations baked into a texture, where each has a
	 * skeleton of its own and is a draw of its own: hundreds cost what a handful does. Off when left out. A unit has its
	 * own skeleton all the same while something needs its parts (a clip the game plays on it, a colour laid over it, a
	 * line around it, a place on it, its pieces when it breaks), and within `near` of the camera while it is in view or a
	 * few cells from it, where it is seen up close (out of view, a copy too) (a level of the picker of detail, `draw: 'baked'`, where no levels are said for it: `near` is its `from`); `model` is a simpler one to bake in the place of its own (with the same animations), for the copies. Copies
	 * snap from one animation to the next rather than blending, and draw no line of ink
	 */
	baked?: boolean | { near?: number; model?: ModelDef }
	/** How its entities are drawn by their distance (`DetailLevel`), over everything said of its model (`ModelDef.detail`) */
	detail?: DetailLevel[]
	/** A colour laid over it, decided again whenever its state comes in: frozen blue, a boss's purple. Nothing for none */
	tintFor?: (entity: EntityView) => [number, number, number] | undefined
	/** How it fades while its enemies cannot see it, over the game's (`GameView.units.unseen`) field by field */
	unseen?: UnseenLook
	/**
	 * The joint of its model that turns to whom it shoots at while the rest stands still (`AimLook`): a tower's gun, a
	 * wagon's bow. The whole unit faces them, and nothing turns by itself, when left out
	 *
	 * @beta
	 */
	aim?: AimLook
	/** The colour laid over an illusion of it its side sees for what it is (`tintFor` first): pale blue when left out, `false` for none */
	illusion?: [number, number, number] | false
	/**
	 * A mark of a clip it plays is reached (`ClipDef.marks`, set in Model Setup): its name and the clip. The client does
	 * what the name says (`hit` sounds the blow, `foot` the footstep, `fx:<effect>` and `sound:<sound>` play those of the
	 * game's); returning `true` says the game did it, and the client does not. Marks of other names are the game's alone
	 */
	onMark?: (entity: EntityView, mark: { name: string; clip: string }) => boolean | void
	/** The clip it keeps playing, decided every frame from how it moves: a combat stance, a limp when badly hurt. The usual when nothing */
	loop?: (entity: EntityView, motion: { speed: number; walking: boolean }) => string | undefined
	/** The clip of an attack of its, by what it is at (`target`, when the player sees it): swings that take turns. The usual when nothing */
	attackClip?: (entity: EntityView, target?: EntityView) => string | undefined
	/** The clip of a cast of its, by the ability and its level. What `casts` says when nothing */
	castClip?: (entity: EntityView, ability: string, level?: number) => string | undefined
	/**
	 * The HUD over it (see `UnitHudDef`): a plate (`UnitHudPlate`: widgets as data) or plates with rules around them, or a
	 * function deciding it every frame, `null` for none. Over the game's (`GameView.units.hud.def`) and the client's;
	 * `client.unitHud.defs` changes it while the game runs @beta
	 */
	unitHud?: UnitHudSource
	/** What a shot of its looks like, decided for every shot: a flaming arrow on a critical strike, by the rules' `look`. `shot` when nothing */
	shotFor?: (projectile: ProjectileView, shooter?: EntityView) => ShotDef | undefined
	/**
	 * What it breaks into when it dies, instead of falling over: pieces that fly away from what killed it and settle,
	 * with physics (see `Debris`), like a skeleton falling apart into bones. It falls over where there is no physics
	 */
	debris?: DebrisPiece[]
	/**
	 * Breaks its own model into about this many pieces when it dies, which fly away from what killed it and settle: a
	 * building coming down. With `debris`, both. It falls over where there is no physics
	 */
	shatter?: number
	/**
	 * Makes every one of them look a little different, for things that stand in numbers like trees.
	 * `scale` is how much bigger or smaller they get (0.2: up to a fifth), `lean` how far they tip, in radians
	 */
	vary?: { scale?: number; lean?: number }
	/**
	 * Its portrait in a box (the HUD's faces, a speaker's): a model of its own or its own, framed on its head and
	 * shoulders from its bounds, playing its idle and its talk as a speaker; each field over that (`PortraitLook`).
	 * `looks.json`'s `portrait` is laid over it field by field
	 */
	portrait?: PortraitLook
}

/**
 * A stage of a building going up (`ConstructionLook.stages`), from a share of its progress on: another model
 * (a foundation, a scaffold), nodes of its model shown or hidden (the roof from 80%), an effect and a sound as it begins
 *
 * @beta
 */
export interface ConstructionStage {
	/** From this share of its progress on, 0 to 1 */
	at: number
	/**
	 * The model it is drawn with during this stage: a model (or its path under `models/`, at the type's model's size). The
	 * type's own model where the stage names none (the finished building, its nodes shown by `show`)
	 */
	model?: ModelDef | string
	/** Nodes of its model, by name, shown or hidden from here (each stays as the last stage left it) */
	show?: readonly string[]
	/** Names of nodes of the stage's model to hide from here on */
	hide?: readonly string[]
	/** An effect played on it as the stage begins, at a point of its model (`point`) */
	fx?: string | FxDef
	/** A point of the stage's model (`ModelDef.points`) its effect plays at; the model's middle when left out */
	point?: string
	/** A sound of the game's as the stage begins */
	sound?: string
}

/**
 * How a building looks as it goes up (`UnitLook.construction`), each part as a game likes, together
 *
 * @beta
 */
export interface ConstructionLook {
	/** Stages by progress (`ConstructionStage`): models, nodes shown, an effect and a sound as each begins */
	stages?: readonly ConstructionStage[]
	/** A clip of its model played along with its progress, as a classic RTS building's birth: `birth` */
	clip?: string
	/**
	 * How it comes up: grows up out of the ground (`grow`, as it always did), rises out of it (`rise`), fades in (`fade`),
	 * is revealed from the ground up by a cut with a glowing edge (`reveal`, `revealColor`), or stands as it will
	 * (`none`). `grow` when left out
	 */
	motion?: 'grow' | 'rise' | 'fade' | 'reveal' | 'none'
	/** The glowing edge of `reveal`: its colour, and how tall it is in world units */
	revealColor?: [number, number, number]
	/** How tall the glowing edge of `reveal` is, in world units */
	revealEdge?: number
	/** What plays while builders work at it, at each blow: an effect at the builder's point (`at`: a hand), a sound */
	working?: { fx?: string | FxDef; at?: string; sound?: string; params?: FxParams }
	/** What plays as it is done */
	done?: { fx?: string | FxDef; sound?: string }
	/** What plays as it is called off, and how it goes: folds into the ground (`fold`, when left out), sinks, or a death's look */
	cancelled?: { fx?: string | FxDef; sound?: string; look?: 'fold' | 'sink' | DeathLook }
	/** The same, for its upgrade into another type (`UnitTypeDef.upgradesTo`): by the upgrade's progress */
	upgrade?: Omit<ConstructionLook, 'upgrade' | 'cancelled'>
}

/**
 * Where and how a unit stands as it is drawn, written in place by a look's code (`UnitLook.pose`, a construction of
 * the game's own): where, which way it faces and how it is tipped, its size
 *
 * @beta
 */
export interface Placement {
	/** Where it stands: across */
	x: number
	/** Up */
	y: number
	/** Deep */
	z: number
	/** The way it faces, round y; then how it is tipped round x and round z (thrown, toppling) */
	yaw: number
	/** How it is tipped round x */
	pitch: number
	/** How it is tipped round z */
	roll: number
	/** Its size across */
	sx: number
	/** Its size up */
	sy: number
	/** Its size deep */
	sz: number
}

/**
 * A look of something hurt (`UnitLook.damaged`), on while its health is under a share of all of it
 *
 * @beta
 */
export interface DamagedStage {
	/** On while its health is under this share of all of it, 0 to 1: 0.5 for under half */
	below: number
	/** What tells it apart from the others, for stages decided in code: its place in the list when left out */
	id?: string
	/** An effect on it while it is on, at a point of its model, or at each of several (`['roof', 'door']`) */
	fx?: string | FxDef
	/** A point of the model the effect plays at, or each of several; its middle when left out */
	at?: string | readonly string[]
	/** Knobs given to the effect, over its own defaults */
	params?: FxParams
	/** Another model it is drawn with while it is on: the damaged building. Not drawn yet */
	model?: ModelDef
	/** A clip it plays over and over while it is on: a limp, a sway. Not played yet */
	clip?: string
	/** A sound of the game's as it comes on */
	sound?: string
}

/**
 * How something looks while it burns (`UnitLook.burning`, `GameView.units.burning`), in a game with the burning pack
 * (`burningPack`, `onFire`): an effect on it (the ready-made `fire`, flames, embers, smoke and a light, when left
 * out), a sound as it catches, a colour over it, and the colour it chars to as it burns. What a field leaves out is
 * the game's, then the client's. View only: the rules say what burns, for how long, and what kind of burning it is
 * (`how`), which `how` here says the look of
 *
 * @beta
 */
export interface BurningLook {
	/** The effect on it while it burns, by name in `GameView.fx.defs` or as a definition: `fire` when left out; false for none */
	fx?: string | FxDef | false
	/** A point of its model the effect plays at, or each of several (`['crown', 'trunk']`): over its middle when left out */
	at?: string | readonly string[]
	/** Knobs given to the effect, over its own: its size goes by how tall the thing is when left out */
	params?: FxParams
	/** A sound of the game's as it catches, heard from where it stands */
	sound?: string
	/** Whether its effect gives light (the effect's `light`), for the nearest few that burn (`ViewBurning.lights`): yes when left out */
	light?: boolean
	/** A colour over it from the moment it catches (0..1 each), as frost's blue or a blight's green: none when left out */
	tint?: [number, number, number]
	/**
	 * The colour it chars to as it burns, from its own at the start to this when it burns down (0..1 each, multiplied
	 * into its colours): near black when left out; false keeps its colours. Kept on what was put out, as far as it burnt
	 */
	char?: [number, number, number] | false
	/** Said otherwise for a kind of burning (`BurnsDef.how`: `withered`, `frozen`), over this, by the word the rules give it */
	how?: Record<string, BurningLook>
}

/**
 * How things burn on the screen for the whole game (`GameView.units.burning`): the look of every type that says
 * nothing of its own (`BurningLook`), and how many effects and lights a forest fire may have at once
 *
 * @beta
 */
export interface ViewBurning extends BurningLook {
	/** How many burning things nearest the camera play their effect at once: the rest are only charred. 40 when left out */
	most?: number
	/** How many of those, the nearest, give light: 6 when left out (the scene's lights are few) */
	lights?: number
}

/**
 * How something reacts to a hit (`UnitLook.onHit`)
 *
 * @beta
 */
export interface HitLook {
	/** An effect where it is struck: at a point of its model (its middle when left out) */
	fx?: string | FxDef
	/** A point of the model the effect plays at; its middle when left out */
	at?: string
	/** Knobs given to the effect, over its own defaults */
	params?: FxParams
	/** A colour over it for a moment (white, `[1, 1, 1]`), or for so long */
	flash?: [number, number, number] | { color: [number, number, number]; time?: number }
	/** How hard the view shakes, about 1 for a big blast */
	shake?: number
	/** A sound of the game's */
	sound?: string
	/**
	 * A clip it flinches with, by name, or one of several at random: played only where it does nothing else (a swing
	 * or a cast is not cut for it, `ClipOptions.unlessBusy`), on the part of the body the clip says (`ClipDef.mask`). The
	 * way it was struck from is the game's to read: `onHit` as a function has the hit (`HitEvent.source`)
	 */
	clip?: string | readonly string[]
}

/**
 * A hit, as the screen is told of it (`UnitLook.onHit`)
 *
 * @beta
 */
export type HitEvent = Extract<SessionEvent, { type: 'damage' }>

/**
 * How blood looks where something is hit or dies (see `UnitLook.blood`)
 *
 * @beta
 */
export interface BloodLook {
	/** The blood's colour as red, green, blue (0..1); the client's red when left out */
	color?: [number, number, number]
	/** How many drops fly: 14 for a hit and 40 for a death when left out, none for 0 */
	amount?: number
	/** How big the pools it leaves are, across: none for 0 */
	pool?: number
	/** Seconds the pools stay on the ground: 30 when left out */
	seconds?: number
	/**
	 * The effect sprayed, in the place of the ready-made `blood-spray`, told the same knobs (`amount`, `color`, `tint`,
	 * `speed`, `height`): `blood-burst` for a death that bursts, a game's own by name @beta
	 */
	spray?: string | FxDef
}

/**
 * A hit or a death that may draw blood, as the screen is told of it
 *
 * @beta
 */
export interface BloodEvent {
	/** Whether the event is a hit or a death */
	kind: 'hit' | 'death'
	/** For a hit: how much, of what, whether a weapon dealt it, and who */
	amount?: number
	/** The damage type of a hit, as the rules name it (`DamageType`) */
	damageType?: string
	/** Whether a hit was dealt by an attack, not by a spell or other cause */
	attack?: boolean
	/** The id of the entity that dealt the hit */
	source?: number
	/** For a death: where the killer stood, when the player saw it */
	from?: { x: number; z: number }
}

/**
 * An outline put on something (`client.outline`): changed, or taken off
 *
 * @beta
 */
export interface OutlineHandle {
	/** Draws it with another look */
	set(look: OutlineLook): void
	/** Takes it off */
	remove(): void
}

/**
 * A line around a thing's silhouette on the screen, or a glow past its edges (`kit.outline`, `GameView.units.hover`,
 * `select` and `target`): as wide wherever it stands and however its model was made, over a unit's own skeleton, a
 * building's copy, a copy of a crowd (drawn with its own skeleton while outlined), a doodad or an item on the ground
 *
 * @beta
 */
export interface OutlineLook {
	/** Pale gold when left out */
	color?: [number, number, number]
	/** How wide, in pixels: 2 when left out (a glow's: how far it reaches, 2 too) */
	width?: number
	/**
	 * Breathes: the line swells from half its width to all of it and back over so many seconds a round (`true` for 1.2);
	 * steady when left out
	 */
	pulse?: number | boolean
	/**
	 * Seen whole where the ground, a wall or another unit stands between the camera and it (a mission's "go here" on a
	 * building behind a hill). Left out, the parts hidden are dimmed, which reads the scene's depth: one pass of it more
	 * while anything is outlined so
	 */
	throughWalls?: boolean
	/**
	 * A line along the edge (`line`, when left out), a soft glow out from it (`glow`: a thing that can be cast on, a pickup),
	 * or the thing's own shape where something hides it (`behind`: nothing where it is seen; `width` is how strong, 0..1)
	 */
	style?: 'line' | 'glow' | 'behind'
}

/**
 * How a unit its enemies cannot see fades (`GameView.units.unseen`, `UnitLook.unseen` over it field by field): one
 * invisible or camouflaged. Its own side sees it through from then on, its edges shining; before an enemy's eyes it
 * fades to nothing, and in again as it comes back. Its shadow, what it holds, its bar, its lights go along; turned back
 * halfway it goes on from where it is. What is said here is what differs from the client's own, given with each field
 *
 * @beta
 */
export interface UnseenLook {
	/** How much of it its own side sees, 0 to 1 (0.58) */
	opacity?: number
	/** The seconds it takes to fade out (0.6) */
	out?: number
	/** The seconds it takes to come back (0.35) */
	in?: number
	/**
	 * How its edges shine while it is faded, for its side to find it by: their colour (a pale blue) and how strong, 0 to 1
	 * (0.8). `false` for none
	 */
	rim?: { color?: [number, number, number]; strength?: number } | false
	/**
	 * An effect played on it as it fades out and as it comes back, or one for each: made for a body 1.8 cells tall, as
	 * much bigger as the unit is taller. None when left out
	 */
	fx?: string | { out?: string; in?: string }
	/**
	 * Who is drawn faded beside those the rules say are unseen: one of the player's side hidden by where it stands (tall
	 * grass), which its enemies cannot tell and the engine does not say. Asked of every unit every frame, so cheap. The
	 * view's (`GameView.units.unseen`), not a type's
	 */
	also?: (entity: EntityView) => boolean
}

/**
 * The part of a model that aims (`UnitLook.aim`): one joint, with all that hangs from it (the muzzle its shots leave
 * from too), turns about the vertical to whom its unit shoots at, over whatever its clips do with it, there by the blow;
 * a while after the last shot it goes home. What does not walk, a building, then stands the way it was put up, its aim
 * alone turning; what walks keeps its aim on its foe as it goes. The joint has to point ahead (+z of the glb) as it rests
 *
 * @beta
 */
export interface AimLook {
	/** The joint, by its name in the model: `'turret'`. None: nothing turns, and what does not walk stands as it was put up all the same */
	joint?: string
	/** How fast it turns, in radians a second (7): faster where the blow comes sooner; a quarter of it on its way home */
	speed?: number
	/** How far it tips up and down to them as well, in radians either way: not at all when left out */
	pitch?: number
	/** Seconds it goes on aiming after a blow (3): longer than from one attack to the next */
	hold?: number
	/**
	 * Which way what does not walk stands, in radians as an entity's `facing`, or worked out from the way it faced when
	 * it was first seen, which is the way it stands when left out: one first seen in the middle of a fight has turned
	 */
	stands?: number | ((faced: number) => number)
}

/**
 * The outline of what the pointer is over (`GameView.units.hover`): drawn on the screen around its silhouette alone.
 * An `OutlineLook`, by its older name
 *
 * @beta
 */
export type HoverLook = OutlineLook

/**
 * How the line around a model is drawn: its colour and thickness
 *
 * @beta
 */
export interface InkLook {
	/** The line's colour as red, green, blue (0..1); the client's when left out */
	color?: [number, number, number]
	/** How thick, in the model's own units */
	width?: number
}

/**
 * Sparks something that flies leaves behind: how many in a second, and what colours
 *
 * @beta
 */
export interface TrailDef {
	/** The sparks' colour as red, green, blue (0..1) */
	color: [number, number, number]
	/** A second colour mixed into the sparks; none when left out */
	tint?: [number, number, number]
	/** How many sparks there are in a second */
	count: number
}

/**
 * An effect of a shot (`ShotDef.fx`, `ShotDef.impact`): by name, as it is, or with knobs of its own
 *
 * @beta
 */
export type ShotFx = string | FxDef | { fx: string | FxDef; params?: FxParams; scale?: number }

/**
 * How a shot turns over as it flies (`ShotDef.spin`), in turns a second
 *
 * @beta
 */
export interface ShotSpin {
	/** Head over heels, the way it goes: a keg, a bomb */
	tumble?: number
	/** Flat round, as a thrown ring does */
	whirl?: number
	/** About its own length, as a bolt does */
	roll?: number
}

/**
 * What an attack sends on its way
 *
 * @beta
 */
export interface ShotDef {
	/** The shot's colour as red, green, blue (0..1); the client's when left out */
	color?: [number, number, number]
	/** How big the ball is, or how long the model */
	size?: number
	/**
	 * How high it rises over its way, as a part of how far it goes, its nose up as it climbs and down as it falls. Left
	 * out, a shot at the ground rises 0.35 and one after somebody flies straight
	 */
	arc?: number
	/**
	 * How it turns over as it flies, in turns a second, beside pointing the way it goes: head over heels (`tumble`: a keg, a
	 * bomb), flat round (`whirl`: a thrown ring), about its own length (`roll`: a bolt). None when left out
	 */
	spin?: ShotSpin
	/**
	 * The point of the shooter's model it leaves from (`ModelDef.points`): its `launch` point when left out, and the height of
	 * its hands when it has neither
	 */
	from?: string
	/** A model under public/models in the place of the ball, made one unit long and pointing ahead, like 'props/arrow.glb' */
	model?: string
	/** Sparks left behind by the shot as it flies; none when left out */
	trail?: TrailDef
	/**
	 * What is different about it while whoever shoots carries a buff, by the id of the buff: any of its fields (a model, a
	 * colour, a trail, its effects, where it lands), over its own. The first buff named that the shooter carries
	 */
	whileBuff?: Record<string, Omit<ShotDef, 'whileBuff'>>
	/** Nothing drawn: a shot as quick as a bullet, which the game shows its own way (its hit, a flash), or not at all */
	hidden?: boolean
	/**
	 * An effect carried with it as it flies (`fireball`'s flames, its streak), turned the way it goes, let finish as it
	 * lands: what is left behind ends by itself. In the place of the ball where it names no `model`. By name, as it is,
	 * or with knobs of its own (`{ fx: 'fireball', params: { size: 0.6 } }`) @beta
	 */
	fx?: ShotFx
	/**
	 * An effect played where it lands (`explosion`): where it names none, what its `fx`'s knob `impact` names, at its
	 * `impactSize` (as `fireball` has); `false` for none @beta
	 */
	impact?: ShotFx | false
	/**
	 * Draws the shot the game's own way, in the place of the ball or the model: a beam from the shooter to it, a bolt of
	 * lightning, a spinning blade. Made as it leaves, told where it is every frame as the client flies it, disposed as
	 * it lands
	 */
	draw?: (shot: ShotContext) => ShotDrawing
}

/**
 * The clips an attack or a cast plays (`AttackLook.clip`, `CastLook.clip`): one, or several played in turn
 * (`'turn'`, as they are listed) or at random (`'random'`). Never the same twice running where there are several
 *
 * @beta
 */
export type ClipOrder = 'turn' | 'random'

/**
 * A streak behind a melee swing (`AttackLook.trail`, `FeelLook.trails`): a ribbon drawn from a point of the model (a
 * hand, a blade's tip) over the moments about the blow
 *
 * @beta
 */
export interface SwingTrailLook {
	/**
	 * Its colour as red, green, blue (0..1), or `team`: the colour of the swinger's player, lightened a little, which
	 * reads on bright ground where white does not. The feel's (`TrailsFeel.color`, `team`) when left out
	 */
	color?: [number, number, number] | 'team'
	/** How wide, in world units: 0.12 when left out */
	width?: number
	/** How long it trails, in seconds: 0.16 when left out */
	seconds?: number
	/**
	 * The point it is drawn from: a point of the model (`ModelDef.points`) or a node of its file, by name. The right
	 * hand of the shared characters (`handslot.r`) when left out
	 */
	at?: string
	/** How far from there, in the node's own units: toward a blade's tip */
	offset?: [number, number, number]
	/** How see-through, 0..1: 0.7 when left out */
	alpha?: number
}

/**
 * How one of a unit's attacks looks and sounds (`UnitLook.attacks`, by the attack's place in `UnitTypeDef.attacks`), as
 * data: each field left out is the unit's own. Timing stays the simulation's (`AttackDef.damagePoint`, `recovery`):
 * the clip is fitted about the blow, and `damagePointFromClip` gives the damage point a clip's `hit` mark says
 *
 * @beta
 */
export interface AttackLook {
	/**
	 * The clip it swings or shoots with, or several to take turns (`order`): never the same twice running where there are
	 * several. The model's `attack` when left out; `attackClip` decides over it in code
	 */
	clip?: string | readonly string[]
	/** How several clips take turns: in the order they are listed (`turn`, when left out), or at random (`random`) */
	order?: ClipOrder
	/**
	 * The clip of a critical strike: as the blow lands critically (a shot leaves with a critical strike), the swing goes
	 * on as this clip, from its own blow (its `hit` mark)
	 */
	crit?: string
	/**
	 * How fast its clip plays: a factor on the speed it is fitted to the swing with (1.2 a little faster, 0.8 slower), or
	 * `fixed` to play it at its own pace, not fitted to the swing (the blow on the screen is then the clip's)
	 */
	speed?: number | 'fixed'
	/** What it shoots, over the unit's `shot` field by field; `shotFor` decides over it in code */
	shot?: ShotDef
	/**
	 * An effect at the point it shoots from (`from`) as the shot leaves (a muzzle flash, a bow's string, a glowing hand),
	 * or as the blow lands for an attack that shoots nothing
	 */
	launch?: ShotFx
	/** The point of the model `launch` plays at: the shot's `from`, else its `launch` point, else its middle */
	from?: string
	/**
	 * An effect where it strikes: on what a blow struck (sparks, a splash of light), or where a shot lands where its shot
	 * says none. `false` for none
	 */
	impact?: ShotFx | false
	/** A sound of the game's as it swings or shoots, in place of the unit's `attack` sound */
	sound?: string
	/** A sound of the game's as its blow lands or its shot arrives, in place of the unit's `hit` sound */
	hitSound?: string
	/**
	 * The streak behind its swing (`SwingTrailLook`), over the game's (`FeelLook.trails`); `false` for none. A melee
	 * attack has the game's where it says nothing, one that shoots none
	 */
	trail?: SwingTrailLook | false
	/**
	 * What is different about it while the unit carries a buff, by the id of the buff: any field (its clips, what it
	 * shoots, its effects, its sounds, its trail), over its own; the shot field by field over its shot. The first buff
	 * named that the unit carries
	 */
	whileBuff?: Record<string, Omit<AttackLook, 'whileBuff'>>
}

/**
 * How casting an ability looks (`AbilityLook.cast`), as data: the clip, how fast, an effect on the hands, a sound. The
 * model's `casts` and the unit's `castClip` say over its clip
 *
 * @beta
 */
export interface CastLook {
	/** The clip it casts with, or several to take turns (`order`), never the same twice running */
	clip?: string | readonly string[]
	/** How several clips take turns: in turn (`turn`, when left out) or at random */
	order?: ClipOrder
	/** A factor on the speed the clip is fitted with (to the windup, or to `castTimes`), or `fixed` for its own pace */
	speed?: number | 'fixed'
	/**
	 * An effect on the caster while it casts, at each point of `at`: a glow in its hands. Stopped as the cast goes off,
	 * is called off, or the caster dies. The wind-up's seconds are its knob `time`; a cast with no wind-up has none
	 */
	fx?: ShotFx
	/**
	 * The points of the model the effect plays at, by name: a point (`ModelDef.points`) or a node of its file, one or
	 * several (`['handslot.r', 'handslot.l']`). Its middle when left out
	 */
	at?: string | readonly string[]
	/** A sound of the game's as it begins to cast, heard from the caster */
	sound?: string
}

/**
 * What a shot drawn the game's way is made from (`ShotDef.draw`): the shot, whoever shot it, where it left from, and
 * the client's render kit (the scene, the models, where each entity is drawn)
 *
 * @beta
 */
export interface ShotContext {
	/** The shot being drawn: its position, type and the entity that shot it */
	readonly projectile: ProjectileView
	/** The unit that shot it; none where the shooter is not in view or gone */
	readonly shooter?: EntityView
	/** Where it left from: the point of its shooter's model, or its hands */
	readonly from: { x: number; y: number; z: number }
	/** The render kit: its shapes, the models and where each entity is drawn */
	readonly kit: LiteRenderKit
}

/**
 * How a unit moves besides its clips, as the client moves it (`UnitLook.motion`): each as much as it says, 0 for
 * none, today's when left out
 *
 * @beta
 */
export interface MotionLook {
	/** How far a melee attacker lunges at its target: 0.3 when left out */
	lunge?: number
	/** How far up and down what flies bobs: 0.12 when left out */
	bob?: number
	/** How far what is thrown into the air rolls and tips, a part of today's: 1 when left out */
	roll?: number
	/** How far a boat rocks on the water: 0.06 when left out */
	rock?: number
	/** How high what is thrown into the air (knocked up) gets: 1.9 when left out */
	thrown?: number
	/** Seconds what was knocked down takes to get up: 1.1 when left out */
	rise?: number
	/** How high over the ground what flies is held while something pulls it down: 0.35 when left out */
	grounded?: number
	/** How fast what flies is pulled down, or lets itself up again, in units a second: 7 when left out */
	climb?: number
	/**
	 * How a building going up shows: growing up out of the ground (`grow`, when left out), from the ground up behind a
	 * glowing edge (`reveal`), as it will stand (`none`), or the game's own, given how far along it is (0 to 1) and where
	 * it stands (`Placement`, written in place)
	 */
	construction?: 'grow' | 'reveal' | 'none' | ((progress: number, place: Placement) => void)
}

/**
 * A shot drawn the game's way (`ShotDef.draw`)
 *
 * @beta
 */
export interface ShotDrawing {
	/** Where it is now, every frame, and which way it is going (yaw, pitch, in radians) */
	move(at: { x: number; y: number; z: number }, heading: { yaw: number; pitch: number }): void
	/** It landed, or was lost from sight: what it leaves behind, then gone */
	dispose(): void
}

/**
 * How abilities and buffs show in the world, by their id
 *
 * @beta
 */
export interface AbilityLook {
	/** The colour of the ability's drawing as red, green, blue (0..1) */
	color: [number, number, number]
	/**
	 * Name of the style that draws it, one of the client or one the game brought along. `ring` when left out.
	 * Of the client: ring, a ring on the ground. tornado, a whirlwind that forms where it is cast and travels
	 * with what is sent on its way. smash, the ground breaks open. tether, a rope from the caster to the target.
	 * missile, an arrow, a rock or a bird of light on its way. burst, sparks where it is cast. slam, the ground thrown up
	 * around the caster. mark, a place on the ground where something is about to happen or goes on
	 */
	style?: string
	/**
	 * For buffs: name of the style that draws it on whoever carries it, for as long as they do. Of the client: glow.
	 * Without one, a small light above the unit says that there is something on it
	 */
	aura?: string
	/** For tethers: the buff on the target that the rope lasts as long as */
	until?: string
	/** Whatever else a style of the game wants to be told */
	options?: Record<string, unknown>
	/**
	 * A look for each effect of the ability, over this one (what an entry leaves out is this look's): its missile, what
	 * it strikes, its zone, its rush. Found by the effect's `look` name (`EffectCommon.look`), else by its place in the
	 * ability (`'0'`, `'1'`…: every effect first to last, each before those it holds: `effectIndex`), else by its type
	 * (`missile`, `zone`, `after`, `dash`, `pull`, `knockback`…). An orb out and back is one, Flame Strike's fall and
	 * its burning ground two
	 *
	 * @beta
	 */
	effects?: Record<string, Partial<AbilityLook>>
	/**
	 * The ground it covers drawn for everyone who sees it: while it is wound up (`castTime`, the ability's shape aimed),
	 * a delayed blast until it goes off, a zone for its life, a cast with a shape as it goes off. Yes when left out; false
	 * draws none (what the style draws stays)
	 *
	 * @beta
	 */
	ground?: boolean
	/**
	 * An effect of the view's (`GameView.fx.defs`) played with it: on a zone for its life (stopped as it ends), on a unit
	 * rushing for as long as it rushes, at a strike where it lands
	 *
	 * @beta
	 */
	fx?: string
	/**
	 * Of a rush (a dash, a pull, a throw): a trail behind who is moved, in its colour. Yes when left out; false draws
	 * none
	 *
	 * @beta
	 */
	trail?: boolean
	/**
	 * Of a missile that springs on (`bounce`): a link from each it struck to the next, by one of the effects drawn between
	 * two (`linkFx`: `chain`, `ray`, `tether`) or the view's own. `chain` when left out; false draws none
	 *
	 * @beta
	 */
	link?: string | false
	/**
	 * Of a buff: its carrier drawn as this unit type for as long as it carries it (a polymorph, Hex), in its own owner's
	 * colour
	 *
	 * @beta
	 */
	drawnAs?: string
	/**
	 * Of a buff that stacks: its stacks over its carrier, a pip each (a bleed, a marksman's rings), up to `max`
	 *
	 * @beta
	 */
	counter?: boolean | { max?: number }
	/**
	 * Of a buff that takes control (`BuffDef.control`): the mark over its carrier while it holds (fear, charm, taunt), in
	 * this look's colour. Drawn for every one when left out; false draws none
	 *
	 * @beta
	 */
	marker?: boolean
	/**
	 * How casting it looks on the caster (`CastLook`): the clip or clips, how fast, an effect on the hands, a sound. The
	 * model's `casts` and the unit's `castClip` say over its clip
	 *
	 * @beta
	 */
	cast?: CastLook
}

/**
 * Ability and buff looks, keyed by the ability's or buff's id
 *
 * @public
 */
export type AbilityLooks = Record<string, AbilityLook>

/**
 * Things by id. With the ids left as any text (the default), a plain record. With the ids named (`GameView<TdUnit>`),
 * only those ids may be written, a slip in one does not compile, and not every id has to be there
 *
 * @beta
 */
export type Keyed<K extends string, V> = string extends K ? Record<string, V> : { [P in K]?: V }

/**
 * The same, with every id there: one left out does not compile either
 *
 * @beta
 */
export type KeyedAll<K extends string, V> = string extends K ? Record<string, V> : { [P in K]: V }

/**
 * How the unit types look, by their id. With the ids named, every unit type has its look: one forgotten would be
 * drawn as a plain box
 *
 * @public
 */
export type UnitLooks<U extends string = string> = KeyedAll<U, UnitLook>

/**
 * The look given to a unit type that has none: a plain box 1.4 high in the owner's colour
 *
 * @beta
 */
export const fallbackLook: UnitLook = {
	height: 1.4,
	shapes: [{ shape: 'box', size: [0.7, 1.2, 0.7], offset: [0, 0.6, 0], color: 'team' }]
}
