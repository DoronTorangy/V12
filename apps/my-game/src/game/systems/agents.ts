import { defineComponent, defineEvent, type Entity, type GamePack, morph, type PlayerId, type World } from '@v12-engine/engine'
import { MSG, PLAYER, UNIT } from '../../ids'
import { barked } from './alarm'

/*
 * Agents in the settlement (`book-two.md` §6, `campaign.md` II.2 and II.5, over `alarm.ts`): the Queen's agents among
 * the trader's men, carters to look at (`disguise`: a `carter` of the trader's side with whose they really are). One is
 * unmasked (`unmask`: an `agent` of the side they are, the game says so) when they act where the player's side sees it
 * (`act`: poison the well, open a sluice, start a fire: the mission's), when a dog of the player's comes within four
 * cells of them, or when Edrin or Anneth inspects them. Unmasked, an agent flees what comes for him, fights cornered,
 * and gives himself up surrounded (`surrendered`): then he is nobody's to fight, and the Ledger may write him spared
 */

/** In disguise: the side an agent really is, and what he is to become unmasked */
export interface Disguise {
	owner: PlayerId
}

export const disguise = defineComponent<Disguise>({ id: 'warden.disguise', index: true })

/** Unmasked agents, for their ways: fleeing, fighting cornered, giving up */
export const unmasked = defineComponent<boolean>({ id: 'warden.unmasked', index: true })

export const agentUnmasked = defineEvent<{ agent: number; why: 'act' | 'dog' | 'inspected' | 'mission' }>({ id: 'warden.agentUnmasked', replicate: 'everyone' })
export const agentActed = defineEvent<{ agent: number; act: string; seen: boolean }>({ id: 'warden.agentActed', replicate: 'everyone' })
export const agentSurrendered = defineEvent<{ agent: number }>({ id: 'warden.agentSurrendered', replicate: 'everyone' })

/** How near a dog finds an agent in disguise; how many of the player's round him make him give up, and how near */
export const DOG_FINDS = 4
export const SURROUNDED = { count: 3, reach: 4 }
/** How near the player's units come before an unmasked agent runs, and how far he runs */
export const FLEES = { from: 8, far: 10 }

/** Puts an agent among the trader's men: a carter of the trader's side (`as`), who is of `owner`'s side */
export function disguised(world: World, at: { x: number; z: number }, owner: PlayerId, as: PlayerId): Entity {
	const carter = world.spawn(UNIT.carter, as, at)
	carter.set(disguise, { owner })
	return carter
}

/** An agent shows himself: an agent of his side where the carter stood */
export function unmask(world: World, entity: Entity, why: 'act' | 'dog' | 'inspected' | 'mission'): void {
	const real = entity.get(disguise)
	if (!real || !entity.alive) return
	entity.remove(disguise)
	morph(world, entity, UNIT.agent)
	world.setOwner(entity, real.owner)
	entity.set(unmasked, true)
	world.events.emit(agentUnmasked, { agent: entity.id, why })
	world.hint(PLAYER, MSG['b2.agents.unmasked'], { seconds: 5 })
}

/** Whether the player's side sees a unit now */
const seenByPlayer = (world: World, entity: Entity) => world.isVisibleTo(entity, world.player(PLAYER).team)

/** An agent does what he came for (the mission's: the well, a sluice, a fire): seen doing it, he is unmasked */
export function act(world: World, agent: Entity, what: string): boolean {
	const seen = seenByPlayer(world, agent)
	world.events.emit(agentActed, { agent: agent.id, act: what, seen })
	if (seen) unmask(world, agent, 'act')
	return seen
}

const distance = (a: Entity, b: Entity) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)

/** The player's fighting units near a point */
const playersNear = (world: World, at: Entity, reach: number) =>
	world.spatial
		.query(at.pos.x, at.pos.z, reach, [])
		.filter((each) => each.alive && each.owner === PLAYER && each.def.kind === 'unit' && !each.def.invulnerable)

/** The dogs of the player's smell an agent in disguise near them, and bark */
function dogs(world: World): void {
	for (const dog of world.units.values()) {
		if (!dog.alive || dog.def.id !== UNIT.dog || dog.owner !== PLAYER) continue
		for (const other of world.spatial.query(dog.pos.x, dog.pos.z, DOG_FINDS, [])) {
			if (!other.alive || !other.get(disguise)) continue
			world.events.emit(barked, { dog: dog.id, at: { x: other.pos.x, z: other.pos.z }, who: other.id })
			unmask(world, other, 'dog')
		}
	}
}

/** The unmasked: give up surrounded, fight cornered, else run from what comes */
function ways(world: World): void {
	for (const agent of world.index.with(unmasked)) {
		if (!agent.alive || agent.owner === PLAYER || !agent.get(unmasked)) continue
		const near = playersNear(world, agent, FLEES.from)
		if (!near.length) continue
		if (near.filter((each) => distance(each, agent) <= SURROUNDED.reach).length >= SURROUNDED.count) {
			agent.remove(unmasked)
			world.issue({ type: 'order', player: agent.owner, entities: [agent.id], order: { type: 'stop' } })
			world.setOwner(agent, 0)
			world.events.emit(agentSurrendered, { agent: agent.id })
			world.hint(PLAYER, MSG['b2.agents.surrendered'], { seconds: 4 })
			continue
		}
		const nearest = near.sort((a, b) => distance(a, agent) - distance(b, agent) || a.id - b.id)[0]
		if (distance(nearest, agent) <= 2) {
			world.issue({ type: 'order', player: agent.owner, entities: [agent.id], order: { type: 'attack', target: nearest.id } })
			continue
		}
		const [dx, dz] = [agent.pos.x - nearest.pos.x, agent.pos.z - nearest.pos.z]
		const length = Math.hypot(dx, dz) || 1
		const point = {
			x: Math.max(1, Math.min(world.terrain.width - 1, agent.pos.x + (dx / length) * FLEES.far)),
			z: Math.max(1, Math.min(world.terrain.depth - 1, agent.pos.z + (dz / length) * FLEES.far))
		}
		world.issue({ type: 'order', player: agent.owner, entities: [agent.id], order: { type: 'move', point } })
	}
}

const agentsSystem = {
	name: 'warden.agents',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		dogs(world)
		ways(world)
	}
}

/** Agents in the settlement, as a pack of the rules */
export function withAgents(): GamePack {
	return {
		id: 'warden.agents',
		components: [disguise, unmasked],
		events: [agentUnmasked, agentActed, agentSurrendered],
		systems: [agentsSystem]
	}
}
