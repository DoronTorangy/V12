/**
 * What the Dreadmarrow's computer does that no other has to: it spends the dead before the living.
 *
 * - who got up is a squad of its own, ahead of the host: at whoever the host fights, or straight at the enemy when there is nothing else,
 *   because they rot either way. With a Grave Furnace at home they wait there and set out with the host
 * - a strike comes from two sides: the quickest part of the host walks round, waits out of sight, and goes in once the host is there
 * - where many fell, a Bonewright is sent to stand among them
 */
import { type EntityState, exactMath, type Vec2 } from '@v12-engine/engine'
import { type AiModuleDef, type Brain, defineModule, plural, where } from '@v12-engine/engine/ai'
import { DEAD } from '../dead/rule'
import { GENERAL, HOST } from './general'
import { isRisen } from './plan'

const RISEN = 'risen'
const FLANK = 'flank'
/** How far to the side of what is struck the others come from, how near the host has to be for them to go in, how long they wait at most */
const ASIDE = 28
const TOGETHER = 32
const PATIENCE = 45
/** How many the host has to be to spare some, and the part it spares */
const ENOUGH = 11
const PART = 0.3
/** How far off it still walks round */
const FAR = 48
/** How near the enemy one falls to be a body somebody could raise, and seconds it is worth going for */
const WORTH = 12
const REACH = 7

const far = (a: Vec2, b: Vec2) => exactMath.hypot(a.x - b.x, a.z - b.z)

