import type { Vec2 } from '@v12-engine/engine'
import { type AiModule, type Brain, defineModule, missionBrain } from '@v12-engine/engine/ai'
import { UNIT } from '../../ids'
import { homeGuard } from './harrow'

/*
 * Book II's computers (`book-two.md` T22), each a module of a `missionBrain` the mission seats and tells what it must
 * know. Each sends an order to a unit once for a thing it goes at (`going`), not again while the unit is at it:
 *
 * - **The cutters** (II.4): riders with picks dig at the nearest cut of the dyke (`cuts` told: its points); they fight
 *   a Warden who comes down to them; told `tide` (two seconds before Flood-Call's wave, `{ away }`) they ride for it,
 *   until they are told the cuts again
 * - **The blockade** (II.3): galleys each on its loop (`loops` told), turning off to a boat of the Reach's they see
 *   within reach (the boarding is the naval system's); Vey's galley keeps her loop and goes at nobody
 * - **The Spire's agents** (II.5): to the alcoves (`alcoves` told), away from who comes near, at who corners them; the
 *   one with the map (`map` told: `{ unit, exit }`) runs for the way out
 * - **The harvest** (II.7): riders at what of the Reach's stands outside every Hearth's light, buildings and people
 *   (the abduction is `abduct.ts`'s), never into the light: one who finds himself in it rides out; told `harrowCame`
 *   (`{ to }`: Tarin's riders are on them), every one of them off to it
 * - **The band** (II.9): the column is the chase's to walk; told `caught`, the riders turn and fight; told `bog`
 *   (`{ units, to }`), Brannoc and his ten ride on into it
 * - **The legion** (II.8): squares that stand, I.8's guard of a place
 */

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

/** Sends a unit at a thing once: not again while it is at the same. What it was sent at is the module's memory, as restored */
function sender(ai: Brain, memory: { going: Record<number, string> }) {
	return (unit: number, what: string, order: Parameters<Brain['send']>[0]) => {
		if (memory.going[unit] === what && ai.sentTo(unit)) return
		memory.going[unit] = what
		ai.send(order)
	}
}

/** What a module keeps between thinks, kept with a save */
function kept<T extends object>(memory: T) {
	return {
		save: () => structuredClone(memory),
		restore: (data: unknown) => Object.assign(memory, structuredClone((data ?? {}) as T)),
		inspect: () => memory as Record<string, unknown>
	}
}

// ---- II.4 the cutters

export function cutters(options: { rider: string; dyke: string; fights: number }, id = 'warden.cutters') {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory = { cuts: [] as Vec2[], away: undefined as Vec2 | undefined, going: {} as Record<number, string> }
		const send = sender(ai, memory)
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				for (const told of ai.takeTold('cuts')) {
					memory.cuts = [...(told.data as { cuts: Vec2[] }).cuts]
					memory.away = undefined
				}
				for (const told of ai.takeTold('tide')) memory.away = (told.data as { away: Vec2 }).away
				const fleeing = !!memory.away
				const foes = ai.view.enemies.units().alive()
				for (const rider of ai.view.mine.ofType(options.rider).alive().items) {
					if (fleeing) {
						send(rider.id, 'tide', { type: 'order', entities: [rider.id], order: { type: 'move', point: memory.away! } })
						continue
					}
					const near = foes.near(rider, options.fights).nearest(rider)
					if (near) {
						send(rider.id, `fight ${near.id}`, { type: 'order', entities: [rider.id], order: { type: 'attack', target: near.id } })
						continue
					}
					const cut = [...memory.cuts].sort((a, b) => distance(a, rider) - distance(b, rider))[0]
					if (!cut) continue
					const piece = ai.view.enemies.buildings().ofType(options.dyke).alive().near(cut, 4).nearest(rider)
					if (piece) {
						if (memory.going[rider.id] !== `dig ${piece.id}`) ai.decide(`cutter ${rider.id} digs at the dyke`)
						send(rider.id, `dig ${piece.id}`, { type: 'order', entities: [rider.id], order: { type: 'attack', target: piece.id } })
					} else if (distance(rider, cut) > 4) send(rider.id, 'cut', { type: 'order', entities: [rider.id], order: { type: 'move', point: cut } })
				}
			},
			...kept(memory)
		}
	} })
}

// ---- II.3 the blockade

