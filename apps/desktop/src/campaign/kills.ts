import { entityDied } from '@v12-engine/engine'
import { defineComponent, defineListener } from '@v12-engine/engine'
import { ENEMY, PLAYER } from './ids'

/** How many of the Red Hand a tower of the fort has finished off. Everyone sees it: the view puts it over the tower */
export const kills = defineComponent<number>({ id: 'campaign.kills', replicate: 'everyone' })

/** One of the Red Hand that dies counts for the building of the player's that killed it */
export const countKills = defineListener({
	event: entityDied,
	id: 'campaign.countKills',
	run(_world, { entity, killer }) {
		if (entity.owner !== ENEMY || !killer || killer.owner !== PLAYER || killer.def.kind !== 'building') return
		killer.set(kills, (killer.get(kills) ?? 0) + 1)
	}
})
