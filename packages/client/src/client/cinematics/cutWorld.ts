import type { MapEnvironment, Vec2 } from '@v12-engine/engine'
import type { Cut } from '#client/client/cinematic'
import type { FxHandle, FxPlay } from '#client/client/fx/types'
import type { Rgb } from '#client/client/render/kit'
import type { HudWidget } from '#client/client/view'
import type { InkLook } from '#client/client/looks'
import type { PropClipOptions } from '#client/client/cinematics/props'
import type { Ease } from '#client/client/viewTimers'
import type { LiteBones } from '#client/lite/units/bones'

/*
 * Time and the world's look in a cinematic, on the screen alone (cinematic plan B6): slow motion and a freeze (the
 * game's speed where it runs in this page, and the animations' rate everywhere), the hour the screen draws (the sky and
 * the light, while the world's hour goes on), the map's look (weather, wind, mist, fog: `MapEnvironment`), the parts
 * of the HUD that stay, units hidden, tinted, inked, flashed and pinged on the minimap, props (a model placed for the
 * cinematic alone, no unit of the game's), effects. All of it is put back when the cinematic is over, skipped or
 * stopped: the speed, the hour, the map's look, the units, the props and the effects. The rules change nothing of it:
 * what every player is to see is theirs (`world.setEnvironment`, the hour of the world).
 */

/**
 * What the stage's time is to a cinematic: a rate over the game's (slow motion; null as it was), and whether the game
 * runs in this page (its speed is the screen's to slow), or elsewhere (only the animations slow)
 *
 * @beta
 */
export interface StageTime {
	/** Whether the game runs in this page, so that the screen can slow its speed; otherwise only the animations slow */
	readonly local: boolean
	/** `run`: the world goes on at the rate though a cinematic holds it, until the next `rate` */
	rate(rate: number | null, run?: boolean): void
}

/**
 * What the stage's look of the world is to a cinematic: the hour the screen draws (null: the world's), the map's look
 * changed field by field over `seconds`, and put back as it was before the first change (`restore`)
 *
 * @beta
 */
export interface StageEnv {
	/** Sets the hour of the day the screen draws, 0..24, or `null` for the world's own */
	hour(hour: number | null): void
	/** The hour the screen draws now */
	readonly hourNow: number
	/** Changes the map's look (`MapEnvironment`) field by field over `seconds` */
	look(change: Partial<MapEnvironment>, seconds: number): void
	/** Puts the map's look back as it was before the first change, over `seconds` */
	restore(seconds: number): void
}

/**
 * A model placed for a cinematic alone (`cut.prop`): its root to move, turn and scale, a clip to play, and what takes it
 * away
 *
 * @beta
 */
export interface CutProp {
	/** The prop's root node: its position (in cells) and its rotation about the vertical axis (radians) */
	readonly root: { position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void }; rotation: { y: number } }
	/**
	 * Plays a clip of its model by its name, or by a kind of animation (`'walk'`, `'attack'`: what the model maps it to);
	 * `idle`, `walk` and `sleep` looped are kept up (the walk at the pace it moves), the rest played once or over and over.
	 * Whether the model has it
	 */
	play(clip: string, loop?: boolean, options?: PropClipOptions): boolean
	/**
	 * Shows a clip of its model at a moment of it (seconds in, at the clip's own speed) and holds it there: an actor posed
	 * frame by frame by the cinematic, so slow motion, a freeze and a seek are arithmetic on that moment. Blended into over
	 * `blend` seconds the first time a clip is shown (the model's own blend when left out). Whether the model has it
	 */
	show(clip: string, at: number, blend?: number): boolean
	/** The clips its model has, by name */
	readonly clips: readonly string[]
	/** Seconds a clip of its model takes at its own speed, by its name or kind; nothing where the model has none such */
	seconds(clip: string): number | undefined
	/** Its id among what the screen draws (below every entity's): what an effect is put on (`cut.fx(name, { on: prop.id })`) */
	readonly id: number
	/** How much of it is there, 0 to 1: less is dithered away (somebody coming out of nowhere) */
	alpha: number
	/** How far it is sunk into the ground or the water, in cells: 0 stands on it (`root.position.y` only raises it) */
	under: number
	/** Puts it at a spot on the ground, turned there (radians): where the props lane moves it */
	place(at: Vec2, facing?: number): void
	/**
	 * Turns its bones in code each frame after its clip has posed them, before it is drawn: a mouth that speaks, a head that
	 * looks round, over whatever it plays (`LiteBones`). One turn at a time; null for none
	 */
	bones?(turn: ((bones: LiteBones, dt: number) => void) | null): void
	/** Where a point of its model is now, by its name (`ModelDef.points`: `launch`, `hand`): in the world, `y` up. Nothing where it has none such */
	point?(name: string): { x: number; y: number; z: number } | undefined
	/** Takes the prop out of the scene */
	remove(): void
}

