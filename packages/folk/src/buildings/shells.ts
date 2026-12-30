/** Brinehold's buildings: raised from down in the pool, by one worker nobody can reach there, and shelled as everyone of theirs is */
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	type Entity,
	type SystemDef,
	underConstruction,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { BASE_RULE } from './rule'

export const defs: Record<string, Partial<UnitTypeDef>> = {
	// (whoever is tagged so brings the tide, as a Pearlseer does: `races.ts`, which grows the shells of buildings as well)
	bloodpool: { tags: ['own', 'tide'], abilities: ['tidewater'] }
}

export const abilities: AbilityDef[] = [
	{
		id: 'tidewater',
		name: 'Tidewater',
		description: `Shells within ${BASE_RULE.bloodpool.reach} grow back, on the living and on buildings`,
		target: 'passive',
		effects: []
	}
]

export const buffs: BuffDef[] = [
	{
		id: 'submerged',
		name: 'In the pool',
		description: 'Down in the water, building: nobody can reach them',
		duration: 0.6,
		stacking: 'refresh',
		untargetable: true
	}
]

/** Whether a worker is at a building that goes up, not on its way there */
function builds(world: World, worker: Entity): boolean {
	const order = worker.orders[0]
	const site = world.get(
		order?.type === 'build' ? (order.state as { building?: number }).building : order?.type === 'construct' ? order.init.target : undefined
	)
	return !!site && !!underConstruction(site) && worker.velocity.x === 0 && worker.velocity.z === 0
}

export const system: SystemDef = {
	name: 'folk.pools',
	phase: 'resolve',
	every: 10,
	over: (entity) => entity.def.id === 'netmender',
	each(world, worker) {
		if (worker.alive && builds(world, worker)) applyBuff(world, worker, 'submerged')
	}
}
