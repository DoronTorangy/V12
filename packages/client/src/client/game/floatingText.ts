import type { SessionEvent, Terrain, Vec2 } from '@v12-engine/engine'
import type { GameState } from '#client/client/GameState'
import { FrameList } from '#client/client/frameList'
import type { ScreenText } from '#client/client/Overlay'
import type { Ease } from '#client/client/viewTimers'
import { ease as curves } from '#client/client/viewTimers'
import type { ProjectTo } from './barsOverlay'
import { floatOfEvent, type FloatRule, type FloatSet } from './floatSets'
import {
	countRate,
	countShown,
	countTo,
	type FloatClock,
	type FloatDef,
	type FloatEase,
	type FloatInput,
	floatPoseAt,
	type FloatPose,
	mergedAmount,
	mergeKey,
	readFloat
} from './floats'

/** Seconds between two snores of a sleeping creep */
const SNORE_INTERVAL = 1.6
/** World units over the ground a float with no entity starts at, and over an entity's head */
const GROUND_LIFT = 1.8
const HEAD_LIFT = 0.3

/**
 * Where a float put up in code stands and what it is about (`client.floats.show`): over an entity (`on`, its id, or
 * `entity`), which it follows, or at a point (`x`, `z`); its number (`amount`), its kind (`custom` when left out), who
 * did it, and the game's own knobs its def's functions read
 *
 * @beta
 */
export interface FloatAt extends Omit<FloatInput, 'kind'> {
	/** The kind it is floated as: `custom` when left out */
	kind?: string
	/** The id of the entity it floats over and follows */
	on?: number
	/** Where it floats with no entity, in world units */
	x?: number
	/** Where it floats with no entity, in world units */
	z?: number
	/** World units over the ground a float at a point starts at: 1.8 when left out */
	lift?: number
}

/**
 * A float put up in code (`client.floats.show`), to be told more (a channel's ticking number) or taken down
 *
 * @beta
 */
export interface FloatHandle {
	/** Whether it is still up */
	readonly alive: boolean
	/** A new number for it, counted to as its def says (`merge.countUp`), its life started over unless it says not */
	update(amount: number): void
	/** Takes it down now */
	end(): void
}

/** What the floating text needs of the client besides the state and the ground */
export interface FloatingOptions {
	/** How tall an entity is drawn, for a float over its head: 2 when left out */
	heightOf?: (id: number) => number
	/** The eases a def may name (`kit.eases.of`): the client's own curves when left out */
	eases?: (ease?: FloatEase) => Ease
	/** Where the camera looks, for `FloatDef.within`: never too far when left out */
	focus?: () => Vec2 | undefined
	/** The element floats drawn as elements go in (`render: 'dom'`): drawn on the overlay when there is none */
	layer?: () => HTMLElement | undefined
	/** What the floats in the world are drawn in (the renderer), for `render: 'world'`: drawn on the overlay when there is none */
	scene?: () => object | undefined
	/** What makes the planes of the floats in that (`lite/fx/floatWorld.ts`: `LiteFloatWorld`), given with `scene`: none, drawn on the overlay @internal */
	world?: (scene: object) => FloatWorld
	/** Where a float starts within its `spread`: `Math.random` when left out (a float is no part of the simulation) */
	random?: () => number
	/** What each kind of event floats (`GameView.hud.floats`): nothing when left out */
	set?: FloatSet
	/**
	 * Told when a def's code throws (its words, a motion, its drawing): the kind is put up no more from then on, and the
	 * frame goes on (`ViewGuard.fail`). Thrown on when left out
	 */
	fail?: (part: string, error: unknown) => void
}

/**
 * Pixels of a float's style to a world unit, for a float in the world (`render: 'world'`): 17 pixels, the default
 * size, are about half a unit, as big as a float on the overlay at the usual distance of the camera
 *
 * @internal
 */
export const FLOAT_WORLD_PIXELS = 36

/** A float's place in the world, as `FloatingText` works it out every frame: read from it, not handed over as numbers */
export interface WorldPlace {
	/** World units: where it stands */
	wx: number
	wy: number
	wz: number
	/** Screen pixels to the right and down (a drift, a shake, an offset): sideways to the camera in the world */
	px: number
	py: number
	scale: number
	opacity: number
}

/** What a float drawn in the world has of its own, kept with it in the pool: the drawing's (`FloatWorld.make`) */
export interface WorldWords {
	/** Its words changed since they were drawn */
	dirty: boolean
}

