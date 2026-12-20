import type { GameMap, PlayerId, World } from '@v12-engine/engine'

/** The computer plays every start of the map but yours, each against the other teams' starts */
export function seatComputers(world: World, { map, player }: { map?: GameMap; player: PlayerId }): void {
	if (!map) return
	const players = map.players.filter((other) => other.start)
	for (const other of players) {
		if (other.id === player) continue
		const enemyBases = players.filter((rival) => rival.team !== other.team).map((rival) => rival.start!)
		// remembered, so that a game loaded from a save of this one plays on against them
		world.computers.seat(other.id, { enemyBases, settings: { army: { firstAttack: 360, waveSize: 6 } } })
	}
}
