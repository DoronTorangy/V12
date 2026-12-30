/** A film being made: its two clocks, its people, its shots, its picture. What it is all for is told at the top of `../kit.ts` */
import { type Cut, handheldAt, type MapPictureLook, type ModelDef, type SightThing, Skipped, type UnitLook } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../ids'
import { type CastHow, castSpell } from './casts'
import { type Fight, fight } from './melee'
import { liveBlows, type StrikeHow, strike } from './strikes'
import { Actor } from './actor'
import { type Loose, loosen, type LooseThing } from './loose'
import { eyesOf, lookOf, stridesOf, typeOf } from './looks'
import { type Clearing, clearingFor, type Lens, lensOf, seenAt, standingBefore } from './sight'
import { chance, clamp, type Ease, EASES, Keys, mix, off, RADIANS } from './sums'
import { type Line, planLines } from './talk'

// ---- the camera

/** Where a camera is: the point it looks at, and from where */
export interface View {
	/** The point looked at, on the map; with `on`, how far from that actor */
	x?: number
	z?: number
	/** The actor it stays on: the point looked at moves with them */
	on?: Actor
	/**
	 * What it goes along with, in place of `on`: a place, and how high, that moves by the world's second (a hand, a blade, the middle of two who
	 * fight). `x`, `z` and `h` are then from there
	 */
	along?: (world: number) => Vec2 & { h: number }
	/** Metres the point looked at is over the ground: a face is at 1.9 */
	h?: number
	/** In place of `h`: metres over the eyes of who it is `on` (under them, below 0), wherever their model has them, standing or on their knees */
	eyes?: number
	/** Metres from the point looked at to the camera */
	distance?: number
	/** Degrees round: 0 looks north (up the map), 90 east */
	yaw?: number
	/** Degrees down: 90 from straight above, 0 level, less than 0 from under */
	pitch?: number
	/** The lens, in degrees top to bottom: 20 long, 34 the game's, 60 wide */
	lens?: number
	/** Degrees the horizon is tipped */
	roll?: number
}

/** How a shot moves and is seen */
export interface ShotLook {
	/** Where the camera has got to by the shot's end: what it says over the start, the rest as it began */
	to?: View
	ease?: Ease
	/** A hand holds it: how much it wanders (0.1 a breath, 0.4 somebody running beside) */
	handheld?: number
	/** The f-stop: a small number is a shallow focus on the point looked at; none is everything sharp */
	aperture?: number
	/** Metres past (or short of, below zero) the point looked at the focus lies, at the start and the end: a focus pulled */
	focus?: [number, number]
	/**
	 * Whom the shot is of, besides who it is on: nothing may stand before their faces, and what does is out of the picture for all of it. Left
	 * out, those who stand where it looks and those who speak in it. None (`[]`): everything stays, for a picture of the land
	 */
	of?: readonly Actor[]
	/** Who may stand before them: a shoulder at the picture's edge */
	keep?: readonly Actor[]
	/** Nothing of the map stands nearer than what it looks at and reaches higher in the picture than this (-1 its foot, 1 its top): a field of the dead */
	open?: number
}

interface Shot extends ShotLook {
	from: number
	until: number
	view: View
	/** Worked out once all of the film is known: a close shot finds its side (`Film.close`) */
	finds?: () => View
	/** Nobody else is before whom it is of: a close shot */
	alone?: boolean
	/** What is out of its way, once that is worked out */
	clears?: Clearing
}

/** Metres a camera stays over the ground it stands on */
const OVER_GROUND = 0.3
const REST: Required<Omit<View, 'on' | 'along' | 'eyes'>> = { x: 0, z: 0, h: 0, distance: 30, yaw: 0, pitch: 45, lens: 34, roll: 0 }

// ---- the film

interface Moment {
	at: number
	run: () => void
	/** Run also by a film started past it: a change that lasts (the weather), not a thing that happens (a spark) */
	lasts: boolean
}

/** A grade of the picture at a second: the numbers of a `MapPictureLook`, and the lens's grain and colour split */
export type Grade = Partial<Record<'exposure' | 'contrast' | 'saturation' | 'bloom' | 'vignette' | 'tintAmount' | 'grain' | 'aberration', number>> & {
	tint?: [number, number, number]
}

const GRADE_REST: Required<Omit<Grade, 'tint'>> = {
	exposure: 1,
	contrast: 1,
	saturation: 1,
	bloom: 0,
	vignette: 0,
	tintAmount: 0,
	grain: 0,
	aberration: 0
}

