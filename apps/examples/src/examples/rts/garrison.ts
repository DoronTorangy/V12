/**
 * A garrison: soldiers go into a tower, out of reach inside, and it shoots for them. A building that carries others is
 * one with `transport`; with `armed` it attacks only while someone is in it, and each one inside adds to its arrows.
 * Brought down, it lets them out alive, where a ship or a zeppelin takes them down with it
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'
import { clear } from './base'
import { CARRY, route } from './carry'
import { RTS } from './data'
import { outpostMap, roadAt } from './waterside'

/** Where the tower stands, before the hall it guards, and where the gnolls come from */
export const TOWER = { x: roadAt(22) + 2.5, z: 22 }
const DEN = { x: roadAt(35), z: 35 }

/** The hall and the tower before it on the road, four soldiers by the tower */
export function layOutGarrison(world: World): void {
	clear(world)
	world.setState(route, { moor: TOWER, across: TOWER, land: TOWER })
	world.spawn(RTS.townhall, { at: { x: 24, z: 13 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 18.5, z: 12 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 29.5, z: 12 }, owner: PLAYER })
	world.spawn(CARRY.tower, { at: TOWER, owner: PLAYER })
	;[UNIT.archer, UNIT.archer, UNIT.archer, UNIT.footman].forEach((type, i) =>
		world.spawn(type, { at: { x: TOWER.x - 4 + i * 1.6, z: 18.5 }, owner: PLAYER, facing: Math.PI / 2 })
	)
}

/** A pack of gnolls, four poachers and two brutes, comes down the way for the tower and the hall behind it */
export const gnollsCome = defineCommand('rts.gnollsCome', {}, (world) => {
	const pack = [RTS.gnoll, RTS.gnoll, RTS.brute, RTS.gnoll, RTS.gnoll, RTS.brute]
	const ids = pack.map((type, i) => world.spawn(type, { at: { x: DEN.x - 3 + (i % 3) * 3, z: DEN.z + Math.floor(i / 3) * 2 }, owner: ENEMY }).id)
	world.issue({ type: 'order', player: ENEMY, entities: ids, order: { type: 'attackMove', point: { x: TOWER.x, z: TOWER.z - 4 } } })
})

export const resetGarrison = defineCommand('rts.resetGarrison', {}, (world) => layOutGarrison(world))

export const garrison: ExampleDef = {
	id: 'rts-garrison',
	category: 'rts',
	title: 'Garrisoning a tower',
	summary:
		'Put the soldiers in the tower (or right-click it with them): it shoots only while someone is inside, harder for each. Send in the gnolls, then let them out with the Unload button, or bring the tower down and see them come out alive.',
	tags: ['garrison', 'tower', 'bunker', 'burrow', 'transport', 'board', 'unload', 'cargo', 'defend', 'armed'],
	map: outpostMap,
	start: (world) => layOutGarrison(world),
	source: ['examples/rts/garrison.ts', 'examples/rts/carry.ts', 'examples/rts/waterside.ts', 'examples/rts/looks.ts']
}
