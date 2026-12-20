/**
 * Blood and the marks it leaves, on the rules' side: footmen against skeletons, a fight to start and to lay out again.
 * The blood is the screen's (`./blood.look.ts`, the view's `units.blood`): the rules only deal the blows
 */
import { defineCommand, type Game, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

export const SKELETON = 'fxSkeleton'

/** Two ranks facing each other across the middle */
function lineUp(world: World): void {
	for (let i = 0; i < 6; i++) {
		world.spawn(UNIT.footman, { at: { x: 20.5 + i * 1.4, z: 19 }, owner: PLAYER })
		world.spawn(SKELETON, { at: { x: 20.5 + i * 1.4, z: 29 }, owner: ENEMY })
	}
}

/** Both sides go at each other, fighting what they meet */
export const clash = defineCommand('fx.clash', {}, (world) => {
	for (const unit of world.units.values()) {
		if (!unit.alive) continue
		if (unit.owner === PLAYER) unit.order('attackMove', { x: unit.pos.x, z: 30 })
		if (unit.owner === ENEMY) unit.order('attackMove', { x: unit.pos.x, z: 18 })
	}
})

/** Takes everyone away and lines them up again: the blood on the ground stays, drying */
export const lineUpAgain = defineCommand('fx.lineUp', {}, (world) => {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	lineUp(world)
})

export const blood: ExampleDef = {
	id: 'fx-blood',
	category: 'fx',
	title: 'Blood and what it leaves',
	summary:
		'Footmen against skeletons with blood on: a spray where each blow lands, a burst where one dies, pools and splatters left on the ground to dry. Fight, then line them up again and fight on the stains; turn blood off to see the same fight without.',
	tags: ['blood', 'gore', 'decals', 'splatter', 'pools', 'BloodLook', 'death'],
	map: () => exampleField({ name: 'Field', players: 2, tile: 'dirt' }),
	start: lineUp,
	source: ['examples/fx/blood.ts', 'examples/fx/blood.look.ts']
}

/** Registers the skeletons and the commands */
export function bloodRules(game: Game<any>): void {
	game.unit({
		id: SKELETON,
		name: 'Skeleton',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 380, attackDamage: 16, attackSpeed: 1, attackRange: 0.5, armor: 8, moveSpeed: 3.6 },
		sight: 10,
		attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
	})
	game.command(clash)
	game.command(lineUpAgain)
}
