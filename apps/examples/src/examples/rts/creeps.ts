/**
 * Creep camps: neutral monsters that guard a spot. Hit one and the whole camp comes, for whoever hurt it most; lead it
 * too far from home (its leash, 14 cells) and it gives up, walks back and heals. Cleared, a camp can come back
 * (`respawnCamp`). Camps come with the heroes pack, placed by a map or in code (`spawnCamp`)
 */
import { defineCommand, oneOf, type World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { clear, ownedOf } from './base'
import { camps, type CampSpot, withCamps } from './camps'
import { RTS } from './data'

/** Three camps across the north of the field */
export const CREEP_CAMPS: readonly CampSpot[] = [
	{ name: 'west', at: { x: 12, z: 34 }, types: [RTS.gnoll, RTS.gnoll, RTS.gnoll] },
	{ name: 'middle', at: { x: 24, z: 38 }, types: [RTS.ogre, RTS.brute, RTS.brute] },
	{ name: 'east', at: { x: 36, z: 34 }, types: [RTS.brute, RTS.gnoll, RTS.gnoll] }
]

/** Where the army waits, and pulls back to */
const HOME = { x: 24, z: 10 }

/** Eight footmen and four riflemen in the south by their hall and farms, the camps in the north */
function layOut(world: World): void {
	clear(world)
	// the supply the army takes: the hall's and three farms'
	world.spawn(RTS.townhall, { at: { x: 24, z: 4 }, owner: PLAYER })
	for (let i = 0; i < 3; i++) world.spawn(RTS.farm, { at: { x: 30 + i * 2.5, z: 4 }, owner: PLAYER })
	for (let i = 0; i < 12; i++) {
		const type = i < 8 ? RTS.footman : RTS.rifleman
		world.spawn(type, { at: { x: HOME.x - 3 + (i % 4) * 1.6, z: HOME.z + 2 - Math.floor(i / 4) * 1.6 }, owner: PLAYER, facing: 0 })
	}
	camps(world, CREEP_CAMPS)
}

/** The army goes for a camp */
export const attackCamp = defineCommand('rts.attackCamp', { camp: oneOf('west', 'middle', 'east') }, (world, player, { camp }) => {
	const spot = CREEP_CAMPS.find((each) => each.name === camp)!
	const army = ownedOf(world, player).filter((each) => each.isUnit)
	world.issue({ type: 'order', player, entities: army.map((each) => each.id), order: { type: 'attackMove', point: spot.at } })
})

/** The army runs home without fighting: the creeps chase as far as their leash, then go back to their camp */
export const pullBack = defineCommand('rts.pullBack', {}, (world, player) => {
	const army = ownedOf(world, player).filter((each) => each.isUnit)
	world.issue({ type: 'order', player, entities: army.map((each) => each.id), order: { type: 'move', point: HOME } })
})

export const resetCreeps = defineCommand('rts.resetCreeps', {}, (world) => layOut(world))

export const creeps: ExampleDef = {
	id: 'rts-creeps',
	category: 'rts',
	title: 'Creep camps',
	summary:
		'Three camps of neutral creeps guard their ground. Attack one and the whole camp answers; pull back and they chase only so far, then walk home and heal. Clear them all, or bring them back.',
	tags: ['creeps', 'neutral', 'camp', 'leash', 'aggro', 'jungle', 'monsters'],
	map: () => withCamps(exampleField({ name: 'Creeps', size: 48 }), CREEP_CAMPS),
	start: (world) => layOut(world),
	source: ['examples/rts/creeps.ts', 'examples/rts/camps.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
