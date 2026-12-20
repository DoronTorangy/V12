/**
 * Gathering: peasants dig gold at the mine and chop trees, carry a load at a time to the town hall and hand it in.
 * A worker is a unit type with `harvester`; a mine and a tree are resources (`resource`); the hall takes loads in
 * (`dropOff`). A mine takes one worker in at a time, so five or so keep it busy; each tree is felled once it is cut down
 */
import type { World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { base, clear, purse, startWork } from './base'

/** The base, its five peasants put to work, three on the gold and two in the wood */
export function harvestStart(world: World): void {
	clear(world)
	purse(world, PLAYER, 200, 50)
	base(world, PLAYER, { x: 26, z: 22 })
	startWork(world, PLAYER, 3)
}

export const harvest: ExampleDef = {
	id: 'rts-harvest',
	category: 'rts',
	title: 'Gold and lumber',
	summary:
		'Peasants dig gold at the mine and chop wood, carrying each load home to the town hall. Train more from the hall (or press Train a peasant) and send them to work with a right-click on the mine or a tree.',
	tags: ['economy', 'gather', 'harvest', 'workers', 'gold', 'lumber', 'resources', 'mine'],
	map: () => exampleField({ name: 'Homestead', size: 44 }),
	start: (world) => harvestStart(world),
	source: ['examples/rts/harvest.ts', 'examples/rts/base.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
