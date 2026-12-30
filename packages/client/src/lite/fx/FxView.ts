/**
 * The effects on the renderer.
 * Effects by name (`defs`, `for`, `define`), played at a place or on an entity, their parts started and ended on a
 * timeline, followed, hidden where the player does not see, ended as they say, as many as the budget allows. The
 * games' definitions (`client/fx/types.ts`) are played as they are written.
 *
 * What a part is here: particles (run.ts on particles.ts, drawn by draw.ts), a light (`renderer.lamps`), a mark on
 * the ground (decals.ts), a trail (trails.ts), a sound, a shake and a flash (the host's), another effect. What is
 * not played is said once through `host.refused`, by its name, and the rest of the effect plays:
 * - a `model` part is a copy of the model on a skeleton of its own (the units' view's prop, `host.model`: its clip
 *   played), placed, sized, spun, faded (dithered) or sunk with the part, put away for the next once it is over;
 * - `make` parts and `FxDef.make`: the game's own code, given a `LiteFxContext` (`FxContext`);
 * - a particle texture that is not a picture's name, by run.ts.
 */
import { lookTo, multiply, perspective, type Renderer, type SideView, sidePlanes } from '@v12-engine/render'
import type { Vec2 } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import type { WindNow } from '#client/client/wind'
import type { FxDef, FxHandle, FxInstance, FxLight, FxModel, FxOrbit, FxParams, FxPart, FxPlay, FxStop, PartTiming } from '#client/client/fx/types'
import { at as curveAt, type Key, keys, mergeParams, read, rgba, seeded } from '#client/client/fx/values'
import { type BandRun, FxBands } from './bands'
import { FxDecals } from './decals'
import { type FxPlace, ParticleDraw, type ParticleDrawOptions } from './draw'
import { hasRate, type ParticleHost, ParticleRun } from './run'
import { createSheets, type FxSheets, type SheetOptions } from './sheets'
import { ParticleStore } from './store'
import { FxTrails, type TrailRun } from './trails'
import { FxGlow } from './glow'

/** A place in the world */
export interface Place {
	x: number
	y: number
	z: number
}

/** What the effects ask of the game around them: what is left out is not done (no sound where there are no sounds) */
export interface FxViewHost {
	/** How high the ground is at a place */
	groundAt(x: number, z: number): number
	/** The address of a file of the game's: a picture under `textures/` */
	url?(path: string): string
	/** The wind as it blows now */
	wind?(): WindNow
	/** How lit the scene is, 0 at night to 1 by day, for particles that are `lit` */
	light?(): number
	/** How many of what an effect says there are, 0 to 1: the quality's `fx` */
	amount?(): number
	/** How much lies on the ground, and how long, 0 to 1: the quality's `decals` */
	decals?(): number
	/** Where an entity is drawn, at its feet, and whether it is seen: nothing once it is gone */
	entity?(id: number): { x: number; y: number; z: number; visible: boolean } | undefined
	/** Where a point of an entity's model is in the world this frame */
	point?(id: number, name: string): Place | undefined
	/** Seconds from now to each mark still to come in what an entity's model plays once, by name */
	marks?(id: number): Readonly<Record<string, number>> | undefined
	/** The triangles of an entity's model in the world, for particles from its surface */
	surface?(id: number): { positions: ArrayLike<number>; indices: ArrayLike<number>; normals?: ArrayLike<number> } | undefined
	/** Whether the player sees a place: an effect there is hidden while they do not */
	sees?(x: number, z: number): boolean
	sound?(name: string, at?: Vec2, volume?: number): void
	shake?(x: number, z: number, strength: number): void
	flash?(id: number, color: [number, number, number], seconds: number): void
	/** Where the camera looks on the ground, for how far an effect is: under the camera when left out */
	focus?(): { x: number; z: number } | undefined
	/** A part that is not played by this renderer, said once for each: the console's error when left out */
	refused?(message: string): void
	/** A copy of a model for an effect's model part (the units' view's prop): none where there is nothing to draw it, and the part is not drawn */
	model?(src: string): Promise<FxModelCopy | undefined>
}

/**
 * A copy of a model an effect's model part shows (`FxViewHost.model`: the units' view's `LiteProp`): where it stands
 * and which way it faces, how high over the ground, how big, how much of it is there, whether it is drawn, how tall it
 * stands, a clip of it played
 *
 * @beta
 */
export interface FxModelCopy {
	/** Puts it at a place of the map, facing a way (radians) */
	place(at: { x: number; z: number }, facing?: number): void
	/** Its root: how high it stands over the ground */
	readonly root: { position: { y: number } }
	/** How far it is sunk under where it stands, in cells */
	under: number
	/** How far it is tipped down from level, its front first, in radians */
	tip?: number
	/** How big it is, its model's size times this */
	scale: number
	/** How much of it shows, from 0 to 1 (dithered) */
	alpha: number
	/** Whether it is drawn */
	visible: boolean
	/** How tall its model stands, in cells */
	readonly tall: number
	/** Plays a clip of its model by name, looped or once: whether it has it */
	play(clip: string, loop?: boolean): boolean
	/** Takes it away, put back for the next */
	remove(): void
}

/**
 * What the game's own effect or part is made with on this renderer (`liteMake`): `FxContext`
 *
 * @beta
 */
export interface LiteFxContext {
	/** The renderer it draws with */
	readonly renderer: Renderer
	/** Its knobs, as they are now */
	readonly params: FxParams
	/** How much bigger it is played (`FxPlay.scale`) */
	readonly scale: number
	/** Which way it is turned, in radians */
	readonly rotation: number
	/** Where it is, moved with it every frame */
	readonly anchor: Readonly<Place>
	/** The entity it is on, if it is */
	readonly on?: number
	/** A number from 0 to 1, the same on every screen for the same seed */
	random(): number
	/** Plays another effect, here or where it says: stopped with this one */
	play(effect: string | FxDef, options?: FxPlay): FxHandle
	/** How high the ground is at a place */
	groundAt(x: number, z: number): number
	/** Where its other end is this frame, for one played between two (`FxPlay.toward`) */
	toward(): Readonly<Place> | undefined
	/** Whether the player sees it now (not under the fog, its entity drawn) */
	readonly visible: boolean
	/** The rods, rings and plates that glow (glow.ts): what beams and links are drawn with */
	readonly glow: FxGlow
}

/**
 * An effect's or a part's own code (`FxDef.make`, a part's `make`): the function itself, typed (`FxContext` is a
 * `LiteFxContext`). Kept for the code written while effects could be drawn by another renderer
 *
 * @beta
 */
export function liteMake(make: (context: LiteFxContext) => FxInstance): FxDef['make'] {
	return make
}

/**
 * How much of the effects may be alive at once, at the quality's full `fx` (the client's `FX_BUDGET`)
 *
 * @beta
 */
export interface FxBudget {
	/** Particles */
	particles: number
	/** Systems of particles */
	systems: number
	/** Lights */
	lights: number
	/** Effects playing */
	effects: number
}
/**
 * The effects' budget the client comes with, at the quality's full `fx`
 *
 * @beta
 */
export const FX_BUDGET: Readonly<FxBudget> = { particles: 30_000, systems: 240, lights: 24, effects: 400 }

/**
 * How many of an effect's particles there are by its distance from the camera (the client's `FX_DETAIL`)
 *
 * @beta
 */