export const graves = (): AiModuleDef =>
	defineModule({
		id: 'folk.graves',
		make(ai: Brain) {
			/** Where theirs fell, as far as it saw: who was hurt before its eyes and is not there any more */
			let bodies: { at: Vec2; tick: number }[] = []
			let seen = new Map<number, { at: Vec2; share: number }>()
			let waits: { at: Vec2; side: Vec2; since: number; in?: true } | undefined
			const seconds = (tick: number) => (ai.tick - tick) / ai.session.tickRate

			function watch(): void {
				const now = new Map<number, { at: Vec2; share: number }>()
				for (const one of ai.view.hostile.alive()) {
					if (ai.view.def(one).kind !== 'unit' || isRisen(one)) continue
					now.set(one.id, { at: { x: one.x, z: one.z }, share: one.health / ai.view.strength.statsOf(one).health })
				}
				for (const [id, was] of seen)
					if (!now.has(id) && was.share < 0.5 && ai.knowledge.map.sinceLooked(was.at) < 2) bodies.push({ at: was.at, tick: ai.tick })
				seen = now
				bodies = bodies.filter((one) => seconds(one.tick) < WORTH)
			}

			/** The dead go first */
			function spend(): void {
				const { mine, hostile } = ai.view
				const all = mine.units().where(isRisen)
				if (!all.length) return
				// (nobody saves one of them: hurt, it goes on until it falls)
				const squad = ai.squads.named(RISEN) ?? ai.squads.make(RISEN, all, { retreatAt: false, regroupWhen: false, micro: false })
				const fresh = all.filter((one) => ai.squads.squadOf(one) !== squad)
				if (fresh.length) squad.add(fresh, 'got up')
				const middle = squad.centre()
				if (!middle) return
				const { errand, at } = ai.module(GENERAL)!.memory
				const host = ai.squads.named(HOST)?.centre()
				const awake = hostile.alive().where((one, def) => !one.asleep && (!!def.attacks?.length || def.kind === 'building'))
				const foe = awake.near(middle, 16).nearest(middle) ?? (host && awake.near(host, 18).nearest(host))
				const furnace = mine.ofType('gravefurnace').finished().nearest(middle)
				const base = ai.knowledge.enemy.bases().find((one) => !one.gone)?.at ?? ai.options.enemyBases?.[0]
				const goal = foe ?? (errand === 'strike' || errand === 'hunt' || errand === 'defend' ? at : furnace ? undefined : base)
				if (goal) {
					const told = squad.current?.data.at as Vec2 | undefined
					if (squad.idle || !told || far(told, goal) > 9) squad.attackMove({ x: goal.x, z: goal.z })
				} else if (furnace && far(middle, furnace) > DEAD.ground.furnace * 0.6 && squad.current?.kind !== 'defend') squad.defend(furnace, 8)
			}

			/** Round the side while the host walks up the middle */
			function flank(): void {
				const { errand, at } = ai.module(GENERAL)!.memory
				const host = ai.squads.named(HOST)
				const squad = ai.squads.named(FLANK)
				const middle = host?.centre()
				if (squad) {
					if (errand !== 'strike' || !middle || !at || !waits) {
						waits = undefined
						return squad.disband('the strike is over')
					}
					const there = far(middle, at) < TOGETHER || (far(squad.centre() ?? middle, waits.side) < 9 && seconds(waits.since) > PATIENCE)
					if (!waits.in && there) {
						waits.in = true
						squad.attack(waits.at)
						ai.decide(`${plural(squad.length)} go in from the side at ${where(waits.at)}`, { kind: 'army' })
					} else if (waits.in && squad.idle) squad.disband('back to the host')
					return
				}
				if (errand !== 'strike' || !host || !at || !middle || host.length < ENOUGH || far(middle, at) < FAR || (waits && far(waits.at, at) < 8))
					return
				const quick = (one: EntityState) => ai.view.strength.statsOf(one).moveSpeed
				const some = host
					.units()
					.filter((one) => !['hero', 'siege', 'caster'].some((role) => ai.view.hasRole(one, role) || ai.view.def(one).tags?.includes(role)))
					.sort((a, b) => quick(b) - quick(a) || a.id - b.id)
					.slice(0, Math.floor(host.length * PART))
				if (some.length < 3) return
				const long = far(middle, at)
				const [dx, dz] = [(at.x - middle.x) / long, (at.z - middle.z) / long]
				const { width, depth } = ai.session.terrain
				const inside = (spot: Vec2) => ({ x: Math.min(Math.max(spot.x, 8), width - 8), z: Math.min(Math.max(spot.z, 8), depth - 8) })
				const sides = [1, -1].map((way) => inside({ x: at.x - dz * ASIDE * way - dx * 8, z: at.z + dx * ASIDE * way - dz * 8 }))
				// (the side that is farther from the edge of the map, and from what they are known to have there)
				const open = (spot: Vec2) => far(spot, at) - ai.view.threat.at(spot, { remembered: true }).enemy / 30
				const side = open(sides[0]) >= open(sides[1]) ? sides[0] : sides[1]
				waits = { at: { x: at.x, z: at.z }, side, since: ai.tick }
				ai.squads.make(FLANK, some, { retreatAt: 0.2 }).move(side)
				ai.decide(`${plural(some.length)} go round by ${where(side)}`, { kind: 'army' })
			}

			/** A Bonewright to where the most lie */
			function gather(): void {
				if (bodies.length < 2) return
				const cost = Number(ai.registry.ability('rouse').manaCost)
				const { errand } = ai.module(GENERAL)!.memory
				if (errand === 'withdraw') return
				const free = ai.view.mine
					.ofType('bonewright')
					.filter((one) => (one.mana ?? 0) >= cost && !!one.own?.abilities?.some(({ id, cooldown }) => id === 'rouse' && cooldown <= 0))
				for (const one of free.slice(0, 2)) {
					const around = (at: Vec2) => bodies.filter((body) => far(body.at, at) < REACH).length
					if (around(one)) continue
					const best = bodies
						.filter((body) => far(body.at, one) < 20)
						.sort((a, b) => around(b.at) - around(a.at) || far(a.at, one) - far(b.at, one))[0]
					if (best && around(best.at) > 1) ai.send({ type: 'order', entities: [one.id], order: { type: 'move', point: best.at } })
				}
			}

			return {
				id: 'folk.graves',
				phase: 'decide',
				after: [GENERAL.id],
				before: ['squads', 'micro'],
				think() {
					watch()
					spend()
					flank()
					gather()
				}
			}
		}
	})
