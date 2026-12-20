/**
 * Damage types, armor and magic resist. An attack deals `physical` damage unless it says `magic` (or `true`, which
 * nothing lessens); armor lessens what is physical and magic resist what is magic, 100 of either halving it. Four
 * targets in a square: two plated (armor 100), two warded (magic resist 100), each shot by archers or by sorceresses
 */
import { defineCommand, type UnitTypeDef, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

/** A post in plate: armor 100, no magic resist. Ignored by everyone but who is told to hit it (`ignored`), and it never dies (`undying`) */
export const plated: UnitTypeDef = {
	id: 'mechanicsPlated',
	name: 'Plated post',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 4000, armor: 100, moveSpeed: 0 },
	sight: 2,
	ignored: true,
	undying: true
}

/** A post with a ward: magic resist 100, no armor */
export const warded: UnitTypeDef = { ...plated, id: 'mechanicsWarded', name: 'Warded post', stats: { health: 4000, magicResist: 100, moveSpeed: 0 } }

/** A sorceress: she shoots bolts of magic (`damageType: 'magic'`), as hard as an archer's arrows */
export const sorceress: UnitTypeDef = {
	id: 'mechanicsSorceress',
	name: 'Sorceress',
	kind: 'unit',
	radius: 0.42,
	stats: { health: 260, attackDamage: 18, attackSpeed: 1, attackRange: 7, moveSpeed: 4 },
	sight: 11,
	attacks: [{ damageType: 'magic', damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 18 }]
}

/** The four targets, by where they stand: what shoots each, and what it is */
export const TARGETS = [
	{ name: 'plated · arrows', type: plated.id, shooter: UNIT.archer, at: { x: 18, z: 28 } },
	{ name: 'plated · magic', type: plated.id, shooter: sorceress.id, at: { x: 30, z: 28 } },
	{ name: 'warded · arrows', type: warded.id, shooter: UNIT.archer, at: { x: 18, z: 18 } },
	{ name: 'warded · magic', type: warded.id, shooter: sorceress.id, at: { x: 30, z: 18 } }
] as const

/** The targets, whole, each with two shooters in front of it, standing still (`hold`) */
function layOut(world: World): void {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	for (const each of TARGETS) {
		// the enemy's, which nobody goes for unless told to (`ignored`)
		world.spawn(each.type, { at: each.at, owner: ENEMY, name: each.name })
		for (const side of [-1, 1])
			world.spawn(each.shooter, { at: { x: each.at.x + side * 1.2, z: each.at.z - 5 }, owner: PLAYER, facing: 0 }).order('hold')
	}
}

/** Each pair of shooters fires at its own target */
export const fire = defineCommand('mechanics.fire', {}, (world, player) => {
	for (const each of TARGETS) {
		const target = world.named(each.name)
		if (!target) continue
		// the two that stand in front of it, 5 cells off
		const shooters = [...world.units.values()].filter(
			(unit) => unit.alive && unit.owner === player && Math.abs(unit.pos.x - each.at.x) < 3 && Math.abs(unit.pos.z - (each.at.z - 5)) < 2
		)
		world.issue({ type: 'order', player, entities: shooters.map((unit) => unit.id), order: { type: 'attack', target: target.id } })
	}
})

export const resetDamage = defineCommand('mechanics.resetDamage', {}, (world) => layOut(world))

export const damage: ExampleDef = {
	id: 'mechanics-damage',
	category: 'mechanics',
	title: 'Armor and damage types',
	summary:
		'Arrows deal physical damage, which armor lessens; a sorceress’s bolts deal magic, which magic resist lessens. Press Fire and watch what each post loses: the plated one shrugs off arrows, the warded one bolts.',
	tags: ['armor', 'magic resist', 'damage type', 'physical', 'magic', 'mitigation', 'combat'],
	map: () => exampleField({ name: 'Range', players: 2 }),
	start: (world) => layOut(world),
	source: ['examples/mechanics/damage.ts', 'examples/mechanics/looks.ts']
}