export interface FxDetail {
	/** Up to this far, in cells, all of them */
	full: number
	/** From this far on, the least of them */
	far: number
	/** The share of them drawn from `far` on, 0 to 1 */
	least: number
	/** Farther than this from where the camera looks, none */
	range: number
}
/**
 * The particles by distance the client comes with
 *
 * @beta
 */
export const FX_DETAIL: Readonly<FxDetail> = { full: 30, far: 90, least: 0.25, range: 60 }

/**
 * What a game's choice of an effect's detail is told (`pick`): how far it is, whether it shows, the detail it would have
 *
 * @beta
 */
export interface FxPickContext {
	/** How far it is from the camera, in cells */
	distance: number
	/** How far it is from where the camera looks, in cells */
	fromFocus: number
	/** Whether it is on the screen */
	onScreen: boolean
	/** The share of its particles it would be drawn with, 0 to 1 */
	detail: number
}

/**
 * How much of the effects is alive now
 *
 * @beta
 */
export interface FxStats {
	/** Effects playing */
	effects: number
	/** Particles */
	particles: number
	/** Systems of particles */
	systems: number
	/** Lights */
	lights: number
	/** Marks on the ground */
	decals: number
}

/** A part of an effect, started */
interface PartRun {
	update(dt: number, where: Place, age: number): void
	set(params: FxParams): void
	stop(mode: FxStop, fade: number): void
	setVisible(visible: boolean): void
	readonly finished: boolean
	readonly particles?: number
	readonly systems?: number
	readonly lights?: number
	view?(detail: number, paused: boolean): void
	hold?(held: boolean): void
	count?(stats: FxStats): void
	dispose(): void
}

function seenFrom(marks: Readonly<Record<string, number>> | undefined, age: number): Record<string, number> | undefined {
	if (!marks) return undefined
	const out: Record<string, number> = {}
	for (const [name, at] of Object.entries(marks)) out[name] = at - age
	return out
}

/** How long a part lasts by itself, without starting it: what an effect's length is made of. Infinity for one that goes on */
function partLength(
	part: FxPart,
	params: FxParams,
	resolve: (effect: string | FxDef) => FxDef | undefined,
	marks?: Readonly<Record<string, number>>
): number {
	if (part.for !== undefined) return read(part.for, params) ?? 0
	if ('particles' in part) {
		const def = part.particles
		if (hasRate(def)) return Infinity
		const bursts = read(def.bursts, params) ?? []
		const life = read(def.lifetime, params) ?? 1
		return bursts.reduce((most, burst) => Math.max(most, burst.at), 0) + (typeof life === 'number' ? life : life[1])
	}
	if ('sound' in part || 'flash' in part || 'decal' in part) return 'flash' in part ? (part.flash.time ?? 0.2) : 0
	if ('shake' in part) {
		const shake = read(part.shake, params)
		return typeof shake === 'object' ? (shake.time ?? 0) : 0
	}
	if ('fx' in part) {
		const def = resolve(part.fx)
		return def ? fxLength(def, mergeParams(def.params, read(part.params, params)), resolve, seenFrom(marks, partStart(part, marks))) : 0
	}
	return Infinity
}

/**
 * Seconds into an effect a part starts: its `at`, after the mark it waits for where `marks` has it
 *
 * @beta
 */
export function partStart(part: PartTiming, marks?: Readonly<Record<string, number>>): number {
	const waits = part.mark !== undefined ? marks?.[part.mark] : undefined
	return Math.max(waits ?? 0, 0) + (part.at ?? 0)
}

/**
 * Seconds a part of an effect lasts, what its `ParticleDef.over` goes over
 *
 * @beta
 */
export function partLife(part: PartTiming, length: number, params: FxParams, marks?: Readonly<Record<string, number>>): number {
	return read(part.for, params) ?? length - partStart(part, marks)
}

/**
 * How long an effect lasts by itself, in seconds: its `length`, or its parts' that end; Infinity when one never does
 *
 * @beta
 */
export function fxLength(
	def: FxDef,
	params: FxParams,
	resolve: (effect: string | FxDef) => FxDef | undefined,
	marks?: Readonly<Record<string, number>>
): number {
	if (def.length !== undefined) return def.length
	if (def.make) return Infinity
	let most = 0
	for (const part of def.parts ?? []) {
		const length = partLength(part, params, resolve, marks)
		if (length === Infinity) return Infinity
		most = Math.max(most, partStart(part, marks) + length)
	}
	return most
}

export interface FxViewOptions {
	/** The canvas the renderer draws on: its shape is the view's, for what is on the screen. 16 by 9 when left out */
	canvas?: { width: number; height: number }
	/**
	 * A side view the effects are drawn in alone, from its camera (a stage of a panel's own): the main view's where left
	 * out. Its size is the view's shape where `canvas` is not given. Their lights are the renderer's lamps all the same
	 */
	view?: SideView
	sheets?: Partial<SheetOptions>
	particles?: ParticleDrawOptions
}

const CALM: WindNow = { x: 0, z: 0, strength: 0, blowing: false }

/**
 * The effects of a world on the renderer: the game's by name, played,
 * followed and ended. Made by `FxView.create`, or by `createWorldFx` for a world's
 *
 * @beta
 */
export class FxView {
	/** The game's effects by name, as its view declares them (`GameView.fx.defs`) */
	defs: Readonly<Record<string, FxDef>> = {}
	/** An effect decided in code by its name, before those declared or defined (`GameView.fx.for`) */
	for?: (id: string) => FxDef | undefined
	private readonly defined = new Map<string, FxDef>()
	private readonly playing = new Set<PlayingFx>()
	/** The systems of particles alive and put away */
	readonly store = new ParticleStore()
	/** What draws the particles of every effect */
	readonly draw: ParticleDraw
	/** The marks the effects leave on the ground */
	readonly decals: FxDecals
	/** The ribbons of light behind the effects' parts as they move, and behind whatever else asks for one */
	readonly trails: FxTrails
	/** The painted surfaces the effects bend: rings, walls, slashes, tails */
	readonly bands: FxBands
	/** The rods, rings and plates that glow: what beams and links are drawn with */
	readonly glow: FxGlow
	private amountNow = 1
	private time = 0
	/**
	 * How much may be alive at once, at the quality's full `fx` (`FxBudget`): the game's (`GameView.fx.budget`) over
	 * the client's (`FX_BUDGET`)
	 */
	budget: FxBudget = { ...FX_BUDGET }
	/** How many of an effect's particles there are by its distance (`FxDetail`): the game's (`GameView.fx.detail`) over the client's */
	detail: FxDetail = { ...FX_DETAIL }
	/** How far everything drawn by distance goes: the quality's `detail` */
	detailScale: () => number = () => 1
	/**
	 * How much of an effect there is, 0 (not played: paused, hidden) to 1, decided in code from its distance and whether
	 * it is in view: what `detail` says when it gives nothing
	 */
	pick?: (effect: FxHandle, context: FxPickContext) => number | undefined
	/** Particles past the budget make fewer: 1 when under it */
	private pressure = 1
	/** Effects ended for the budget since it was made */
	dropped = 0
	private readonly planes = new Float32Array(16)
	private readonly view = new Float32Array(16)
	private readonly projection = new Float32Array(16)
	private readonly viewProjection = new Float32Array(16)
	private readonly lamps: import('@v12-engine/render').Lamp[] = []
	private readonly refusals = new Set<string>()
	/** The clock of the particles' noise: three a second, as Babylon's noise texture went */
	noiseTime = 0
	/** What every run of particles is made in */
	readonly particleHost: Omit<ParticleHost, 'surface'>

