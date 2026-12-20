import {
	FIGHT_OUTCOMES,
	type Fighting,
	readFight,
	loadFight,
	type UnitFight,
	type Clip,
	type Condition,
	type Cut,
	defineLane,
	groupFields,
	holds,
	type InkLook,
	type LaneField,
	playCutFx,
	type Rgb,
	type Stop,
	type Vec2
} from '#client/client/cinematics/api'
import { bool, isObject, number, point, rgb, text } from '@v12-engine/engine'

/**
 * The units lane: what happens to a unit at a moment, run. An item names a unit (`unit`: the name it has on the
 * map, or one the script gives that name: `cut.play(def, { units })`) and says what it does: plays a `clip` of its
 * model; is given an `order` (`move`, `attack`, `face`... any of the game's: sent as a command, so it lands at the
 * next tick like any order, the same on every screen and in the replay), or sent along a path of the map (`path`:
 * the order, a move where it names none, to each of its points in turn, queued); is `hidden` or shown; is tinted (`tint`),
 * inked (`ink`) or `flash`ed; has an effect (`fx`) played on it. For `for` seconds where that means something (a
 * hide, a tint, an ink, an effect: ended when the clip is), from now on otherwise.
 *
 * An order is the screen asking politely: the rules may refuse it. A cinematic that must move units has the rules do
 * so (a sequence); this is for the look of it.
 *
 * In a game with a director (`directorPack`, campaign plan CI1) the item has the game's say over any player's units,
 * as commands the rules take while the cinematic plays: `spawn` puts `unit` down, a new one of that type, for `owner`
 * at `place`, named `unit` for the items after it; `kill`, `remove`, `teleport` (to `place`), `scale`, `invulnerable`,
 * `owner` and `facing` (alone, with no order) change the unit; its `order` (move, attack, attack-move, patrol, stop,
 * hold) is the director's, for anyone's unit. Without a director these are said in the log and left out.
 *
 * A **sequence** (`steps`, CN2) is one item of several of these, each step starting as the one before ends: an order's
 * end (the unit idle, or the unit it was sent at dead), a clip's end, a `for`; a `kill`, a `remove` or a `spawn` once it
 * has shown in the world. What says none of these is over at once. A step of `together` starts several at once, over
 * when all are, and a step of `steps` is a sequence inside it: "two units walk, attack, the enemy dies" is one item.
 * A **fight** (`fight`, CN4) is the unit attacking another for a time with the outcome fixed (see `UnitFight`): the director
 * makes both invulnerable, orders the attack, and ends it with a kill on the attacker's blow, the target running away, or a
 * draw; the one hit flashes on each blow. As a step it is over when the outcome has come about. Without a `for` the sequence stands the clock on its end until its last step ends (`holds`, as a line that waits
 * does), so what comes after comes after it; with one, it is let go of when that is up unless it `holds`. Its steps go on
 * while a wait stands the clock (the screen's time, slowed by slow motion and held by a pause). Seeked into, the steps
 * that say how long they last are counted off, those that do not are taken as over
 */

/**
 * What a unit does: what an item of the lane and a step of a sequence have alike
 *
 * @beta
 */
