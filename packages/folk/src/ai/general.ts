/**
 * The army of the computer player: one host that stays together, a reserve that gathers at home and joins it in one body, and (for a race
 * that is quick enough) a few raiders. The host is always on one errand, and changes it for a reason:
 *
 * - `muster`: it stands before its home, on the side the enemy comes from
 * - `hunt`: it takes a camp near by, for gold and for what its heroes learn
 * - `strike`: it goes for the enemy, when it is large enough and stronger than what it knows of theirs; what it razed, it goes on from
 * - `defend`: it is where an enemy is at its own
 * - `withdraw`: it leaves a fight that it is losing, all together, and does not turn round on the way
 *
 * How its squads fight once they do is the engine's micro (`micro()`), as `index.ts` sets it
 */
import { type EntityState, exactMath, type Vec2 } from '@v12-engine/engine'
import { type AiModule, type AiModuleDef, type Brain, defineModule, moduleKey, plural, type Squad, type UnitSet, where } from '@v12-engine/engine/ai'
import type { Race } from '../roster'
import { isRisen, type RacePlan } from './plan'
import { fullHealth, gate, raidOn, STEWARD } from './steward'

/** How bold it is and how well it keeps at it: what a difficulty changes (`AiSettings.folk`) */
export interface Temper {
	/** Times the supply of soldiers an opening strikes with */
	patience: number
	/** The odds it wants before it goes, those it leaves a fight under, those it goes on at after a won one */
	strikeAt: number
	leaveUnder: number
	pressAt: number
	/** Whether it raids, hunts camps and calls its workers to arms */
	raids: boolean
	hunts: boolean
	arms: boolean
}
export const TEMPER: Temper = { patience: 1, strikeAt: 0.6, leaveUnder: 0.3, pressAt: 0.5, raids: true, hunts: true, arms: true }

export type Errand = 'muster' | 'hunt' | 'strike' | 'defend' | 'withdraw'
interface Memory {
	errand: Errand
	since: number
	at?: Vec2
	/** Looks in a row at which it was losing */
	losing: number
	/** When it last came home from a strike, and how many it sent */
	struck?: number
	strikes: number
	raided?: number
	/** What beat its last strike, and when: it does not go against as much again with as little */
	beaten?: { by: number; at: number }
	/** The strongest it met in the defence it is at */
	held: number
}
export interface General extends AiModule {
	readonly memory: Memory
}
export const GENERAL = moduleKey<General>('folk.general')

export const HOST = 'host'
const RESERVE = 'reserve'
const RAIDERS = 'raiders'
const ARMS = 'arms'

/** How far round its middle a squad's fight reaches, how near its home a host is at home */
const FIGHT = 17
const HOME = 30
/** How many make a reserve worth sending after the host, how near that has to be for one to walk to it alone */
const BODY = 5
const NEAR = 24
/** Seconds between two raids, and between two camps */
const RAID_EVERY = 70
/** How whole it goes out, and how many seconds it waits at home to be */
const REST = 0.75
const REST_FOR = 45
/** How strong it takes an enemy to be that it has not seen of late: this part of what it has itself */
const UNSEEN = 0.65
const SEEN_FOR = 100
/** For how many seconds what beat it counts as there still */
const REMEMBERED = 200
/** Seconds for which a place seen to be empty is taken to be so still */
const EMPTY = 300
/** How whole every hero has to be to go for a camp, and how much more supply than the camp's level goes there */
const HALE = 0.7
const EDGE = 1.5
/** The part of all its soldiers that have to be with the host before it goes: the rest are on their way, or being mended */
const TOGETHER = 0.75
/** A defence is over all this ground: whoever moves about on it is not run after from one end to the other */
const GROUND = 15
/** What a defence has to have beaten, beside its own strength, for the host to go straight for the enemy after it */
const BEATEN = 0.45

/** Gold lying by at which soldiers are soon replaced, and how much bolder that makes it with its supply full: whoever is ahead ends the game */
const RICH = 1000
const BOLDER = 0.5
/** The part of all the supply there is that counts as full */
const FULL = 0.85

const far = (a: Vec2, b: Vec2) => exactMath.hypot(a.x - b.x, a.z - b.z)

