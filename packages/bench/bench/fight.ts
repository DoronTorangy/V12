/** The game the client benchmarks play: the dev sandbox, with a fight going on */
import { harvesterOf, fighting } from '@v12-engine/engine'
import type { Rules, World } from '@v12-engine/engine'
import { sandboxWorld } from 'example/src/scenes/sandboxWorld'
import { melee } from 'example/src/games/melee'

export const PLAYER = 1
const ENEMY = 2

/** The sandbox a while into a fight: the player's army attack-moving into the enemy base, and the enemy's computer player at work */
export async function fight(options: { bushes?: boolean; game?: Rules } = {}): Promise<World> {
	const { world } = await sandboxWorld(options.game ?? melee)
	if (options.bushes) plantBushes(world)
	// remembered by the world, so a fight loaded from a save has its computer player again (the engine's, as melee has no other)
	world.computers.seat(ENEMY, { enemyBases: [{ x: 30, z: 30 }], settings: { army: { firstAttack: 20, waveSize: 4 } } })
	const army = [...world.entities.values()].filter(
		(entity) => entity.owner === PLAYER && entity.isUnit && entity.get(fighting) && !harvesterOf(entity)
	)
	world.issue({ type: 'order', player: PLAYER, entities: army.map((unit) => unit.id), order: { type: 'attackMove', point: { x: 98, z: 98 } } })
	return world
}

/** Patches of bush over about a third of the map, the same every time: what hiding in them costs (features-plan G2) */
export function plantBushes(world: World): void {
	const { width, depth } = world.terrain
	let seed = 12345
	const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
	for (let i = 0; i < (width * depth) / 60; i++) {
		world.setCells('bush', { kind: 'circle', x: next() * width, z: next() * depth, radius: 2 + next() * 3 }, 1)
	}
}