export interface UnitDoing {
	/** A clip of the unit's model by its name, or a kind of animation (`attack`, `cast`, `death`...: what the model's `animations` maps it to) */
	clip?: string
	/** A clip played over and over until the item ends (`for`), or a cheer once */
	loop?: boolean
	/** The order the unit is given, such as `move` or `attack`, going to `to` or along `path` */
	order?: string
	/** Where the order goes: a point, or a unit by name (its target) */
	to?: Vec2 | string
	/** A path of the map by its name (`MapPath`): the order (a move where it names none) to each of its points in turn */
	path?: string
	/** The way the unit is turned, in radians */
	facing?: number
	/** Whether the unit's model is hidden */
	hidden?: boolean
	/** A colour the unit's model is tinted with, or `null` to take the tint off */
	tint?: Rgb | null
	/** An ink look (outline or flat colour) the model is drawn with, or `null` to take it off */
	ink?: InkLook | null
	/** A colour the model flashes in */
	flash?: Rgb
	/** The name of an effect played on the unit */
	fx?: string
	/** The director's (CI1): `unit` put down, a new one of this type, for `owner` at `place` */
	spawn?: string
	/** The player the spawned unit belongs to */
	owner?: number
	/** Where it is put down, or put (`teleport`) */
	place?: Vec2
	/** Whether the unit is killed, with its death played */
	kill?: boolean
	/** Taken away, with no death */
	remove?: boolean
	/** Put at `at` at once */
	teleport?: boolean
	/** How big the unit is drawn, times its model's size */
	scale?: number
	/** Whether the unit takes no damage while the cinematic lasts */
	invulnerable?: boolean
	/** A sequence: what it does, a step after another, in the place of what the item itself does. See the top of this file */
	steps?: UnitStep[]
	/** A fight with a fixed outcome: this unit attacks another (CN4, see `UnitFight`) */
	fight?: UnitFight
}

/**
 * A clip of the units lane: what one unit does at its moment, or a sequence of steps
 *
 * @beta
 */
export interface UnitsClip extends Clip, UnitDoing {
	/** The unit that does it, by its name on the map or a ref */
	unit: string
	/** The clock stands on its end until its last step ends: true for a sequence with no `for` */
	holds?: boolean
}

/**
 * A step of a sequence (`UnitsClip.steps`): what an item of the lane does (the sequence's `unit` where it names none),
 * with no moment of its own, or several at once (`together`), or a sequence inside it (`steps`)
 *
 * @beta
 */
export interface UnitStep extends UnitDoing {
	/** The unit the step is about; the sequence's unit when left out */
	unit?: string
	/** How long it lasts: over then, whatever it did */
	for?: number
	/** Played under a condition (`Clip.when`), else gone straight past */
	when?: Condition
	/** These start at once; the step is over when all are */
	together?: UnitStep[]
}

/** The orders the director gives anyone's unit: what else the unit is told is the player's order, and theirs alone */
const DIRECTED_ORDERS = new Set(['move', 'attack', 'attackMove', 'patrol', 'stop', 'hold'])

/** What only the steps of a sequence may do, not an item that has steps */
const DOES: readonly (keyof UnitDoing)[] = [
	'clip',
	'order',
	'to',
	'path',
	'facing',
	'hidden',
	'tint',
	'ink',
	'flash',
	'fx',
	'spawn',
	'kill',
	'remove',
	'teleport',
	'scale',
	'invulnerable',
	'fight'
]

/** A step of the file, checked */
function readStep(raw: UnitStep, what: string): UnitStep {
	if (!isObject(raw)) throw new Error(`${what} is what a unit does`)
	const out: UnitStep = { ...raw, ...readDoing(raw, what) }
	if (raw.unit !== undefined) out.unit = text(raw.unit, `${what}.unit`)
	if (raw.for !== undefined) out.for = number(raw.for, `${what}.for`)
	if (raw.together !== undefined) {
		if (!Array.isArray(raw.together)) throw new Error(`${what}.together is a list of steps`)
		out.together = raw.together.map((each: UnitStep, i: number) => readStep(each, `${what}.together[${i}]`))
	}
	return out
}

/** A list of steps of the file, checked */
function readSteps(raw: unknown, what: string): UnitStep[] {
	if (!Array.isArray(raw)) throw new Error(`${what} is a list of steps`)
	return raw.map((each: UnitStep, i: number) => readStep(each, `${what}[${i}]`))
}

