/**
 * Selection and control groups, the player's hands: all of it is the client's (`client.controller`), the rules only
 * lay the army out. Click a unit, drag a box, double-click for every one of its type on the screen; Ctrl and a number
 * keeps the selection as a group, the number alone takes it back, twice looks at it. The card does the same from code
 */
import type { World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { ranks } from './battle'

/** The player's army in three blocks, and a few of the enemy's across the field to send them at */
function army(world: World): void {
	ranks(world, UNIT.footman, PLAYER, { x: 18, z: 18 }, 8, 4)
	ranks(world, UNIT.archer, PLAYER, { x: 30, z: 18 }, 6, 3)
	world.spawn(UNIT.knight, { at: { x: 24, z: 16 }, owner: PLAYER })
	world.spawn(UNIT.mage, { at: { x: 24, z: 19 }, owner: PLAYER })
	ranks(world, UNIT.footman, ENEMY, { x: 24, z: 34 }, 6, 3)
}

export const selection: ExampleDef = {
	id: 'mechanics-selection',
	category: 'mechanics',
	title: 'Selection and control groups',
	summary:
		'Click, drag a box, double-click for all of a kind, Shift to add. Ctrl+1 keeps a selection as group 1 and 1 takes it back. The card selects by type, makes groups and pings the map from code.',
	tags: ['selection', 'select', 'control group', 'hotkeys', 'box', 'ping', 'minimap'],
	map: () => exampleField({ name: 'Selection', players: 2 }),
	start: (world) => army(world),
	source: ['examples/mechanics/selection.ts', 'examples/mechanics/looks.ts']
}
