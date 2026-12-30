import type { LiteFxContext } from '../../lite/fx/FxView'
import type { Vec2 } from '@v12-engine/engine'
import type { LightDef } from '#client/client/lights'

/*
 * What an effect is made of (effects plan A1, B1): a timeline of parts (particles, a model, a light, a mark on the
 * ground, a sound, a shake, a flash, a trail, other effects), the knobs it opens (`params`), and how it ends. Each is
 * declared, or the game's own in code (`make`), and played by name or as it is (`kit.fx.play`).
 */

/**
 * The knobs of an effect by name (`FxDef.params`): numbers, colours, words, switches, and the knobs of the effects
 * it is made of (`smoke: { darkness: 0.8 }`). What a field of a part reads (`size: (p) => p.size * 2`)
 *
 * @beta
 */
export type FxParams = { readonly [name: string]: any }

/**
 * A field of a part: as it is, or read from the effect's knobs as it plays (`(p) => p.size * 2`), again whenever they
 * change (`handle.set`)
 *
 * @beta
 */
export type Param<T> = T | ((params: FxParams) => T)

/**
 * A colour: 0 to 1 each (`[1, 0.5, 0.1]`), with how opaque (`[1, 0.5, 0.1, 0.6]`), or CSS hex (`'#ff7a1a'`,
 * `'#ff7a1a99'`)
 *
 * @beta
 */
export type FxColor = readonly [number, number, number] | readonly [number, number, number, number] | string

/**
 * A number between two, picked for each particle: one number for always the same
 *
 * @beta
 */
export type Range = number | readonly [min: number, max: number]

/**
 * A number over a particle's life (0 born, 1 gone): one for always, `[from, to]`, or keys (`[[0, 0.2], [0.3, 1], [1,
 * 1.5]]`), each with a second number for a random between the two (`[0, 0.2, 0.4]`)
 *
 * @beta
 */
export type FxCurve = number | readonly [from: number, to: number] | readonly (readonly [t: number, value: number, max?: number])[]

/**
 * A colour over a particle's life: one for always, `[from, to]`, or keys (`[[0, '#fff'], [0.4, '#ff8030'], [1,
 * '#30303000']]`), each with a second colour for a random between the two (`[0, '#ff8030', '#ffd060']`)
 *
 * @beta
 */
export type Gradient = FxColor | readonly [from: FxColor, to: FxColor] | readonly (readonly [t: number, color: FxColor, other?: FxColor])[]

/**
 * Where particles start, and which way they go from there. A word for its shape with what it is when left out, or
 * the shape with its sizes, in world units (a cell is 1):
 * - `point`: all from one point, along `direction`;
 * - `sphere`, `hemisphere`: from inside one (`rim`: from its surface), outward;
 * - `box`: from inside a box, along `direction`;
 * - `cone`: from its tip outward, `angle` wide (radians), as a fountain or a torch's flame;
 * - `cylinder`: from inside one standing up (`rim`: its side), outward, or along `direction`;
 * - `ring`: from a circle on the ground, outward: a shockwave's dust;
 * - `mesh`: from the surface of a mesh: the model of the entity the effect is on when `mesh` is left out;
 * - `ground`: from the ground under a radius, following its rises and falls: a burning field, dust over an area;
 * - `custom`: from where code says, each one (on the CPU): cells of a layer, a path, a shape of the game's
 *
 * @beta
 */
export type EmitterShape =
	| 'point'
	| 'sphere'
	| 'hemisphere'
	| 'box'
	| 'cone'
	| 'cylinder'
	| 'ring'
	| 'mesh'
	| 'ground'
	| { type: 'point' }
	| { type: 'sphere' | 'hemisphere'; radius?: number; rim?: boolean }
	| { type: 'box'; size?: readonly [number, number, number] }
	| { type: 'cone'; radius?: number; angle?: number }
	| { type: 'cylinder'; radius?: number; height?: number; rim?: boolean }
	| { type: 'ring'; radius?: number }
	| { type: 'mesh' }
	| { type: 'ground'; radius?: number }
	| {
			type: 'custom'
			/** Where each starts, from where the effect is (or in the world, with `world`): written into `out` */
			position: (out: { x: number; y: number; z: number }) => void
			/** Which way each goes from there: up when left out */
			direction?: (out: { x: number; y: number; z: number }) => void
			/** Whether `position` is in the world rather than from where the effect is */
			world?: boolean
	  }

