/**
 * A zeppelin over a cliff wall: a squad below the wall cannot walk up it (it has no ramp), so they board a zeppelin,
 * which flies up over the cliff and lets them out on the plateau. A flying transport is a unit type with `flying` and
 * `transport`: its passengers walk under it to get in, and get out on the ground nearest it
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'
import { clear } from './base'
import { CARRY, route } from './carry'
import { RTS } from './data'
import { edgeAt, plateauMap } from './waterside'

/** Where the zeppelin waits over the squad, where it flies to over the plateau, and where it lets them out up there */
const MOOR = { x: 15, z: 20 }
const ACROSS = { x: edgeAt(20) + 7, z: 20 }
const LAND = { x: edgeAt(20) + 8, z: 20 }

/** The squad below the wall, the zeppelin hanging over them, and a gold mine up on the plateau out of their reach */
export function layOutAirlift(world: World): void {
	clear(world)
	world.setState(route, { moor: MOOR, across: ACROSS, land: LAND })
	world.spawn(CARRY.zeppelin, { at: MOOR, owner: PLAYER, facing: Math.PI / 2 })
	const squad = [UNIT.footman, UNIT.footman, UNIT.footman, UNIT.archer, UNIT.archer, UNIT.mage]
	squad.forEach((type, i) =>
		world.spawn(type, { at: { x: 9.5 + Math.floor(i / 3) * 1.8, z: 18.2 + (i % 3) * 1.8 }, owner: PLAYER, facing: Math.PI / 2 })
	)
	world.spawn(RTS.goldmine, { at: { x: edgeAt(20) + 13, z: 26 }, owner: 0 })
}

export const resetAirlift = defineCommand('rts.resetAirlift', {}, (world) => layOutAirlift(world))

export const airlift: ExampleDef = {
	id: 'rts-zeppelin',
	category: 'rts',
	title: 'A zeppelin over a cliff',
	summary:
		'Nothing on foot gets up the cliff wall. Board the squad onto the zeppelin, fly it over the wall and unload on the plateau, or by hand: right-click the zeppelin with your units, then select it and right-click up top.',
	tags: ['transport', 'zeppelin', 'airship', 'flying', 'air', 'board', 'load', 'unload', 'cargo', 'cliff', 'plateau', 'drop'],
	map: plateauMap,
	start: (world) => layOutAirlift(world),
	source: ['examples/rts/airlift.ts', 'examples/rts/carry.ts', 'examples/rts/waterside.ts', 'examples/rts/looks.ts']
}
