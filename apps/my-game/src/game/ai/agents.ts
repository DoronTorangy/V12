import type { Vec2 } from '@v12-engine/engine'
import { type AiModule, type Brain, defineModule } from '@v12-engine/engine/ai'

/*
 * Pell's agents, as a computer plays them (I.6, `book-one.md` T41): each to the nearest sluice still shut that no
 * hunter it sees is near, to stand at its wheel; away along the dyke from a hunter who comes near; at one who corners
 * him. The mission keeps the wheel's time (ten seconds at a shut sluice open it) and tells the brain:
 *
 * - `sluices` `{ shut: { name, x, z }[] }`: the sluices still shut, as Pell's orders have them, whenever that changes
 * - `galley` `{ to }`: midnight: the hunt is over, every agent to the gangplank
 */

/** The numbers of their play */
export interface AgentsOptions {
	/** The unit type of an agent */
	agent: string
	/** How near a hunter comes before an agent runs */
	flees: number
	/** How near a hunter is to a sluice for an agent to pass it by */
	wary: number
	/** How near a hunter is for an agent to turn and fight */
	cornered: number
	/** The row south of which an agent does not run: the dyke's */
	dyke: number
}

interface AgentsMemory {
	shut: { name: string; x: number; z: number }[]
	galley?: Vec2
	/** Where each agent was sent last, by id: the sluice's name, `away`, `fight`, `galley` */
	going: Record<number, string>
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

/** The agents, as a module of a `missionBrain` */
export function agents(options: AgentsOptions, id = 'warden.agents') {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory: AgentsMemory = { shut: [], going: {} }
		/** Sends an order, unless the agent is at the same thing already */
		const send = (brain: Brain, agent: { id: number; x: number; z: number }, what: string, order: Parameters<Brain['send']>[0]) => {
			if (memory.going[agent.id] === what && brain.sentTo(agent.id)) return
			memory.going[agent.id] = what
			brain.send(order)
		}
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				for (const told of ai.takeTold('sluices')) memory.shut = [...(told.data as AgentsMemory).shut]
				for (const told of ai.takeTold('galley')) memory.galley = (told.data as { to: Vec2 }).to
				const hunters = ai.view.enemies.units().alive()
				for (const agent of ai.view.mine.ofType(options.agent).alive().items) {
					if (agent.buffs?.includes('captive')) continue
					if (memory.galley) {
						send(ai, agent, 'galley', { type: 'order', entities: [agent.id], order: { type: 'move', point: memory.galley } })
						continue
					}
					const near = hunters.near(agent, options.flees).nearest(agent)
					if (near && distance(near, agent) < options.cornered) {
						send(ai, agent, `fight ${near.id}`, { type: 'order', entities: [agent.id], order: { type: 'attack', target: near.id } })
						continue
					}
					if (near) {
						// seen: away from them, along the dyke
						const away = { x: agent.x + (agent.x - near.x) * 1.5, z: Math.max(options.dyke, agent.z + (agent.z - near.z)) }
						memory.going[agent.id] = 'away'
						ai.send({ type: 'order', entities: [agent.id], order: { type: 'move', point: away } })
						continue
					}
					const next = memory.shut
						.filter((sluice) => !hunters.items.some((hunter) => distance(hunter, sluice) < options.wary))
						.sort((a, b) => distance(a, agent) - distance(b, agent))[0]
					if (!next || distance(next, agent) < 2.5) continue
					send(ai, agent, next.name, { type: 'order', entities: [agent.id], order: { type: 'move', point: { x: next.x, z: next.z + 1.5 } } })
				}
			},
			save: () => structuredClone(memory),
			restore: (data) => {
				const kept = (data ?? {}) as Partial<AgentsMemory>
				memory.shut = structuredClone(kept.shut ?? [])
				memory.galley = kept.galley
				memory.going = { ...(kept.going ?? {}) }
			},
			inspect: () => ({ shut: memory.shut.length, galley: memory.galley, going: memory.going })
		}
	} })
}