/**
 * A texture particles are drawn with: one made in the page (`dot`, `soft`, `puff`, `spark`, `flare`, `ring`, `drop`,
 * `square`, `stain`, `crack`, `rays` a sunburst, `streak` a soft line, `bubble`, `splat` a splatter, `plus` a cross, `leaf`), or a picture by its path under `textures/` in the game's files or the shared ones
 * (`'fx/smoke.png'`, of `@v12-engine/assets`' `fx` group)
 *
 * @beta
 */
export type ParticleTexture =
	| 'dot'
	| 'soft'
	| 'puff'
	| 'spark'
	| 'flare'
	| 'ring'
	| 'drop'
	| 'square'
	| 'stain'
	| 'crack'
	| 'rays'
	| 'streak'
	| 'bubble'
	| 'splat'
	| 'plus'
	| 'leaf'
	| (string & {})

/**
 * A texture of frames (`ParticleDef.flipbook`): how many across and down, played at `fps` frames a second (once over
 * a particle's life when left out, 0 to hold the frame it starts at), from a random frame (`random`), over and over
 * (`loop`)
 *
 * @beta
 */
export interface Flipbook {
	/** Columns of frames across the texture */
	columns: number
	/** Rows of frames down the texture */
	rows: number
	/** Frames a second; once over a particle's life when left out, 0 to hold the first frame */
	fps?: number
	/** Whether each particle starts at a random frame */
	random?: boolean
	/** Whether it goes back to the first frame at the end */
	loop?: boolean
	/**
	 * Read as a page is: the first frame at the top left, each the right way up. Without it the frames are counted from
	 * the bottom row and each is drawn turned over, as the shared art's own sheets are painted for
	 */
	upright?: boolean
}

/**
 * An emitter of particles (effects plan B1), drawn by the renderer's particles. Every field reads the effect's knobs
 * (`Param`). Sizes and speeds are in world units (a cell is 1), times in seconds
 *
 * @beta
 */