	private constructor(
		/** The renderer the effects are drawn with */
		readonly renderer: Renderer,
		/** What the effects ask of the game around them: the ground, the wind, the entities, sounds */
		readonly host: FxViewHost,
		/** The pictures the particles, marks and glows are drawn with */
		readonly sheets: FxSheets,
		private readonly options: FxViewOptions
	) {
		const { view } = options
		const place: FxPlace = view ? { views: [view], camera: () => view.camera } : {}
		this.draw = new ParticleDraw(renderer, sheets, options.particles, place)
		this.decals = new FxDecals(renderer, sheets, host, place)
		this.trails = new FxTrails(renderer, undefined, place)
		this.bands = new FxBands(renderer, sheets, host, place)
		this.glow = new FxGlow(renderer, sheets, place)
		const { store } = this
		this.particleHost = {
			groundAt: (x, z) => host.groundAt(x, z),
			wind: () => host.wind?.() ?? CALM,
			light: () => host.light?.() ?? 1,
			amount: () => host.amount?.() ?? 1,
			layers: (name, flipbook, fallback) => sheets.layers(name, flipbook, fallback),
			noiseTime: () => this.noiseTime,
			take: (capacity) => store.take(capacity),
			give: (system) => store.give(system),
			own: (system) => store.own(system),
			disown: (system) => store.disown(system)
		}
	}

	/** Makes the effects' view on a renderer, once their pictures are made */
	static async create(renderer: Renderer, host: FxViewHost, options: FxViewOptions = {}): Promise<FxView> {
		const sheets = await createSheets(renderer, { url: (path) => host.url?.(path) ?? path, ...options.sheets })
		return new FxView(renderer, host, sheets, options)
	}

	/** The camera the effects are seen from: their side view's, else the renderer's */
	private get camera(): import('@v12-engine/render').CameraState {
		return this.options.view?.camera ?? this.renderer.camera
	}

	/** Says once that something is not played */
	refuse(message: string): void {
		if (this.refusals.has(message)) return
		this.refusals.add(message)
		if (this.host.refused) this.host.refused(message)
		else clientLog.error('fx', message)
	}

	/** A lamp of the renderer's for an effect, one put away if there is one */
	takeLamp(): import('@v12-engine/render').Lamp {
		return this.lamps.pop() ?? this.renderer.lamps.add({ position: [0, 0, 0] })
	}

	/** Puts a lamp away, out, for the next effect that wants one */
	giveLamp(lamp: import('@v12-engine/render').Lamp): void {
		lamp.on = false
		if (this.lamps.length >= 16) lamp.remove()
		else this.lamps.push(lamp)
	}

	/** The copies of models the model parts put away, by their files: taken again by the next */
	private readonly models = new Map<string, FxModelCopy[]>()

	/** A copy of a model for a model part: one put away if there is one (the client's `takeModel`), none where nothing draws one */
	takeModel(src: string): Promise<FxModelCopy | undefined> {
		const kept = this.models.get(src)?.pop()
		if (kept) {
			kept.visible = true
			return Promise.resolve(kept)
		}
		return this.host.model?.(src) ?? Promise.resolve(undefined)
	}

	/** A copy put away for the next (`giveModel`): hidden; past eight of a model, taken away */
	giveModel(src: string, copy: FxModelCopy): void {
		let kept = this.models.get(src)
		if (!kept) this.models.set(src, (kept = []))
		if (kept.length >= 8) return copy.remove()
		copy.visible = false
		copy.alpha = 1
		kept.push(copy)
	}

	/** Adds an effect by name in code, over one declared of the same name (a mod's, one made as the game runs) */
	define(id: string, def: FxDef): void {
		this.defined.set(id, def)
	}

	/** Takes away an effect defined in code: the declared one of the name, if any, is back */
	undefine(id: string): void {
		this.defined.delete(id)
	}

	/** The names of every effect there is: declared and defined */
	names(): string[] {
		return [...new Set([...Object.keys(this.defs), ...this.defined.keys()])].sort()
	}

	/** An effect by name as it is played: what it `extends` worked in. Nothing for a name there is none of */
	get(effect: string | FxDef): FxDef | undefined {
		return this.resolve(effect, new Set())
	}

	private resolve(effect: string | FxDef, seen: Set<string>): FxDef | undefined {
		let def: FxDef | undefined
		if (typeof effect === 'string') {
			if (seen.has(effect)) return undefined
			seen.add(effect)
			def = this.for?.(effect) ?? this.defined.get(effect) ?? this.defs[effect]
		} else def = effect
		if (!def?.extends) return def
		const base = this.resolve(def.extends, seen)
		if (!base) return { ...def, extends: undefined }
		const { extends: _extends, ...own } = def
		return { ...base, ...own, parts: own.parts ?? base.parts, params: mergeParams(base.params, own.params), knobs: { ...base.knobs, ...own.knobs } }
	}

	/** Plays an effect, by name or as it is, at a place or on an entity. An effect of a name there is none of plays nothing */
	play(effect: string | FxDef, options: FxPlay = {}): FxHandle {
		return this.start(effect, options)
	}

	/** Plays one, under another effect where it is a part of it */
	start(effect: string | FxDef, options: FxPlay, parent?: PlayingFx): PlayingFx {
		const def = this.get(effect) ?? { parts: [] }
		const playing = new PlayingFx(this, def, options, parent)
		this.playing.add(playing)
		// seen from where the camera is before anything of it is made: what goes off out of view is not
		if (!parent) {
			this.frustum()
			this.look(playing, this.host.focus?.(), this.detailScale())
		}
		playing.begin()
		return playing
	}

	/** Every effect playing now, those it is made of left out */
	list(): readonly FxHandle[] {
		return [...this.playing].filter((playing) => !playing.parent)
	}

	private readonly counted: FxStats = { effects: 0, particles: 0, systems: 0, lights: 0, decals: 0 }

	/** What is alive now: effects, particles, systems, lights, marks on the ground */
	stats(): FxStats {
		const stats = this.counted
		stats.effects = stats.particles = stats.systems = stats.lights = 0
		stats.decals = this.decals.count
		for (const playing of this.playing) {
			if (playing.parent) continue
			stats.effects++
			playing.count(stats)
		}
		return stats
	}

	/** Seconds since it was made, for what is drawn by the clock */
	get now(): number {
		return this.time
	}

	/** The view's four sides, from the renderer's camera */
	private frustum(): void {
		const camera = this.camera
		const canvas = this.options.canvas ?? this.options.view
		const forward = [camera.target[0] - camera.position[0], camera.target[1] - camera.position[1], camera.target[2] - camera.position[2]]
		lookTo(camera.position, forward, [0, 1, 0], this.view)
		perspective(camera.fov, canvas ? canvas.width / Math.max(1, canvas.height) : 16 / 9, camera.near, camera.far, this.projection)
		multiply(this.view, this.projection, this.viewProjection)
		sidePlanes(this.viewProjection, this.planes)
	}

