import { edgeDistance } from '#engine/entity'
import { carryRefusal, dropOnGround, findItem, giveItem, pickUp, hasRoomFor, REACH, takeItem } from '#engine/items'
import { inventorySlots } from '#engine/inventory'
import { dist } from '#engine/math'
import type { OrderBehavior, OrderInits } from '#engine/registry'
import { moveTo, moveToEntity } from '#engine/systems/movement'
import { engineMessage } from '#engine/messages'
import { moving } from '../entity'

/**
 * What the item orders keep: whether they walked to it already
 *
 * @beta
 */
export interface ItemOrderState {
	/** It walked to it already */
	walked?: boolean
}

/** Walk to an item on the ground and take it */
export const pickUpOrder: OrderBehavior<ItemOrderState, OrderInits['pickUp']> = {
	type: 'pickUp',
	accepts(world, entity, init) {
		const item = world.items.find((i) => i.id === init.item)
		if (!entity.has(inventorySlots) || !entity.get(moving) || !item) return false
		// what lies out of sight is not there to be picked up: a screen shows the items in sight alone (on a map explored
		// from the start, the dark is nowhere)
		return world.fog.isVisible(world.player(entity.owner).team, item.x, item.z)
	},
	update(world, entity, order) {
		const item = world.items.find((i) => i.id === order.init.item)
		if (!item) return 'done'
		const m = entity.get(moving)!
		if (dist(entity.pos, item) > REACH) {
			if (m.status === 'moving') return 'running'
			if (order.state.walked && m.status === 'failed') return 'failed'
			order.state.walked = true
			moveTo(world, entity, item, { range: REACH * 0.7 })
			return 'running'
		}
		if (!hasRoomFor(world, entity, item.item, item.charges)) {
			world.message(entity.owner, engineMessage('inventoryFull'))
			return 'failed'
		}
		// one more of a group than it may carry, or the game's own rule: said by `pickUp`
		return pickUp(world, entity, item.id) ? 'done' : 'failed'
	}
}

/** Put an item down somewhere, or hand it to someone */
export const dropItemOrder: OrderBehavior<ItemOrderState, OrderInits['dropItem']> = {
	type: 'dropItem',
	accepts(world, entity, init) {
		if (!entity.get(moving) || !findItem(entity, init.item)) return false
		const target = world.get(init.target)
		if (init.target) return !!target && target !== entity && target.has(inventorySlots) && world.areAllies(entity.owner, target.owner)
		return !!init.point
	},
	update(world, entity, order) {
		if (!findItem(entity, order.init.item)) return 'done'
		const m = entity.get(moving)!
		const receiver = order.init.target ? world.get(order.init.target) : undefined
		if (order.init.target && !receiver) return 'done'

		if (receiver) {
			if (edgeDistance(entity, receiver) > REACH) {
				moveToEntity(world, entity, receiver, REACH * 0.7)
				return m.status === 'failed' ? 'failed' : 'running'
			}
			const handed = findItem(entity, order.init.item)!
			if (!hasRoomFor(world, receiver, handed.item, handed.charges)) {
				world.message(entity.owner, engineMessage('theirInventoryFull'))
				return 'failed'
			}
			const refused = carryRefusal(world, receiver, handed.item, [], true)
			if (refused) {
				world.message(entity.owner, refused)
				return 'failed'
			}
			giveItem(world, receiver, takeItem(world, entity, order.init.item!)!)
			return 'done'
		}

		if (dist(entity.pos, order.init.point!) > REACH) {
			if (m.status === 'moving') return 'running'
			if (order.state.walked && m.status === 'failed') return 'failed'
			order.state.walked = true
			moveTo(world, entity, order.init.point!, { range: REACH * 0.7 })
			return 'running'
		}
		const held = findItem(entity, order.init.item)
		if (held && world.hooks.has('beforeDrop')) {
			const before = world.hooks.run('beforeDrop', { entity, item: held, cancelled: false })
			if (before.cancelled) {
				if (before.reason) world.message(entity.owner, before.reason)
				return 'failed'
			}
		}
		dropOnGround(world, takeItem(world, entity, order.init.item!)!, order.init.point!)
		return 'done'
	}
}