export interface ParticleDef {
	/** Where they start and which way they go (`EmitterShape`): a point when left out */
	shape?: Param<EmitterShape>
	/** How many a second, for as long as the part lasts. None when left out */
	rate?: Param<number>
	/** How many at once, at moments of the part (seconds from its start): an explosion's `[{ at: 0, count: 80 }]` */
	bursts?: Param<readonly { at: number; count: number }[]>
	/** Seconds each lasts: 1 when left out */
	lifetime?: Param<Range>
	/** How fast they set off: 1 when left out */
	speed?: Param<Range>
	/** Which way they set off from a `point`, a `box`, a `cylinder`: between the two, straight up when left out */
	direction?: Param<readonly [number, number, number] | readonly [readonly [number, number, number], readonly [number, number, number]]>
	/** How far from the shape's own way they may go, 0 to 1 (`sphere`, `hemisphere`, `cylinder`): 0 when left out */
	spread?: Param<number>
	/** How hard they are pulled down (up when less than 0): 0 when left out */
	gravity?: Param<number>
	/** How much they slow, 0 (not at all) to 1 (to a stop over their life), or over their life as a curve */
	drag?: Param<FxCurve>
	/** How much they are thrown about (turbulence): how strong, and how big its swirls are. None when left out */
	noise?: Param<number | { strength: number; scale?: number }>
	/** How much the map's wind (`client.wind`) carries them, 0 not at all: smoke 1, sparks 0.2. 0 when left out */
	wind?: Param<number>
	/** How big, across, over their life (`FxCurve`): 0.3 when left out */
	size?: Param<FxCurve>
	/** How much wider than tall, or taller with `billboard: 'stretched'`: 1 when left out */
	stretch?: Param<Range>
	/** Their colour over their life (`Gradient`), its alpha the colour's own: white when left out */
	color?: Param<Gradient>
	/** How opaque over their life, times the colour's own: a fade out when left out (`[1, 0]`) */
	alpha?: Param<FxCurve>
	/** What they are turned to at birth, in radians: 0 when left out, `[0, 6.28]` any way */
	angle?: Param<Range>
	/** How fast they turn, radians a second, over their life: none when left out */
	rotation?: Param<FxCurve>
	/** How fast they go over their life, times the speed they set off with: as they set off when left out */
	velocity?: Param<FxCurve>
	/** What they are drawn with (`ParticleTexture`): a soft round dot when left out */
	texture?: Param<ParticleTexture>
	/**
	 * What they are drawn with where `texture`'s file is not there (a game without `@v12-engine/assets`): a texture made in
	 * the page, its `flipbook` not played. The file is drawn with all the same, as squares, when left out
	 */
	fallback?: ParticleTexture
	/**
	 * A texture of frames, in `columns` and `rows`, played through: `fps` frames a second (once over its life when
	 * left out), from a random frame (`random`), over and over (`loop`)
	 */
	flipbook?: Param<Flipbook>
	/** How they are laid over what is behind: added (`add`, light: fire, sparks), over it (`alpha`: smoke, dust), `multiply` (shade). `add` when left out */
	blend?: Param<'add' | 'alpha' | 'multiply'>
	/**
	 * How they face: the camera (`camera`, when left out), the camera but upright (`up`: flames), long along the way they
	 * go (`stretched`: sparks, rain), or lying flat, facing up (`flat`: ripples, a shockwave): those go up or down only,
	 * not sideways, and grow and turn in place (their `size`, `rotation`)
	 */
	billboard?: Param<'camera' | 'up' | 'stretched' | 'flat'>
	/**
	 * Eaten away as they fade, not faded: the faint parts of their picture go first and the rest keeps its strength, so
	 * that smoke breaks up and a splash falls apart. For a picture painted with that in its alpha. No when left out
	 */
	erode?: Param<boolean>
	/** Darker at night (to a little over half), as what is lit by the sun is: smoke and dust are, fire and sparks are not. No when left out */
	lit?: Param<boolean>
	/** How far over the ground they fade out as they come near it, rather than cut through it. None when left out (on the CPU only) */
	soft?: Param<number>
	/**
	 * So many cells nearer to the camera than they are, for what hides them (to 15): a glow in a hand is not cut off by the
	 * sleeve it is in. They stay where they are on the screen, and as large. None when left out
	 */
	front?: Param<number>
	/** They move with what they come from rather than stay where they were let go: a torch carried. No when left out */
	local?: Param<boolean>
	/** Seconds of it run before it is shown, so a fire is already burning as it comes into view: none when left out */
	prewarm?: Param<number>
	/**
	 * Emitters started from each particle: at its end (`death`: sparks off embers that burn out) or carried with it all
	 * its life (`birth`: a trail of smoke behind each piece). One of the list, picked at random, for each. On the CPU only
	 */
	sub?: readonly { on?: 'death' | 'birth'; particles: ParticleDef }[]
	/** The most that are alive at once: from the rate, the bursts and their lifetime when left out */
	capacity?: number
	/**
	 * Moved on the graphics card where it can: `auto` (when left out) does for a big one (500 alive and more) that asks
	 * for nothing only the CPU does (`sub`, `soft`, `ground`), yes or no always
	 */
	gpu?: 'auto' | boolean
	/**
	 * The group it is drawn in, 0 to 3: 0 (when left out) with the world, hidden behind what stands in front of it;
	 * higher drawn over everything of the lower groups (a mark that must always show)
	 */
	order?: Param<number>
	/** Its name, as the debug tools and what is refused say it: `fx` when left out */
	name?: string
	/**
	 * The emitter over the part's time (`ParticleOver`): how many, how big, of what colour, how fast and from how wide,
	 * as the part goes on. As the fields say all along when left out
	 */
	over?: ParticleOver
}

/**
 * An emitter over its part's time (`ParticleDef.over`), where its other fields go over each particle's life: from 0 as the
 * part starts to 1 at its end (its `for`, or the end of the effect), each times the field it goes with, so `1` is as the
 * field says. A part that goes on until it is stopped has no end to go towards, and stays at its first key.
 *
 * What is let go of takes what these are at that moment and keeps it: what is alive already is not changed
 *
 * @beta
 */
export interface ParticleOver {
	/** How many a second, times `rate`: `[1, 0]` fewer and fewer to none at its end (a trail of sparkles weakening) */
	rate?: Param<FxCurve>
	/** How big they are let go, times `size`. A key's second number: a random between, each */
	size?: Param<FxCurve>
	/**
	 * What they are tinted as they are let go, times `color`: `['#ffffff', '#ff4020']` redder as it goes on, with how opaque.
	 * A system with this is moved on the CPU (its colours are baked in a texture on the graphics card)
	 */
	color?: Param<Gradient>
	/** How fast they set off, times `speed`. A key's second number: a random between, each */
	speed?: Param<FxCurve>
	/** How wide its `shape` is, times its sizes (a radius, a box, a height): `[0.2, 1]` a ring opening. Nothing of a `point` or a `mesh` */
	shape?: Param<FxCurve>
}

/**
 * When a part of an effect starts, how long it lasts, and where it is, besides what the part is
 *
 * @beta
 */