	/**
	 * A frame: every effect moved on by `dt` seconds, seen or not, as many as its distance and the budget allow; then
	 * everything of them drawn: the particles, the trails, the marks, what glows
	 */
	update(dt: number): void {
		this.time += dt
		this.noiseTime += dt * 3
		const amount = this.host.amount?.() ?? 1
		const changed = amount !== this.amountNow
		this.amountNow = amount
		this.frustum()
		const focus = this.host.focus?.()
		const scale = this.detailScale()
		for (const playing of this.playing) {
			if (changed) playing.setAmount(amount)
			// effects of effects go as their parent does
			if (!playing.parent) this.look(playing, focus, scale)
			playing.update(dt)
			if (playing.over) this.playing.delete(playing)
		}
		this.decals.update(dt)
		this.keepToBudget(amount)
		this.draw.draw(this.store.live)
		this.trails.draw()
		this.bands.draw()
		this.glow.draw()
	}

	/** How much of an effect there is from where the camera is: none off the screen or out of range, fewer far away */
	private look(playing: PlayingFx, focus: { x: number; z: number } | undefined, scale: number): void {
		const eye = this.camera.position
		const at = playing.position
		const distance = Math.hypot(at.x - eye[0], at.y - eye[1], at.z - eye[2])
		const fromFocus = focus ? Math.hypot(at.x - focus.x, at.z - focus.z) : Math.hypot(at.x - eye[0], at.z - eye[2])
		const radius = 4 * playing.scale + 2
		const { planes } = this
		let onScreen = true
		for (let p = 0; p < 16; p += 4) {
			if (planes[p] * at.x + planes[p + 1] * at.y + planes[p + 2] * at.z + planes[p + 3] < -radius) {
				onScreen = false
				break
			}
		}
		const own = playing.def.detail
		const full = (own?.full ?? this.detail.full) * scale
		const far = Math.max(full + 1, (own?.far ?? this.detail.far) * scale)
		const least = own?.least ?? this.detail.least
		const range = (playing.def.range ?? this.detail.range) * scale
		const out = fromFocus > range
		let detail = !onScreen || out ? 0 : distance <= full ? 1 : distance >= far ? least : 1 - ((1 - least) * (distance - full)) / (far - full)
		const picked = this.pick?.(playing, { distance, fromFocus, onScreen, detail })
		if (picked !== undefined) detail = Math.min(1, Math.max(0, picked))
		playing.view(detail * this.pressure, out || (picked !== undefined && picked <= 0), distance)
	}

	/** Past the budget: fewer particles, then the least important and farthest effects go */
	private keepToBudget(amount: number): void {
		const share = Math.max(0.1, amount)
		const budget = this.budget
		const stats = this.stats()
		const particles = budget.particles * share
		const want = stats.particles > particles ? Math.max(0.2, particles / stats.particles) : Math.min(1, this.pressure + 0.05)
		this.pressure += (want - this.pressure) * 0.25
		if (!overBudget(stats, budget, share)) return
		const over = () => overBudget(stats, budget, share)
		const ranked = [...this.playing].filter((playing) => !playing.parent && playing.alive).sort((a, b) => a.worth - b.worth)
		for (const playing of ranked) {
			if (!over()) break
			const before: FxStats = { effects: 0, particles: 0, systems: 0, lights: 0, decals: 0 }
			playing.count(before)
			stats.effects--
			stats.particles -= before.particles
			stats.systems -= before.systems
			stats.lights -= before.lights
			playing.end()
			this.dropped++
		}
	}

	/** Lets go of an effect that is over */
	forget(playing: PlayingFx): void {
		this.playing.delete(playing)
	}

	/** Stops every effect at once: a new game, a scene going */
	clear(): void {
		for (const playing of [...this.playing]) playing.end()
		this.playing.clear()
		this.decals.clear()
	}

	/** Stops every effect and takes its lamps, decals, trails, glows, particles and pictures away */
	dispose(): void {
		this.clear()
		for (const copies of this.models.values()) for (const copy of copies) copy.remove()
		this.models.clear()
		for (const lamp of this.lamps) lamp.remove()
		this.lamps.length = 0
		this.decals.dispose()
		this.trails.dispose()
		this.bands.dispose()
		this.glow.dispose()
		this.draw.dispose()
		this.sheets.dispose()
	}
}

const overBudget = (stats: FxStats, budget: FxBudget, share: number): boolean =>
	stats.systems > budget.systems * share ||
	stats.lights > budget.lights * share ||
	stats.effects > budget.effects * share ||
	stats.particles > budget.particles * share * 2

/** How long an effect played on an entity waits for the entity to be drawn; one never drawn ends after it */
const WAIT_FOR_ENTITY = 0.5

interface Orbiting {
	radius: Key[]
	height?: Key[]
	turns: number
	phase: number
	bob: number
	bobs: number
	wobble: number
	figure: number
	depth: number
	spin: number
	climb: number
}

function orbiting(orbit: FxOrbit | undefined): Orbiting | undefined {
	if (!orbit) return undefined
	return {
		radius: keys(orbit.radius ?? 0.6),
		height: orbit.height === undefined ? undefined : keys(orbit.height),
		turns: orbit.turns ?? 0.5,
		phase: orbit.phase ?? 0,
		bob: orbit.bob ?? 0,
		bobs: orbit.bobs ?? 2,
		wobble: orbit.wobble ?? 0,
		figure: orbit.figure ?? 1,
		depth: orbit.depth ?? 1,
		spin: orbit.spin ?? 0,
		climb: orbit.climb ?? 0
	}
}

interface Run {
	part: FxPart
	run: PartRun
	started: number
	lasts?: number
	orbit?: Orbiting
}

const scratch: Place = { x: 0, y: 0, z: 0 }
const copy = (to: Place, from: Readonly<Place>): Place => {
	to.x = from.x
	to.y = from.y
	to.z = from.z
	return to
}

/** An effect playing: its parts on its timeline, its place, its knobs */
export class PlayingFx implements FxHandle {
	params: FxParams
	private readonly runs: Run[] = []
	private pending: FxPart[]
	private age = 0
	length: number
	private holding = false
	private stopping?: { mode: FxStop; fade: number; left: number }
	private ended = false
	private settle!: () => void
	readonly done: Promise<void>
	private readonly where: Place = { x: 0, y: 0, z: 0 }
	/** Where it is before its offsets, as last worked out (`place`) */
	private readonly base: Place = { x: 0, y: 0, z: 0 }
	visible = true
	detailNow = 1
	paused = false
	far = false
	distance = 0
	readonly random: () => number
	readonly seeded: boolean
	on?: number
	private at?: Vec2 | Place
	private point?: string
	private offset?: readonly [number, number, number]
	private readonly clipMarks?: Readonly<Record<string, number>>
	private readonly follow: boolean
	private readonly stay: boolean
	readonly overFog: boolean
	readonly scale: number
	/** Which way it is turned and tipped now: as it was played, until it is moved another way */
	rotation: number
	pitch: number
	private own?: FxInstance
	private readonly toward?: FxPlay['toward']
	private readonly towardAt: Place = { x: 0, y: 0, z: 0 }
	private waiting?: number
	/** Whether it was turned since it was played (`move`): what it is made of is then turned with it */
	private turned = false

