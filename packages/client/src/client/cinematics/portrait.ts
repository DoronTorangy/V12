import type { Assets } from '#client/client/assets'
import type { ModelDef, ModelMaterials, ShapeDef, UnitLook } from '#client/client/looks'
import type { Rgb } from '#client/client/render/kit'

/*
 * Portraits (cinematic plan C2, then DL1): a unit's face in a box, as a classic RTS shows it. A picture (an image's
 * address), or the unit's model, live: a copy of it on a stage of its own (`PortraitStage`, a scene that is never drawn
 * to the screen), framed on its head and shoulders, playing its idle, and its talk while it speaks, drawn into the box's
 * one render target and read back onto the box's canvas (`TargetReadback`). A box keeps its target as what it shows
 * changes (another unit selected, a speaker's line), and draws nothing while it is hidden.
 *
 * What it shows is a unit on the map (by its name, a ref or its id: its type's model, or the one it is drawn with now),
 * a unit type (`type`: a speaker not on the map), or a model of its own (`model`: a portrait model, as a classic RTS unit's).
 * A type with no model is shown as its parts are (`UnitLook.shapes`: the solids it is drawn from on the map), standing
 * still, its head (its biggest sphere up top) nodding as it speaks; one with neither shows its picture.
 * How it is framed and lit is the type's (`UnitLook.portrait`, `looks.json`'s `portrait`), each field over what the
 * model's bounds give (its head bone, else its top), and a line's own over the type's (`PortraitSpec`).
 *
 * The stage's code is fetched the first time a live portrait is asked for: a game of pictures carries none of it.
 */

/**
 * How a portrait's light is (`PortraitFraming.light`): a key light from in front of the face, and the light all round
 *
 * @public
 */
export interface PortraitLight {
	/** The key light's colour, 0 to 1 a channel; a warm white when left out */
	color?: Rgb
	/** The key light's strength; 1.1 when left out */
	intensity?: number
	/** Where the key light points, in the model's own space (it faces +Z): from above, in front and to its right when left out */
	direction?: [number, number, number]
	/** The light all round (a sky above, its ground below); 0.7 when left out */
	ambient?: number
}

/**
 * How a unit's portrait is framed, lit and played: each field over what the model's bounds give. Distances and heights
 * are in cells, of the model as it is drawn (its `scale` in)
 *
 * @public
 */
export interface PortraitFraming {
	/** How far the camera is from what it looks at; fitted to `frame` when left out */
	distance?: number
	/** How high above the model's feet the camera looks; its head's height (its `head` bone, else near its top) when left out */
	height?: number
	/** From which side it is seen, in radians round it from its front; 0, its front, when left out (0.6, from its right, for a thing seen whole) */
	angle?: number
	/** How far the camera looks down at it, in radians; 0.12 when left out (0.45 for a thing seen whole) */
	pitch?: number
	/** The camera's field of view, in radians, top to bottom; 0.55 when left out */
	fov?: number
	/**
	 * How much of the model's height the picture shows, top to bottom, where `distance` does not say: 0.6 (its head and
	 * shoulders) when left out; 1 the whole of it. A building (anything not a unit) or a model wider than it is tall
	 * without a head (a wagon) is seen whole, three quarters from above and its right, filling the round box: `frame` is
	 * then how much of it the box holds, 1 all of it
	 */
	frame?: number
	/** How big the model is in the portrait, over its own size; 1 when left out */
	scale?: number
	/** The light on it */
	light?: PortraitLight
	/** What is behind it: a CSS background (a colour, a gradient); the box's own (see-through) when left out */
	background?: string
	/** The clip it plays while it stands in the box; its `portrait` clip where it has one, else its idle */
	idle?: string
	/**
	 * The clip it plays while it speaks; its `portrait talk` or `talk` clip where it has one, else its idle with its head
	 * nodding. `false`: it does not move as it speaks
	 */
	talk?: string | false
	/** A line's mood (`DialogLine.emotion`) to the clip it is said with: `{ angry: 'talk angry' }` */
	moods?: Record<string, string>
}

/**
 * A unit type's portrait (`UnitLook.portrait`, `looks.json`'s `portrait`): its picture, the model its live portrait
 * shows (its own when left out) and how that is framed, lit and played
 *
 * @public
 */