/**
 * The planes and textures of the floats drawn in the world (`lite/fx/floatWorld.ts`): made as they are first needed,
 * kept for the next float, gone with `dispose`
 *
 * @internal
 */
export interface FloatWorld {
	/** What it draws in (`FloatingOptions.scene`) */
	readonly scene: object
	/** Seconds it has been running, for how often a texture is drawn */
	elapsed: number
	/** Textures drawn so far */
	readonly drawn: number
	readonly counts: { textures: number; free: number; planes: number }
	/** A plane for a float, hidden until it is placed */
	make(): WorldWords
	/** The frame begun: the camera's way read */
	frame(): void
	/** Whether a float's words are to be drawn again now */
	due(words: WorldWords): boolean
	draw(words: WorldWords, text: ScreenText, lit: boolean): void
	place(words: WorldWords, at: WorldPlace): void
	release(words: WorldWords): void
	dispose(): void
}

/**
 * The floating text of a game, in code (`client.floats`): words put up over the world, the defs each kind of event
 * floats, changed while the game plays, what is up
 *
 * @beta
 */
export interface FloatsApi {
	/**
	 * Puts up words over the world: a def (or just its words, `'Rally!'`), over an entity or at a point (`FloatAt`). A
	 * handle to tell it more, nothing when it is not put up (no place, past the def's `within`)
	 */
	show(def: FloatDef | string, at: FloatAt): FloatHandle | undefined
	/** What a kind floats now (`FloatKind`): a def, a function of what is floated, null for none, nothing for a kind not in the set */
	def(kind: string): FloatRule | null | undefined
	/** Sets what a kind floats from now on: a def or a function of what is floated, null for nothing, undefined for the set's own again */
	set(kind: string, def: FloatRule | null | undefined): void
	/** Every kind with a def or null, as the set is now */
	readonly kinds: readonly string[]
	/** Takes every float down */
	clear(): void
	/** What is up: the words, colour, kind, number and pose of each */
	readonly shown: readonly { text: string; color: string; kind: string; value?: number; pose: FloatPose }[]
}

/** A float as it is up: pooled, every field set again as it is taken from the pool */
interface Floater {
	def: FloatDef
	/** What it was made from: its amount the number shown now */
	input: FloatInput
	key: string | undefined
	x: number
	z: number
	on: number | undefined
	/** How high over its entity's feet (or the ground) it starts, by its `at` */
	lift: number
	seconds: number
	age: number
	sinceUpdate: number
	count: number
	/** The merged number, the one the count runs to, the exact count so far, its rate, and what is shown */
	amount: number
	counted: number
	rate: number
	shown: number | undefined
	/** Pixels to the side it started at (`spread`) */
	side: number
	/** The ground's height under it, NaN until it is read (again, after it moved) */
	ground: number
	pose: FloatPose
	clock: FloatClock
	/** What the overlay draws: its place filled in every frame */
	screen: ScreenText
	element?: HTMLElement
	/** Its plane and texture in the world (`render: 'world'`), and where it stands there this frame */
	world?: WorldWords
	place: WorldPlace
	alive: boolean
	/** Counted up each time it is taken from the pool: a handle answers for its own float alone */
	generation: number
}

const NO_EASES = (ease?: FloatEase): Ease => {
	if (typeof ease === 'function') return ease
	return (ease ? (curves as Record<string, Ease>)[ease] : undefined) ?? curves.linear
}

/**
 * Words that rise over the world and fade (indicators-plan F2): a float of a def (`FloatDef`), pooled, merged with
 * others of its key, counting up to a new number, moved and faded by its motions, drawn on the overlay canvas, as an
 * element, in the world, or by the game. What each kind of event floats is the game's (`GameView.hud.floats`):
 * nothing where it says nothing
 *
 * @internal
 */
export class FloatingText implements FloatsApi {
	private readonly floaters: Floater[] = []
	private readonly pool: Floater[] = []
	/** Floats that may be merged into, by their def and key */
	private readonly merging = new Map<FloatDef, Map<string, Floater>>()
	/** What `update` gives: the same list every frame, filled in anew */
	private readonly texts = new FrameList<ScreenText>()
	/** Seconds it has been running, for what repeats on its own */
	private elapsed = 0
	private readonly eases: (ease?: FloatEase) => Ease
	private readonly random: () => number
	/** The set's defs, and what code changed of them */
	private readonly set0: FloatSet
	private readonly changed = new Map<string, FloatRule | null>()
	/** The planes and textures of the floats drawn in the world, made with the first of them */
	private world?: FloatWorld

