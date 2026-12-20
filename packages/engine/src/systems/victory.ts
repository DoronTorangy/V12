import { gameOver, playerDefeated } from '#engine/engineEvents'
import type { System } from '#engine/registry'
import type { World } from '#engine/world'
import { engineMessage } from '#engine/messages'
import { snapshotField } from '../replication'

/** Puts a player out of the game: they are told, and see the whole map from then on */
export function defeat(world: World, playerId: number): void {
	const player = world.player(playerId)
	player.defeated = true
	// nothing left to hide from someone who is out
	world.fog.setRevealed(player.team, world.sides.teamDefeated(player.team))
	world.events.emit(playerDefeated, player)
	world.message(playerId, engineMessage('defeated'), 'info')
}

/**
 * The rule of a melee game: whoever has no building left is out, and the last team in the game wins.
 * Players only take part once they have had a building, so a world with nothing but a few units
 * in it, like most tests, has no losers. Game modules with other ways to win bring their own system.
 *
 * @beta
 */
export const lastTeamStanding: System = {
	name: 'victory',
	phase: 'cleanup',
	// a look at who is still in the game, twice a second or so
	every: 15,
	update(world) {
		if (world.winner !== null) return

		const buildings = new Set<number>()
		for (const entity of world.units.values()) {
			if (entity.alive && entity.isBuilding) buildings.add(entity.owner)
		}
		for (const player of world.players.values()) {
			if (player.neutral || player.creeps || player.defeated) continue
			if (buildings.has(player.id)) player.established = true
			else if (player.established) defeat(world, player.id)
		}

		const teams = new Set<number>()
		const standing = new Set<number>()
		for (const player of world.players.values()) {
			if (!player.established) continue
			teams.add(player.team)
			if (!player.defeated) standing.add(player.team)
		}
		if (teams.size < 2 || standing.size !== 1) return
		const [winner] = standing
		world.winner = winner
		world.events.emit(gameOver, { winner })
	}
}

/** Whether the player's team won, lost or plays on (`Snapshot.outcome`): an observer neither wins nor loses */
export const outcomePart = snapshotField(
	'outcome',
	(view) => {
		const { world } = view
		if (view.observer) return 'playing'
		const team = view.team
		return world.winner === team ? 'victory' : world.winner !== null || world.sides.teamDefeated(team) ? 'defeat' : 'playing'
	},
	true
)