export interface PartTiming {
	/** Seconds into the effect it starts: 0 when left out. After the clip's mark when there is a `mark` (and the effect knows it) */
	at?: number
	/**
	 * A mark of the clip the unit the effect is on is playing (`ClipDef.marks`: `hit`, or the model's own), which the part
	 * waits for: it starts `at` seconds after the mark is reached, so a spark lands with the blow. At the effect's start,
	 * plus `at`, where the effect is not played on a unit in a clip with such a mark to come
	 */
	mark?: string
	/**
	 * Seconds it lasts: as long as the effect when left out (or as long as itself, for what is over by itself: a burst, a
	 * sound). Read from the knobs as it starts (`(p) => p.time`)
	 */
	for?: Param<number>
	/** A point of the model of the entity the effect is on (`ModelDef.points`), in the place of the effect's own */
	point?: string
	/** How far from where the effect is, in world units: up is y */
	offset?: Param<readonly [number, number, number]>
	/** Played only when this says so, as it starts: a part for big blasts only (`(p) => p.size > 1.5`) */
	when?: (params: FxParams) => boolean
	/**
	 * Going round where it is (`FxOrbit`): a ribbon of light circling a unit, a strand of a braid climbing it, sparkles
	 * at its head. Still when left out
	 */
	orbit?: Param<FxOrbit>
	/**
	 * Its way of its own, in code (`FxPath`): where it is every frame from where the effect is, after `orbit`. Still
	 * when left out
	 */
	path?: FxPath
}

/**
 * A part's way worked out in code (`PartTiming.path`): how far it is from where the effect is (up is y), `age` seconds
 * into its `life` (its `for`, or the effect's length; Infinity for one that lasts until stopped), with the effect's
 * knobs. Turned and sized with the effect. Called every frame: no making of anything in it
 *
 * @beta
 */
export type FxPath = (age: number, life: number, params: FxParams) => readonly [number, number, number]

/**
 * A part going round where the effect is (`PartTiming.orbit`), as a moon: so far out, so many turns a second, up and
 * down as it goes. Over the part's life (its `for`, or the effect's length) where a field is a curve: a circle closing
 * in as it weakens. Its circle may be squashed (`depth`), a figure of eight (`figure: 2`: the strands of a braid, each
 * crossing its neighbours over and under), turning (`spin`), and climb over and over (`climb`)
 *
 * @beta
 */
export interface FxOrbit {
	/** How far out, in world units, over the part's life (`FxCurve`): 0.6 when left out */
	radius?: FxCurve
	/** Turns a second, the other way under 0: 0.5 when left out */
	turns?: number
	/** Where on its circle it starts, a part of a turn (0 to 1): two ribbons half a turn apart wind round each other */
	phase?: number
	/**
	 * How high over where the effect is (`FxCurve`): over the part's life, or over each `climb` when it says. 0 when left
	 * out
	 */
	height?: FxCurve
	/** How far up and down it goes as it turns: none when left out */
	bob?: number
	/** How many times up and down a turn: 2 when left out */
	bobs?: number
	/** How far its circle leans, its radius times this, as a wobble of the circle: none when left out */
	wobble?: number
	/**
	 * How many times it swings across and back a turn: 1 (a circle) when left out; 2 a figure of eight, which strands
	 * set apart by `phase` (a third of a turn for three) weave as a braid, each over one and under the next
	 */
	figure?: number
	/** How deep its circle (or figure) is across, its radius times this: 1 when left out; under 1 a flattened one */
	depth?: number
	/** Turns a second its whole circle (or figure) turns about the up axis: none when left out */
	spin?: number
	/**
	 * Seconds it takes to climb its `height`, then starting again from the bottom: strands rising up a unit over and
	 * over (a trail behind it starts anew each time, `FxTrail.gap`). Its `height` over its life, once, when left out
	 */
	climb?: number
}

/**
 * A model in an effect: a glb under `models/` (as `ModelDef.src`), with a clip of it played, a size over the part's
 * life, faded in and out, spinning
 *
 * @beta
 */
export interface FxModel {
	/** Path of the model's glb under `models/` */
	src: string
	/** A clip of it played once (`loop` for over and over) */
	clip?: string
	/** Whether the clip plays over and over rather than once */
	loop?: boolean
	/** How big, over the part's life: 1 when left out */
	scale?: Param<FxCurve>
	/** Seconds it fades in, and out at its end: none when left out */
	fadeIn?: number
	/** Seconds it fades out at the end: none when left out */
	fade?: number
	/** Turned around the up axis from the way its effect is turned (`FxPlay.rotation`), in radians: random when left out */
	turn?: number
	/** Radians a second it spins about the up axis */
	spin?: number
	/** Radians a second it turns head over heels, about the middle its file is made round: a keg thrown */
	tumble?: number
	/** It goes into the ground as it fades, rather than going see-through: ruins, rubble */
	sink?: boolean
}