/** A film being made: see the top of this file */
export class Film {
	/** The film's second being shown */
	time: number
	readonly actors: Actor[] = []
	readonly shots: Shot[] = []
	/** The lines said in it, in the order they were written */
	readonly lines: Line[] = []
	/** What the kit could not make good: for the film's check */
	readonly notes: { at: number; note: string }[] = []
	/** What is still loading for it: `play` waits for all of it */
	readonly loading: Promise<unknown>[] = []
	/** What waits for the whole of the film to be known, to be worked out before it is first shown (`plan`) */
	private readonly plans: (() => void)[] = []
	private planned = 0
	private shotNow?: Shot
	private shown = Number.NaN
	private readonly hiddenUnits = new Set<number>()
	private readonly moments: Moment[] = []
	private readonly spans: { from: number; until: number; enter: () => (() => void) | void; leave?: (() => void) | void; on: boolean }[] = []
	private readonly synced: [number, number][] = []
	private covered = false
	private readonly grades: { [K in keyof typeof GRADE_REST]?: Keys } = {}
	private readonly tints: { at: number; tint: [number, number, number] }[] = []
	private readonly screen = { fade: new Keys(0), flash: new Keys(0) }
	private readonly hours = new Keys(Number.NaN)
	private rate = 1
	private count = 0

	constructor(
		readonly cut: Cut,
		/** How long it is (said again once its lines are written: `film.seconds = said[1] + 2`), and the second it starts at */
		public seconds: number,
		readonly from = 0,
		/** Whose people do not fight each other: `makeFilm` */
		readonly friends: readonly (readonly number[])[] = [[PLAYER, ALLY]]
	) {
		this.time = from
	}

	/** The film's height of the ground at a place */
	ground(x: number, z: number): number {
		return this.cut.stage?.sight?.ground(x, z) ?? 0
	}

	// -- time

	/** Ties seconds of the film to seconds of the world, pair by pair (`[film, world]`); between two pairs the world runs evenly, outside them at its own speed */
	sync(...pairs: [number, number][]): void {
		this.synced.push(...pairs)
		this.synced.sort((a, b) => a[0] - b[0])
	}

	/**
	 * The same said by pace: from a second of the film to another the world runs at `rate` (0.25 a quarter speed, 0 standing still), and at
	 * its own speed between the spans given. Spans in order, none over another; said once, before anything is timed by `world`
	 */
	pace(...spans: [from: number, until: number, rate: number][]): void {
		let world = spans[0]?.[0] ?? 0
		let film = world
		for (const [from, until, rate] of spans) {
			world += from - film
			this.synced.push([from, world])
			world += (until - from) * rate
			this.synced.push([until, world])
			film = until
		}
	}

	/** The world's second at a second of the film */
	world(time: number): number {
		const { synced } = this
		if (!synced.length) return time
		const [first, last] = [synced[0], synced[synced.length - 1]]
		if (time <= first[0]) return first[1] + time - first[0]
		if (time >= last[0]) return last[1] + time - last[0]
		const next = synced.findIndex((pair) => pair[0] > time)
		const [a, b] = [synced[next - 1], synced[next]]
		return mix(a[1], b[1], (time - a[0]) / (b[0] - a[0]))
	}

	/** The film's second at which the world reaches a second of its own (the first, where it stands still on it) */
	filmed(world: number): number {
		const { synced } = this
		if (!synced.length) return world
		const [first, last] = [synced[0], synced[synced.length - 1]]
		if (world <= first[1]) return first[0] + world - first[1]
		if (world >= last[1]) return last[0] + world - last[1]
		const next = synced.findIndex((pair) => pair[1] >= world)
		const [a, b] = [synced[Math.max(next - 1, 0)], synced[next]]
		return b[1] === a[1] ? a[0] : mix(a[0], b[0], (world - a[1]) / (b[1] - a[1]))
	}

	// -- who is in it

