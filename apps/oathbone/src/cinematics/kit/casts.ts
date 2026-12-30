/**
 * An ability of the game's cast in a film: what gathers in the hands, what goes off, what flies, where it lands and what it leaves, drawn by the very
 * style the game draws it with (`wildsSpell`), told by the ability's own rules how long each takes; and what it does to whom it hits
 */
import type { FxHandle, FxPlay, MissileSight, SpellStyle } from '@v12-engine/client'
import type { AbilityDef, EffectDef, Vec2 } from '@v12-engine/engine'
import { wildsSpell } from 'folk/view'
import { soundsOfSpell } from '../../look/sounds'
import type { Actor } from './actor'
import type { Film } from './film'
import { ruleOf, spellOf } from './looks'
import { blowOf, hurt, lookFx, middleOf } from './strikes'
import { chance, clamp } from './sums'

/** How an ability is cast, where its own rules do not say */
export interface CastHow {
	/** Whom it hits: the foes in its way or its reach when left out; `[]` for nobody */
	hits?: readonly Actor[]
	/** Who of them dies of it, or all of them */
	kills?: boolean | readonly Actor[]
	/** The clip it is cast with, in place of its own; false for none */
	clip?: string | false
	/** Seconds it gathers before it goes off: its cast time when left out, half a second at least */
	gathers?: number
	/** Seconds what it leaves behind lasts (a zone, what somebody wears of it): as long as in the game when left out */
	seconds?: number
	/** What they do after it */
	then?: string
	/** The caster does not turn to it */
	stands?: boolean
}

/** One thing an ability sends: where it is so many seconds after it left, till it is there */
export interface Flight {
	leaves: number
	arrives: number
	radius: number
	at(gone: number): { x: number; z: number; heading: number; arc?: number }
	/** What happens where it arrives, and whom it hits on its way */
	ends?: { x: number; z: number; target?: Actor }
}
type Any = EffectDef & Record<string, unknown>
const number = (value: unknown, otherwise: number) => (typeof value === 'number' ? value : otherwise)
/** All the effects of an ability, each before those it holds */
const within = (effects: readonly EffectDef[] | undefined): Any[] =>
	(effects ?? []).flatMap((effect) => {
		const each = effect as Any
		return [each, ...within(each.effects as EffectDef[] | undefined), ...within((each.missile as { effects?: EffectDef[] } | undefined)?.effects)]
	})

