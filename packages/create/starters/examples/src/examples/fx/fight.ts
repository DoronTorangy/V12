/**
 * What several of the effects' examples share on the rules' side: a command that sets the player's units on the
 * nearest enemy, or stops them, so that blows land for the screen to show
 */
import { bool, defineCommand, type Entity, type World, exactMath } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../common/units'

/** The living enemy nearest a unit */
export function nearestEnemy(world: World, unit: Entity): Entity | undefined {
	let best: Entity | undefined
	let bestAway = Infinity
	for (const other of world.units.values()) {
		if (!other.alive || other.owner !== ENEMY) continue
		const away = exactMath.hypot(other.pos.x - unit.pos.x, other.pos.z - unit.pos.z)
		if (away < bestAway) [best, bestAway] = [other, away]
	}
	return best
}

/** Every unit of the player's goes for the enemy nearest it (`on`), or stops where it is */
export const fight = defineCommand('fx.fight', { on: bool }, (world, _player, { on }) => {
	for (const unit of world.units.values()) {
		if (!unit.alive || unit.owner !== PLAYER || !unit.def.attacks?.length) continue
		const enemy = on ? nearestEnemy(world, unit) : undefined
		if (enemy) unit.order('attack', enemy)
		else unit.order('stop')
	}
})