	/**
	 * Somebody in the film: a model (a look's `model`, with what it holds) placed for it alone, in a player's colour. Settles once
	 * the model is loaded, so that nothing pops in later: make them all before `play`
	 */
	async actor(
		model: ModelDef,
		options: {
			at: Vec2
			facing?: number
			owner?: number
			scale?: number
			strides?: Record<string, number>
			/** How high its eyes are, where the kit's own measure is not theirs */
			eyes?: number
			/** Who it is, where its model does not say (`folk/<type>.glb`): whose blows, blood and sounds it has, and who speaks for it (`line`) */
			type?: string
			/** How such a one looks, where the folk's looks have it not */
			look?: UnitLook
		}
	): Promise<Actor> {
		const seed = chance(++this.count)
		const prop = await this.cut.prop(model, options.at, { facing: options.facing ?? 0, owner: options.owner, scale: options.scale })
		// (skipped while it was still loading: the film is over, and nothing is wrong with it)
		if (!prop && this.cut.skipped) throw new Skipped()
		if (!prop) throw new Error(`The film's actor ${model.src} could not be placed`)
		// (for some frames after it is placed it has the body of a crowd's, which does not know the clips made for films: a clip asked for before then
		// would be told it is not there. All who have such a file have some of these; one whose file does not come is played without)
		const filmed = () => prop.clips.some((clip) => /^(Talk|Free|Duel)_/.test(clip))
		for (let tries = 0; model.clipsFile && !filmed() && tries < 100; tries++) {
			if (this.cut.skipped) throw new Skipped()
			await new Promise((done) => setTimeout(done, 50))
		}
		// (a clip's stride is measured on the model as it was made: one drawn bigger covers more ground)
		const size = model.scale * (options.scale ?? 1)
		const strides = { Walking_A: 1.15 * size, Running_A: (model.stride ?? 4.5) * size, ...stridesOf(model, options.scale), ...options.strides }
		const type = options.type ?? typeOf(model)
		const look = options.look ?? lookOf(type) ?? lookOf(typeOf(model))
		const actor = new Actor(prop, seed, strides, options.eyes ?? eyesOf(model, options.scale))
		Object.assign(actor, { type, look, owner: options.owner, model })
		actor.tall = look ? (look.height - 0.35) * (options.scale ?? 1) : 1.9 * size
		actor.round = Math.max(0.4, actor.tall * 0.22)
		const holds = (hand: string) => (model.hold ?? []).some((each) => each.at === hand)
		actor.acting.free = { l: !holds('handslot.l'), r: !holds('handslot.r') }
		actor.stand(-1e6, options.at, options.facing ?? 0).play(-1e6, 'Idle_A', { loop: true, from: seed * 14 })
		this.actors.push(actor)
		return actor
	}

	/**
	 * A thing in the film that may not be made yet (scenery on its way from whoever makes it): an actor, or nothing where the game has no
	 * such model. By a unit type's name, or a model
	 */
	async thing(model: ModelDef | string, options: { at: Vec2; facing?: number; owner?: number; scale?: number }): Promise<Actor | undefined> {
		const prop = await this.cut.prop(model, options.at, { facing: options.facing ?? 0, owner: options.owner, scale: options.scale })
		if (!prop) return undefined
		const actor = new Actor(prop, chance(++this.count))
		actor.stand(-1e6, options.at, options.facing ?? 0)
		this.actors.push(actor)
		return actor
	}

	/**
	 * Small things that lie about and can be kicked, thrown and rolled: skulls, helmets, bones (`loose.ts`). Say what moves among them (`pusher`, `burst`)
	 * before the film plays: where each is at every second of the world is worked out once, as the film is planned
	 */
	loose(things: readonly (LooseThing & { model: ModelDef })[]): Promise<Loose> {
		return loosen(this, things)
	}

	/** Several of a model, one at each place: a court, an army's front. Each is an actor like any other (told apart by its `seed`) */
	crowd(
		model: ModelDef,
		places: readonly Vec2[],
		options: { facing?: number | Vec2; owner?: number; strides?: Record<string, number>; scale?: number; type?: string; look?: UnitLook } = {}
	): Promise<Actor[]> {
		const { facing = 0 } = options
		return Promise.all(
			places.map((at, i) => {
				// (nobody in a crowd stands quite square to what they look at)
				const heading = (typeof facing === 'number' ? facing : Math.atan2(facing.x - at.x, facing.z - at.z)) + (chance(i * 7 + 3) - 0.5) * 0.5
				return this.actor(model, {
					at,
					facing: heading,
					owner: options.owner,
					strides: options.strides,
					type: options.type,
					look: options.look,
					scale: (options.scale ?? 1) * (0.96 + chance(i * 13 + 1) * 0.08)
				})
			})
		)
	}

	// -- what happens

	/** Something that happens at a second of the film: a sound, a spark. A film started later has missed it */
	at(time: number, run: () => void): void {
		this.moments.push({ at: time, run, lasts: false })
	}

	/** The same, at a second of the world: when the hammer lands, however slowly it is shown */
	when(world: number, run: () => void): void {
		this.moments.push({ at: this.filmed(world), run, lasts: false })
	}