	constructor(
		private readonly system: FxView,
		readonly def: FxDef,
		options: FxPlay,
		readonly parent?: PlayingFx
	) {
		this.done = new Promise((resolve) => (this.settle = resolve))
		this.params = mergeParams(def.params, options.params)
		this.on = options.on
		this.at = options.at
		this.point = options.point
		this.offset = options.offset
		this.clipMarks = options.marks ?? (this.on !== undefined && !parent ? system.host.marks?.(this.on) : undefined)
		this.follow = options.follow ?? true
		this.stay = options.stay ?? false
		this.overFog = options.overFog ?? parent?.overFog ?? false
		this.scale = (options.scale ?? 1) * (parent?.scale ?? 1)
		this.rotation = options.rotation ?? parent?.rotation ?? 0
		this.pitch = options.pitch ?? parent?.pitch ?? 0
		this.toward = options.toward ?? parent?.toward
		// the play's seed, its parent's (an effect it is a part of: the same every time with it), or its own
		const seed = options.seed ?? (parent?.seeded ? Math.floor(parent.random() * 2 ** 31) : undefined) ?? def.seed
		this.seeded = seed !== undefined
		this.random = seeded(seed ?? Math.floor(Math.random() * 2 ** 31))
		this.pending = [...(def.parts ?? [])]
		this.length = fxLength(def, this.params, (effect) => system.get(effect), this.clipMarks)
		// on an entity not drawn yet (made in the same tick as the effect was played): it waits for it to be
		if (!this.place() && this.on !== undefined && !parent) this.waiting = 0
	}

	/** Starts it: its own, in code, and what is at its start, there from the first frame */
	begin(): void {
		if (this.waiting !== undefined) return
		if (this.parent) {
			this.detailNow = this.parent.detailNow
			this.paused = this.parent.paused
			this.far = this.parent.far
		}
		if (this.def.make) this.own = this.made(this.def.make, 'FxDef.make')
		this.startDue()
	}

	/** The game's own effect or part, in code */
	private made(make: NonNullable<FxDef['make']>, _what: string): FxInstance | undefined {
		return make(this.context())
	}

	get alive(): boolean {
		return !this.ended
	}

	get root(): PlayingFx {
		return this.parent?.root ?? this
	}

	get marks(): number {
		return this.system.decals.of(this.root)
	}

	get over(): boolean {
		return this.ended
	}

	/** Where it is now, in the world */
	get position(): Readonly<Place> {
		return this.where
	}

	private context(): LiteFxContext {
		const { system } = this
		const self = this
		return {
			renderer: system.renderer,
			get params() {
				return self.params
			},
			scale: this.scale,
			rotation: this.rotation,
			anchor: this.where,
			on: this.on,
			random: this.random,
			play: (effect, options) =>
				system.start(effect, options ?? { at: { x: self.where.x, y: self.where.y, z: self.where.z } }, options ? undefined : self),
			groundAt: (x, z) => system.host.groundAt(x, z),
			toward: () => self.otherEnd(),
			get visible() {
				return self.visible
			},
			glow: system.glow
		}
	}

	/** Where its other end is this frame (`FxPlay.toward`): an entity's middle, or a place */
	otherEnd(): Readonly<Place> | undefined {
		const { toward } = this
		if (toward === undefined) return undefined
		const { host } = this.system
		const out = this.towardAt
		if (typeof toward === 'number') {
			const entity = host.entity?.(toward)
			if (!entity) return undefined
			// as high off its feet as the effect's own end is off its entity's: the two at one height
			out.x = entity.x
			out.y = entity.y + (this.where.y - this.base.y)
			out.z = entity.z
			return out
		}
		out.x = toward.x
		out.y = 'y' in toward ? toward.y : host.groundAt(toward.x, toward.z)
		out.z = toward.z
		return out
	}

	/** Where it is this frame: its entity's point, its place, or where its parent is. False once its entity is gone */
	private place(): boolean {
		const { host } = this.system
		const { where } = this
		if (this.parent) {
			copy(where, this.parent.position)
			this.visible = this.parent.visible
			// (a parent that is turned as it moves turns what it is made of; one that is not leaves it as it was played)
			if (this.parent.turned) {
				this.rotation = this.parent.rotation
				this.pitch = this.parent.pitch
				this.turned = true
			}
		} else if (this.on !== undefined && (this.follow || this.age === 0)) {
			const entity = host.entity?.(this.on)
			if (!entity) return false
			const point = this.point ? host.point?.(this.on, this.point) : undefined
			copy(where, point ?? entity)
			this.visible = entity.visible
		} else if (this.at && this.on === undefined) {
			where.x = this.at.x
			where.y = 'y' in this.at ? this.at.y : host.groundAt(this.at.x, this.at.z)
			where.z = this.at.z
		} else copy(where, this.base)
		// where it is before its offsets: what it stays at when nothing above says again
		copy(this.base, where)
		if (this.offset) {
			where.x += this.offset[0]
			where.y += this.offset[1]
			where.z += this.offset[2]
		}
		// the effect's own: from where it is played (a torch's flame over its foot), turned and sized with it
		const own = this.parent ? undefined : read(this.def.offset, this.params)
		if (own) {
			const c = Math.cos(this.rotation)
			const s = Math.sin(this.rotation)
			where.x += (own[0] * c + own[2] * s) * this.scale
			where.y += own[1] * this.scale
			where.z += (-own[0] * s + own[2] * c) * this.scale
		}
		if (!this.parent && (this.on === undefined || !this.follow || this.visible))
			this.visible = this.overFog || (host.sees?.(where.x, where.z) ?? true)
		return true
	}

	/** Starts the parts whose moment has come */
	private startDue(): void {
		if (this.stopping || !this.pending.length) return
		const due = this.pending.filter((part) => partStart(part, this.clipMarks) <= this.age)
		if (!due.length) return
		this.pending = this.pending.filter((part) => !due.includes(part))
		for (const part of due) {
			if (part.when && !part.when(this.params)) continue
			const lasts = read(part.for, this.params)
			const orbit = orbiting(read(part.orbit, this.params))
			let run: PartRun | undefined
			try {
				run = this.startPart(part, lasts, orbit)
			} catch (error) {
				// what this renderer does not play is said, and the rest of the effect plays
				this.system.refuse(error instanceof Error ? error.message : String(error))
			}
			if (run) {
				run.setVisible(this.visible)
				this.runs.push({ part, run, started: this.age, lasts, orbit })
			}
		}
	}