export function blockade(options: { galley: string; vey: string; sees: number }, id = 'warden.blockade') {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory = { loops: {} as Record<number, Vec2[]>, at: {} as Record<number, number>, going: {} as Record<number, string> }
		const send = sender(ai, memory)
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				for (const told of ai.takeTold('loops'))
					for (const { unit, points } of (told.data as { loops: { unit: number; points: Vec2[] }[] }).loops) memory.loops[unit] = points
				const boats = ai.view.enemies
					.units()
					.alive()
					.where((entity) => entity.type === UNIT.rowboat || entity.type === UNIT.ship)
				for (const galley of ai.view.mine.units().alive().items) {
					if (galley.type !== options.galley && galley.type !== options.vey) continue
					const prey = galley.type === options.galley ? boats.near(galley, options.sees).nearest(galley) : undefined
					if (prey) {
						// after her where she is now: again when she has gone on a few cells
						const where = `board ${prey.id} ${Math.round(prey.x / 4)},${Math.round(prey.z / 4)}`
						if (!memory.going[galley.id]?.startsWith(`board ${prey.id} `)) ai.decide(`galley ${galley.id} goes to board ${prey.id}`)
						send(galley.id, where, { type: 'order', entities: [galley.id], order: { type: 'move', point: { x: prey.x, z: prey.z } } })
						continue
					}
					const loop = memory.loops[galley.id]
					if (!loop?.length) continue
					let at = memory.at[galley.id] ?? 0
					if (distance(galley, loop[at]) < 4) at = (at + 1) % loop.length
					memory.at[galley.id] = at
					send(galley.id, `loop ${at}`, { type: 'order', entities: [galley.id], order: { type: 'move', point: loop[at] } })
				}
			},
			...kept(memory)
		}
	} })
}

// ---- II.5 the Spire's agents

export function spireAgents(options: { agent: string; flees: number; cornered: number }, id = 'warden.spireAgents') {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory = { alcoves: [] as Vec2[], map: undefined as { unit: number; exit: Vec2 } | undefined, going: {} as Record<number, string> }
		const send = sender(ai, memory)
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				for (const told of ai.takeTold('alcoves')) memory.alcoves = [...(told.data as { alcoves: Vec2[] }).alcoves]
				for (const told of ai.takeTold('map')) memory.map = told.data as { unit: number; exit: Vec2 }
				const hunters = ai.view.enemies.units().alive()
				const taken = new Set<number>()
				for (const agent of ai.view.mine.ofType(options.agent).alive().items) {
					const near = hunters.near(agent, options.flees).nearest(agent)
					if (near && distance(near, agent) < options.cornered) {
						send(agent.id, `fight ${near.id}`, { type: 'order', entities: [agent.id], order: { type: 'attack', target: near.id } })
						continue
					}
					if (memory.map?.unit === agent.id) {
						if (memory.going[agent.id] !== 'map') ai.decide(`agent ${agent.id} runs with the map`)
						send(agent.id, 'map', { type: 'order', entities: [agent.id], order: { type: 'move', point: memory.map.exit } })
						continue
					}
					// to an alcove: the farthest from who comes, else the nearest nobody has
					const free = memory.alcoves.filter((_, i) => !taken.has(i))
					const pick = near
						? [...free].sort((a, b) => distance(b, near) - distance(a, near))[0]
						: [...free].sort((a, b) => distance(a, agent) - distance(b, agent))[0]
					if (!pick) continue
					taken.add(memory.alcoves.indexOf(pick))
					if (distance(agent, pick) > 1.5)
						send(agent.id, `alcove ${pick.x},${pick.z}`, { type: 'order', entities: [agent.id], order: { type: 'move', point: pick } })
				}
			},
			...kept(memory)
		}
	} })
}

// ---- II.7 the harvest

/** The Hearths' light as the brain sees it: each Hearth's place and reach */
const lightsOf = (ai: Brain) =>
	ai.view.enemies
		.buildings()
		.ofType(UNIT.hearth)
		.alive()
		.items.map((hearth) => ({
			x: hearth.x,
			z: hearth.z,
			radius: ((hearth.components?.['warden.hearth'] as { radius?: number } | undefined)?.radius ?? 12) + 1
		}))

