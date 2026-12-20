/**
 * A transport ship across a river: footmen, archers and a mage board it from the west bank, it sails over and lets
 * them out on the east bank, where nothing that walks could go. A ship is a unit type with `naval` (it goes on deep
 * water and nowhere else) and `transport` (it carries others); what it carries goes down with it if it sinks
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'
import { clear } from './base'
import { CARRY, route } from './carry'
import { riverAt, riverMap } from './waterside'

/** Where the ship waits by the west bank, where it crosses to, and where it lets them out on the east bank */
const MOOR = { x: riverAt(20) - 3.4, z: 21.5 }
const ACROSS = { x: riverAt(20) + 3.4, z: 21.5 }
const LAND = { x: riverAt(20) + 9, z: 20 }

/** The squad on the west bank, by the jetty, and the ship by the bank waiting for them */
export function layOutFerry(world: World): void {
	clear(world)
	world.setState(route, { moor: MOOR, across: ACROSS, land: LAND })
	world.spawn(CARRY.ship, { at: MOOR, owner: PLAYER, facing: 0 })
	const squad = [UNIT.footman, UNIT.footman, UNIT.footman, UNIT.footman, UNIT.archer, UNIT.archer, UNIT.archer, UNIT.mage]
	squad.forEach((type, i) =>
		world.spawn(type, { at: { x: 9 + Math.floor(i / 4) * 1.8, z: 17.3 + (i % 4) * 1.8 }, owner: PLAYER, facing: Math.PI / 2 })
	)
}

export const resetFerry = defineCommand('rts.resetFerry', {}, (world) => layOutFerry(world))

export const ferry: ExampleDef = {
	id: 'rts-ferry',
	category: 'rts',
	title: 'Ferrying across a river',
	summary:
		'Board the squad onto the ship, sail it across the river and unload on the far bank, or play it by hand: right-click the ship with your units, select the ship and right-click the far bank. Sink it loaded to see what it carries go down with it.',
	tags: ['transport', 'ship', 'boat', 'naval', 'board', 'load', 'unload', 'cargo', 'river', 'water', 'ferry'],
	map: riverMap,
	start: (world) => layOutFerry(world),
	source: ['examples/rts/ferry.ts', 'examples/rts/carry.ts', 'examples/rts/waterside.ts', 'examples/rts/looks.ts']
}