export interface PortraitLook extends PortraitFraming {
	/** Its picture, by an image's address (or its path in `icons/`): where a picture is shown (`GameView.hud.portraits: 'picture'`, the heroes' row, a box while its model loads or where it has none). Its icon when left out */
	picture?: string
	/** A model of its own for the live portrait (a classic RTS's portrait model): the unit's own when left out */
	model?: ModelDef
}

/**
 * A portrait of someone (`DialogLine.portrait`, `SpeakerLook.portrait`, `client.portraits.show`): a unit on the map
 * by its name, a ref or its id; a unit type (`type`: someone not on the map, or the type of a unit not in sight); or a
 * model of its own (`model`). Live (the model, playing) or a `still` of the type's model; framed as its type's look
 * says, and as its own fields say over that
 *
 * @public
 */
export interface PortraitSpec extends PortraitFraming {
	/** The unit shown, by its name, a ref or its entity id */
	unit?: string | number
	/** The unit type shown, or the type of `unit` where the screen does not see it */
	type?: string
	/** A model to show instead of a unit's: a model of the game's, or a file's address */
	model?: ModelDef | string
	/** Whether the portrait is `live` (the model, playing: the default) or a `still` picture of the type's model */
	mode?: 'live' | 'still'
	/** How close the camera is, over its framing; 1 when left out */
	zoom?: number
	/** The colour of its team parts, 0 to 1 a channel, for someone who is no unit on the map (a type, a model): a unit's is its owner's */
	color?: Rgb
}

/**
 * What a portrait is: an image's address, or someone's face (`PortraitSpec`)
 *
 * @public
 */
export type PortraitRef = string | PortraitSpec

/**
 * What the portraits need of the client or the editor: where the files are, how to find a unit and what it looks
 * like, a still of a type, and the stage the live ones are drawn on
 *
 * @beta
 */
export interface PortraitHost {
	/** Where the model files are */
	assets?: Assets
	/** How models' materials are drawn where a model does not say (`GameView.units.materials`) */
	materials?: ModelMaterials
	/** Whether a model's parts are merged into one mesh where the model does not say (`GameView.units.merge`): yes when left out */
	merge?: boolean
	/** The entity a unit's name or a ref stands for (an id is itself) */
	resolve(unit: string | number): number | undefined
	/** The type of an entity the screen sees, or nothing */
	typeOf(id: number): string | undefined
	/** The model an entity is drawn with now, where it is not its type's (a polymorph, `kit.setModel`) */
	modelOf?(id: number): ModelDef | undefined
	/** The team colour of an entity, for its model's team parts */
	colorOf?(id: number): Rgb | undefined
	/** A unit type's look: its model and its portrait, and the parts it is drawn from where it has no model */
	look(type: string): (Pick<UnitLook, 'model' | 'portrait'> & { shapes?: readonly ShapeDef[] }) | undefined
	/** A unit type's kind (`UnitTypeDef.kind`): a building, a resource, anything not a unit, is seen whole */
	kindOf?(type: string): string | undefined
	/** A picture of a type's model, as a data URL or an address: nothing where the type has no model */
	still(type: string): Promise<string | undefined>
	/**
	 * The stage the live portraits are drawn on (`lite/previews`' `PortraitStage`): none, and every portrait is a still
	 *
	 * @internal
	 */
	stage?(): Promise<PortraitStage> | PortraitStage
}

/**
 * The stage live portraits are drawn on: a box of it on a canvas each (`lite/previews`' `PortraitStage`)
 *
 * @internal
 */
export interface PortraitStage {
	/** How many render targets its boxes hold now */
	readonly targetCount: number
	/** A box of it on a canvas, drawn every so many frames, told whether each was drawn */
	box(canvas: HTMLCanvasElement, every?: number, drawn?: (drawn: boolean) => void): StageBox
	dispose(): void
}

/**
 * A box of a portraits' stage: what it shows, whether it talks, whether it is seen
 *
 * @internal
 */
export interface StageBox {
	show(subject: PortraitSubject | undefined, talking: boolean, emotion?: string): void
	setTalking(talking: boolean, emotion?: string): void
	setVisible(visible: boolean): void
	stop(): void
}

/**
 * How a portrait is drawn, beside what it is (`PortraitSpec`): `every` so many frames (1, every frame, when left out;
 * 2 every other), for a portrait that need not move as smoothly as the scene, at a part of the cost; `still: false`
 * for nothing where it cannot be live (no still of the type: what shows it has a picture of its own); and whether it
 * talks (a line's portrait does, the selection's does not), with the line's mood
 *
 * @beta
 */