	constructor(
		private readonly state: GameState,
		private readonly terrain: Terrain,
		private readonly options: FloatingOptions = {}
	) {
		this.eases = options.eases ?? NO_EASES
		this.random = options.random ?? Math.random
		this.set0 = options.set ?? {}
	}

	/** Runs a def's part: one that throws is said once (`fail`) and its kind floats nothing from then on */
	private guarded<T>(kind: string, run: () => T): T | undefined {
		if (!this.options.fail) return run()
		try {
			return run()
		} catch (error) {
			this.set(kind, null)
			this.options.fail(`floats.${kind}`, error)
			return undefined
		}
	}

	/** The def of a float kind as it is now, with code's changes over the set's; `null` where it was turned off */
	def(kind: string): FloatRule | null | undefined {
		return this.changed.has(kind) ? this.changed.get(kind) : this.set0[kind]
	}

	/** Sets a float kind's def in code; `null` turns the kind off, `undefined` takes the change back to the set's */
	set(kind: string, def: FloatRule | null | undefined): void {
		if (def === undefined) this.changed.delete(kind)
		else this.changed.set(kind, def)
	}

	/** The float kinds there are, those of the set and those added in code */
	get kinds(): readonly string[] {
		return [...new Set([...Object.keys(this.set0), ...this.changed.keys()])]
	}

	/** What an event of the session puts up, if anything. `removed`: what went with the snapshot, as a death's unit */
	add(event: SessionEvent, removed: readonly { id: number; pos: { x: number; z: number } }[] = []): void {
		// what the set floats for it: the first kind it has a def or a null for (a crit before the damage it is)
		const float = floatOfEvent(event, this.state, removed)
		if (!float) return
		for (const kind of float.kinds) {
			const rule = this.def(kind)
			if (rule === undefined) continue
			if (!rule) return
			// (the input was made for this float alone: kept as it is, not copied; guarded in place, no function made)
			try {
				// a function of what is floated decides for this one: a def, or none
				const def = typeof rule === 'function' ? rule(float.input) : rule
				if (def) this.put(def, float.input, true)
			} catch (error) {
				if (!this.options.fail) throw error
				this.set(kind, null)
				this.options.fail(`floats.${kind}`, error)
			}
			return
		}
	}

	/**
	 * Puts up words over the world: a def (or just its words) over an entity, which it follows (`on`, `entity`), or at
	 * a point (`x`, `z`). A float of a def that merges joins the one up of its key, if there is one. Nothing where
	 * neither a point nor an entity is known, or past the def's `within`
	 */
	show(def: FloatDef | string, at: FloatAt): FloatHandle | undefined {
		const entity = at.entity ?? (at.on !== undefined ? this.state.get(at.on) : undefined)
		const floater = this.put(typeof def === 'string' ? { text: def } : def, { ...at, kind: at.kind ?? 'custom', entity, state: this.state }, true)
		return floater && this.handleOf(floater)
	}

	/** A float put up, or merged into the one up of its key: the float it is in */
	put(def: FloatDef, input: FloatInput & { x?: number; z?: number; lift?: number }, own = false): Floater | undefined {
		const over = input.entity
		const x = input.x ?? over?.pos.x
		const z = input.z ?? over?.pos.z
		if (x === undefined || z === undefined) return undefined
		if (def.within !== undefined) {
			const focus = this.options.focus?.()
			if (focus && Math.hypot(focus.x - x, focus.z - z) > def.within) return undefined
		}
		const key = mergeKey(def, input)
		const merge = def.merge
		if (key !== undefined && merge) {
			const up = this.merging.get(def)?.get(key)
			if (up?.alive && up.sinceUpdate <= (merge.window ?? 0.8)) {
				this.mergeInto(up, input.amount ?? 0)
				return up
			}
		}
		const floater = this.pool.pop() ?? newFloater(def)
		const read = readFloat(def, input)
		floater.def = def
		floater.input = own ? input : { ...input }
		floater.input.state ??= this.state
		floater.key = key
		floater.x = x
		floater.z = z
		floater.ground = Number.NaN
		floater.on = def.follow === false ? undefined : over?.id
		floater.lift = over
			? (this.options.heightOf?.(over.id) ?? 2) * (def.at === 'feet' ? 0 : def.at === 'chest' ? 0.6 : 1) + (def.at === 'feet' ? 0.2 : HEAD_LIFT)
			: (input.lift ?? GROUND_LIFT)
		floater.seconds = read.seconds
		floater.age = 0
		floater.sinceUpdate = 0
		floater.count = 1
		floater.clock.merges = 0
		floater.amount = input.amount ?? 0
		floater.counted = floater.amount
		floater.rate = 0
		floater.shown = read.value
		floater.side = def.spread ? (this.random() * 2 - 1) * def.spread : 0
		floater.alive = true
		floater.generation = (floater.generation ?? 0) + 1
		this.dress(floater, read.text, read.size, read.color, read.icon)
		this.floaters.push(floater)
		if (key !== undefined) {
			let byKey = this.merging.get(def)
			if (!byKey) this.merging.set(def, (byKey = new Map()))
			byKey.set(key, floater)
		}
		if (def.most !== undefined) this.keepMost(def, def.most)
		return floater
	}