	/** A change that lasts from a second of the film on (the weather, the light): a film started later makes it at once */
	set(time: number, run: () => void): void {
		this.moments.push({ at: time, run, lasts: true })
	}

	/** Something there between two seconds of the film (a title, a line, a looped sound): `enter` puts it up and gives what takes it down */
	during(from: number, until: number, enter: () => (() => void) | void): void {
		this.spans.push({ from, until, enter, on: false })
	}

	/**
	 * Something that goes on between two seconds of the film and is moved every frame (what flies from one to another): `begin` makes it and
	 * gives what moves it, by the film's second, and what ends it
	 */
	flow(from: number, until: number, begin: () => { frame(time: number): void; end(): void } | void): void {
		let going: { frame(time: number): void; end(): void } | void
		this.during(from, until, () => {
			going = begin()
			return () => {
				going?.end()
				going = undefined
			}
		})
		this.flows.push((time) => going?.frame(time))
	}
	private readonly flows: ((time: number) => void)[] = []

	/** An effect of the game's now, for as long as it lasts or until it is stopped: kept for the film's check too */
	fx(name: string, play: Parameters<Cut['fx']>[1] = {}): ReturnType<Cut['fx']> {
		this.played.push({ at: this.time, name })
		return this.cut.fx(name, play)
	}
	readonly played: { at: number; name: string }[] = []

	/** How fast it plays, and whether it stands still: for whoever looks at it frame by frame (`scripts/film-check.mjs`) */
	readonly clock = { speed: 1, held: false }

	/** Whether one is a foe of another: of another player's, and not of a friend's (`makeFilm`) */
	foes({ owner: one }: Actor, { owner: other }: Actor): boolean {
		if (one === undefined || other === undefined || one === other) return false
		return !this.friends.some((side) => side.includes(one) && side.includes(other))
	}

	/** Whether somebody is near enough to what the camera looks at now to be worth an effect and a sound */
	near(who: Actor, metres = 34): boolean {
		const shot = this.shotAt(this.time)
		if (!shot) return true
		const world = this.world(this.time)
		const { pose } = this.poseOf(shot, this.time, world)
		const place = who.place(world)
		return Math.hypot(place.x - pose.x, place.z - pose.z) < Math.max(metres, pose.distance * 1.4)
	}

	/** Has something worked out once everybody's marks are written, before the film is first shown */
	plan(work: () => void): void {
		this.plans.push(work)
	}

	/** Work for when every shot is there and knows its place, those the plans made too. Asked again where more is written after: do each shot once */
	last(work: () => void): void {
		this.lasts.push(work)
	}
	private readonly lasts: (() => void)[] = []

	// -- what people do to each other (`acts.ts`)

	/**
	 * One strikes another, and all of it happens: the swing or the shot with what flies, its streak and its sound, and at `at` (the film's
	 * second it lands) the hit, the blood and how the other takes it, or dies of it (`StrikeHow`). Gives the seconds it began and landed
	 */
	strike(who: Actor, whom: Actor, at: number, how: StrikeHow = {}): { begins: number; lands: number } {
		return strike(this, who, whom, at, how)
	}

	/**
	 * One casts an ability of the game's by its id, at a place or at somebody, and all of it is seen and heard as in the game: the clip, what
	 * gathers in the hands, what goes off at `at` (the film's second), what flies, what lands, and whom it hits (`CastHow`). Gives the second
	 * it began, and the one what it sent arrived
	 */
	cast(who: Actor, ability: string, at: Vec2 | Actor, when: number, how: CastHow = {}): { begins: number; lands: number } {
		return castSpell(this, who, ability, at, when, how)
	}

	/** Two groups fight each other from a second of the film to another: each finds a foe, closes with it, strikes in its own time, and falls as told (`Fight`) */
	fight(some: readonly Actor[], others: readonly Actor[], from: number, until: number, how: Fight = {}): void {
		fight(this, some, others, from, until, how)
	}

	// -- how it is seen

	/** A shot: from a second of the film to another the camera is at `view`, moving to `look.to` where given. The next shot is a cut */
	shot(from: number, until: number, view: View, look: ShotLook = {}): void {
		this.shots.push({ from, until, view, ...look })
		this.shots.sort((a, b) => a.from - b.from)
	}

