import { type EntityId, halt, moveToEntity, moving, type OrderBehavior } from '@v12-engine/engine'

/** What `{{id}}` keeps in its order: plain data, saved with the unit */
interface {{Type}}State {
	lastAt?: { x: number; z: number }
}

/** What `{{id}}` is given: every field optional, since a command comes from a player and `accepts` checks it */
interface {{Type}}Init {
	target?: EntityId
}

/**
 * The order `{{id}}` ({{comment}}): list it in the rules (`orders: [{{const}}Order]`) and issue it with
 * `world.issue({ type: 'order', player, entities, order: { type: '{{id}}', target } })`. See docs: How do I add an order?
 */
export const {{const}}Order: OrderBehavior<{{Type}}State, {{Type}}Init> = {
	type: '{{id}}',
	accepts: (world, entity, init) => entity.has(moving) && init.target !== undefined && !!world.get(init.target),
	start(world, entity, order) {
		const target = world.get(order.init.target)
		if (target) moveToEntity(world, entity, target, 1.5)
	},
	update(world, _entity, order) {
		const target = world.get(order.init.target)
		return target?.alive ? 'running' : 'done'
	},
	end(world, entity) {
		halt(world, entity)
	}
}