/** What an item or a step does, checked */
function readDoing(item: UnitDoing, what: string): UnitDoing {
	const out: UnitDoing = { ...item }
	if (item.clip !== undefined) out.clip = text(item.clip, `${what}.clip`)
	if (item.loop !== undefined) out.loop = bool(item.loop, `${what}.loop`)
	if (item.order !== undefined) out.order = text(item.order, `${what}.order`)
	if (item.to !== undefined) out.to = typeof item.to === 'string' ? item.to : point(item.to, `${what}.to`)
	if (item.path !== undefined) out.path = text(item.path, `${what}.path`)
	if (item.path !== undefined && item.to !== undefined) throw new Error(`${what} goes to a point or along a path, not both`)
	if (item.facing !== undefined) out.facing = number(item.facing, `${what}.facing`)
	if (item.hidden !== undefined) out.hidden = bool(item.hidden, `${what}.hidden`)
	if (item.tint !== undefined) out.tint = item.tint === null ? null : rgb(item.tint, `${what}.tint`)
	if (item.ink !== undefined && item.ink !== null && !isObject(item.ink)) throw new Error(`${what}.ink is a look, or null`)
	if (item.flash !== undefined) out.flash = rgb(item.flash, `${what}.flash`)
	if (item.fx !== undefined) out.fx = text(item.fx, `${what}.fx`)
	if (item.spawn !== undefined) out.spawn = text(item.spawn, `${what}.spawn`)
	if (item.owner !== undefined) out.owner = number(item.owner, `${what}.owner`)
	if (item.place !== undefined) out.place = point(item.place, `${what}.place`)
	for (const key of ['kill', 'remove', 'teleport', 'invulnerable'] as const) if (item[key] !== undefined) out[key] = bool(item[key], `${what}.${key}`)
	if (item.scale !== undefined) out.scale = number(item.scale, `${what}.scale`)
	if (item.fight !== undefined && (item.order !== undefined || item.path !== undefined)) throw new Error(`${what} fights: no order or path`)
	if (item.steps !== undefined) out.steps = readSteps(item.steps, `${what}.steps`)
	if (item.fight !== undefined) out.fight = readFight(item.fight, `${what}.fight`)
	return out
}

/** What a step or an item did on the stage: what takes it away, and what a step waits on */
interface Acted {
	stop: Stop
	id?: number
	/** A clip was played that will say when it ends */
	clip: boolean
	/** A fight staged: when its outcome has come about */
	fight?: Fighting
}