	/**
	 * A shot of somebody's face: the camera finds its own place before them, a little aside, on the side they look past to whoever they
	 * speak with (`past`), where nothing stands in the way. `size`: how much of them fills it, `face`, `breast` or `body`; `side` picks the side by hand
	 */
	close(
		from: number,
		until: number,
		who: Actor,
		how: ShotLook & { size?: 'face' | 'breast' | 'body'; past?: Actor | Vec2; side?: 'left' | 'right'; round?: number; pitch?: number } = {}
	): void {
		const { size = 'breast', past, side, round = 32, pitch, ...look } = how
		const lens = size === 'face' ? 20 : size === 'breast' ? 24 : 30
		const holds = { face: 0.62, breast: 1.15, body: who.tall * 1.15 }[size] * Math.max(who.tall / 2.3, 0.7)
		const distance = holds / Math.tan((lens / 2) * RADIANS) / 2 + 0.35
		const height = (middle: number) => (size === 'body' ? middle * 0.6 : size === 'breast' ? middle - 0.2 : middle - 0.04)
		let h = height(who.eyesAt(0))
		const view = (yaw: number): View => ({ on: who, h, distance, yaw, pitch: pitch ?? (size === 'body' ? 4 : 1), lens })
		const finds = (): View => {
			const world = this.world((from + until) / 2)
			const at = who.place(world)
			h = height(who.eyesAt(world)) + who.high(world)
			const facing = who.facing(world)
			const other = past && ('acting' in past ? past.place(world) : past)
			// (whoever they look at to their left is passed on the lens's left)
			const aside = other ? Math.sign(off(Math.atan2(other.x - at.x, other.z - at.z), facing)) || 1 : 1
			const first = side ? (side === 'left' ? -1 : 1) : -aside
			const ways = side ? [first * round] : [first * round, -first * round, first * round * 1.6, first * round * 0.4, -first * round * 1.6]
			const clear = ways.map((way) => {
				const tried = view((facing / RADIANS + 180 + way + 720) % 360)
				const made = clearingFor(
					this.cut.stage?.sight,
					[{ world, lens: this.lensAt({ from, until, view: tried }, from) }],
					[who],
					this.actors,
					new Set()
				)
				return { tried, much: made.things.length + made.actors.length + made.subjects[0].buried * 50 }
			})
			return clear.reduce((best, each) => (each.much < best.much ? each : best)).tried
		}
		this.shots.push({
			from,
			until,
			view: view(0),
			finds,
			of: [who],
			alone: size !== 'body',
			...(!look.to && { to: { distance: distance * 0.92 } }),
			...look
		})
		this.shots.sort((a, b) => a.from - b.from)
	}

	/** The picture's grade from a second on, eased into over `over` seconds before it (`Grade`) */
	grade(time: number, grade: Grade, over?: number): void {
		const { tint, ...numbers } = grade
		for (const [name, value] of Object.entries(numbers) as [keyof typeof GRADE_REST, number][])
			(this.grades[name] ??= new Keys(GRADE_REST[name])).key(time, value, over)
		if (tint) this.tints.push({ at: time, tint })
	}

	/** The screen faded to black between two seconds, from so much to so much (0 clear, 1 black) */
	fade(from: number, until: number, start: number, end: number): void {
		this.screen.fade.key(from, start, 0)
		this.screen.fade.key(until, end, undefined, 'steady')
	}

	/** A white flash at a second, gone over `out` seconds */
	flash(time: number, amount = 1, out = 0.6): void {
		this.screen.flash.key(time - 0.04, 0, 0)
		this.screen.flash.key(time, amount, undefined, 'steady')
		this.screen.flash.key(time + out, 0, undefined, 'out')
	}

	/** The hour the sky and the light are drawn at, at a second of the film: between two, it moves */
	hour(time: number, hour: number): void {
		this.hours.key(time, hour, undefined, 'steady')
	}