/**
 * Slow motion and freezes (`cut.speed`): see the top of this file. A rate holds until another, `reset`, or the cinematic
 * is over; with `seconds`, it is put back after them (of the screen's: slowing the game does not slow the cinematic)
 *
 * @beta
 */
export class CutTime {
	private set = false

	constructor(private readonly cut: Cut) {}

	/** Whether the game's own speed is slowed (it runs in this page), not only its animations */
	get local(): boolean {
		return !!this.cut.stage.time?.local
	}

	/** Slow motion: the game at `rate` of its speed (0.25 a quarter), for `seconds` when given */
	slow(rate: number, seconds?: number): Promise<void> {
		return this.rate(rate, seconds)
	}

	/** The game stands still on the screen, for `seconds` when given */
	freeze(seconds?: number): Promise<void> {
		return this.rate(0, seconds)
	}

	/** The game at `rate` of its speed, for `seconds` when given (then as it was) */
	rate(rate: number, seconds?: number): Promise<void> {
		const time = this.cut.stage.time
		time?.rate(Math.max(rate, 0))
		this.set = true
		if (seconds === undefined) return this.cut.wait(0)
		return this.cut.wait(seconds).then(() => this.reset())
	}

	/**
	 * The world goes on at `rate` (1 its speed) though the cinematic holds it (`PlayOptions.hold`), for `seconds` when
	 * given: the units it ordered march, a fight plays out. It stands still again after, while the cinematic holds it
	 */
	run(rate = 1, seconds?: number): Promise<void> {
		this.cut.stage.time?.rate(Math.max(rate, 0), true)
		this.set = true
		if (seconds === undefined) return this.cut.wait(0)
		return this.cut.wait(seconds).then(() => this.reset())
	}

	/** The game's speed as it was */
	reset(): void {
		if (!this.set) return
		this.set = false
		this.cut.stage.time?.rate(null)
	}
}

/**
 * The world's look on this screen (`cut.env`): see the top of this file
 *
 * @beta
 */
export class CutEnv {
	private changed = false
	private hourSet = false

	constructor(private readonly cut: Cut) {}

	/**
	 * The hour the screen draws (the sky, the light, the lamps), eased to over `seconds` the short way round the clock;
	 * the world's own hour goes on. `null` gives the world's back
	 */
	hour(hour: number | null, seconds = 0, ease?: Ease | string): Promise<void> {
		const env = this.cut.stage.env
		if (!env) return this.cut.wait(seconds)
		if (hour === null) {
			env.hour(null)
			this.hourSet = false
			return this.cut.wait(0)
		}
		this.hourSet = true
		const from = env.hourNow
		let span = ((((hour - from) % 24) + 36) % 24) - 12
		if (Math.abs(span) < 1e-9) span = 0
		if (seconds <= 0) {
			env.hour(((hour % 24) + 24) % 24)
			return this.cut.wait(0)
		}
		return this.cut.tween(seconds, (t) => env.hour((((from + span * t) % 24) + 24) % 24), ease)
	}