/** Does what an item of the lane says, at once; `clipOver` is told as a clip played once ends */
function act(cut: Cut, item: UnitsClip, from: number, clipOver?: () => void): Acted {
	const { stage } = cut
	const directs = !!stage.directs?.() && !!cut.id
	const direct = (action: string, fields: Record<string, unknown> = {}) => stage.direct?.({ cinematic: cut.id, action, ...fields })
	const asksDirector =
		item.spawn !== undefined ||
		item.kill ||
		item.remove ||
		item.teleport ||
		item.scale !== undefined ||
		item.invulnerable !== undefined ||
		item.fight !== undefined ||
		item.owner !== undefined
	if (asksDirector && !directs)
		cut.log.warn('cinematic', 'the game has no director (directorPack): what the item does to the game is left out', { unit: item.unit })
	// put down: a new one of the type, by the item's name, for what comes after it
	if (item.spawn !== undefined) {
		if (directs && from === 0) {
			cut.watch.coming(item.unit)
			direct('spawn', {
				unitType: item.spawn,
				...(item.owner !== undefined && { owner: item.owner }),
				at: item.place ?? (typeof item.to === 'object' ? item.to : { x: 0, z: 0 }),
				...(item.facing !== undefined && { facing: item.facing }),
				name: item.unit
			})
		}
		return { stop: () => {}, clip: false }
	}
	const id = cut.entity(item.unit)
	if (id === undefined) {
		cut.log.warn('cinematic', `no unit is called "${item.unit}" here`, { unit: item.unit })
		return { stop: () => {}, clip: false }
	}
	const stops: Stop[] = []
	// the director's, at the item's moment: the game changed, the same on every screen and in the replay
	if (directs && from === 0) {
		if (item.invulnerable !== undefined) direct('invulnerable', { unit: id, on: item.invulnerable })
		if (item.scale !== undefined) direct('scale', { unit: id, scale: item.scale })
		if (item.owner !== undefined) direct('owner', { unit: id, owner: item.owner })
		if (item.teleport && item.place) direct('teleport', { unit: id, at: item.place })
		if (item.facing !== undefined && !item.order) direct('facing', { unit: id, facing: item.facing })
		if (item.kill) direct('kill', { unit: id })
		if (item.remove) direct('remove', { unit: id })
	}
	/** An order to the unit: the director's where it gives that one, else asked of the rules as the player's */
	const order = (type: string, to: { point?: Vec2; target?: number }, queue = false) => {
		cut.watch.ordering(id)
		if (directs && DIRECTED_ORDERS.has(type) && !queue)
			direct('order', { unit: id, order: type, ...(to.point && { at: to.point }), ...(to.target !== undefined && { target: to.target }) })
		else
			stage.send({
				type: 'order',
				entities: [id],
				order: { type, ...to, ...(item.facing !== undefined && { facing: item.facing }) },
				...(queue && { queue: true })
			})
	}
	// a fight: both held harmless, the attack ordered, the outcome the item says (it takes the place of an order of its own)
	let fight: Fighting | undefined
	if (item.fight && directs && from === 0) {
		// staged by code loaded as the first fight is (a cinematic with none never has it): its end waits on that, and an end before it is staged has it staged and ended
		const spec = item.fight
		let staged: Fighting | undefined
		let stopped = false
		void loadFight().then(({ startFight }) => {
			staged = startFight(cut, id, spec, direct)
			if (stopped) staged.stop()
		})
		fight = {
			over: () => !!staged?.over(),
			stop: () => {
				stopped = true
				staged?.stop()
			}
		}
	}
	if (fight) stops.push(fight.stop)
	let clip = false
	if (item.clip) {
		const played = stage.playClip(id, item.clip, {
			loop: item.loop,
			from: from > 0 ? from : undefined,
			...(clipOver && !item.loop && { onEnd: clipOver })
		})
		clip = played && !item.loop && !!clipOver
		if (played && item.loop) stops.push(() => stage.releaseClip(id))
	}
	if (item.path !== undefined && from === 0) {
		const points = stage.path(item.path)
		if (!points?.length) cut.log.warn('cinematic', `the map has no path called "${item.path}"`, { path: item.path })
		// the first at once, the rest after it: a unit walks the road as a player's shift-clicks would send it
		points?.forEach((at, i) => order(item.order ?? 'move', { point: { x: at.x, z: at.z } }, i > 0))
	} else if (item.order && from === 0) {
		const to = item.to
		const target = typeof to === 'string' ? cut.entity(to) : undefined
		if (typeof to === 'string' && target === undefined) cut.log.warn('cinematic', `no unit is called "${to}" here`, { unit: to })
		order(item.order, {
			...(target !== undefined && { target }),
			...(typeof to === 'object' && to !== null && { point: { x: to.x, z: to.z } })
		})
	}
	if (item.hidden !== undefined) {
		stage.hide(id, item.hidden)
		if (item.for !== undefined) stops.push(() => stage.hide(id, !item.hidden))
	}
	if (item.tint !== undefined) {
		stage.tint(id, item.tint)
		if (item.for !== undefined) stops.push(() => stage.tint(id, null))
	}
	if (item.ink !== undefined) {
		stage.ink(id, item.ink)
		if (item.for !== undefined) stops.push(() => stage.ink(id, null))
	}
	if (item.flash) stage.flash(id, item.flash)
	if (item.fx) {
		const fx = item.fx
		const stop = playCutFx(cut, () => stage.fx(fx, { on: id }), { lasts: item.for !== undefined })
		if (stop) stops.push(stop)
	}
	return {
		id,
		clip,
		fight,
		stop: () => {
			for (const stop of stops) stop()
		}
	}
}

