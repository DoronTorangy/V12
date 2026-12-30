/** Coldforge's Bellows: a building works half as fast again for a while, and burns for it */
import {
	type AbilityDef,
	type BuffDef,
	defineHook,
	type Entity,
	hasBuff,
	type HookDef,
	productionOf,
	type SystemDef,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { BASE_RULE } from './rule'

const { stoke } = BASE_RULE

export const defs: Record<string, Partial<UnitTypeDef>> = {
	bellows: { abilities: ['stoke'] }
}

/** What there is to hurry: whoever trains, finds out or turns into something, and a tower with somebody to shoot at */
const works = (building: Entity) => !!productionOf(building)?.queue.length
const stands = (building: Entity) => building.alive && building.operational && building.health > building.maxHealth * (stoke.spares + stoke.burns)

/** The one worth it most: the most queued, of those hale enough that burning does them no harm that matters */
function busiest(world: World, bellows: Entity): Entity | undefined {
	let best: Entity | undefined
	let most = 0
	for (const other of world.query({ near: bellows, radius: stoke.reach, owner: bellows.owner, kinds: ['building'] })) {
		if (!stands(other) || !works(other) || hasBuff(other, 'stoked') || other.health < other.maxHealth * 0.7) continue
		const waits = productionOf(other)!.queue.length
		if (waits > most) [most, best] = [waits, other]
	}
	return best
}

export const abilities: AbilityDef[] = [
	{
		id: 'stoke',
		name: 'Stoke',
		description: `A building works ${stoke.faster * 100}% faster for ${stoke.lasts} seconds, a tower shoots so, and it burns ${stoke.burns * 100}% of itself for it`,
		target: 'unit',
		targets: { allies: true, enemies: false, kinds: ['building'] },
		range: stoke.reach,
		cooldown: stoke.cooldown,
		hotkey: 'Q',
		autocast: true,
		autoAim: (world, bellows) => {
			const target = busiest(world, bellows)
			return target ? { target: target.id } : null
		},
		effects: [{ type: 'buff', buff: 'stoked', kinds: ['building'] }]
	}
]

export const buffs: BuffDef[] = [
	{
		id: 'stoked',
		name: 'Stoked',
		description: 'Works half as fast again, and burns for it',
		duration: stoke.lasts,
		stacking: 'refresh',
		percent: { attackSpeed: stoke.faster }
	}
]

export const hooks: HookDef[] = [
	defineHook({
		hook: 'canTarget',
		id: 'folk.stoke',
		run(_world, event) {
			if (event.ability.id === 'stoke' && !(event.target.def.race === 'coldforge' && stands(event.target)))
				event.cancel('Only a building of the kiln, and none too badly burnt')
		}
	})
]

const STEP = 0.2
export const system: SystemDef = {
	name: 'folk.stoke',
	phase: 'resolve',
	every: STEP * 30,
	over: (entity) => entity.def.kind === 'building' && entity.buffs.length > 0,
	each(_world, building) {
		if (!building.alive || !hasBuff(building, 'stoked')) return
		const item = productionOf(building)?.queue[0]
		// (never to the end of it: what finishes things is production's own turn)
		if (item) item.progress = Math.min(item.progress + STEP * stoke.faster, item.duration - 0.01)
		const least = building.maxHealth * stoke.spares
		if (building.health > least) building.health = Math.max(building.health - (building.maxHealth * stoke.burns * STEP) / stoke.lasts, least)
	}
}