	/** A new amount into a float of a merge: the number merged, counted to, its life started over, its pulse played */
	private mergeInto(floater: Floater, amount: number): void {
		const merge = floater.def.merge!
		floater.count++
		floater.clock.merges = (floater.clock.merges ?? 0) + 1
		floater.amount = mergedAmount(merge.mode, floater.amount, floater.count, amount)
		floater.rate = countRate(floater.counted, floater.amount, merge.countUp)
		if (!Number.isFinite(floater.rate)) floater.counted = floater.amount
		floater.sinceUpdate = 0
		if (merge.restart !== false) floater.age = 0
		this.recount(floater)
	}

	/** The words read again where the number shown changed */
	private recount(floater: Floater): void {
		const shown = countShown(floater.counted, floater.amount)
		if (shown === floater.shown) return
		floater.shown = shown
		floater.input.amount = shown
		const read = readFloat(floater.def, floater.input)
		this.dress(floater, read.text, read.size, read.color, read.icon)
	}

	/** The overlay's text of a float, as its def says */
	private dress(floater: Floater, text: string, size: number, color: string, icon: string | undefined): void {
		const { screen, def } = floater
		const style = def.style
		screen.text = text
		screen.color = color
		screen.size = size
		screen.scale = 1
		screen.font = style?.font || style?.weight !== undefined ? fontFor(style.font, style.weight, size) : undefined
		screen.stroke = style?.stroke === false ? false : style?.stroke
		screen.background = style?.background || undefined
		screen.icon = icon
		const render = def.render
		screen.draw =
			typeof render === 'function'
				? (ctx) => {
						this.guarded(floater.input.kind, () =>
							render(ctx, { text: screen.text, value: floater.shown, pose: floater.pose, size, color: screen.color, input: floater.input })
						)
					}
				: undefined
		if (render === 'dom') this.element(floater)
		else if (render === 'world') this.inWorld(floater)
	}

	/** The plane of a float drawn in the world, made or reused, its words to be drawn (at once, unless drawn just now) */
	private inWorld(floater: Floater): void {
		const scene = this.options.scene?.()
		if (!scene || !this.options.world) return
		if (this.world && this.world.scene !== scene) {
			this.world.dispose()
			this.world = undefined
			for (const each of [...this.floaters, ...this.pool]) each.world = undefined
		}
		const world = (this.world ??= this.options.world!(scene))
		const words = (floater.world ??= world.make())
		words.dirty = true
		world.elapsed = this.elapsed
		if (world.due(words)) world.draw(words, floater.screen, floater.def.style?.lit === true)
	}

	/** The element of a float drawn as one, made or reused, its words and look written */
	private element(floater: Floater): void {
		const layer = this.options.layer?.()
		if (!layer) return
		const element = (floater.element ??= document.createElement('div'))
		if (element.parentElement !== layer) layer.append(element)
		element.className = 'vg-float'
		element.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;font:${floater.screen.font ?? fontFor(undefined, undefined, floater.screen.size ?? 17)};color:${floater.screen.color};text-shadow:0 0 3px #000,0 0 2px #000`
		const background = floater.screen.background
		if (background)
			element.style.cssText += `;background:${background.color};padding:${background.padding ?? 2}px;border-radius:${background.radius ?? 3}px`
		element.textContent = floater.screen.text
		element.dataset.float = floater.input.kind
	}

	/** At most `most` floats of a def up: the oldest let go */
	private keepMost(def: FloatDef, most: number): void {
		let count = 0
		for (let i = this.floaters.length - 1; i >= 0; i--) {
			if (this.floaters[i].def !== def) continue
			if (++count > most) this.release(i)
		}
	}

