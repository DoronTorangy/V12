/**
 * A side's home (`homeOf`): where its heroes come back (`respawnPack`) and are recalled to (an ability's `teleport` to
 * `home`). Of nothing but the world, so that an ability's effects and the heroes' respawn each read it alone
 */
import type { Entity, PlayerId } from './entity'
import { distSq, type Vec2 } from './math'
import type { World } from './world'

/**
 * A side's home, where its heroes come back and are recalled to: the map's point named `home.<team>` (`home.1`), or
 * else the structure of the player's side nearest `near` (its core, its hall), or else nothing
 *
 * @beta
 */
export function homeOf(world: World, player: PlayerId, near?: Vec2): Vec2 | undefined {
	const team = world.player(player).team
	const name = `home.${team}`
	if (world.map.points.some((point) => point.name === name)) return world.map.point(name)
	let best: Entity | undefined
	let bestDistance = Infinity
	for (const entity of world.entities.values()) {
		if (!entity.alive || !entity.isStructure || !world.areAllies(entity.owner, player)) continue
		const d = near ? distSq(entity.pos, near) : entity.id
		if (d < bestDistance) {
			bestDistance = d
			best = entity
		}
	}
	return best && { x: best.pos.x, z: best.pos.z }
}
