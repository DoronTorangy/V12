import { constructionOf } from './defs'
import { constructionSite } from './systems/construction'
import type { Entity } from './entity'
import type { Vec2 } from './math'
import { canRepair } from './orders/build'
import { canHarvest, harvesterOf } from './orders/harvest'
import type { OrderInit } from './registry'
import { canAttack } from './systems/combat'
import { canBoard } from './transport'
import type { World } from './world'
import { moving, deposit } from './entity'

/**
 * The right-click: picks the order a unit should get for whatever was clicked.
 * Returns undefined when there is nothing sensible for this unit to do.
 */
export function smartOrder(world: World, entity: Entity, point: Vec2, target?: Entity): OrderInit | undefined {
	if (!entity.get(moving)) return undefined
	if (target && target !== entity) {
		if (canAttack(world, entity, target)) return { type: 'attack', target: target.id }
		// trees are in the way of those who can bring them down
		if (target.def.fellable && entity.def.attacks?.some((attack) => attack.fells && attack.ground)) return { type: 'attackGround', target: target.id }
		const harvester = harvesterOf(entity)
		if (harvester) {
			if (target.get(deposit)) return { type: 'harvest', target: target.id }
			// what stands on a resource (a cursed mine) is clicked for it: what is drawn over the mine is what is clicked
			const under = world.get(target.on)
			if (under?.get(deposit) && canHarvest(world, entity, under)) return { type: 'harvest', target: under.id }
			if (target.def.dropOff && target.owner === entity.owner && target.operational && harvester.carrying > 0) return { type: 'return' }
		}
		if (
			entity.def.builds?.length &&
			target.has(constructionSite) &&
			constructionOf(target.def) === 'builder' &&
			world.areAllies(entity.owner, target.owner)
		) {
			return { type: 'construct', target: target.id }
		}
		if (entity.def.builds?.length && canRepair(world, entity.owner, target)) return { type: 'repair', target: target.id }
		if (world.areEnemies(entity.owner, target.owner)) return { type: 'move', point: { x: target.pos.x, z: target.pos.z } }
		// a transport of their side with room: in they get
		if (target.def.transport && canBoard(world, entity, target)) return { type: 'board', target: target.id }
		// a transport clicking one of its side's that can get in: it goes and takes it in
		if (entity.def.transport && canBoard(world, target, entity)) return { type: 'load', target: target.id }
		// friends that walk are stayed with, everything else is walked up to
		if (target.get(moving) && world.areAllies(entity.owner, target.owner)) return { type: 'follow', target: target.id }
		return { type: 'move', target: target.id }
	}
	return { type: 'move', point }
}