/** One casts an ability: `Film.cast`. `when` it goes off, in the film's seconds */
export function castSpell(
	film: Film,
	who: Actor,
	ability: string,
	aim: Vec2 | Actor,
	when: number,
	how: CastHow = {}
): { begins: number; lands: number } {
	const [look, rule] = [spellOf(ability), ruleOf(ability)]
	if (!look || !rule) {
		film.notes.push({ at: when, note: `there is no ability "${ability}"` })
		return { begins: when, lands: when }
	}
	const target = 'acting' in aim ? aim : undefined
	const place = (world: number): Vec2 => (target ? target.place(world) : (aim as Vec2))
	const off = film.world(when)
	const winds = how.gathers ?? Math.max(number(rule.castTime, 0), 0.5)
	const begins = off - winds

	// the caster: the clip's mark falls where it goes off
	const named = look.cast?.clip
	const clip = how.clip ?? (typeof named === 'string' ? named : named?.[0])
	if (clip) {
		const { hit } = blowOf(who, clip)
		const rate = clamp(hit / winds, 0.6, 1.6)
		const before = who.playing(off - hit / rate)
		who.play(off - hit / rate, clip, { rate, then: how.then ?? (before?.loop ? who.clipOf(before.clip) : 'Idle_A'), blend: 0.18 })
	}
	if (!how.stands) film.plan(() => who !== target && who.face(begins + 0.3, place(off), 0.4))

	const flights = flightsOf(rule, who.place(off), place(off), off, target)
	const lands = flights.length
		? Math.max(...flights.map((each) => each.arrives))
		: off + Math.max(...within(rule.effects).map((each) => (each.type === 'after' ? number(each.delay, 0) : 0)), 0)
	const effects = within(rule.effects)
	const over = lands + (how.seconds ?? Math.max(0.6, ...effects.map((each) => Math.min(number(each.duration, 0), 12))))
	const sounds = soundsOfSpell(ability, who.type)
	const heard = (name: string | undefined, at: Vec2) => name && film.cut.audio.sound(name, { at })
	const size = Math.max(...effects.map((each) => number(each.radius, 0)), 0) || 2

	film.when(begins, () => heard(sounds.gathers, who.place(begins)))
	film.when(off, () => heard(sounds.cast, who.place(off)))

	// whom it hits, once everybody's places are known
	const strikes: { at: number; x: number; z: number; target?: Actor }[] = flights.flatMap((each) =>
		each.ends ? [{ at: each.arrives, ...each.ends }] : []
	)
	const wearing: { actor: Actor; from: number; buff: string }[] = []
	film.plan(() => {
		const harms = effects.some((each) => /damage|knockback|convert/.test(each.type))
		const hit = harms || how.hits ? hitBy(film, who, flights, how.hits, harms ? { off: lands, at: place(lands), size, target } : undefined) : []
		const knocks = effects.find((each) => each.type === 'knockback')
		for (const { actor, at } of hit) {
			const kill = how.kills === true || (Array.isArray(how.kills) && how.kills.includes(actor))
			strikes.push({ at, ...actor.place(at), target: actor })
			if (harms) hurt(film, actor, at, { from: who, kill, heavy: knocks ? number(knocks.distance, 2) * 0.7 : false, bloodless: !kill })
			for (const each of effects) if (each.type === 'buff') wearing.push({ actor, from: at, buff: String(each.buff) })
		}
		// (what is for its own is worn by them, or by who cast it)
		if (!harms) for (const each of effects) if (each.type === 'buff') wearing.push({ actor: target ?? who, from: off, buff: String(each.buff) })
		for (const each of effects) if (each.type === 'dash') rush(who, place(off), off, each)
	})

	film.flow(film.filmed(begins), film.filmed(over), () => {
		const style = styleFor(film)
		const zones: FxHandle[] = []
		const hands = look.cast?.fx
		let last = Number.NEGATIVE_INFINITY
		const point = (name: string) => who.prop.point?.(name)
		const past = (at: number, world: number) => last < at && world >= at && world - at < 0.35
		return {
			frame(time) {
				const world = film.world(time)
				const from = who.place(world)
				const to = place(world)
				const on = target?.prop.id
				if (past(begins, world)) {
					style.windup?.({ caster: who.prop.id, ability, x: from.x, z: from.z, aim: to, duration: winds, size }, look)
					if (hands)
						for (const at of [look.cast?.at ?? 'launch'].flat())
							if (point(at)) lookFx(film, hands, { on: who.prop.id, point: at, params: { time: winds } })
				}
				if (past(off, world)) {
					const spot = rule.effects.some((each) => each.type === 'missile' || each.type === 'abreast' || each.type === 'dash') ? from : to
					style.cast?.({ caster: who.prop.id, ability, ...spot, x: spot.x, z: spot.z, size, target: on } as never, look)
					if (look.fx) zones.push(...[film.fx(look.fx, { on: who.prop.id })].filter((each) => !!each))
				}
				for (const strike of strikes)
					if (past(strike.at, world)) {
						style.strike?.({ caster: who.prop.id, ability, x: strike.x, z: strike.z, target: strike.target?.prop.id }, look)
						heard(sounds.lands, strike)
					}
				if (last < lands && world >= lands && world < over)
					for (const effect of effects) {
						if (effect.type !== 'zone') continue
						const fx = look.effects?.zone?.fx
						const played = fx && film.fx(fx, { at: place(lands), rotation: Math.atan2(to.x - from.x, to.z - from.z) })
						if (played) zones.push(played)
					}
				style.missiles?.(
					flights.flatMap((each, id): MissileSight[] => {
						if (world < each.leaves || world >= each.arrives) return []
						const gone = world - each.leaves
						const progress = gone / Math.max(each.arrives - each.leaves, 1e-3)
						return [{ id, ability, caster: who.prop.id, radius: each.radius, progress, visual: look, ...each.at(gone) }]
					})
				)
				style.auras?.(
					wearing.flatMap(({ actor, from: since, buff }) => {
						const worn = spellOf(buff)
						if (!worn || world < since || world >= over) return []
						return [{ id: actor.prop.id, buff, ...middleOf(film, actor, world, 0), height: actor.tall, radius: actor.round, visual: worn }]
					})
				)
				style.update?.(world - Math.max(last, begins))
				last = world
			},
			end() {
				style.dispose?.()
				for (const zone of zones) zone.stop()
			}
		}
	})
	return { begins: film.filmed(begins), lands: film.filmed(lands) }
}

/** The game's own drawing of its abilities, told of a film's people in the place of its units */
function styleFor(film: Film): SpellStyle {
	const context = {
		fx: { play: (name: string, play: FxPlay) => film.fx(name, play) ?? NOTHING },
		terrain: { heightAt: (x: number, z: number) => film.ground(x, z) },
		kit: {
			optional: () => ({ point: (id: number, name: string) => film.actors.find((each) => each.prop.id === id)?.prop.point?.(name) }),
			// (whoever is held is held for as long as the film has it so)
			state: { get: () => ({ owner: 0 }) }
		}
	}
	return wildsSpell(context as unknown as Parameters<typeof wildsSpell>[0])
}
/** Where the game plays an effect that this one has not */
const NOTHING = { move: () => undefined, stop: () => undefined } as unknown as FxHandle

