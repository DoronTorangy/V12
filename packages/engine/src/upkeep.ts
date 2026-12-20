import type { PlayerId } from './entity'
import type { World } from './world'

/**
 * The upkeep a player is at: its tier, its name and the share of income that reaches them
 *
 * @beta
 */
export interface Upkeep {
	/** 0 without upkeep, then counting up with the tiers of the game */
	tier: number
	/** The name of the upkeep tier, shown to the player */
	name: string
	/** Part of the gold a worker brings in that reaches the player */
	income: number
}

/**
 * What a player's army costs them, by how much supply they use
 *
 * @beta
 */
export function upkeepOf(world: World, player: PlayerId): Upkeep {
	const { supplyUsed } = world.player(player)
	let upkeep: Upkeep = { tier: 0, name: 'No upkeep', income: 1 }
	world.registry.upkeep.forEach((tier, index) => {
		if (supplyUsed > tier.above) upkeep = { tier: index + 1, name: tier.name, income: tier.income }
	})
	return upkeep
}