	private handleOf(floater: Floater): FloatHandle {
		const self = this
		const generation = floater.generation
		const mine = () => floater.alive && floater.generation === generation
		return {
			get alive() {
				return mine()
			},
			update(amount: number) {
				if (!mine()) return
				const merge = floater.def.merge
				floater.amount = amount
				floater.rate = countRate(floater.counted, amount, merge?.countUp)
				if (!Number.isFinite(floater.rate)) floater.counted = amount
				floater.sinceUpdate = 0
				floater.clock.merges = (floater.clock.merges ?? 0) + 1
				if (merge?.restart !== false) floater.age = 0
				self.recount(floater)
			},
			end() {
				if (!mine()) return
				const index = self.floaters.indexOf(floater)
				if (index >= 0) self.release(index)
			}
		}
	}

	/** A float taken down: its element hidden, back to the pool */
	private release(index: number): void {
		const floater = this.floaters[index]
		this.floaters.splice(index, 1)
		floater.alive = false
		if (floater.key !== undefined) {
			const byKey = this.merging.get(floater.def)
			if (byKey?.get(floater.key) === floater) byKey.delete(floater.key)
		}
		if (floater.element) floater.element.style.display = 'none'
		if (floater.world) this.world?.release(floater.world)
		this.pool.push(floater)
	}

	/** Takes every float down */
	clear(): void {
		for (let i = this.floaters.length - 1; i >= 0; i--) this.release(i)
	}

	/** What is up right now, for tests and tools: the words, colour, number shown and pose of each */
	get shown(): readonly { text: string; color: string; kind: string; value?: number; pose: FloatPose }[] {
		return this.floaters.map((floater) => ({
			text: floater.screen.text,
			color: floater.screen.color,
			kind: floater.input.kind,
			value: floater.shown,
			pose: { ...floater.pose }
		}))
	}

	/**
	 * How many floats are up, how many wait in the pool, and of those in the world (`render: 'world'`): textures
	 * drawn so far, textures made and free, planes made. For tests and the bench
	 */
	get counts(): { up: number; pooled: number; world: { drawn: number; textures: number; free: number; planes: number } } {
		return {
			up: this.floaters.length,
			pooled: this.pool.length,
			world: { drawn: this.world?.drawn ?? 0, ...(this.world?.counts ?? { textures: 0, free: 0, planes: 0 }) }
		}
	}

	/** Takes every float down and lets go of the planes and textures of those drawn in the world */
	dispose(): void {
		this.clear()
		for (const floater of this.pool) floater.world = undefined
		this.world?.dispose()
		this.world = undefined
	}

	/**
	 * Moves time on, and gives the texts as they are now on the screen: a list that is good until the next call.
	 * `projectTo` puts a point of the world on the screen
	 */
	update(dt: number, projectTo: ProjectTo): FrameList<ScreenText> {
		this.elapsed += dt
		this.snore(dt)
		const { texts } = this
		texts.clear()
		for (let i = this.floaters.length - 1; i >= 0; i--) {
			const floater = this.floaters[i]
			floater.age += dt
			floater.sinceUpdate += dt
			if (floater.age >= floater.seconds) {
				this.release(i)
				continue
			}
			// over an entity, it follows it while it is there
			const over = floater.on !== undefined ? this.state.get(floater.on) : undefined
			if (over && (floater.x !== over.pos.x || floater.z !== over.pos.z)) {
				floater.x = over.pos.x
				floater.z = over.pos.z
				floater.ground = Number.NaN
			}
			const { clock, def, screen } = floater
			clock.age = floater.age
			clock.seconds = floater.seconds
			clock.t = floater.age / floater.seconds
			clock.sinceUpdate = floater.sinceUpdate
			// (guarded in place: a function made for it would be one more a float a frame)
			let pose: FloatPose
			try {
				if (floater.counted !== floater.amount) {
					floater.counted = countTo(floater.counted, floater.amount, floater.rate, dt)
					this.recount(floater)
				}
				pose = floatPoseAt(def, clock, floater.input, this.eases, floater.pose)
			} catch (error) {
				if (!this.options.fail) throw error
				this.set(floater.input.kind, null)
				this.options.fail(`floats.${floater.input.kind}`, error)
				this.release(i)
				continue
			}
			// the ground under it, read again only as it moves (a call with numbers in it boxes them: 32 bytes a float a frame)
			if (Number.isNaN(floater.ground)) floater.ground = this.terrain.heightAt(floater.x, floater.z)
			const ground = floater.ground
			const seen = projectTo(floater.x, ground + floater.lift + pose.up, floater.z, screen)
			screen.x += pose.x + floater.side + (def.offset?.x ?? 0)
			screen.y += pose.y + (def.offset?.y ?? 0)
			screen.scale = pose.scale
			screen.opacity = pose.opacity
			if (floater.element && def.render === 'dom') {
				floater.element.style.display = seen ? '' : 'none'
				if (seen) {
					floater.element.style.transform = `translate(${screen.x}px, ${screen.y}px) translate(-50%, -100%) scale(${pose.scale})`
					floater.element.style.opacity = String(pose.opacity)
				}
				continue
			}
			// a plane in the world: stood after the loop (no call in it: `update` kept as small as it was, so that what
			// it calls is inlined and no number boxed as it is handed over)
			if (floater.world && def.render === 'world') continue
			if (seen) texts.add(screen)
		}
		if (this.world) this.standAll()
		return texts
	}