	/** The map's look changed on this screen (`MapEnvironment`, field by field), eased into over `seconds` */
	look(change: Partial<MapEnvironment>, seconds = 1): Promise<void> {
		this.apply(change, seconds)
		return this.cut.wait(seconds)
	}

	/** The look changed at once, as `look` does, with no step to wait on: what the env lane does */
	apply(change: Partial<MapEnvironment>, seconds = 0): void {
		// (a script that was loading as the player skipped comes here after all is put back: nothing would put this back)
		if (this.cut.skipped) return
		this.cut.stage.env?.look(change, seconds)
		this.changed = true
	}

	/** The hour drawn set at once, as `hour` does with no seconds: what the env lane does each frame */
	showHour(hour: number): void {
		if (this.cut.skipped) return
		this.cut.stage.env?.hour(((hour % 24) + 24) % 24)
		this.hourSet = true
	}

	/** The weather on this screen: a kind of it (`rain`, `snow`, the game's) and how much, or none */
	weather(weather: MapEnvironment['weather'] | null, seconds = 1): Promise<void> {
		return this.look({ weather: weather ?? undefined }, seconds)
	}

	/** The wind on this screen */
	wind(wind: MapEnvironment['wind'], seconds = 1): Promise<void> {
		return this.look({ wind }, seconds)
	}

	/** The mist by distance on this screen */
	fog(fog: MapEnvironment['fog'], seconds = 1): Promise<void> {
		return this.look({ fog }, seconds)
	}

	/** The map's look and the hour as they were before the cinematic changed them, over `seconds` */
	reset(seconds = 0): void {
		const env = this.cut.stage.env
		if (this.changed) env?.restore(seconds)
		if (this.hourSet) env?.hour(null)
		this.changed = false
		this.hourSet = false
	}
}

/**
 * The parts of the HUD that stay while the cinematic plays (`cut.hud`), over what the play kept (`PlayOptions.hud`)
 *
 * @beta
 */
export class CutHud {
	constructor(private readonly cut: Cut) {}

	/** Shows parts of the HUD the cinematic hid: the minimap, the objectives */
	show(parts: readonly HudWidget[]): void {
		const hud = this.cut.stage.hud
		if (hud) hud.keep([...new Set([...hud.kept(), ...parts])])
	}

	/** Hides parts of the HUD that stay */
	hide(parts: readonly HudWidget[]): void {
		const hud = this.cut.stage.hud
		if (hud) hud.keep(hud.kept().filter((part) => !parts.includes(part)))
	}
}

/**
 * What the cinematic does to units on the screen (`cut.units`): hidden, shown, tinted, inked, flashed, pinged on the
 * minimap; by a name, a ref or an id; put back when it is over
 *
 * @beta
 */
export class CutUnits {
	private readonly hidden = new Set<number>()
	private readonly tinted = new Set<number>()
	private readonly inked = new Set<number>()

	constructor(private readonly cut: Cut) {}

	/** Hides a unit's model, by name or entity id, and remembers it to show again when the cut ends */
	hide(unit: string | number): void {
		const id = this.idOf(unit)
		if (id === undefined) return
		this.cut.stage.hide(id, true)
		this.hidden.add(id)
	}

	/** Shows a unit's model again, by name or entity id */
	show(unit: string | number): void {
		const id = this.idOf(unit)
		if (id === undefined) return
		this.cut.stage.hide(id, false)
		this.hidden.delete(id)
	}

	/** Coloured, or as it is again (null) */
	tint(unit: string | number, color: Rgb | null): void {
		const id = this.idOf(unit)
		if (id === undefined) return
		this.cut.stage.tint(id, color)
		if (color) this.tinted.add(id)
		else this.tinted.delete(id)
	}

	/** An outline or a cartoon's look (`InkLook`), or none (null) */
	ink(unit: string | number, look: InkLook | null): void {
		const id = this.idOf(unit)
		if (id === undefined) return
		this.cut.stage.ink(id, look)
		if (look) this.inked.add(id)
		else this.inked.delete(id)
	}

