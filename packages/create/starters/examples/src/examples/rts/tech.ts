/**
 * Tech: a blacksmith `researches` upgrades, each level of one paid and studied in its own time, and what it gives goes
 * on every footman at once, and on every one trained after. Forged Swords' second level asks for a keep: the town hall
 * becomes one in place (`upgradesTo`), still a hall to everything that asks for one (`provides`)
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { base, clear, ownedOf, purse } from './base'
import { RTS } from './data'

/** A base with a barracks and a blacksmith up, six footmen drilling in front of them */
function layOut(world: World): void {
	clear(world)
	purse(world, PLAYER, 3000, 1500)
	base(world, PLAYER, { x: 22, z: 26 }, { workers: 0 })
	world.spawn(RTS.barracks, { at: { x: 30.5, z: 26.5 }, owner: PLAYER })
	world.spawn(RTS.blacksmith, { at: { x: 30.5, z: 21.5 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 34, z: 30 }, owner: PLAYER })
	for (let i = 0; i < 6; i++) world.spawn(RTS.footman, { at: { x: 21 + (i % 3) * 1.5, z: 17 - Math.floor(i / 3) * 1.5 }, owner: PLAYER, facing: 0 })
}

/** The town hall becomes a keep, as its card's button does: paid, and built over its own time in place */
export const toKeep = defineCommand('rts.toKeep', {}, (world, player) => {
	const [hall] = ownedOf(world, player, RTS.townhall)
	if (hall) world.issue({ type: 'upgradeBuilding', player, building: hall.id })
})

export const tech: ExampleDef = {
	id: 'rts-tech',
	category: 'rts',
	title: 'Upgrades and tech',
	summary:
		'The blacksmith researches Forged Swords and Iron Plating; each level lands on every footman at once. The second level of swords needs a keep: upgrade the town hall in place, then research again.',
	tags: ['research', 'upgrade', 'tech', 'tech tree', 'requires', 'blacksmith', 'keep', 'morph'],
	map: () => exampleField({ name: 'Smithy', size: 44 }),
	start: (world) => layOut(world),
	source: ['examples/rts/tech.ts', 'examples/rts/base.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