	private startPart(part: FxPart, lasts: number | undefined, orbit: Orbiting | undefined): PartRun | undefined {
		const { system } = this
		const { host } = system
		const params = this.params
		const life = lasts ?? this.length
		const where = this.partPlace(part, { x: 0, y: 0, z: 0 }, orbit, 0, life)
		if ('particles' in part) {
			// a burst that goes off where nobody looks is not made at all; what keeps coming is, to be seen when it is
			const def = part.particles
			if (this.paused && !hasRate(def)) return undefined
			return new ParticlesPart(def, params, system, this, where, partLife(part, this.length, params, this.clipMarks))
		}
		if ('light' in part) return new LightPart(part.light, params, system, this)
		if ('model' in part) {
			if (!host.model) {
				system.refuse(`An effect's model part ("${part.model.src}") is not drawn: nothing draws models here`)
				return undefined
			}
			return new ModelPart(part.model, params, system, this, life)
		}
		if ('decal' in part) {
			if (this.visible) system.decals.lay(part.decal, params, where, this.scale, this.random, this.root)
			return undefined
		}
		if ('sound' in part) {
			const said = read(part.sound, params)
			const sound = typeof said === 'string' ? { name: said } : said
			if (sound && this.visible) host.sound?.(sound.name, { x: where.x, z: where.z }, sound.volume)
			return undefined
		}
		if ('shake' in part) return new ShakePart(read(part.shake, params)!, host, this)
		if ('flash' in part) {
			const on = this.on ?? this.parent?.on
			if (on !== undefined && this.visible) {
				const [r, g, b] = rgba(read(part.flash.color, params) ?? '#ffffff')
				host.flash?.(on, [r, g, b], part.flash.time ?? 0.2)
			}
			return undefined
		}
		if ('trail' in part) return system.trails.start(part.trail, params, this.scale, where, life, this.rotation)
		if ('band' in part) return new BandPart(system.bands.start(part.band, params, this.scale, life), system, this)
		if ('fx' in part) {
			const child = system.start(
				part.fx,
				{ params: read(part.params, params), offset: part.offset ? read(part.offset, params) : undefined, marks: seenFrom(this.clipMarks, this.age) },
				this
			)
			return new ChildPart(child)
		}
		if ('make' in part) {
			const own = this.made(part.make, 'A part’s `make`')
			return own && new OwnPart(own)
		}
		return undefined
	}

	/** Where a part is: at its point of the entity, or the effect's place, its offset turned with the effect, and where it has gone round to */
	private partPlace(part: FxPart, out: Place, orbit?: Orbiting, age = 0, life = Infinity): Place {
		const { host } = this.system
		const on = this.on ?? this.parent?.on
		const point = part.point && on !== undefined ? host.point?.(on, part.point) : undefined
		copy(out, point ?? this.where)
		const offset = read(part.offset, this.params)
		if (offset && !('fx' in part)) {
			const c = Math.cos(this.rotation)
			const s = Math.sin(this.rotation)
			out.x += (offset[0] * c + offset[2] * s) * this.scale
			out.y += offset[1] * this.scale
			out.z += (-offset[0] * s + offset[2] * c) * this.scale
		}
		if (orbit) {
			const t = Number.isFinite(life) && life > 0 ? Math.min(1, age / life) : 0
			const radius = curveAt(orbit.radius, t) * this.scale
			const turn = (orbit.phase + orbit.turns * age) * Math.PI * 2
			// across its circle (or figure: swinging across `figure` times a turn), then turned with the effect and its spin
			const across = Math.cos(turn) * radius
			const deep = Math.sin(turn * orbit.figure) * radius * orbit.depth
			const facing = this.rotation + orbit.spin * age * Math.PI * 2
			const c = Math.cos(facing)
			const s = Math.sin(facing)
			const dz = deep * c + across * s
			// climbing over and over: its height over each climb, from the bottom again
			const climbed = orbit.climb > 0 ? (age % orbit.climb) / orbit.climb : t
			const height = orbit.height ? curveAt(orbit.height, climbed) : 0
			out.x += across * c - deep * s
			out.z += dz
			out.y += (height + Math.sin(turn * orbit.bobs) * orbit.bob) * this.scale + dz * orbit.wobble
		}
		if (part.path) {
			const [x, y, z] = part.path(age, life, this.params)
			const c = Math.cos(this.rotation)
			const s = Math.sin(this.rotation)
			out.x += (x * c + z * s) * this.scale
			out.y += y * this.scale
			out.z += (-x * s + z * c) * this.scale
		}
		return out
	}

	get held(): boolean {
		return this.holding || !!this.parent?.held
	}

	hold(held: boolean): void {
		this.holding = held
		if (!held) for (const { run } of this.runs) run.hold?.(false)
	}

	update(dt: number): void {
		if (this.ended) return
		// held (a paused cinematic's): what is alive stands where it is, and nothing of its time goes by
		if (this.held) {
			for (const { run } of this.runs) run.hold?.(true)
			return
		}
		if (this.waiting !== undefined) {
			if (!this.place()) {
				this.waiting += dt
				if (this.waiting >= WAIT_FOR_ENTITY) this.end()
				return
			}
			this.waiting = undefined
			this.begin()
			return
		}
		this.age += dt
		const there = this.place()
		if (!there && !this.stopping) {
			// its entity is gone: it ends with it, or goes on where it was
			if (this.stay) this.on = undefined
			else this.stop({ mode: 'finish' })
		}
		this.startDue()
		if (this.parent) {
			this.detailNow = this.parent.detailNow
			this.paused = this.parent.paused
			this.far = this.parent.far
		}
		const { runs } = this
		for (let k = 0; k < runs.length; k++) {
			const entry = runs[k]
			const { part, run } = entry
			const age = this.age - entry.started
			run.setVisible(this.visible && !this.far)
			run.view?.(this.detailNow, this.paused)
			run.update(dt, this.partPlace(part, scratch, entry.orbit, age, entry.lasts ?? this.length), age)
			// a part with a time of its own ends at it
			if (entry.lasts !== undefined && age >= entry.lasts && !run.finished) run.stop('finish', 0)
		}
		for (let i = runs.length - 1; i >= 0; i--) {
			if (!runs[i].run.finished) continue
			runs[i].run.dispose()
			runs.splice(i, 1)
		}
		if (this.own && this.own.update?.(dt) === false) this.ownDone()
		if (this.stopping) {
			this.stopping.left -= dt
			if (this.stopping.mode === 'fade' && this.stopping.left <= 0) for (const { run } of runs) run.stop('at-once', 0)
			if (runs.length === 0 && !this.own) this.end()
			return
		}
		if (this.age >= this.length) {
			if (this.def.loop && this.length > 0) {
				// a part that lasts as long as the effect did: it ends with the cycle, and starts again with the next
				for (const entry of runs) if (entry.lasts === undefined && !entry.run.finished) entry.run.stop('finish', 0)
				this.age = 0
				this.pending = [...(this.def.parts ?? [])]
				for (const entry of runs) entry.started -= this.length
				this.startDue()
			} else this.stop({ mode: 'finish' })
		}
	}

	private ownDone(): void {
		this.own?.dispose()
		this.own = undefined
	}

	set(params: FxParams): void {
		this.params = mergeParams(this.params, params)
		for (const entry of this.runs) {
			const { part, run } = entry
			if (part.orbit) entry.orbit = orbiting(read(part.orbit, this.params))
			run.set('fx' in part ? (read(part.params, this.params) ?? {}) : this.params)
		}
		this.own?.set?.(this.params)
	}

	move(to: Pick<FxPlay, 'at' | 'on' | 'point' | 'offset' | 'rotation' | 'pitch'>): void {
		if (to.rotation !== undefined || to.pitch !== undefined) {
			this.rotation = to.rotation ?? this.rotation
			this.pitch = to.pitch ?? this.pitch
			this.turned = true
		}
		if ('on' in to) this.on = to.on
		if ('at' in to) {
			this.at = to.at
			if (to.at) this.on = undefined
		}
		if ('point' in to) this.point = to.point
		if ('offset' in to) this.offset = to.offset
		this.place()
	}