	/**
	 * Plays it from its start (`from`) to its end, and settles then. It follows the cut's clock: where that is sought (the editor, a
	 * tool taking pictures), the film is at that second, with every change that lasts and lies behind made again
	 */
	async play(): Promise<void> {
		const { cut } = this
		await this.ready()
		// (a video of it starts here: what was before was getting ready)
		cut.begins(this.seconds - this.from)
		this.moments.sort((a, b) => a.at - b.at)
		let read = cut.time
		let next = -1
		this.time = this.from
		let over = () => {}
		const frame = () => {
			const { speed, held } = this.clock
			const time = held ? this.time : Math.min(this.time + (cut.time - read) * speed, this.seconds)
			read = cut.time
			if (time < this.time) next = -1
			this.time = time
			if (next < 0)
				for (next = 0; next < this.moments.length && this.moments[next].at < time; next++) if (this.moments[next].lasts) this.moments[next].run()
			for (; next < this.moments.length && this.moments[next].at <= time; next++) this.moments[next].run()
			for (const span of this.spans) {
				const on = time >= span.from && time < span.until
				if (on && !span.on) span.leave = span.enter()
				if (!on && span.on) span.leave?.()
				span.on = on
			}
			this.show()
			for (const flow of this.flows) flow(time)
			if (time >= this.seconds) over()
		}
		frame()
		try {
			// (a step that only counts frames, and one that ends when the film has: the first of the two ends both)
			await cut.race([cut.tween(1e7, frame, 'linear'), cut.step((done) => ((over = done), () => {}))])
		} finally {
			for (const span of this.spans) if (span.on) span.leave?.()
			cut.stage.time?.rate(null)
			this.makeWay(undefined)
		}
	}

	/** All that is still loading, there; and what is worked out from the whole of the film: who looks at whom, which blows a looped attack lands */
	private async ready(): Promise<void> {
		if (this.loading.length) {
			this.cut.stage.screen?.set({ fade: { color: [0, 0, 0], opacity: 1 } })
			while (this.loading.length) await Promise.all(this.loading.splice(0))
		}
		if (this.planned === this.lines.length + 1 && !this.plans.length) return
		for (const work of this.plans.splice(0)) work()
		if (!this.planned) liveBlows(this)
		this.planned = this.lines.length + 1
		planLines(this)
		for (const shot of this.shots) if (shot.finds) shot.view = shot.finds()
		for (const work of this.lasts) work()
	}

	/**
	 * Shows the film at some of its seconds behind black, a few frames each, before it plays, and its effects once at a place: what a
	 * far cut would fetch and build only then (ground, models, an effect's first use) is there when the cut comes, and no frame is lost on it
	 */
	async warm(seconds: readonly number[], effects: readonly string[] = [], at: Vec2 = { x: 0, z: 0 }): Promise<void> {
		const frames = (count: number) =>
			new Promise<void>((done) => {
				const step = () => (count-- > 0 ? requestAnimationFrame(step) : done())
				step()
			})
		this.covered = true
		performance.mark('film: warm')
		await this.ready()
		performance.mark('film: ready')
		const began = effects.map((name) => this.cut.fx(name, { at }))
		for (const second of seconds) {
			this.time = second
			this.show()
			await frames(3)
		}
		for (const effect of began) effect?.stop()
		this.covered = false
		performance.mark('film: warmed')
	}

	private show(): void {
		const { cut, time } = this
		const world = this.world(time)
		this.aim(world)
		for (const actor of this.actors) actor.pose(world, time)
		// what moves by itself (cloth of the effects, sparks, the weather) at the pace the world goes
		const rate = clamp(((this.world(time + 0.05) - world) / 0.05) * (this.clock.held ? 0 : this.clock.speed), 0.02, 4)
		if (Math.abs(rate - this.rate) > 0.01) cut.stage.time?.rate((this.rate = rate) === 1 ? null : rate, true)
		const hour = this.hours.at(time)
		if (!Number.isNaN(hour)) cut.env.showHour(hour)
		cut.stage.screen?.set({
			fade: { color: [0, 0, 0], opacity: this.covered ? 1 : this.screen.fade.at(time) },
			overlay: { color: [1, 1, 1], opacity: this.screen.flash.at(time), blend: 'normal' }
		})
		this.develop()
	}

	/** The camera where the shot of the moment has it, and its way clear from the first frame of it on */
	private aim(world: number): void {
		const { time } = this
		const shot = this.shotAt(time)
		if (!shot) return
		const gone = this.withouts.filter((each) => each.from <= time && time < each.until)
		if (shot !== this.shotNow || gone.length !== this.gone.length || gone.some((each, i) => each !== this.gone[i])) {
			this.gone = gone
			this.makeWay(shot)
		}
		const { pose, t } = this.poseOf(shot, time, world)
		// (a cut, or the film sought elsewhere: nothing of the picture before is eased from)
		const cut = shot !== this.shotNow || !(Math.abs(time - this.shown) < 0.5)
		this.shotNow = shot
		this.shown = time
		// (never said to be none: a film that ends as this one begins puts the camera back, and the jump from there is a cut too)
		this.cut.stage.camera.setPose(pose, cut || undefined)
		this.focus =
			shot.aperture === undefined
				? null
				: { distance: Math.max(pose.distance + mix(shot.focus?.[0] ?? 0, shot.focus?.[1] ?? 0, t), 0.3), aperture: shot.aperture }
	}

