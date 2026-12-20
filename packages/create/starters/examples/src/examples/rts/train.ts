/**
 * Training: a building `trains` unit types, a queue of them at a time, each paid for as it is queued and made in its
 * `buildTime`. Supply caps the army: each unit takes some (`supply`), halls and farms give it (`supplyGiven`). A
 * rally point sends what comes out where the player says. The rifleman asks for a blacksmith first (`requires`)
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { base, clear, ownedOf, purse } from './base'
import { RTS } from './data'

/** Where the rally button sends the new units: the field in front of the barracks */
export const RALLY = { x: 31, z: 28 }

/** A hall, a barracks, two farms and plenty of gold: all there is to train with */
function layOut(world: World): void {
	clear(world)
	purse(world, PLAYER, 2000, 500)
	base(world, PLAYER, { x: 26, z: 26 }, { workers: 0 })
	world.spawn(RTS.barracks, { at: { x: 32.5, z: 20.5 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 20, z: 18 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 23, z: 18 }, owner: PLAYER })
}

/** The barracks' rally point, out on the field: what it trains walks there as it comes out */
export const rally = defineCommand('rts.rally', {}, (world, player) => {
	const barracks = ownedOf(world, player, RTS.barracks)
	world.issue({ type: 'rally', player, buildings: barracks.map((each) => each.id), point: RALLY })
})

/** A blacksmith put down, built at once: the rifleman's requirement */
export const smithy = defineCommand('rts.smithy', {}, (world, player) => {
	if (!ownedOf(world, player, RTS.blacksmith).length) world.spawn(RTS.blacksmith, { at: { x: 36.5, z: 26.5 }, owner: player })
})

export const resetTrain = defineCommand('rts.resetTrain', {}, (world) => layOut(world))

export const training: ExampleDef = {
	id: 'rts-train',
	category: 'rts',
	title: 'Training and supply',
	summary:
		'A barracks trains footmen, a queue of five at a time, each paid as it is queued. Farms give the supply the army takes; riflemen need a blacksmith first. Set a rally point and new units walk there.',
	tags: ['train', 'queue', 'production', 'supply', 'food', 'rally', 'barracks', 'requires', 'tech'],
	map: () => exampleField({ name: 'Barracks', size: 44 }),
	start: (world) => layOut(world),
	source: ['examples/rts/train.ts', 'examples/rts/base.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