export interface PortraitOptions {
	/** Draws every so many frames; 1, every frame, when left out */
	every?: number
	/** Whether a still of the type shows where the portrait cannot be live; `false` shows nothing then */
	still?: boolean
	/** Whether it plays its talk: true when left out (a line's) */
	talking?: boolean
	/** The mood of the line it says (`DialogLine.emotion`): its look's clip for it, or its `talk <mood>` clip */
	emotion?: string
	/**
	 * Told whether what the box shows now is on its canvas (true, once first drawn there) or cannot be (false: nothing
	 * to show live, or its model did not load), each time it is asked to show someone else: what shows a picture in
	 * the box until then (the HUD's faces) takes it away, or keeps it
	 */
	onDrawn?(drawn: boolean): void
}

/**
 * A portrait shown: what stops it, and whether it is live (false: a still, or nothing)
 *
 * @beta
 */
export interface PortraitShown {
	/** Whether the portrait is drawn live; false for a still or nothing */
	readonly live: boolean
	/** Stops drawing the portrait and releases its target */
	stop(): void
}

/**
 * A portrait box: one canvas and one render target, showing one portrait after another (the selection's unit, then a
 * speaker's line, then the selection's again) without making its target again. `client.portraits.box(canvas)`
 *
 * @beta
 */
export interface PortraitBox {
	/** Whether what it shows now is live */
	readonly live: boolean
	/** What it shows now */
	readonly spec: PortraitSpec | undefined
	/**
	 * Shows someone in the box (nothing: the box is empty), live where it can be, a still of the type else (unless the
	 * box says `still: false`). Whether it is live. The same someone again only changes whether they talk
	 */
	show(spec: PortraitSpec | undefined, options?: Pick<PortraitOptions, 'talking' | 'emotion'>): boolean
	/** Starts or stops the talk of who it shows, with the line's mood */
	setTalking(talking: boolean, emotion?: string): void
	/** Draws or stops drawing: a box out of sight draws nothing */
	setVisible(visible: boolean): void
	/** Takes the box away: its model, its target, its reads */
	stop(): void
}

/** The lens of a portrait's camera, in radians */
export const PORTRAIT_FOV = 0.55
/** The share of the model's height the face takes from the top of the picture to the bottom */
export const PORTRAIT_FRAME = 0.6
/** How far the camera looks down, in radians */
export const PORTRAIT_PITCH = 0.12

/** A unit of parts is a figure (framed by its head) while it is no wider than this share of its height */
const PARTS_FIGURE = 0.85
/** From which side a thing seen whole (a building) is seen, in radians round it from its front: three quarters, from its right */
export const WHOLE_ANGLE = 0.6
/** How far the camera looks down at a thing seen whole, in radians: from above */
export const WHOLE_PITCH = 0.45
/** How much of the round box a thing seen whole fills, across: the corners of its bounds on the circle (they are seldom solid) */
export const WHOLE_FILL = 1

/**
 * What a portrait shows of its subject: `head` (and shoulders, a figure) or `whole` (a building, a resource, and any
 * thing wider than tall with no head: a wagon, a cannon). Its kind first (`UnitTypeDef.kind`: anything but a unit is
 * seen whole), else its size: a unit with no head that is wider than it is tall is seen whole, and one of `parts` (no
 * model: its "head" only its highest ball, a catapult's stone as well as a peasant's head) that is not clearly taller
 * than it is wide
 *
 * @internal
 */
export function portraitShot(
	bounds: { min: [number, number, number]; max: [number, number, number] },
	head: [number, number, number] | undefined,
	kind?: string,
	parts = false
): 'head' | 'whole' {
	if (kind !== undefined && kind !== 'unit') return 'whole'
	const { min, max } = bounds
	const height = Math.max(max[1] - min[1], 0.05)
	const width = Math.max(max[0] - min[0], max[2] - min[2], 0.05)
	if (parts && width > height * PARTS_FIGURE) return 'whole'
	return !head && width > height * 1.15 ? 'whole' : 'head'
}

/**
 * Where a portrait's camera is and what it looks at, from the model's bounds as it stands (its feet at `min`), its head
 * where it has a `head` bone, its kind (`portraitShot`) and its framing: see `PortraitFraming`. A figure is framed on
 * its head and shoulders, from its front; a thing seen whole (a building) on the middle of its bounds, three quarters
 * from above and its right, as near as lets its every corner in the round box. The model faces +Z: its front is seen
 * from +Z
 *
 * @beta
 */
