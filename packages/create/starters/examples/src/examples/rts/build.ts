/**
 * Building: a worker `builds` building types. Told to build one at a spot, it walks there, the site is laid out and
 * paid for, and it hammers it up over the building's `buildTime`, the building rising as it goes. Placing one yourself
 * is the worker's card: select a peasant, pick a building, click the ground (green where it fits, red where it does not)
 */
import { defineCommand, oneOf, type World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { base, clear, ownedOf, purse, startWork } from './base'
import { RTS } from './data'

/** What the card's buttons build, and the spots each goes on in turn: a row of farms, a barracks, towers either side */
const SPOTS = {
	[RTS.farm]: [
		{ x: 20, z: 16 },
		{ x: 23, z: 16 },
		{ x: 26, z: 16 },
		{ x: 29, z: 16 }
	],
	[RTS.barracks]: [
		{ x: 34.5, z: 22.5 },
		{ x: 34.5, z: 27.5 }
	],
	[RTS.tower]: [
		{ x: 22, z: 11 },
		{ x: 30, z: 11 }
	]
} as const

/** The base with three peasants, two of them at work, and enough to build all the card has */
function layOut(world: World): void {
	clear(world)
	purse(world, PLAYER, 1500, 800)
	// four peasants: two at work, one on the gold and one in the wood, and two idle by the hall, the builders
	base(world, PLAYER, { x: 26, z: 24 }, { workers: 4 })
	startWork(world, PLAYER, 1, 2)
}

/**
 * A peasant told to build `unitType` on its next spot: the one nearest, idle ones first. A barracks must stand before a
 * tower can (`requires`); short of gold or lumber, nothing is laid out and the player is told why
 */
export const build = defineCommand('rts.build', { unitType: oneOf(RTS.farm, RTS.barracks, RTS.tower) }, (world, player, { unitType }) => {
	const spots = SPOTS[unitType]
	const spot = spots[ownedOf(world, player, unitType).length]
	// the builders: the two that do not gather, a barracks for the one and the rest for the other. What it is told
	// while it builds waits its turn (`queue`)
	const builders = ownedOf(world, player, RTS.peasant).filter((each) => each.orders[0]?.type !== 'harvest')
	const builder = builders[unitType === RTS.barracks ? 1 : 0] ?? builders[0]
	if (spot && builder) builder.order('build', { unitType, point: spot }, { queue: true })
})

export const resetBuild = defineCommand('rts.resetBuild', {}, (world) => layOut(world))

export const building: ExampleDef = {
	id: 'rts-build',
	category: 'rts',
	title: 'Building a base',
	summary:
		'Peasants walk to a spot, lay out a building and hammer it up as it rises. Press a button to build a farm, a barracks or a tower, or select a peasant and place one yourself from its card.',
	tags: ['build', 'construction', 'placement', 'worker', 'base', 'farm', 'barracks', 'tower'],
	map: () => exampleField({ name: 'Building site', size: 44 }),
	start: (world) => layOut(world),
	source: ['examples/rts/build.ts', 'examples/rts/base.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