/** The orders that are never over by themselves, or are over as given: a step does not wait on these */
const NO_END = new Set(['stop', 'hold', 'patrol'])

/** Until a test holds, looked at on the screen's time: the clock may be standing on a wait for this very thing */
function whenHolds(cut: Cut, test: () => boolean, then: () => void): Stop {
	if (test()) {
		then()
		return () => {}
	}
	const id = cut.screenTimers.every(1 / 60, () => {
		if (!test()) return
		cut.screenTimers.cancel(id)
		then()
	})
	return () => cut.screenTimers.cancel(id)
}

/** How long a step says it lasts: `for`, its steps one after another, the longest together. What cannot be told counts for nothing */
function spanOf(step: UnitStep | UnitsClip): number {
	if (step.for !== undefined) return step.for
	if (step.fight) return step.fight.seconds
	if (step.steps) return step.steps.reduce((sum, each) => sum + spanOf(each), 0)
	if ('together' in step && step.together) return Math.max(0, ...(step.together as UnitStep[]).map(spanOf))
	return 0
}

/** Starts a step `into` seconds in; `done` is told as it ends. What it left that lasts to the sequence's end goes in `kept` */
function startStep(cut: Cut, step: UnitStep, unit: string, into: number, kept: Stop[], done: () => void): Stop {
	if (step.when && !holds(cut, step.when)) {
		done()
		return () => {}
	}
	const name = step.unit ?? unit
	if (step.steps) return startSteps(cut, step.steps, name, into, kept, done)
	if (step.together?.length) {
		let left = step.together.length
		const stops = step.together.map((each) =>
			startStep(cut, each, name, into, kept, () => {
				if (--left === 0) done()
			})
		)
		return () => {
			for (const stop of stops) stop()
		}
	}
	const item: UnitsClip = { ...step, at: 0, unit: name }
	// seeked past where it can be told how far it got: over, what it leaves on the unit left there
	const past = into > 0 && step.for === undefined
	if (past) delete item.clip
	const since = cut.watch.now()
	const conditions: (() => boolean)[] = []
	let clipEnded = false
	const acted = act(cut, item, into, step.for === undefined ? () => (clipEnded = true) : undefined)
	if (step.for !== undefined) {
		const id = cut.screenTimers.after(Math.max(step.for - into, 0), () => {
			acted.stop()
			done()
		})
		return () => {
			cut.screenTimers.cancel(id)
			acted.stop()
		}
	}
	kept.push(acted.stop)
	if (!past) {
		const { id } = acted
		// (a unit gone never ends its clip)
		if (acted.clip) conditions.push(() => clipEnded || id === undefined || !cut.stage.where(id))
		if (step.spawn !== undefined) conditions.push(() => cut.watch.landed(name))
		else if (id !== undefined) {
			if (step.path !== undefined || step.order) {
				const type = step.order ?? 'move'
				if (type === 'patrol')
					cut.log.warn('cinematic', 'a patrol is never over: a step of one with no `for` goes straight on, the unit patrolling', { unit: name })
				if (!NO_END.has(type)) {
					const target = typeof step.to === 'string' ? step.to : undefined
					conditions.push(() => cut.watch.idle(id) || (target !== undefined && cut.watch.dead(target)))
				}
			}
			if (step.kill || step.remove) conditions.push(() => cut.watch.taken(id, since))
			if (acted.fight) conditions.push(() => acted.fight!.over())
		}
	}
	return whenHolds(cut, () => conditions.every((test) => test()), done)
}