export function framePortrait(
	bounds: { min: [number, number, number]; max: [number, number, number] },
	head: [number, number, number] | undefined,
	framing: PortraitFraming = {},
	zoom = 1,
	kind?: string
): { eye: [number, number, number]; target: [number, number, number]; fov: number; near: number; far: number; angle: number } {
	const { min, max } = bounds
	const height = Math.max(max[1] - min[1], 0.05)
	const width = Math.max(max[0] - min[0], max[2] - min[2], 0.05)
	const fov = Math.min(Math.max(framing.fov ?? PORTRAIT_FOV, 0.05), 2.5)
	const middle: [number, number, number] = [(min[0] + max[0]) / 2, 0, (min[2] + max[2]) / 2]
	const whole = portraitShot(bounds, head, kind) === 'whole'
	const angle = framing.angle ?? (whole ? WHOLE_ANGLE : 0)
	const pitch = framing.pitch ?? (whole ? WHOLE_PITCH : PORTRAIT_PITCH)
	// from what it looks at towards the camera
	const toward: [number, number, number] = [Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch)]
	let aim: [number, number, number]
	let fitted: number
	if (whole) {
		aim = framing.height !== undefined ? [middle[0], min[1] + framing.height, middle[2]] : [middle[0], (min[1] + max[1]) / 2, middle[2]]
		// as near as keeps each corner of its bounds inside the round box (the circle the square picture holds)
		const reach = Math.tan(fov / 2) * WHOLE_FILL
		fitted = 0
		for (const x of [min[0], max[0]])
			for (const y of [min[1], max[1]])
				for (const z of [min[2], max[2]]) {
					const off = [x - aim[0], y - aim[1], z - aim[2]]
					const along = off[0]! * toward[0] + off[1]! * toward[1] + off[2]! * toward[2]
					const side = Math.hypot(off[0]! - along * toward[0], off[1]! - along * toward[1], off[2]! - along * toward[2])
					fitted = Math.max(fitted, along + side / reach)
				}
		// `frame` of a thing seen whole: how much of it the picture holds, 1 all of it
		if (framing.frame !== undefined) fitted *= Math.min(Math.max(framing.frame, 0.05), 1.5)
	} else {
		const shown = height * Math.min(Math.max(framing.frame ?? PORTRAIT_FRAME, 0.05), 1.5)
		if (framing.height !== undefined) aim = [head?.[0] ?? middle[0], min[1] + framing.height, head?.[2] ?? middle[2]]
		else if (head) aim = [head[0], head[1] + (shown / Math.max(zoom, 0.05)) * 0.12, head[2]]
		else aim = [middle[0], max[1] - shown * 0.5, middle[2]]
		fitted = shown / 2 / Math.tan(fov / 2)
	}
	const distance = Math.max(framing.distance ?? fitted, 0.01) / Math.max(zoom, 0.05)
	const eye: [number, number, number] = [aim[0] + toward[0] * distance, aim[1] + toward[1] * distance, aim[2] + toward[2] * distance]
	return { eye, target: aim, fov, near: Math.max(distance * 0.02, 0.005), far: distance * 4 + Math.max(height, width) * 4, angle }
}

/** The names a portrait's idle goes by, in a model's clips, first found first */
const IDLES = ['portrait', 'portrait idle', 'stand portrait']
/** The names a portrait's talk goes by */
const TALKS = ['portrait talk', 'talk', 'stand talk', 'speak', 'talking']

/** A clip of the list by a name, its case aside (and after a file's `|` prefix) */
function clipNamed(clips: readonly string[], name: string): string | undefined {
	const lower = name.toLowerCase()
	return clips.find((clip) => clip === name) ?? clips.find((clip) => clip.toLowerCase() === lower || clip.toLowerCase().endsWith(`|${lower}`))
}

/**
 * The clips a portrait plays, of a model's: its idle (the framing's, else a `portrait` clip, else none: the model's
 * idle) and its talk (the line's, the framing's mood for the line's emotion, a `talk <emotion>` clip, the framing's, else
 * a `portrait talk` or `talk` clip; none: its head nods). `talk: false` is no talk at all
 *
 * @internal
 */
