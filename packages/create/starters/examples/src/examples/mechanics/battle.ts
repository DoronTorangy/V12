/**
 * Two armies, footmen in front and archers behind, facing each other across the field. Charge sends both at each
 * other on attack-moves: each unit fights what it meets on the way (`attackMove`), the footmen close in and surround,
 * the archers shoot from behind them
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

/** Ranks of a unit type round a point, `across` wide, 1.4 apart, facing `facing` (radians) */
export function ranks(world: World, type: string, owner: number, at: { x: number; z: number }, count: number, across = 5): void {
	for (let i = 0; i < count; i++) {
		const row = Math.floor(i / across)
		const column = i % across
		world.spawn(type, { at: { x: at.x + (column - (across - 1) / 2) * 1.4, z: at.z + row * 1.4 }, owner })
	}
}

/** The two armies of the battle example, facing each other across the field */
function battleArmies(world: World): void {
	ranks(world, UNIT.footman, PLAYER, { x: 24, z: 14 }, 10)
	ranks(world, UNIT.archer, PLAYER, { x: 24, z: 10 }, 5)
	ranks(world, UNIT.footman, ENEMY, { x: 24, z: 32 }, 10)
	ranks(world, UNIT.archer, ENEMY, { x: 24, z: 36 }, 5)
}

/** Sends both sides of the battle at each other, fighting what they meet (`attackMove`) */
export const charge = defineCommand('mechanics.charge', {}, (world) => {
	for (const unit of world.units.values()) {
		if (!unit.alive || (unit.owner !== PLAYER && unit.owner !== ENEMY)) continue
		unit.order('attackMove', { x: unit.pos.x, z: unit.owner === PLAYER ? 40 : 6 })
	}
})

/** Takes every unit away and lays the battle out again */
export const resetBattle = defineCommand('mechanics.reset', {}, (world) => {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	battleArmies(world)
})

export const battle: ExampleDef = {
	id: 'mechanics-battle',
	category: 'mechanics',
	title: 'Two armies',
	summary:
		'Footmen and archers against footmen and archers. Charge sends both sides at each other; select yours (click or drag) and right-click to lead them yourself.',
	tags: ['combat', 'fight', 'attack', 'selection', 'orders'],
	map: () => exampleField({ name: 'Battle', players: 2 }),
	start: (world) => battleArmies(world),
	source: ['examples/mechanics/battle.ts', 'examples/mechanics/looks.ts']
}