export function harvest(options: { riders: readonly string[] }, id = 'warden.harvest') {
	const types = new Set(options.riders)
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory = { retreat: undefined as Vec2 | undefined, going: {} as Record<number, string> }
		const send = sender(ai, memory)
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				for (const told of ai.takeTold('harrowCame')) memory.retreat = (told.data as { to: Vec2 }).to
				const lights = lightsOf(ai)
				const lit = (at: Vec2) => lights.some((light) => distance(light, at) <= light.radius)
				const targets = ai.view.enemies.alive().where((entity) => !lit(entity) && entity.type !== UNIT.hearth)
				for (const rider of ai.view.mine.units().alive().items) {
					if (!types.has(rider.type)) continue
					if (memory.retreat) {
						send(rider.id, 'retreat', { type: 'order', entities: [rider.id], order: { type: 'move', point: memory.retreat } })
						continue
					}
					// in the light: out of it, straight away from its middle
					const inside = lights.find((light) => distance(light, rider) <= light.radius)
					if (inside) {
						const length = distance(inside, rider) || 1
						const out = {
							x: inside.x + ((rider.x - inside.x) / length) * (inside.radius + 4),
							z: inside.z + ((rider.z - inside.z) / length) * (inside.radius + 4)
						}
						if (memory.going[rider.id] !== 'out') ai.decide(`rider ${rider.id} rides out of the light`)
						send(rider.id, 'out', { type: 'order', entities: [rider.id], order: { type: 'move', point: out } })
						continue
					}
					const target = targets.nearest(rider)
					if (!target) continue
					// the people are taken, not struck (`abduct.ts`): ride to them; the rest is struck
					const people = target.type === UNIT.civilian || target.type === UNIT.kinsman || target.type === UNIT.kinswoman || target.type === UNIT.child
					if (people)
						send(rider.id, `take ${target.id}`, { type: 'order', entities: [rider.id], order: { type: 'move', point: { x: target.x, z: target.z } } })
					else send(rider.id, `strike ${target.id}`, { type: 'order', entities: [rider.id], order: { type: 'attack', target: target.id } })
				}
			},
			...kept(memory)
		}
	} })
}

// ---- II.9 the band

export function band(options: { fights: number }, id = 'warden.band') {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory = { caught: false, bog: undefined as { units: number[]; to: Vec2 } | undefined, going: {} as Record<number, string> }
		const send = sender(ai, memory)
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				if (ai.takeTold('caught').length) {
					memory.caught = true
					ai.decide('the band turns to fight')
				}
				for (const told of ai.takeTold('bog')) memory.bog = told.data as { units: number[]; to: Vec2 }
				const foes = ai.view.enemies.units().alive()
				for (const rider of ai.view.mine.units().alive().items) {
					if (memory.bog?.units.includes(rider.id)) {
						send(rider.id, 'bog', { type: 'order', entities: [rider.id], order: { type: 'move', point: memory.bog.to } })
						continue
					}
					if (!memory.caught) continue
					const near = foes.near(rider, options.fights).nearest(rider)
					if (near) send(rider.id, `fight ${near.id}`, { type: 'order', entities: [rider.id], order: { type: 'attack', target: near.id } })
				}
			},
			...kept(memory)
		}
	} })
}

// ---- the brains

/** II.4's Redhand riders at the dyke */
export const cuttersBrain = missionBrain({ id: 'warden.b2.cutters', modules: [cutters({ rider: UNIT.pickRider, dyke: UNIT.dyke, fights: 4 })] })
/** II.3's galleys of the blockade */
export const blockadeBrain = missionBrain({ id: 'warden.b2.blockade', modules: [blockade({ galley: UNIT.galley, vey: UNIT.vey, sees: 14 })] })
/** II.5's agents in the Spire */
export const spireAgentsBrain = missionBrain({ id: 'warden.b2.spireAgents', modules: [spireAgents({ agent: UNIT.agent, flees: 9, cornered: 2 })] })
/** II.7's three hundred */
export const harvestBrain = missionBrain({
	id: 'warden.b2.harvest',
	modules: [harvest({ riders: [UNIT.horseArcher, UNIT.oathRider, UNIT.spearman, UNIT.brannoc] })]
})
/** II.9's band */
export const bandBrain = missionBrain({ id: 'warden.b2.band', modules: [band({ fights: 12 })] })
/** II.8's legion on the Ascar road: squares that stand */
export const legionBrain = missionBrain({
	id: 'warden.b2.legion',
	modules: [homeGuard({ region: 'legion', types: [UNIT.legionary, UNIT.prefect], reach: 2 }, 'warden.legion')]
})

export const bookTwoBrains = [cuttersBrain, blockadeBrain, spireAgentsBrain, harvestBrain, bandBrain, legionBrain]
