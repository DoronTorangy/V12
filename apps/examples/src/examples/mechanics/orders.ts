/**
 * Orders: what a unit is told to do, and what it does about enemies on the way. Footmen patrol between two flags and
 * fight what they meet, then walk on; archers hold their position and shoot what comes in reach, but never chase; a
 * knight on a plain move walks past every enemy. Raiders cross the field to show each of them
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

/** The patrol's two flags, and the archers' post between them */
const WEST = { x: 12, z: 24 }
const EAST = { x: 36, z: 24 }
const POST = { x: 24, z: 28 }

/** Each group of the player's on its order: the patrol, the post held, and the knight walking up and down */
function orders(world: World): void {
	for (const unit of world.units.values()) {
		if (!unit.alive || unit.owner !== PLAYER) continue
		if (unit.def.id === UNIT.footman) unit.order('patrol', unit.pos.x < 24 ? EAST : WEST)
		else if (unit.def.id === UNIT.archer) unit.order('hold')
		else if (unit.def.id === UNIT.knight) {
			// moves one after another (`queue`): across the field and back, three times
			const far = unit.pos.x < 24 ? 40 : 8
			for (let leg = 0; leg < 6; leg++) unit.order('move', { x: leg % 2 ? 48 - far : far, z: 18 }, { queue: leg > 0 })
		}
	}
}

/** The player's three groups, the enemy's taken away */
function layOut(world: World): void {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	for (let i = 0; i < 3; i++) world.spawn(UNIT.footman, { at: { x: WEST.x, z: WEST.z - 1.4 + i * 1.4 }, owner: PLAYER })
	for (let i = 0; i < 4; i++) world.spawn(UNIT.archer, { at: { x: POST.x - 2.1 + i * 1.4, z: POST.z }, owner: PLAYER })
	world.spawn(UNIT.knight, { at: { x: 8, z: 18 }, owner: PLAYER })
	orders(world)
}

/** Three raiders come down the field from the north, fighting what they meet on the way to its south edge */
export const raid = defineCommand('mechanics.raid', {}, (world) => {
	const x = 16 + world.rng.next() * 16
	for (let i = 0; i < 3; i++) {
		const raider = world.spawn(UNIT.footman, { at: { x: x + i * 1.4, z: 44 }, owner: ENEMY })
		raider.order('attackMove', { x: x + i * 1.4, z: 4 })
	}
})

/** Every unit of the player's stops: what it was told is dropped, and it fights what comes near where it stands */
export const stopAll = defineCommand('mechanics.stop', {}, (world, player) => {
	const ids = [...world.units.values()].filter((unit) => unit.alive && unit.owner === player).map((unit) => unit.id)
	world.issue({ type: 'stop', player, entities: ids })
})

/** Each group back on its order */
export const resume = defineCommand('mechanics.resume', {}, (world) => orders(world))

export const resetOrders = defineCommand('mechanics.resetOrders', {}, (world) => layOut(world))

export const ordersExample: ExampleDef = {
	id: 'mechanics-orders',
	category: 'mechanics',
	title: 'Patrol, hold and move',
	summary:
		'Footmen patrol between two points, archers hold their post, a knight walks up and down on a plain move. Send raiders and see who fights, who chases and who walks on; Stop drops every order.',
	tags: ['orders', 'patrol', 'hold position', 'stop', 'attack move', 'move'],
	map: () => exampleField({ name: 'Orders', players: 2 }),
	start: (world) => layOut(world),
	source: ['examples/mechanics/orders.ts', 'examples/mechanics/looks.ts']
}