/**
 * A light in an effect (`LightDef` without a place: it is at the effect), coming up over `fadeIn` and going out over
 * `fade` seconds at its end
 *
 * @beta
 */
export interface FxLight extends Omit<LightDef, 'x' | 'y' | 'z' | 'follow' | 'color' | 'intensity' | 'range'> {
	/** The light's colour, over the part's life */
	color?: Param<FxColor>
	/** The light's brightness, over the part's life */
	intensity?: Param<number>
	/** The light's reach in cells, over the part's life */
	range?: Param<number>
	/** Seconds the light takes to come up */
	fadeIn?: number
	/** Seconds the light takes to go out at the effect's end */
	fade?: number
}

/**
 * A mark laid on the ground: a scorch, a crack, a stain. It stays its `time` after the effect is over
 *
 * @beta
 */
export interface FxDecal {
	/** What it is drawn with (`ParticleTexture`): a soft round stain when left out */
	texture?: Param<ParticleTexture>
	/** What it is drawn with where `texture`'s file is not there (`ParticleDef.fallback`) */
	fallback?: ParticleTexture
	/** How wide, in cells, or between two for each: 2 when left out */
	size?: Param<Range>
	/** How many are laid, scattered over `spread`: 1 when left out */
	count?: Param<number>
	/** How far from where the effect is they are scattered, in cells: 0 (all at its place) when left out */
	spread?: Param<number>
	/** Its colour, times the texture's: a dark scorch when left out */
	color?: Param<FxColor>
	/** Seconds it lies there: 20 when left out, times the quality's `decals` */
	time?: Param<number>
	/** Seconds at its end over which it fades: a quarter of its time when left out */
	fade?: number
	/** Turned around the up axis, in radians: random when left out */
	turn?: number
}

/**
 * A trail behind the part as it moves (on a unit, moved with `handle.move`, going round with `orbit`): a ribbon of light
 *
 * @beta
 */
export interface FxTrail {
	/** Its colour, with how opaque: white when left out */
	color?: Param<FxColor>
	/** How wide, in world units: 0.2 when left out */
	width?: Param<number>
	/**
	 * How long it is, in seconds of the way it went, read as it starts: half a second when left out. Kept by time, so as
	 * long at 30 frames a second as at 240 (60 points of it a second, at least 2). It was `length`, in frames: a file's
	 * `length` is read as that many sixtieths of a second
	 */
	time?: Param<number>
	/**
	 * A jump farther than this in a frame, in world units (a strand starting again at the bottom, `FxOrbit.climb`),
	 * starts it anew where it jumped to, what was drawn left where it is to fade out (`linger`): never when left out
	 */
	gap?: Param<number>
	/** Seconds what it drew before a jump (`gap`) takes to fade out: a third of a second when left out */
	linger?: Param<number>
	/** Fading to nothing along its length and soft at its edges, rather than a solid tube: no when left out */
	soft?: Param<boolean>
	/** Added to what is behind it (`add`: light, magic) or laid over it (`alpha`, when left out) */
	blend?: Param<'add' | 'alpha'>
	/** Narrowing to its tail (yes when left out) or as wide all along */
	taper?: boolean
	/** How strong over the part's life (`FxCurve`), its width and brightness times this: weakening to nothing (`[1, 0]`) */
	strength?: Param<FxCurve>
}

/**
 * A band: a painted surface an effect makes, bends and eats away. `round` it goes round where the effect is, from one
 * edge to the other: flat a shock ring, risen a wall of flame or a dome, a part of the way round the crescent of a
 * slash. `along` it goes the way the effect faces: a path on the ground, a wave's face, the tail of a thing that flies,
 * a rope to the effect's other end (`toward`). Its curves go over the part's life (its `for`, or the effect's length),
 * sizes in cells.
 *
 *   { for: 0.4, band: { texture: 'folk/slash.png', from: 1, to: [1.8, 2.2], arc: 2.6, narrow: 1, erode: [0, 1], color: '#bfe8ff' } }
 *
 * @beta
 */