	stop(options: { mode?: FxStop; fade?: number; clear?: boolean } = {}): void {
		if (options.clear) this.system.decals.clear(this.root)
		const mode = options.mode ?? this.def.stop ?? 'finish'
		// stopped already, to burn out: at once ends it now all the same
		if (this.ended || (this.stopping && (mode !== 'at-once' || this.stopping.mode === 'at-once'))) return
		const fade = mode === 'at-once' ? 0 : (options.fade ?? this.def.fade ?? 0.5)
		this.stopping = { mode, fade, left: fade }
		this.pending = []
		for (const { run } of this.runs) run.stop(mode, fade)
		this.own?.stop?.(fade)
		if (mode === 'at-once') this.ownDone()
		if (mode === 'at-once' || (this.runs.length === 0 && !this.own)) this.end()
	}

	/** Everything of it taken away now */
	end(): void {
		if (this.ended) return
		this.ended = true
		for (const { run } of this.runs) run.dispose()
		this.runs.length = 0
		this.ownDone()
		this.system.forget(this)
		this.settle()
	}

	setAmount(amount: number): void {
		for (const { run } of this.runs) if (run instanceof ParticlesPart) run.run.setAmount(amount)
	}

	/** How much of it there is from where the camera is: none off the screen or out of range */
	view(detail: number, far: boolean, distance: number): void {
		this.detailNow = detail
		this.paused = detail <= 0
		this.far = far
		this.distance = distance
	}

	get particles(): number {
		const stats: FxStats = { effects: 0, particles: 0, systems: 0, lights: 0, decals: 0 }
		this.count(stats)
		return stats.particles
	}

	/** What it is worth keeping past the budget: its priority first, then the nearer */
	get worth(): number {
		return (this.def.priority ?? 0) * 1e6 - this.distance
	}

	count(stats: FxStats): void {
		const { runs } = this
		for (let k = 0; k < runs.length; k++) {
			const { run } = runs[k]
			stats.particles += run.particles ?? 0
			stats.systems += run.systems ?? 0
			stats.lights += run.lights ?? 0
			run.count?.(stats)
		}
	}
}

/** Particles, kept where the part is */
class ParticlesPart implements PartRun {
	readonly run: ParticleRun
	private shown = true
	private paused = false
	private held = false
	private out?: { from: number; over: number }
	private age = 0

	constructor(def: import('#client/client/fx/types').ParticleDef, params: FxParams, system: FxView, effect: PlayingFx, where: Place, life: number) {
		const on = effect.on ?? effect.parent?.on
		const { host } = system
		this.run = new ParticleRun(
			def,
			params,
			on === undefined || !host.surface ? system.particleHost : { ...system.particleHost, surface: () => host.surface!(on) },
			{
				scale: effect.scale,
				rotation: effect.rotation,
				// a seeded effect's particles go by a random of their own drawn from it, in the order its parts start
				random: effect.seeded ? seeded(Math.floor(effect.random() * 2 ** 31)) : Math.random,
				life
			},
			{ x: where.x, y: where.y, z: where.z }
		)
		this.view(effect.detailNow, effect.paused)
	}

	update(dt: number, where: Place): void {
		this.age += dt
		copy(this.run.at, where)
		this.run.frame(dt)
		if (this.out) {
			// dimmed over the fade, then gone
			const left = 1 - (this.age - this.out.from) / this.out.over
			if (left <= 0) {
				this.run.dispose()
				this.out = undefined
			} else this.run.fade(left)
		}
	}

	set(params: FxParams): void {
		this.run.set(params)
	}

	stop(mode: FxStop, fade: number): void {
		if (mode === 'at-once') this.run.dispose()
		else {
			this.run.stop()
			if (mode === 'fade' && fade > 0) this.out = { from: this.age, over: fade }
		}
	}

	setVisible(visible: boolean): void {
		this.shown = visible
		this.run.setVisible(visible && !this.paused)
	}

	view(detail: number, paused: boolean): void {
		this.paused = paused
		this.run.pause(paused || this.held)
		this.run.setDetail(Math.max(detail, 0))
		this.run.setVisible(this.shown && !paused)
	}

	hold(held: boolean): void {
		this.held = held
		this.run.pause(held || this.paused)
	}

	get finished(): boolean {
		return this.run.finished
	}
	get particles(): number {
		return this.run.count
	}
	readonly systems = 1

	dispose(): void {
		this.run.dispose()
	}
}

/** How dark it is when a light that is on at night is fully on, and from how dark it starts to come up (the client's lights') */
const NIGHT_FROM = 0.25
const NIGHT_FULL = 0.75
/** A flicker of 0..1 at a time: two waves out of step (the client's lights') */
const flickerAt = (time: number, phase: number): number => 0.5 + 0.3 * Math.sin(time * 13 + phase) + 0.2 * Math.sin(time * 31 + phase * 1.7)

/**
 * A lamp of the renderer's, riding with the effect, coming up and going out: the client's `LightPart`, with what its
 * `WorldLights` did to a light each frame (when it is on, its flicker).
 * TODO(glow): its `halo` (a glowing ball where it is) is not drawn
 */
class LightPart implements PartRun {
	private readonly lamp: import('@v12-engine/render').Lamp
	private age = 0
	private out?: { from: number; over: number }
	private shown = true
	private done = false
	private params: FxParams
	private readonly phase = Math.random() * 6.28

	constructor(
		private readonly def: FxLight,
		params: FxParams,
		private readonly system: FxView,
		private readonly effect: PlayingFx
	) {
		this.params = params
		this.lamp = system.takeLamp()
		const { lamp } = this
		lamp.specular = def.specular ?? 0.25
		lamp.direction = def.kind === 'spot' ? [...(def.direction ?? [0, -1, 0])] : undefined
		lamp.angle = def.angle ?? 0.8
		lamp.focus = def.focus ?? 2
		this.put(0)
	}

	private put(level: number): void {
		const { lamp, def, effect } = this
		const [r, g, b] = rgba(read(def.color, this.params) ?? [1, 0.78, 0.5])
		lamp.colour[0] = r
		lamp.colour[1] = g
		lamp.colour[2] = b
		const daylight = this.system.host.light?.() ?? 1
		const when = def.when ?? 'always'
		let on = 1
		if (typeof when === 'function') on = Math.min(1, Math.max(0, when({ hour: undefined, daylight })))
		else if (when === 'night') {
			const t = Math.min(1, Math.max(0, (1 - daylight - NIGHT_FROM) / (NIGHT_FULL - NIGHT_FROM)))
			on = t * t * (3 - 2 * t)
		}
		const { flicker } = def
		const amount = typeof flicker === 'number' ? flicker : (flicker?.amount ?? 0)
		const speed = typeof flicker === 'object' ? (flicker.speed ?? 1) : 1
		const flickering = amount > 0 ? 1 - amount * flickerAt(this.system.now * speed, this.phase) : 1
		lamp.intensity = (read(def.intensity, this.params) ?? 1) * level * on * flickering
		lamp.range = read(def.range, this.params) ?? 8
		const at = this.where ?? effect.position
		lamp.position[0] = at.x
		lamp.position[1] = at.y
		lamp.position[2] = at.z
		lamp.on = this.shown && lamp.intensity > 0
	}

	/** Where the part is (its offset, its orbit, its path): the client's light stood where the effect is, whatever its part said */
	private where?: Place