/** What an ability sends, and how each flies: as its rules say */
export function flightsOf(rule: AbilityDef, from: Vec2, to: Vec2, off: number, target?: Actor): Flight[] {
	const long = Math.hypot(to.x - from.x, to.z - from.z)
	const way = long > 0.01 ? { x: (to.x - from.x) / long, z: (to.z - from.z) / long } : { x: 0, z: 1 }
	const heading = Math.atan2(way.x, way.z)
	const straight = (effect: Any, start: Vec2, leaves: number): Flight => {
		const arc = effect.arc as { height?: number; time?: number } | undefined
		const speed = number(effect.speed, 12)
		const radius = number(effect.radius, 0.5)
		if (arc || effect.toPoint) {
			const takes = arc?.time ?? long / speed
			return {
				leaves,
				arrives: leaves + takes,
				radius,
				at: (gone) => {
					const t = gone / takes
					return { x: start.x + (to.x - start.x) * t, z: start.z + (to.z - start.z) * t, heading, arc: 4 * number(arc?.height, 2) * t * (1 - t) }
				},
				ends: { ...to }
			}
		}
		if (effect.homing && target) {
			const arrives = leaves + long / speed
			return {
				leaves,
				arrives,
				radius,
				at: (gone) => {
					const goal = target.place(leaves + gone)
					const t = gone / Math.max(arrives - leaves, 1e-3)
					return { x: start.x + (goal.x - start.x) * t, z: start.z + (goal.z - start.z) * t, heading: Math.atan2(goal.x - start.x, goal.z - start.z) }
				},
				ends: { ...to, target }
			}
		}
		const far = number(effect.distance, long)
		return {
			leaves,
			arrives: leaves + far / speed,
			radius,
			at: (gone) => ({ x: start.x + way.x * speed * gone, z: start.z + way.z * speed * gone, heading })
		}
	}
	return (rule.effects as Any[]).flatMap((effect): Flight[] => {
		const count = number(effect.count, 1)
		if (effect.type === 'missile') return [straight(effect, from, off + number(effect.delay, 0))]
		if (effect.type === 'abreast')
			return Array.from({ length: count }, (_, i) => {
				const aside = (i - (count - 1) / 2) * number(effect.gap, 1)
				return straight(effect.missile as Any, { x: from.x - way.x * 2 + way.z * aside, z: from.z - way.z * 2 - way.x * aside }, off)
			})
		if (effect.type !== 'barrage') return []
		return Array.from({ length: count }, (_, i): Flight => {
			const [turned, out] = [chance(i * 3 + 1) * 2 * Math.PI, Math.sqrt(chance(i * 5 + 2)) * number(effect.radius, 3)]
			const goal = { x: to.x + Math.sin(turned) * out, z: to.z + Math.cos(turned) * out }
			const leaves = off + i * number(effect.every, 0.1)
			return {
				leaves,
				arrives: leaves + 0.9,
				radius: 1.7,
				at: (gone) => {
					const t = gone / 0.9
					return {
						x: from.x + (goal.x - from.x) * t,
						z: from.z + (goal.z - from.z) * t,
						heading: Math.atan2(goal.x - from.x, goal.z - from.z),
						arc: 20 * t * (1 - t)
					}
				},
				ends: goal
			}
		})
	})
}

/** Whom an ability hits and when: those named, or the foes on the way of what it sent and within its reach where it lands */
function hitBy(
	film: Film,
	who: Actor,
	flights: readonly Flight[],
	named: readonly Actor[] | undefined,
	area: { off: number; at: Vec2; size: number; target?: Actor } | undefined
): { actor: Actor; at: number }[] {
	const all = named ?? film.actors.filter((each) => each !== who && each.look && film.foes(who, each))
	const hit: { actor: Actor; at: number }[] = []
	for (const actor of all) {
		const alive = (at: number) => actor.seen(at) && !actor.down(at)
		let first: number | undefined
		for (const flight of flights) {
			if (flight.ends) {
				const { x, z } = actor.place(flight.arrives)
				const on = flight.ends.target ? flight.ends.target === actor : Math.hypot(x - flight.ends.x, z - flight.ends.z) < flight.radius + actor.round
				if (on && alive(flight.arrives)) first = Math.min(first ?? Infinity, flight.arrives)
				continue
			}
			for (let at = flight.leaves; at < flight.arrives; at += 0.04) {
				const [one, other] = [flight.at(at - flight.leaves), actor.place(at)]
				if (Math.hypot(one.x - other.x, one.z - other.z) > flight.radius + actor.round || !alive(at)) continue
				first = Math.min(first ?? Infinity, at)
				break
			}
		}
		if (first === undefined && area && (named || !flights.length)) {
			const { x, z } = actor.place(area.off)
			const on = area.target ? area.target === actor : Math.hypot(x - area.at.x, z - area.at.z) < area.size + actor.round
			if ((named || on) && alive(area.off)) first = area.off
		}
		if (first !== undefined) hit.push({ actor, at: first })
	}
	return hit
}

/** The caster goes with it: along the ground, or over it in a leap */
function rush(who: Actor, to: Vec2, off: number, effect: Any): void {
	const from = who.place(off)
	const long = Math.hypot(to.x - from.x, to.z - from.z)
	const far = Math.min(number(effect.distance, long), long)
	if (far < 0.1) return
	const takes = far / number(effect.speed, 14)
	who.shift(off + takes, { x: from.x + ((to.x - from.x) / long) * far, z: from.z + ((to.z - from.z) / long) * far }, takes, 'steady')
	if (effect.leap) who.lift(off + takes / 2, 2.2, takes / 2, 'out').lift(off + takes, 0, takes / 2, 'in')
}