export const general = (_race: Race, plan: RacePlan, temper: (ai: Brain) => Temper): AiModuleDef =>
	defineModule({
		id: GENERAL.id,
		make(ai): General {
			const memory: Memory = { errand: 'muster', since: 0, losing: 0, strikes: 0, held: 0 }
			const seconds = (tick: number | undefined) => (tick === undefined ? Infinity : (ai.tick - tick) / ai.session.tickRate)
			const strength = (units: UnitSet | readonly EntityState[]) => ai.view.strength.sum(units)
			/** The chance of so much against so much, as the engine reckons it */
			const chance = (mine: number, theirs: number) => (mine <= 0 ? 0 : (mine * mine) / (mine * mine + theirs * theirs))
			const supplyOf = (units: Iterable<EntityState>) => {
				let sum = 0
				for (const unit of units) sum += Number(ai.view.def(unit).supply ?? 0)
				return sum
			}

			/** Whether it has all the army it can have, and the gold for the next one */
			const ahead = () => {
				const { supplyUsed, resources } = ai.view.me
				return supplyUsed >= ai.registry.settings.supply.max * FULL && resources.gold > RICH
			}
			/** Everyone who fights and is not at the trees; its soldiers are those of them who will still be there in a minute (`graves.ts`) */
			const fighters = () => ai.view.mine.fighters().where((unit) => unit.own?.order !== 'harvest')
			const soldiers = () => fighters().where((unit) => !isRisen(unit))
			/** The enemies in a fight at a place: who is there and awake, and towers */
			const foesAt = (at: Vec2) =>
				ai.view.hostile
					.alive()
					.near(at, FIGHT)
					.where((one, def) => !one.asleep && !!def.attacks?.length)

			/** What it takes their army to be: what it saw of late, and never less than a part of its own where it saw little */
			function theirArmy(mine: number): number {
				let seen = 0
				for (const army of ai.knowledge.enemy.armySeen(SEEN_FOR)) seen = Math.max(seen, army.strength)
				const beaten = memory.beaten && seconds(memory.beaten.at) < REMEMBERED ? memory.beaten.by : 0
				return Math.max(seen, beaten, mine * UNSEEN)
			}

			/** What of theirs to go for: a vein they have just taken before their home, the nearest of those alike */
			function target(from: Vec2): Vec2 | undefined {
				let best: { at: Vec2; worth: number } | undefined
				for (const base of ai.knowledge.enemy.bases()) {
					if (base.gone) continue
					const worth = far(from, base.at) + (base.hall ? 0 : 40) + (base.expansion ? -25 : 0)
					// (what still stands of it, not its middle: a hall that fell leaves the rest of a town about)
					const stands = base.structures.filter((one) => one.gone === undefined).sort((a, b) => far(from, a.at) - far(from, b.at))
					const at = far(from, base.at) < FIGHT ? stands[0].at : base.at
					if (!best || worth < best.worth) best = { at, worth }
				}
				if (best) return best.at
				// nothing known: where they began, unless it was just seen to be empty (who looks for the rest of them: `search.ts`)
				return ai.options.enemyBases?.find((start) => ai.knowledge.map.sinceLooked(start) > EMPTY)
			}

			/** The nearest camp the host can take without paying for it */
			function camp(host: Squad): Vec2 | undefined {
				const home = ai.view.home()
				const heroes = host.units().heroes()
				// (nobody leads a hurt hero from one camp to the next: whoever falls there is gone for a minute and pays for it)
				if (!home || !heroes.length || heroes.some((hero) => hero.health < fullHealth(ai, hero) * HALE)) return undefined
				const mine = host.strength()
				let best: { at: Vec2; away: number } | undefined
				for (const one of ai.view.camps()) {
					const away = far(home, one)
					if (one.cleared || away > 75 || (best && best.away < away)) continue
					// (a camp's level is the supply of who is in it: they stand and fall as soldiers do)
					if (supplyOf(host.units()) < one.level * EDGE || mine <= 0) continue
					best = { at: { x: one.x, z: one.z }, away }
				}
				return best?.at
			}

			const rally = () => gate(ai) ?? ai.view.home()

			function go(host: Squad, errand: Errand, at: Vec2, why: string): void {
				if (memory.errand === errand && memory.at && far(memory.at, at) < 6 && !host.idle) return
				Object.assign(memory, { errand, at: { x: at.x, z: at.z }, since: ai.tick, losing: 0 })
				if (errand === 'defend' || errand === 'muster') host.defend(at, errand === 'defend' ? 18 : 12)
				else if (errand === 'withdraw') host.retreat(at, why)
				else if (errand === 'hunt') host.creep(at)
				else host.attack(at)
				ai.decide(`${errand} at ${where(at)} with ${plural(host.length)}: ${why}`, { kind: 'army' })
			}

			/** Whether the host is losing the fight it is in, twice in a row */
			function losing(host: Squad): boolean {
				const at = host.centre()
				if (!at) return false
				const foes = foesAt(at)
				if (!foes.some((foe) => host.units().some((unit) => far(unit, foe) < 9))) {
					memory.losing = 0
					return false
				}
				const odds = ai.view.strength.odds(fighters().near(at, FIGHT), foes)
				memory.losing = odds < temper(ai).leaveUnder * (ahead() ? BOLDER : 1) ? memory.losing + 1 : 0
				return memory.losing >= 2
			}

			/** Who is new goes to the host where it is near, else to the reserve; the reserve follows once it is a body */
			function enlist(host: Squad | undefined): Squad | undefined {
				// (whoever is in a squad is spoken for: one of these, or one that a mission's own module made)
				const taken = new Set([...ai.squads.all().units()].map(({ id }) => id))
				const free = soldiers().where((unit) => !taken.has(unit.id))
				const home = rally()
				if (!host) {
					const all = [...free, ...(ai.squads.named(RESERVE)?.units() ?? [])]
					if (!all.length) return undefined
					return ai.squads.make(HOST, all, { retreatAt: false })
				}
				const middle = host.centre()
				const beside = free.filter((unit) => !!middle && far(unit, middle) < NEAR)
				if (beside.length) host.add(beside, 'joined')
				const rest = free.filter((unit) => !beside.includes(unit))
				let reserve = ai.squads.named(RESERVE)
				if (rest.length && home) {
					if (reserve) reserve.add(rest, 'trained')
					else reserve = ai.squads.make(RESERVE, rest, { retreatAt: false })
					if (reserve.idle) reserve.defend(home, 12)
				}
				const gathered = reserve?.centre()
				if (reserve && gathered && middle) {
					if (far(gathered, middle) < NEAR) host.add(reserve.units(), 'joined')
					else if (reserve.length >= BODY && memory.errand === 'strike' && reserve.current?.kind !== 'attack') reserve.attack(middle)
					else if (reserve.current?.kind === 'attack' && memory.errand !== 'strike' && home) reserve.defend(home, 12)
				}
				return host
			}

			/** How whole the host is, 0 to 1 */
			function whole(host: Squad): number {
				let [left, all] = [0, 0]
				for (const unit of host.units()) {
					left += unit.health
					all += fullHealth(ai, unit)
				}
				return all ? left / all : 0
			}

			/** An enemy at one of its own: the host goes there, unless it is about to win more than it loses. Gives whether that settles it */
			function defend(host: Squad): boolean {
				const raid = raidOn(ai)
				const middle = host.centre()
				if (!raid || !middle) return false
				const at = raid.intruders.nearest(middle)!
				const strong = host.strength()
				const guards = strength(ai.view.mine.where((_, def) => !!def.attacks?.length && !def.harvester).near(at, 20))
				const away = far(middle, at) > HOME
				// a few at the gate are for the towers and the reserve; an army is worth its own only when the host is nearly there
				const [few, there] = [raid.strength < guards || raid.strength < strong * 0.2, !!memory.at && far(middle, memory.at) < 26]
				if (memory.errand === 'strike' && away && (few || there)) return false
				if (memory.errand === 'withdraw' && away) return false
				if (memory.errand !== 'defend') memory.held = 0
				memory.held = Math.max(memory.held, raid.strength)
				if (memory.errand === 'defend' && memory.at && far(memory.at, at) < GROUND && !host.idle) return true
				go(host, 'defend', { x: at.x, z: at.z }, `${plural(raid.intruders.length)} of theirs at its own`)
				return true
			}

			/** The workers take up arms while the enemy at home is few enough for them to tip it, and go back to work after */
			function arms(): void {
				const raid = raidOn(ai)
				const squad = ai.squads.named(ARMS)
				const home = ai.view.home()
				const near = raid && home && far(raid.base.at, home) < 10 ? raid : undefined
				const mine = near ? strength(fighters().near(near.base.at, 30)) : 0
				const needed = !!near && temper(ai).arms && near.intruders.length > 2 && near.strength > mine * 1.1 && near.strength < mine + 500
				if (needed && !squad) {
					const workers = ai.view.mine
						.workers()
						.near(near.base.at, 26)
						.filter((one) => !one.own?.hidden && one.own?.order !== 'build')
					const called = workers.slice(0, Math.ceil(workers.length * 0.7))
					if (called.length < 3) return
					ai.squads.make(ARMS, called, { retreatAt: false, micro: false }).defend(near.intruders.nearest(near.base.at)!, 14)
					ai.decide(`calls ${plural(called.length)} from work to arms`, { kind: 'army' })
				} else if (squad && (!near || (!needed && near.strength < mine * 0.7))) squad.disband('back to work')
			}

			/** The quickest few go for workers while the enemy's army is known to be somewhere else */
			function raid(host: Squad): void {
				const squad = ai.squads.named(RAIDERS)
				if (squad) {
					if (squad.idle) squad.disband('home from its raid')
					return
				}
				if (!plan.raiders || !temper(ai).raids || memory.errand === 'defend' || memory.errand === 'withdraw') return
				if (seconds(memory.raided) < RAID_EVERY || host.length < plan.raiders * 2 + 2 || ai.time < 210) return
				const armies = ai.knowledge.enemy.armySeen(60)
				const base = ai.knowledge.enemy
					.bases()
					.filter((one) => one.hall && !one.gone && !(memory.errand === 'strike' && memory.at && far(memory.at, one.at) < 30))
					.find(
						(one) =>
							(one.expansion || armies.length > 0) &&
							!armies.some((army) => far(army.at, one.at) < 34) &&
							ai.view.threat.at(one.at, { remembered: true }).enemy < 200
					)
				if (!base) return
				const quick = host
					.units()
					.filter((unit) => !ai.view.hasRole(unit, 'hero') && !ai.view.hasRole(unit, 'siege'))
					.sort((a, b) => speed(b) - speed(a) || a.id - b.id)
					.slice(0, plan.raiders)
				memory.raided = ai.tick
				ai.squads.make(RAIDERS, quick, { retreatAt: 0.5 }).harass(base.at, { avoid: 'army' })
				ai.decide(`raids the workers at ${where(base.at)} with ${plural(quick.length)}`, { kind: 'army' })
			}
			const speed = (unit: EntityState) => ai.view.strength.statsOf(unit).moveSpeed

			/** The next errand of a host with nothing on its mind */
			function choose(host: Squad): void {
				const { patience, strikeAt, pressAt, hunts } = temper(ai)
				const [middle, home] = [host.centre(), rally()]
				if (!middle || !home) return
				const { view } = ai
				const opening = ai.module(STEWARD)!.opening
				const [supply, mine] = [supplyOf(host.units()), host.strength()]
				const together = supply >= supplyOf(soldiers()) * TOGETHER
				const full = together && (ahead() || view.me.supplyUsed >= ai.registry.settings.supply.max * 0.92)
				// the first strike goes with what the opening says; each after it with more, and nobody waits for ever
				const enough = Math.min(opening.strikeWith * patience + memory.strikes * 7, 74)
				// hurt, it waits to be mended, but not for ever: whoever nothing mends is not waited for
				const rested = whole(host) > REST || (memory.errand === 'muster' && seconds(memory.since) > REST_FOR)
				const at = target(middle)
				// they came with what they had and lost it: now is the time to go to theirs
				const held = memory.errand === 'defend' ? memory.held : 0
				if (
					at &&
					together &&
					supply >= opening.strikeWith * 0.6 &&
					held > mine * BEATEN &&
					whole(host) > REST / 1.5 &&
					chance(mine, theirArmy(mine) * 0.6 + view.threat.at(at, { remembered: true }).enemy * 0.5) >= pressAt
				) {
					memory.strikes++
					return go(host, 'strike', at, 'what they came with is beaten')
				}
				if (at && rested && together && (supply >= enough || full)) {
					const odds = chance(mine, theirArmy(mine) + view.threat.at(at, { remembered: true }).enemy * 0.5)
					if (odds >= strikeAt * (ahead() ? 0.35 : full ? 0.6 : 1)) {
						memory.strikes++
						ai.knowledge.own.attackSent(at, host.length)
						return go(host, 'strike', at, `odds ${odds.toFixed(2)}`)
					}
				}
				const next = hunts && rested && far(middle, home) < HOME * 1.6 ? camp(host) : undefined
				if (next) return go(host, 'hunt', next, 'a camp it can take')
				if (memory.errand !== 'muster' || !memory.at || far(memory.at, home) > 6 || host.idle) go(host, 'muster', home, 'nothing better to do')
			}

			return {
				id: GENERAL.id,
				version: 1,
				phase: 'decide',
				after: ['economy'],
				before: ['squads', 'micro'],
				memory,
				think() {
					const host = enlist(ai.squads.named(HOST))
					arms()
					if (!host) return
					raid(host)
					if (defend(host)) return
					const [middle, home] = [host.centre(), rally()]
					if (!middle || !home) return
					switch (memory.errand) {
						case 'withdraw':
							if (host.idle || far(middle, home) < 14) {
								memory.struck = ai.tick
								go(host, 'muster', home, 'home again')
							}
							return
						case 'strike':
						case 'hunt':
							if (far(middle, home) > HOME * 0.8 && losing(host)) {
								if (memory.errand === 'strike') memory.beaten = { by: strength(foesAt(middle)), at: ai.tick }
								return go(host, 'withdraw', home, 'losing the fight')
							}
							if (!host.idle) return
							if (memory.errand === 'strike') {
								const next = target(middle)
								if (next && chance(host.strength(), theirArmy(host.strength())) >= temper(ai).pressAt)
									return go(host, 'strike', next, 'on to the next')
								memory.struck = ai.tick
								return go(host, 'withdraw', home, 'razed what it came for')
							}
							return choose(host)
						default:
							choose(host)
					}
				},
				save: () => structuredClone(memory),
				restore: (data) => void Object.assign(memory, data)
			}
		}
	})