	update(dt: number, where: Place): void {
		this.age += dt
		this.where = where
		const fadeIn = this.def.fadeIn ?? 0
		let level = fadeIn > 0 ? Math.min(1, this.age / fadeIn) : 1
		if (this.out) {
			const left = this.out.over > 0 ? 1 - (this.age - this.out.from) / this.out.over : 0
			level *= Math.max(0, left)
			if (left <= 0) this.done = true
		}
		this.put(level)
	}

	set(params: FxParams): void {
		this.params = params
	}

	stop(mode: FxStop, fade: number): void {
		if (this.out) return
		const over = mode === 'at-once' ? 0 : (this.def.fade ?? fade)
		this.out = { from: this.age, over }
		if (over <= 0) this.done = true
	}

	setVisible(visible: boolean): void {
		this.shown = visible
	}

	get finished(): boolean {
		return this.done
	}
	readonly lights = 1

	dispose(): void {
		this.system.giveLamp(this.lamp)
	}
}

/**
 * A copy of a model with the part (the client's `ModelPart`, line for line): where the part is, turned (as said, or at
 * random) and spun, sized by its curve over the part's life times the effect's size, faded in, and at its end faded
 * out (dithered) or sunk into the ground by its height; its clip played. Put away for the next once it is over
 */
class ModelPart implements PartRun {
	private copy?: FxModelCopy
	private age = 0
	private out?: { from: number; over: number }
	private done = false
	private shown = true
	private disposed = false
	private readonly turn: number
	private params: FxParams
	private where?: Place

	constructor(
		private readonly def: FxModel,
		params: FxParams,
		private readonly system: FxView,
		private readonly effect: PlayingFx,
		/** Seconds its size curve runs over */
		private readonly life: number
	) {
		this.params = params
		this.turn = def.turn ?? effect.random() * Math.PI * 2
		void system.takeModel(def.src).then((copy) => {
			if (!copy) return
			if (this.disposed) return system.giveModel(def.src, copy)
			this.copy = copy
			if (def.clip) copy.play(def.clip, def.loop ?? false)
			this.update(0, this.where ?? this.effect.position)
		})
	}

	update(dt: number, where: Place): void {
		this.age += dt
		this.where = where
		const { copy, def } = this
		if (!copy) return
		const t = Number.isFinite(this.life) && this.life > 0 ? Math.min(1, this.age / this.life) : 0
		copy.scale = curveAt(keys(read(def.scale, this.params) ?? 1), t) * this.effect.scale
		const fadeIn = def.fadeIn ?? 0
		let alpha = fadeIn > 0 ? Math.min(1, this.age / fadeIn) : 1
		let sunk = 0
		if (this.out) {
			const left = this.out.over > 0 ? 1 - (this.age - this.out.from) / this.out.over : 0
			// into the ground, or see-through
			if (def.sink) sunk = 1 - Math.max(0, left)
			else alpha *= Math.max(0, left)
			if (left <= 0) this.done = true
		}
		copy.place({ x: where.x, z: where.z }, this.effect.rotation + this.turn + (def.spin ?? 0) * this.age)
		copy.root.position.y = where.y
		copy.tip = this.effect.pitch + (def.tumble ?? 0) * this.age
		copy.under = def.sink ? sunk * Math.max(copy.tall, 0.5) : 0
		copy.alpha = alpha
		copy.visible = this.shown
	}

	set(params: FxParams): void {
		this.params = params
	}

	stop(mode: FxStop, fade: number): void {
		if (this.out) return
		const over = mode === 'at-once' ? 0 : (this.def.fade ?? fade)
		this.out = { from: this.age, over }
		if (over <= 0) this.done = true
	}

	setVisible(visible: boolean): void {
		this.shown = visible
		if (this.copy) this.copy.visible = visible
	}

	get finished(): boolean {
		return this.done
	}
	readonly endless = true

	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		if (this.copy) this.system.giveModel(this.def.src, this.copy)
		this.copy = undefined
	}
}

/** A painted surface where the part is, turned and tipped with its effect */
class BandPart implements PartRun {
	private shown = true
	private away = false

	constructor(
		private readonly run: BandRun,
		private readonly system: FxView,
		private readonly effect: PlayingFx
	) {}

	update(dt: number, where: Place): void {
		const { effect, system } = this
		this.run.update(dt, where, {
			rotation: effect.rotation,
			pitch: effect.pitch,
			toward: effect.root.otherEnd(),
			shown: this.shown && !this.away,
			light: system.host.light?.() ?? 1
		})
	}

	set(params: FxParams): void {
		this.run.set(params)
	}

	stop(mode: FxStop, fade: number): void {
		this.run.stop(mode, fade)
	}

	setVisible(visible: boolean): void {
		this.shown = visible
	}

	view(_detail: number, paused: boolean): void {
		this.away = paused
	}

	get finished(): boolean {
		return this.run.finished
	}

	dispose(): void {}
}

/** The view shaken, over a time, less as it goes */
class ShakePart implements PartRun {
	private age = 0
	private next = 0
	private readonly strength: number
	private readonly time: number
	private done = false

	constructor(
		shake: number | { strength: number; time?: number },
		private readonly host: FxViewHost,
		private readonly effect: PlayingFx
	) {
		this.strength = typeof shake === 'number' ? shake : shake.strength
		this.time = typeof shake === 'number' ? 0 : (shake.time ?? 0)
		this.shake()
	}

	private shake(): void {
		const left = this.time > 0 ? 1 - this.age / this.time : 1
		const { position } = this.effect
		// not felt from what is not seen
		if (this.effect.alive && this.effect.visible && left > 0) this.host.shake?.(position.x, position.z, this.strength * left * this.effect.scale)
	}

	update(dt: number): void {
		this.age += dt
		if (this.age >= this.time) {
			this.done = true
			return
		}
		if (this.age >= this.next) {
			this.next = this.age + 0.1
			this.shake()
		}
	}

	set(): void {}
	stop(): void {
		this.done = true
	}
	setVisible(): void {}
	get finished(): boolean {
		return this.done || this.time <= 0
	}
	dispose(): void {}
}

/** Another effect this one is made of */
class ChildPart implements PartRun {
	constructor(private readonly child: PlayingFx) {}
	update(): void {}
	/** Held with the effect it is a part of, and let go with it: its own parts' too (their particles step again) */
	hold(held: boolean): void {
		this.child.hold(held)
	}
	set(params: FxParams): void {
		this.child.set(params)
	}
	stop(mode: FxStop, fade: number): void {
		this.child.stop({ mode, fade })
	}
	setVisible(): void {}
	get finished(): boolean {
		return !this.child.alive
	}
	count(stats: FxStats): void {
		this.child.count(stats)
	}
	dispose(): void {
		this.child.end()
	}
}

/** A part of the game's own, in code */
class OwnPart implements PartRun {
	private done = false
	constructor(private readonly own: FxInstance) {}
	update(dt: number): void {
		if (this.own.update?.(dt) === false) this.done = true
	}
	set(params: FxParams): void {
		this.own.set?.(params)
	}
	stop(_mode: FxStop, fade: number): void {
		if (this.own.stop) this.own.stop(fade)
		else this.done = true
	}
	setVisible(): void {}
	get finished(): boolean {
		return this.done
	}
	dispose(): void {
		this.own.dispose()
	}
}

export type { TrailRun }