export interface FxBand {
	/** `round` where the effect is (when left out), or `along` the way it faces */
	shape?: 'round' | 'along'
	/** Its picture (`ParticleTexture`): across is round the band or along it, up is from its near edge to its far one. Soft when left out */
	texture?: Param<ParticleTexture>
	/** What it is drawn with where `texture`'s file is not there (`ParticleDef.fallback`) */
	fallback?: ParticleTexture
	/** The picture's frames, read as a page is: once over its life when `fps` is left out */
	flipbook?: Param<Flipbook>
	/** Round: how far out its near edge is. Along: how far ahead it begins. 0 when left out */
	from?: Param<FxCurve>
	/** Round: how far out its far edge is. Along: how far ahead it ends (with `toward`, the share of the way there). 1 when left out */
	to?: Param<FxCurve>
	/** Along: how wide it is, or how high where it stands `up`. 1 when left out */
	width?: Param<FxCurve>
	/** How much higher its far edge (its end) is than its near one: a wall, a funnel. 0 when left out */
	rise?: Param<FxCurve>
	/** How far it bulges between its edges: a dome. Along: how far it arches up (under 0 it sags), or leans over where it stands. 0 when left out */
	bulge?: Param<FxCurve>
	/** Round: how much of the way round it goes, in radians: all of it when left out */
	arc?: Param<FxCurve>
	/** Round: how far its near edge is drawn out to the far one at its ends, 1 to a point: a crescent (0 when left out). Along: how much of its width is left at its end (1 when left out) */
	narrow?: number
	/** How much of its length fades out at its ends, 0 to 1: at both, or at its beginning and at its end. None when left out */
	ends?: number | readonly [number, number]
	/** Along: how it lies: `flat` (when left out), standing `up`, or turned to the `camera` as a rope is */
	facing?: 'flat' | 'up' | 'camera'
	/** Along: goes to the effect's other end (`FxPlay.toward`) */
	toward?: boolean
	/** It lies on the ground, on its slope */
	ground?: boolean
	/** Turned about the up axis from the way its effect is, in radians */
	turn?: number
	/** Radians a second it turns about the up axis */
	spin?: Param<FxCurve>
	/** Round: tipped down from level, its front first, in radians: a blow from above */
	tip?: number
	/** Round: rolled about the way it faces, in radians: a blow from the side */
	roll?: number
	/** Along: swinging from side to side as it goes, held at both ends: a rope let go, a lash */
	ripple?: { height: number; length: number; speed: number }
	/** How often its picture is on it: along it, and across. Once when left out */
	repeat?: readonly [number, number]
	/** Along: its picture again every so many cells, in the place of `repeat`'s first: a rope as long as it has to be */
	every?: number
	/** How far its picture moves over it a second, along it and across, in pictures */
	scroll?: readonly [number, number]
	/** Its colour over its life, times the picture's: white when left out */
	color?: Param<Gradient>
	/** Its colour at its far edge: `color` when left out */
	far?: Param<Gradient>
	/** How opaque over its life, times its colours' own: 1 when left out */
	alpha?: Param<FxCurve>
	/** How much of it is eaten away over its life, 0 to 1: the faint parts of its picture first. Its alpha is then the order it goes in */
	erode?: Param<FxCurve>
	/** The colour of the edge being eaten: glowing paper. The band's own when left out */
	rim?: Param<FxColor>
	/** How soft that edge is, 0 to 1: 0.12 when left out */
	soft?: number
	/** Laid over what is behind it (`alpha`, when left out: it keeps its colour on any ground) or added to it (`add`: light) */
	blend?: 'add' | 'alpha'
	/** Darker at night, as what the sun lights is. No when left out */
	lit?: boolean
	/** Seconds it takes to come up */
	fadeIn?: number
	/** Seconds it takes to go when its part ends or it is stopped: at once at its part's end when left out */
	fade?: number
}

/**
 * A part of an effect: when it starts and how long it lasts (`PartTiming`), and one thing:
 * - `particles`: an emitter (`ParticleDef`);
 * - `model`: a model (`FxModel`);
 * - `light`: a light (`FxLight`, through the scene's lights);
 * - `decal`: a mark on the ground (`FxDecal`);
 * - `sound`: a sound of the game's (`GameView.sounds`), heard from where the effect is (none for nothing: a knob that may name one);
 * - `shake`: the view shaken as by something heavy there, `strength` about 1 for a big blast, over `time` seconds;
 * - `flash`: the entity the effect is on in a colour for `time` seconds (a hit);
 * - `trail`: a ribbon behind it as it moves (`FxTrail`);
 * - `band`: a painted surface round it or along from it, bent and eaten away: a shock ring, a slash, a dome, a rope (`FxBand`);
 * - `fx`: another effect, by name or as it is, with knobs of its own (`params`): effects are made of effects;
 * - `make`: the game's own, in code (`FxContext`)
 *
 * @beta
 */
