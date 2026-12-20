/**
 * The feel of a hit, on the rules' side: a brute and dummies to strike. A blow is damage dealt with `world.damage`
 * (an attack's, a critical one, one that kills); the flash, the flinch, the pause, the shake and the streak of the swing
 * are all the screen's (`./feel.look.ts`, the view's `feel`)
 */
import { defineCommand, type Game, oneOf } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { nearestEnemy } from './fight'

export const BRUTE = 'fxBrute'
export const BRUTE_AT = { x: 24, z: 22 }

/** The brute strikes the nearest dummy: a plain blow, a critical one, or one that kills a footman brought for it */
export const strike = defineCommand('fx.strike', { kind: oneOf('hit', 'crit', 'kill') }, (world, _player, { kind }) => {
	const brute = [...world.units.values()].find((unit) => unit.def.id === BRUTE && unit.alive)
	if (!brute) return
	if (kind === 'kill') {
		// a footman to fall, in front of the brute: the blow that kills it is a critical one, the most the screen shows
		const victim = world.spawn(UNIT.footman, { at: { x: brute.pos.x + 1.4, z: brute.pos.z + 0.4 }, owner: ENEMY })
		world.damage(victim, 9999, brute, { attack: true, crit: true })
		return
	}
	const dummy = nearestEnemy(world, brute)
	if (dummy) world.damage(dummy, kind === 'crit' ? 180 : 60, brute, { attack: true, crit: kind === 'crit' })
})

export const feel: ExampleDef = {
	id: 'fx-hit-feel',
	category: 'fx',
	title: 'The feel of a hit',
	summary:
		'What makes a blow land: the struck flashes and flinches, both pause a few frames on a critical strike or a kill (hit-stop), the view shakes, the swing leaves a streak. Strike, crit or kill, or let the brute swing on his own.',
	tags: ['feel', 'hit-stop', 'flash', 'flinch', 'shake', 'trail', 'crit', 'juice', 'FeelLook'],
	map: () => exampleField({ name: 'Yard', players: 2 }),
	start: (world) => {
		world.spawn(BRUTE, { at: BRUTE_AT, owner: PLAYER })
		world.spawn(UNIT.dummy, { at: { x: BRUTE_AT.x + 1.5, z: BRUTE_AT.z + 1 }, owner: ENEMY })
		world.spawn(UNIT.dummy, { at: { x: BRUTE_AT.x - 2.5, z: BRUTE_AT.z + 2 }, owner: ENEMY })
	},
	source: ['examples/fx/feel.ts', 'examples/fx/feel.look.ts', 'examples/fx/fight.ts']
}

/** Registers the brute and the command */
export function feelRules(game: Game<any>): void {
	game.unit({
		id: BRUTE,
		name: 'Brute',
		kind: 'unit',
		radius: 0.55,
		stats: { health: 2000, attackDamage: 70, attackSpeed: 0.9, attackRange: 0.8, armor: 20, moveSpeed: 3.5 },
		sight: 10,
		// he strikes when told (`fx.fight`, `fx.strike`), not of himself
		attacks: [{ damagePoint: 0.45, acquisitionRange: 0 }]
	})
	game.command(strike)
}
