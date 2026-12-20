import { type Entity, fighting, type World } from '@v12-engine/engine'

/**
 * Units that take no fights of their own accord until they are given an order: a fixture for tests that want the
 * enemies still. (`stop` is a plain interrupt; this is what it was before RV6)
 */
export function standDown(world: World, units: readonly Entity[]): void {
	for (const unit of units) {
		world.issue({ type: 'stop', player: unit.owner, entities: [unit.id] })
		const combat = unit.get(fighting)
		if (combat) combat.passive = true
	}
}
