import { heroCallings, type Registry, type UnitTypeDef } from '@v12-engine/engine'
import type { CallingTag } from '#client/client/ui'

/**
 * A hero type's callings as the HUD shows them (`HeroDef.callings`), strongest first, each with its name, picture and
 * colour of the game's (`callingsOf`): what the hero panel, the altar's and the tavern's buttons and the portraits'
 * tooltips show. None for a type that is no hero or says none
 *
 * @beta
 */
export function callingTags(registry: Registry, def: Pick<UnitTypeDef, 'hero'>): CallingTag[] | undefined {
	const callings = heroCallings(registry, def)
	if (!callings.length) return undefined
	return callings.map(({ calling, strength }) => ({
		id: calling.id,
		name: calling.name,
		strength,
		...(calling.description && { description: calling.description }),
		...(calling.icon && { icon: calling.icon }),
		...(calling.color && { color: calling.color })
	}))
}