export type FxPart = PartTiming &
	(
		| { particles: ParticleDef }
		| { model: FxModel }
		| { light: FxLight }
		| { decal: FxDecal }
		| { sound: Param<string | { name: string; volume?: number } | undefined> }
		| { shake: Param<number | { strength: number; time?: number }> }
		| { flash: { color?: Param<FxColor>; time?: number } }
		| { trail: FxTrail }
		| { band: FxBand }
		| { fx: string | FxDef; params?: Param<FxParams> }
		| { make: (context: FxContext) => FxInstance }
	)

/**
 * What its knobs are, for whoever tunes it (the editor's fields, the docs): what it is called, its range and step
 *
 * @beta
 */
export interface KnobInfo {
	/** The name the editor's field shows */
	label?: string
	/** A sentence on what the knob changes, for the field's tooltip and the docs */
	about?: string
	/** The smallest value the field allows */
	min?: number
	/** The largest value the field allows */
	max?: number
	/** The step the field moves by */
	step?: number
}

/**
 * How an effect ends when it is stopped (`handle.stop`): cut at once (`at-once`), faded out over `fade` seconds
 * (`fade`), or let what is alive of it end by itself (`finish`, when left out): sparks in the air fall
 *
 * @beta
 */
export type FxStop = 'at-once' | 'fade' | 'finish'

/**
 * An effect (effects plan A1): a timeline of parts, each starting `at` seconds in and lasting `for` seconds or as
 * long as the effect does, with knobs (`params`) its parts read so it is tuned without being copied. Declared in
 * `GameView.fx.defs` by name, or played as it is. `make` in place of parts: the game's own, in code
 *
 * @beta
 */
export interface FxDef {
	/** Another effect, by name, this one is: its parts, with these knobs over its (what `fx.extend` makes) */
	extends?: string
	/** Its parts, on its timeline (`FxPart`) */
	parts?: readonly FxPart[]
	/** Its knobs with what they are when not given (`size: 1, color: '#ff8030'`) */
	params?: FxParams
	/** What its knobs are, for the editor and the docs (`KnobInfo`) */
	knobs?: Readonly<Record<string, KnobInfo>>
	/** Plays over and over until it is stopped */
	loop?: boolean
	/**
	 * Seconds it lasts. When left out, as long as its parts that end by themselves; for ever (until it is stopped) when
	 * one of them never does (particles at a `rate` with no `for`: a fire)
	 */
	length?: number
	/** What stopping it does (`FxStop`): `finish` when left out */
	stop?: FxStop
	/** Seconds it fades over when stopped with `fade`: 0.5 when left out */
	fade?: number
	/**
	 * Which effects go first when there are too many (`fxBudget`): higher stay. 0 when left out; a big blast that tells
	 * the player something 1, smoke from a chimney -1
	 */
	priority?: number
	/** How far from what the camera looks at it is still played, in cells: 60 when left out (`FxSystem.detail.range`) */
	range?: number
	/** Its particles by distance, over the system's (`FxSystem.detail`): all of them nearer than `full`, `least` of them from `far` */
	detail?: { full?: number; far?: number; least?: number }
	/**
	 * Where it plays from where it is played, in world units, turned and sized with it (up is y): a torch's flame
	 * `[0, 0.85, 0]` over the foot of the torch it is played on. None when left out
	 */
	offset?: Param<readonly [number, number, number]>
	/**
	 * What its random choices go by, every time it is played: each play of it the same (a preview, a replay, a cinematic's
	 * shot), its particles too (those of the CPU's: where each starts and goes, its life, size and colour, for the same
	 * frames). Each play its own when left out; a play's own (`FxPlay.seed`) goes over it
	 */
	seed?: number
	/** Words it is found by (`fire`, `magic`), besides its name */
	tags?: readonly string[]
	/** What it is, in a line, for whoever picks one */
	about?: string
	/** The game's own effect, in code, in place of parts: drawn with the renderer (`FxContext`) */
	make?: (context: FxContext) => FxInstance
}

/**
 * Where an effect is played, and how (`kit.fx.play`)
 *
 * @beta
 */