/** Starts steps one after another, so far in; `done` is told as the last ends */
function startSteps(cut: Cut, steps: readonly UnitStep[], unit: string, from: number, kept: Stop[], done: () => void): Stop {
	let next = 0
	let left = from
	let stopNow: Stop | undefined
	let stopped = false
	const go = (): void => {
		stopNow = undefined
		if (stopped) return
		if (next >= steps.length) return done()
		const step = steps[next++]
		const span = spanOf(step)
		// seeked past it: taken as over
		if (left > 0 && span > 0 && left >= span) {
			left -= span
			return go()
		}
		const into = left
		// a step that says how long it lasts takes up what is left; one that does not took none of it
		if (span > 0) left = 0
		let over = false
		const stop = startStep(cut, step, unit, into, kept, () => {
			over = true
			go()
		})
		if (!over) stopNow = stop
	}
	go()
	return () => {
		stopped = true
		stopNow?.()
	}
}

/** The sequences going now, by item: what its `ending` holds the clock on */
const sequencesOf = (cut: Cut): Map<UnitsClip, Promise<void>> => {
	const { state } = cut.lane('units')
	return (state.sequences ??= new Map()) as Map<UnitsClip, Promise<void>>
}

/** Whether the clock stands on a sequence's end until it is over */
const holdsClock = (item: UnitsClip) => !!item.steps && (item.holds ?? item.for === undefined)

/** The fields of what an item or a step does */
const doingFields: LaneField<UnitsClip>[] = [
	{
		key: 'clip',
		kind: 'clip',
		label: 'Clip',
		hint: 'A clip of the model, or a kind: idle, walk, attack, cast, channel, work, death, sleep (what the model maps it to)'
	},
	{ key: 'order', kind: 'text', label: 'Order', hint: 'move, attack, face... sent as a command', optional: true },
	{ key: 'to', kind: 'point', label: 'To', optional: true },
	{ key: 'path', kind: 'text', label: 'Along', hint: 'A path of the map, by name: the order to each of its points in turn', optional: true },
	{ key: 'hidden', kind: 'toggle', label: 'Hidden', optional: true },
	{ key: 'tint', kind: 'color', label: 'Tint', rgb: true, optional: true },
	{ key: 'flash', kind: 'color', label: 'Flash', rgb: true, optional: true },
	{ key: 'fx', kind: 'fx', label: 'Effect', optional: true },
	{ key: 'for', kind: 'seconds', label: 'For', optional: true },
	// the director's (a game with `directorPack`): the game changed, for anyone's unit
	{ key: 'spawn', kind: 'text', label: 'Put down', hint: 'A unit type: the unit put down, a new one named as the item says', optional: true },
	{ key: 'owner', kind: 'number', label: 'Whose', hint: 'The player it is put down for, or given to', step: 1, min: 0, optional: true },
	{ key: 'place', kind: 'point', label: 'At', hint: 'Where it is put down, or put', optional: true },
	{ key: 'teleport', kind: 'toggle', label: 'Put there', hint: 'Put at "At" at once', optional: true },
	{ key: 'facing', kind: 'number', label: 'Facing', hint: 'Which way it faces, in radians', step: 0.05, optional: true },
	{ key: 'scale', kind: 'number', label: 'Size', step: 0.05, min: 0.05, optional: true },
	{ key: 'invulnerable', kind: 'toggle', label: 'Invulnerable', optional: true },
	{ key: 'kill', kind: 'toggle', label: 'Killed', optional: true },
	// a fight with a fixed outcome (CN4): the fields of its object, by their paths
	{ key: 'fight.target', kind: 'unit', label: 'Fights', optional: true },
	{ key: 'fight.outcome', kind: 'choice', label: 'Ends in', options: FIGHT_OUTCOMES, optional: true },
	{ key: 'fight.seconds', kind: 'seconds', label: 'Fight for', optional: true },
	{ key: 'fight.flash', kind: 'color', label: 'Hurt flash', rgb: true, optional: true },
	{ key: 'remove', kind: 'toggle', label: 'Taken away', optional: true }
]

const FIELD_GROUPS = {
	Colours: ['tint', 'flash'],
	Director: ['spawn', 'owner', 'place', 'teleport', 'facing', 'scale', 'invulnerable', 'kill', 'remove'],
	Fight: ['fight.target', 'fight.outcome', 'fight.seconds', 'fight.flash']
}