	/** The shot of a second of the film */
	shotAt(time: number): Shot | undefined {
		let shot: Shot | undefined
		for (const each of this.shots) if (each.from <= time) shot = each
		return shot
	}

	/** A shot's camera at a second of the film, and how far through its move it is */
	private poseOf(shot: Shot, time: number, world = this.world(time)) {
		const t = EASES[shot.ease ?? 'soft'](clamp((time - shot.from) / (shot.until - shot.from || 1)))
		const [a, b] = [
			{ ...REST, ...shot.view },
			{ ...REST, ...shot.view, ...shot.to }
		]
		const goes = shot.view.along?.(world)
		const on = goes ?? shot.view.on?.place(world)
		// (the eyes as they are in its middle: who kneels down in it does not take the camera along)
		const middle = this.world((shot.from + Math.min(shot.until, this.seconds)) / 2)
		const { on: who, eyes } = shot.view
		const face = who && eyes !== undefined ? who.eyesAt(middle) + who.high(middle) : undefined
		const wander = shot.handheld ? handheldAt(time, { seed: 7, amount: shot.handheld, speed: 0.8 }) : undefined
		const pose = {
			x: (on ? on.x + (shot.view.x ?? 0) + (b.x - a.x) * t : mix(a.x, b.x, t)) + (wander?.x ?? 0),
			z: (on ? on.z + (shot.view.z ?? 0) + (b.z - a.z) * t : mix(a.z, b.z, t)) + (wander?.z ?? 0),
			height:
				(face === undefined ? mix(a.h, b.h, t) : face + mix(eyes ?? 0, shot.to?.eyes ?? eyes ?? 0, t)) +
				(goes?.h ?? 0) +
				(wander ? wander.yaw * 8 : 0),
			distance: mix(a.distance, b.distance, t),
			yaw: (mix(a.yaw, b.yaw, t) * RADIANS + (wander?.yaw ?? 0) * 2) % (2 * Math.PI),
			pitch: mix(a.pitch, b.pitch, t) * RADIANS,
			fov: mix(a.lens, b.lens, t),
			roll: mix(a.roll, b.roll, t) * RADIANS
		}
		return { pose: { ...pose, pitch: this.aboveGround(pose) }, t }
	}

	/** How far down a camera looks, more than it was told where it would stand in the ground: it goes along with somebody over a hill, or who falls */
	private aboveGround(pose: { x: number; z: number; height: number; distance: number; yaw: number; pitch: number }): number {
		const level = pose.distance * Math.cos(pose.pitch)
		const under = this.ground(pose.x - Math.sin(pose.yaw) * level, pose.z - Math.cos(pose.yaw) * level) + OVER_GROUND
		const up = under - this.ground(pose.x, pose.z) - pose.height
		return up > Math.sin(pose.pitch) * pose.distance ? Math.asin(clamp(up / pose.distance, -1, 1)) : pose.pitch
	}

	/** Where a shot's camera is at a second of the film, and what it takes in */
	lensAt(shot: Shot, time: number): Lens {
		const { pose } = this.poseOf(shot, time)
		return lensOf({ x: pose.x, y: this.ground(pose.x, pose.z) + pose.height, z: pose.z }, { ...pose, lens: pose.fov })
	}

	/** Whom a shot is of: who it is on, who it names, who speaks in it; and where it names nobody, who stands where it looks */
	subjectsOf(shot: Shot): Actor[] {
		if (shot.of && !shot.of.length) return []
		const middle = (shot.from + shot.until) / 2
		const world = this.world(middle)
		const lens = this.lensAt(shot, middle)
		const framed = (actor: Actor, edge = 1) => {
			const place = actor.place(world)
			const seen = seenAt(lens, { ...place, y: this.ground(place.x, place.z) + actor.high(world) + actor.eyesAt(world) })
			return seen.ahead > 0 && seen.ahead < 30 && Math.abs(seen.across) < edge && Math.abs(seen.up) < edge && actor.seen(world)
		}
		const named = new Set([...(shot.view.on ? [shot.view.on] : []), ...(shot.of ?? [])])
		for (const line of this.lines)
			if (line.actor && line.at < shot.until - 0.3 && line.until > shot.from + 0.3 && framed(line.actor)) named.add(line.actor)
		if (!named.size && lens.distance <= 18) {
			const { pose } = this.poseOf(shot, middle, world)
			const far = (actor: Actor) => {
				const place = actor.place(world)
				return Math.hypot(place.x - pose.x, place.z - pose.z)
			}
			const near = this.actors.filter((actor) => actor.eyes > 0 && far(actor) < 2.6 && framed(actor, 0.9)).sort((a, b) => far(a) - far(b))
			for (const actor of near.slice(0, 3)) named.add(actor)
		}
		return [...named]
	}

