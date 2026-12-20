/**
 * Outlines, rings and pings, on the rules' side: the brute of the player's, a bowman beside him, and two skeletons
 * across from them to mark. Everything marked is the screen's alone (`./marks.look.ts`)
 */
import type { Game } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { BRUTE } from './feel'

/** A skeleton that stands and takes what it is given: something of the enemy's to mark */
export const IDLE_SKELETON = 'fxIdleSkeleton'

export const MARKS_AT = { x: 24, z: 24 }

export const marks: ExampleDef = {
	id: 'fx-marks',
	category: 'fx',
	title: 'Outlines, rings and pings',
	summary:
		'How the screen marks things: the outline of what is selected and what the pointer is over, an outline of your own on a unit (a line, a glow, a pulse), rings on the ground, pings for the team and on the minimap. Hover and click the units; press the buttons.',
	tags: ['outline', 'selection', 'hover', 'glow', 'ring', 'ping', 'minimap', 'indicators', 'markers'],
	map: () => exampleField({ name: 'Field', players: 2 }),
	start: (world) => {
		// the brute and the bowman strike only when told: nothing here fights
		world.spawn(BRUTE, { at: { x: MARKS_AT.x - 2, z: MARKS_AT.z - 1.5 }, owner: PLAYER })
		world.spawn('fxBowman', { at: { x: MARKS_AT.x - 3.5, z: MARKS_AT.z - 2.5 }, owner: PLAYER })
		world.spawn(IDLE_SKELETON, { at: { x: MARKS_AT.x + 2.5, z: MARKS_AT.z + 2 }, owner: ENEMY })
		world.spawn(IDLE_SKELETON, { at: { x: MARKS_AT.x + 4, z: MARKS_AT.z + 0.5 }, owner: ENEMY })
	},
	source: ['examples/fx/marks.ts', 'examples/fx/marks.look.ts']
}

/** Registers the skeleton that stands */
export function marksRules(game: Game<any>): void {
	game.unit({ id: IDLE_SKELETON, name: 'Skeleton', kind: 'unit', radius: 0.45, stats: { health: 380, moveSpeed: 3 }, sight: 8 })
}