export interface FxPlay {
	/** A place: on the ground (`{ x, z }`), or at a height (`{ x, y, z }`) */
	at?: Vec2 | { x: number; y: number; z: number }
	/** An entity it is on: it moves with it (its `point`), and ends with it unless `stay` */
	on?: number
	/** A point of the entity's model (`ModelDef.points`): its feet when left out */
	point?: string
	/** How far from there, in world units: up is y */
	offset?: readonly [number, number, number]
	/** Its knobs, over the effect's own */
	params?: FxParams
	/**
	 * Seconds from its start to each mark of a clip (`PartTiming.mark`), by the mark's name: what the parts that wait for
	 * one start by. Where it is left out, the marks still to come in what the entity it is on plays (`FxHost.marks`)
	 */
	marks?: Readonly<Record<string, number>>
	/** How much bigger: sizes, speeds, reaches. 1 when left out */
	scale?: number
	/** Turned around the up axis, in radians: what a part that goes one way goes by */
	rotation?: number
	/** Tipped down from level, in radians, its front first: how a model of it points as it flies (`FxModel`). Level when left out */
	pitch?: number
	/** On an entity: follows it as it moves (yes when left out), or stays where it started */
	follow?: boolean
	/** On an entity: goes on where it was when the entity is gone (a fire that burns on), rather than ending with it */
	stay?: boolean
	/**
	 * What its random choices go by (`world.fx` sends one): the same on every screen for the same seed. What the
	 * system picks (a mark's or a model's turn), what a game's own part draws (`FxContext.random`), the effects it is
	 * made of and its particles of the CPU's (where each starts and goes, its life, size and colour, for the same
	 * frames) follow it; those on the graphics card draw from their own. The effect's own (`FxDef.seed`), else random,
	 * when left out
	 */
	seed?: number
	/** Shown over the fog of war, where the player does not see: what is there to be noticed (an area revealed). No when left out */
	overFog?: boolean
	/**
	 * The other end, for an effect drawn between two (a beam, a tether, a link of a chain: `linkFx`): an entity it follows
	 * (at the height of its middle), or a place. What draws it asks where that is every frame (`FxContext.toward`)
	 */
	toward?: number | Vec2 | { x: number; y: number; z: number }
}

/**
 * An effect playing (`kit.fx.play`): changed, moved, stopped
 *
 * @beta
 */
export interface FxHandle {
	/** The effect it plays */
	readonly def: FxDef
	/** Its knobs as they are now */
	readonly params: FxParams
	/** Whether it is still playing (stopped ones too, until what was alive of them has ended) */
	readonly alive: boolean
	/** Its particles alive now, the effects it is made of included */
	readonly particles: number
	/** Settles when it is over: ended, stopped and finished, or its entity gone */
	readonly done: Promise<void>
	/** Its marks lying on the ground still (`decal` parts), after it is over too */
	readonly marks: number
	/** Seconds it lasts by itself (`fxLength`): Infinity for one that goes on until it is stopped */
	readonly length: number
	/**
	 * Whether it is held where it is (`hold`): nothing of it moves on, its particles stand in the air
	 *
	 * @beta
	 */
	readonly held: boolean
	/**
	 * Holds it where it is, or lets it go on: what a paused cinematic does to the effects it played. The effects it is
	 * made of are held with it
	 *
	 * @beta
	 */
	hold(held: boolean): void
	/** Changes knobs while it plays: what reads them follows (`set({ size: 0.5 })`) */
	set(params: FxParams): void
	/** Moves it to a place or onto an entity, and turns it: what flies is pointed the way it goes (`rotation`, `pitch`) */
	move(to: Pick<FxPlay, 'at' | 'on' | 'point' | 'offset' | 'rotation' | 'pitch'>): void
	/** Stops it, as its `stop` says or as said here; `clear` takes its marks off the ground too, over or not */
	stop(options?: { mode?: FxStop; fade?: number; clear?: boolean }): void
}

/**
 * What the game's own effect or part is made with (`FxDef.make`, a part's `make`): the renderer and where it is, its
 * knobs, the random of it, and the parts of the client it may play with (`LiteFxContext`)
 *
 * @beta
 */
export type FxContext = LiteFxContext

/**
 * The game's own effect or part, playing (`FxDef.make`): told every frame, its knobs, and when to stop
 *
 * @beta
 */
export interface FxInstance {
	/** Every frame, with the seconds since the last: false once it is over by itself */
	update?(dt: number): boolean | void
	/** Its knobs changed */
	set?(params: FxParams): void
	/** It is to stop: over `fade` seconds, or at once at 0. It says it is over by `update` giving false, or is disposed */
	stop?(fade: number): void
	/** Everything of it taken away */
	dispose(): void
}