export function portraitClips(
	clips: readonly string[],
	framing: PortraitFraming = {},
	emotion?: string
): { idle?: string; talk?: string; nod: boolean } {
	const idle = (framing.idle && clipNamed(clips, framing.idle)) || IDLES.map((name) => clipNamed(clips, name)).find(Boolean)
	if (framing.talk === false) return { idle, nod: false }
	const wanted = [
		emotion && framing.moods?.[emotion],
		emotion && `talk ${emotion}`,
		emotion && `portrait talk ${emotion}`,
		framing.talk,
		...TALKS
	].filter((name): name is string => !!name)
	for (const name of wanted) {
		const found = clipNamed(clips, name)
		if (found) return { idle, talk: found, nod: false }
	}
	return { idle, nod: true }
}

/** The fields of a spec that frame it, over the type's */
const FRAMING_KEYS = ['distance', 'height', 'angle', 'pitch', 'fov', 'frame', 'scale', 'light', 'background', 'idle', 'talk', 'moods'] as const

/**
 * Someone a portrait shows, as the stage draws them: the model (or, where the type has none, the parts it is drawn
 * from), how it is framed (the type's look and the spec's over it), its team colour, and a key that is the same for the
 * same someone
 *
 * @beta
 */
export interface PortraitSubject {
	key: string
	model?: ModelDef
	/** The parts it stands as where it has no model (`UnitLook.shapes`, those it carries left out) */
	shapes?: readonly ShapeDef[]
	framing: PortraitFraming
	zoom: number
	color?: Rgb
	/** Its type's kind (`UnitTypeDef.kind`), where the host knows it: anything not a unit is seen whole */
	kind?: string
}

/**
 * What a spec shows, live: its model (its own, its type's portrait model, the one its unit is drawn with now, its
 * type's, else its type's parts) and its framing, or nothing where there is neither; and its type, for a still
 *
 * @internal
 */
export function subjectOf(
	host: Pick<PortraitHost, 'resolve' | 'typeOf' | 'modelOf' | 'colorOf' | 'look' | 'kindOf'>,
	spec: PortraitSpec
): { subject?: PortraitSubject; type?: string } {
	const id = spec.unit === undefined ? undefined : host.resolve(spec.unit)
	const type = spec.type ?? (id === undefined ? undefined : host.typeOf(id))
	const look = type === undefined ? undefined : host.look(type)
	const own = typeof spec.model === 'string' ? { src: spec.model, scale: 1 } : spec.model
	const model = own ?? look?.portrait?.model ?? (id === undefined ? undefined : host.modelOf?.(id)) ?? look?.model
	// no model: the parts it is drawn from on the map, but what it only carries now and then
	const shapes = model ? undefined : look?.shapes?.filter((part) => !part.carrying)
	if ((!model && !shapes?.length) || spec.mode === 'still') return { type }
	const framing: PortraitFraming = {}
	for (const key of FRAMING_KEYS) if (look?.portrait?.[key] !== undefined) (framing as Record<string, unknown>)[key] = look.portrait[key]
	for (const key of FRAMING_KEYS) if (spec[key] !== undefined) (framing as Record<string, unknown>)[key] = spec[key]
	const color = (id === undefined ? undefined : host.colorOf?.(id)) ?? spec.color
	const kind = type === undefined ? undefined : host.kindOf?.(type)
	return {
		type,
		subject: {
			key: `${model ? model.src : `parts:${type ?? ''}`}|${id ?? type ?? ''}|${JSON.stringify(framing)}|${spec.zoom ?? 1}|${color ?? ''}`,
			...(model ? { model } : { shapes }),
			framing,
			zoom: spec.zoom ?? 1,
			color,
			...(kind === undefined ? {} : { kind })
		}
	}
}

/**
 * The portraits of the client (`client.portraits`) or of the editor: `box(canvas)` is a portrait box (one target, what
 * it shows changed as wanted), `show(canvas, spec)` a box showing one portrait until stopped. The HUD's faces, the
 * dialog box's and a game's own are shown this way
 *
 * @beta
 */
export class Portraits {
	private readonly boxes = new Set<Box>()
	private stage?: Promise<PortraitStage>
	private loaded?: PortraitStage
	private disposed = false

	constructor(private readonly host: PortraitHost) {}

	/** How many boxes show a live portrait now */
	get liveCount(): number {
		let n = 0
		for (const each of this.boxes) if (each.live) n++
		return n
	}

	/** How many render targets the portraits hold now: one a box that shows, or has shown, a live portrait */
	get targetCount(): number {
		return this.loaded?.targetCount ?? 0
	}