	/** A flash of a colour, for `seconds` */
	flash(unit: string | number, color: Rgb, seconds?: number): void {
		const id = this.idOf(unit)
		if (id !== undefined) this.cut.stage.flash(id, color, seconds)
	}

	/** A ping on the minimap at a spot or a unit, in a colour */
	ping(at: string | number | Vec2, color?: string): void {
		const spot = typeof at === 'object' ? at : this.cut.where(this.idOf(at) ?? -1)
		if (spot) this.cut.stage.ping(spot, color)
	}

	/** Everything it did to units undone */
	clear(): void {
		const { stage } = this.cut
		for (const id of this.hidden) stage.hide(id, false)
		for (const id of this.tinted) stage.tint(id, null)
		for (const id of this.inked) stage.ink(id, null)
		this.hidden.clear()
		this.tinted.clear()
		this.inked.clear()
	}

	private idOf(unit: string | number): number | undefined {
		const id = typeof unit === 'number' ? unit : this.cut.entity(unit)
		if (id === undefined) this.cut.log.warn('cinematic', `no unit is called "${unit}" here`, { unit: String(unit) })
		return id
	}
}

/** What the cinematic placed and played that lasts: props and effects, taken away when it is over */
export class CutThings {
	private readonly props = new Set<CutProp>()
	private readonly effects = new Set<FxHandle>()

	constructor(private readonly cut: Cut) {}

	/**
	 * A model placed for the cinematic alone: a model of the game's (`ModelDef`) or a unit type's, at a spot, turned
	 * (`facing`, radians), sized, in a player's colour (`owner`); playing a clip where given. Settles with it once its model has loaded; taken away when
	 * the cinematic is over (or by `remove`). Nothing on a stage that places none
	 */
	async prop(
		model: Parameters<NonNullable<Cut['stage']['prop']>>[0],
		at: Vec2,
		options: { facing?: number; scale?: number; clip?: string; loop?: boolean; owner?: number } = {}
	): Promise<CutProp | undefined> {
		const placed = await this.cut.stage.prop(model, at, options)
		if (!placed) return undefined
		// over before it loaded: not put up after all
		if (this.cut.skipped) {
			placed.remove()
			return undefined
		}
		const prop: CutProp = {
			root: placed.root,
			play: placed.play,
			show: placed.show,
			get clips() {
				return placed.clips
			},
			seconds: placed.seconds,
			id: placed.id,
			get alpha() {
				return placed.alpha
			},
			set alpha(alpha: number) {
				placed.alpha = alpha
			},
			get under() {
				return placed.under
			},
			set under(depth: number) {
				placed.under = depth
			},
			place: placed.place,
			bones: placed.bones,
			point: placed.point,
			remove: () => {
				this.props.delete(prop)
				placed.remove()
			}
		}
		this.props.add(prop)
		return prop
	}

	/**
	 * An effect of the game's played at a spot or on a unit (a name, a ref, an id); stopped when the cinematic is over. At a spot it shows
	 * over the fog of war, as a prop does: a film is seen whole, wherever the player has eyes
	 */
	fx(name: string, options: Omit<FxPlay, 'on'> & { on?: string | number } = {}): FxHandle | undefined {
		const { on, ...rest } = options
		const entity = on === undefined ? undefined : typeof on === 'number' ? on : this.cut.entity(on)
		const handle = this.cut.stage.fx(name, { overFog: entity === undefined, ...rest, ...(entity !== undefined && { on: entity }) } as FxPlay)
		if (handle) this.effects.add(handle)
		return handle
	}

	clear(): void {
		for (const prop of [...this.props]) prop.remove()
		for (const effect of this.effects) effect.stop()
		this.props.clear()
		this.effects.clear()
		this.cut.stage.sight?.clear(null)
	}
}