/** The fields of a step: whose it is (the sequence's where it names none), what it does, and what goes with it */
const stepFields = (): readonly LaneField[] =>
	groupFields(
		[
			{ key: 'unit', kind: 'unit', label: 'Unit', hint: 'The sequence’s where it names none', optional: true },
			...doingFields.map((field) => ({ ...field, optional: true })),
			{
				key: 'together',
				kind: 'steps',
				label: 'Together',
				hint: 'These start at once; the step is over when all are',
				optional: true,
				fields: stepFields
			}
		],
		FIELD_GROUPS
	) as readonly LaneField[]

export const unitsLane = defineLane<UnitsClip>({
	kind: 'units',
	name: 'Units',
	// what lasts says so (`for`); a model's clip's length the screen does not know ahead: the cut takes it to be going a while.
	// A sequence that holds the clock stands on what its steps say they last
	length: (item) => item.for ?? (holdsClock(item) ? spanOf(item) : item.fight?.seconds),
	read(item, what) {
		const raw = item as unknown as UnitsClip
		const out: UnitsClip = { ...raw, ...readDoing(raw, what), unit: text(item.unit, `${what}.unit`) }
		if (item.holds !== undefined) out.holds = bool(item.holds, `${what}.holds`)
		if (item.steps) {
			const also = DOES.find((key) => raw[key] !== undefined)
			if (also) throw new Error(`${what} has steps: its ${String(also)} goes in one of them`)
		}
		return out
	},
	run(cut, item, from) {
		if (!item.steps) return act(cut, item, from).stop
		const kept: Stop[] = []
		const sequences = sequencesOf(cut)
		let stop: Stop = () => {}
		let finish = () => {}
		const ended = new Promise<void>((resolve) => (finish = resolve))
		sequences.set(item, ended)
		stop = startSteps(cut, item.steps, item.unit, from, kept, finish)
		return {
			ended,
			stop: () => {
				stop()
				for (const each of kept) each()
				sequences.delete(item)
				finish()
			}
		}
	},
	// the clock stands on the end of a sequence that holds it, until its last step ends
	ending(cut, item) {
		return holdsClock(item) ? sequencesOf(cut).get(item) : undefined
	},
	editor: {
		// a unit does one thing at a time; two units, two things
		slot: (item) => item.unit,
		hint: 'Units of the map, by name: a clip of their model played, an order sent (go there, face that way), hidden, tinted, flashed, an effect on them',
		color: '#6cbf6c',
		icon: 'unit',
		fields: groupFields(
			[
				{ key: 'unit', kind: 'unit', label: 'Unit' },
				{
					key: 'steps',
					kind: 'steps',
					label: 'Steps',
					hint: 'A sequence: each step starts as the one before ends (an order’s end, a clip’s end, its For)',
					optional: true,
					fields: stepFields
				},
				{
					key: 'holds',
					kind: 'toggle',
					label: 'Holds the clock',
					hint: 'The clock stands on its end until the last step ends: so with no For',
					optional: true,
					when: (item: UnitsClip) => !!item.steps
				},
				// a sequence's say what it does in its steps
				...doingFields.map((field) => (field.key === 'for' ? field : { ...field, when: (item: UnitsClip) => !item.steps }))
			],
			FIELD_GROUPS
		),
		label: (item) =>
			`${item.unit}: ${
				item.steps
					? `${item.steps.length} step${item.steps.length === 1 ? '' : 's'}`
					: item.spawn
						? `put down (${item.spawn})`
						: item.fight
							? `fights ${item.fight.target} (${item.fight.outcome})`
							: (item.clip ??
								(item.path ? `along ${item.path}` : undefined) ??
								item.order ??
								item.fx ??
								(item.kill
									? 'killed'
									: item.remove
										? 'taken away'
										: item.teleport
											? 'put elsewhere'
											: item.hidden
												? 'hidden'
												: item.tint
													? 'tinted'
													: ''))
			}`
	}
})
