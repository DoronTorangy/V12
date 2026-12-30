/** Camps of anybody's folk on a map (`GameMap.camps`): what one of them is worth to a hero, and to who fells it. Who fights for a player is worth no gold */
import { coreHooks, defineHook, type HookDef, type UnitTypeDef } from '@v12-engine/engine'

/** Gold for each point of supply, from and to */
const GOLD: [number, number] = [9, 13]

/** A unit with its level and its gold, by the supply it takes */
export function campWorth(unit: UnitTypeDef): UnitTypeDef {
	const supply = Number(unit.supply ?? 0)
	if (!supply || unit.hero) return unit
	return { ...unit, level: supply, bounty: [supply * GOLD[0], supply * GOLD[1]] }
}

/** The engine's own bounty pays for everyone: here it is left out (`withoutHooks`), and asked only for a camp's */
export const campHooks: HookDef[] = coreHooks
	.filter((hook) => hook.id === 'bounty')
	.map((bounty) =>
		defineHook({
			hook: 'death',
			id: 'folk.camp-gold',
			run(world, event) {
				if (world.player(event.entity.owner).creeps) bounty.run(world, event)
			}
		})
	)
