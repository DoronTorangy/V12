/** The altars: a race's three heroes, one for each tier its hall is in, fallen ones counted */
import { defineHook, heroesOf, type HookDef, type PlayerId, productionOf, type World } from '@v12-engine/engine'

/** The tier of the best hall a player has standing: 0 with none */
export function hallTier(world: World, player: PlayerId): number {
	let best = 0
	for (const one of world.index.ownedBy(player)) {
		if (!one.alive || !one.isBuilding || !one.operational) continue
		for (let tier = 3; tier > best; tier--) if (one.def.tags?.includes(`hall${tier}`)) best = tier
	}
	return best
}

/** How many heroes a player has, those on their way out of an altar with them */
function called(world: World, player: PlayerId): number {
	let count = heroesOf(world, player).length
	for (const one of world.index.ownedBy(player))
		for (const item of productionOf(one)?.queue ?? []) if (item.kind === 'unit' && world.registry.unit(item.id).hero) count++
	return count
}

export const hooks: HookDef[] = [
	defineHook({
		hook: 'requirement',
		id: 'folk.heroes',
		run(world, event) {
			if (event.cancelled || event.kind !== 'unit' || !world.registry.unit(event.id).hero) return
			const [has, tier] = [called(world, event.player), hallTier(world, event.player)]
			if (has >= tier && has < 3) event.cancel(tier < 1 ? 'A hero is called to a hall that stands' : 'The next hero comes to a hall of the next tier')
		}
	})
]