	/** A portrait box on a canvas, empty until it is asked to show someone (see `PortraitBox`) */
	box(canvas: HTMLCanvasElement, options: Pick<PortraitOptions, 'every' | 'still' | 'onDrawn'> = {}): PortraitBox {
		const box = new Box(this, canvas, options, () => this.boxes.delete(box))
		this.boxes.add(box)
		return box
	}

	/** Shows a portrait on a canvas until what it gives back is stopped (see the top of this file), drawn as `options` say */
	show(canvas: HTMLCanvasElement, spec: PortraitSpec, options: PortraitOptions = {}): PortraitShown {
		const box = this.box(canvas, options)
		box.show(spec, options)
		return {
			get live() {
				return box.live
			},
			stop: () => box.stop()
		}
	}

	/** @internal What a spec shows */
	subject(spec: PortraitSpec): { subject?: PortraitSubject; type?: string } {
		return subjectOf(this.host, spec)
	}

	/** @internal A still of a type onto a canvas, once it is taken; what stops it from being put there */
	still(canvas: HTMLCanvasElement, type: string): () => void {
		let stopped = false
		void this.host.still(type).then((url) => {
			if (stopped || !url) return
			const image = new Image()
			image.onload = () => {
				if (stopped) return
				const context = canvas.getContext('2d')
				context?.clearRect(0, 0, canvas.width, canvas.height)
				context?.drawImage(image, 0, 0, canvas.width, canvas.height)
			}
			image.src = url
		})
		return () => (stopped = true)
	}

	/** @internal The stage, fetched and made the first time a live portrait is asked for */
	whenStage(): Promise<PortraitStage> | undefined {
		if (this.disposed) return undefined
		const made = this.host.stage
		if (!made) return undefined
		this.stage ??= Promise.resolve(made()).then((stage) => {
			if (this.disposed) stage.dispose()
			else this.loaded = stage
			return stage
		})
		return this.stage
	}

	/** Every box taken away, and the stage: the client is put away */
	dispose(): void {
		this.disposed = true
		for (const each of [...this.boxes]) each.stop()
		this.boxes.clear()
		this.loaded?.dispose()
		this.loaded = undefined
	}
}

/** A box of `Portraits`: its stage's box once that is fetched, what it shows until then */
class Box implements PortraitBox {
	live = false
	spec: PortraitSpec | undefined
	private staged?: StageBox
	private waiting?: Promise<unknown>
	private stopStill?: () => void
	private talking = false
	private emotion?: string
	private visible = true
	private stopped = false
	/** What it is asked to show, live: the stage's box shows it once it is there */
	private subject?: PortraitSubject

	constructor(
		private readonly portraits: Portraits,
		private readonly canvas: HTMLCanvasElement,
		private readonly options: Pick<PortraitOptions, 'every' | 'still' | 'onDrawn'>,
		private readonly gone: () => void
	) {}

	show(spec: PortraitSpec | undefined, options: Pick<PortraitOptions, 'talking' | 'emotion'> = {}): boolean {
		if (this.stopped) return false
		this.spec = spec
		this.talking = options.talking ?? true
		this.emotion = options.emotion
		const { subject, type } = spec ? this.portraits.subject(spec) : {}
		this.stopStill?.()
		this.stopStill = undefined
		this.subject = subject
		this.live = !!subject
		if (!subject) {
			this.staged?.show(undefined, false)
			this.options.onDrawn?.(false)
			if (type && this.options.still !== false) this.stopStill = this.portraits.still(this.canvas, type)
			else this.canvas.getContext('2d')?.clearRect(0, 0, this.canvas.width, this.canvas.height)
			return false
		}
		if (this.staged) this.staged.show(subject, this.talking, this.emotion)
		else
			this.waiting ??= this.portraits.whenStage()?.then((stage) => {
				if (this.stopped) return
				this.staged = stage.box(this.canvas, this.options.every, (drawn) => {
					if (!drawn) this.live = false
					this.options.onDrawn?.(drawn)
				})
				this.staged.setVisible(this.visible)
				if (this.subject) this.staged.show(this.subject, this.talking, this.emotion)
			})
		return true
	}

	setTalking(talking: boolean, emotion?: string): void {
		this.talking = talking
		this.emotion = emotion
		this.staged?.setTalking(talking, emotion)
	}

	setVisible(visible: boolean): void {
		this.visible = visible
		this.staged?.setVisible(visible)
	}

	stop(): void {
		if (this.stopped) return
		this.stopped = true
		this.live = false
		this.stopStill?.()
		this.staged?.stop()
		this.staged = undefined
		this.gone()
	}
}