	/**
	 * Has things of the map out of the picture between two seconds of the film, whatever its shots do: a gate or a mill whose place an actor of
	 * the film takes, to move or to break. `{ kind: 'doodad', id }`, the id the map has it by. (Their shadows stay, as those of all that is cleared)
	 */
	without(from: number, until: number, things: readonly SightThing[]): void {
		this.withouts.push({ from, until, things })
	}
	private readonly withouts: { from: number; until: number; things: readonly SightThing[] }[] = []
	/** Those of them of this moment */
	private gone: { things: readonly SightThing[] }[] = []

	/** What stands in a shot's way, worked out the first time it is asked */
	clearingOf(shot: Shot): Clearing {
		if (shot.clears) return shot.clears
		const long = Math.min(shot.until, this.seconds) - shot.from
		const count = Math.min(Math.max(Math.ceil(long / 0.4), 2), 14)
		const moments = Array.from({ length: count }, (_, i) => {
			const time = shot.from + (long * i) / (count - 1)
			return { world: this.world(time), lens: this.lensAt(shot, time) }
		})
		const subjects = this.subjectsOf(shot)
		const { sight } = this.cut.stage
		const clears = clearingFor(sight, moments, subjects, this.actors, new Set([...subjects, ...(shot.keep ?? [])]), shot.alone)
		if (sight && shot.open !== undefined) {
			const lenses = [moments[0], moments[count >> 1], moments[count - 1]].map(({ lens }) => lens)
			clears.things.push(...standingBefore(sight, lenses, shot.open))
		}
		return (shot.clears = clears)
	}

	/** Has a shot's way clear, and what was out of the way of the one before is back; the next one's is worked out while this one plays */
	private makeWay(shot: Shot | undefined): void {
		const { stage } = this.cut
		const clears = shot && this.clearingOf(shot)
		const gone = this.gone.flatMap(({ things }) => things)
		stage.sight?.clear(clears || gone.length ? [...(clears?.things ?? []), ...gone] : null, clears?.grass)
		const units = new Set(clears?.units)
		for (const id of this.hiddenUnits) if (!units.has(id) && this.hiddenUnits.delete(id)) stage.hide(id, false)
		for (const id of units)
			if (!this.hiddenUnits.has(id)) {
				this.hiddenUnits.add(id)
				stage.hide(id, true)
			}
		for (const actor of this.actors) actor.covers = !!clears?.actors.includes(actor)
		const next = shot && this.shots[this.shots.indexOf(shot) + 1]
		if (next && !next.clears) setTimeout(() => this.cut.skipped || this.clearingOf(next), 60)
	}

	private focus: { distance: number; aperture: number } | null = null

	/** The picture's grade and lens of the moment */
	private develop(): void {
		const { time } = this
		const picture = this.cut.stage.picture
		if (!picture) return
		const look: MapPictureLook = {}
		const lens: { grain?: number; aberration?: number } = {}
		for (const [name, keys] of Object.entries(this.grades) as [keyof typeof GRADE_REST, Keys][]) {
			if (name === 'grain' || name === 'aberration') lens[name] = keys.at(time)
			else look[name] = keys.at(time)
		}
		let tint: [number, number, number] | undefined
		for (const each of this.tints) if (each.at <= time) tint = each.tint
		if (tint) look.tint = tint
		picture.set({ look, ...lens, focus: this.focus })
	}
}

/** A film on a cut, `seconds` long, started at `from`. `friends`: whose people do not fight each other, the player's and their ally's when left out */
export function makeFilm(cut: Cut, options: { seconds: number; from?: number; friends?: readonly (readonly number[])[] }): Film {
	// (black, and the loading screen up, until `play`: nobody sees the land before the film)
	cut.prepares()
	const film = new Film(cut, options.seconds, clamp(options.from ?? 0, 0, options.seconds - 0.1), options.friends)
	// (the film that is on, for whoever looks into the page: `scripts/film-check.mjs`)
	Object.assign(globalThis, { film })
	;(globalThis as { filmMade?: (film: Film) => void }).filmMade?.(film)
	return film
}