	/** The floats in the world stood where they are this frame, their words drawn again where they changed (ten times a second at most) */
	private standAll(): void {
		const world = this.world!
		world.elapsed = this.elapsed
		world.frame()
		for (let i = 0; i < this.floaters.length; i++) {
			const floater = this.floaters[i]
			if (floater.world && floater.def.render === 'world') this.stand(floater, world)
		}
	}

	private stand(floater: Floater, world: FloatWorld): void {
		const { place, pose, def } = floater
		place.wx = floater.x
		place.wy = floater.ground + floater.lift + pose.up
		place.wz = floater.z
		place.px = pose.x + floater.side + (def.offset?.x ?? 0)
		place.py = pose.y + (def.offset?.y ?? 0)
		place.scale = pose.scale
		place.opacity = pose.opacity
		if (world.due(floater.world!)) world.draw(floater.world!, floater.screen, def.style?.lit === true)
		world.place(floater.world!, place)
	}

	/** Sleeping creeps in sight let off a "z" now and then, each at its own time, where the game floats one (`sleep`) */
	private snore(dt: number): void {
		if (!this.def('sleep')) return
		for (const entity of this.state.entities.values()) {
			if (!entity.asleep || !entity.inSight) continue
			if ((this.elapsed + entity.id * 0.37) % SNORE_INTERVAL >= dt) continue
			const rule = this.def('sleep')
			const input = { kind: 'sleep', x: entity.pos.x + 0.3, z: entity.pos.z, state: this.state }
			const def = typeof rule === 'function' ? rule(input) : rule
			if (def) this.put(def, input, true)
		}
	}
}

/**
 * A float with every field there from the start, numbers as numbers that are not whole: its shape never changes as it
 * is filled in, and its numbers are written in place, not boxed anew (a float written every frame made 100 bytes of
 * garbage a frame before)
 */
function newFloater(def: FloatDef): Floater {
	return {
		def,
		input: { kind: '' },
		key: undefined,
		x: 0.5,
		z: 0.5,
		on: undefined,
		lift: 0.5,
		seconds: 1.5,
		age: 0.5,
		sinceUpdate: 0.5,
		count: 0,
		amount: 0.5,
		counted: 0.5,
		rate: 0.5,
		shown: undefined,
		side: 0.5,
		ground: Number.NaN,
		pose: { up: 0.5, x: 0.5, y: 0.5, scale: 1.5, opacity: 0.5 },
		clock: { t: 0.5, age: 0.5, sinceUpdate: 0.5, seconds: 1.5, merges: 0 },
		screen: {
			x: 0.5,
			y: 0.5,
			text: '',
			color: '',
			opacity: 0.5,
			size: 17,
			scale: 1.5,
			font: undefined,
			stroke: undefined,
			background: undefined,
			icon: undefined,
			draw: undefined
		},
		element: undefined,
		world: undefined,
		place: { wx: 0.5, wy: 0.5, wz: 0.5, px: 0.5, py: 0.5, scale: 1.5, opacity: 0.5 },
		alive: false,
		generation: 0
	}
}

/** The CSS fonts of the floats, by family, weight and size: made once, not every frame */
const fonts = new Map<string, string>()
function fontFor(family: string | undefined, weight: number | string | undefined, size: number): string {
	const key = `${family}|${weight}|${size}`
	let font = fonts.get(key)
	if (!font) fonts.set(key, (font = `${weight ?? 700} ${size}px ${family ?? "'Alegreya Sans', sans-serif"}`))
	return font
}
