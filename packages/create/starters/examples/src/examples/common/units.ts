/**
 * The units the examples share: a footman, an archer, a mage, a knight who is a hero, and a dummy to hit. Each is
 * data (`UnitTypeDef`); how each looks is `./looks.ts`. A category with units of its own registers them in its
 * `index.ts`, its ids starting with the category's (`fx.target`)
 */
import { defineIds, type Game, type IdOf, type UnitTypeDef } from '@v12-engine/engine'

/** The shared units' ids: `UNIT.footman` everywhere else */
export const UNIT = defineIds('footman', 'archer', 'mage', 'knight', 'dummy')
export type SharedUnit = IdOf<typeof UNIT>

/** The two sides an example sets against each other: the player, and the one it fights */
export const PLAYER = 1
export const ENEMY = 2

const units: UnitTypeDef[] = [
	{
		id: UNIT.footman,
		name: 'Footman',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 420, attackDamage: 14, attackSpeed: 1.1, attackRange: 0.5, armor: 12, moveSpeed: 4 },
		sight: 10,
		attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
	},
	{
		id: UNIT.archer,
		name: 'Archer',
		kind: 'unit',
		radius: 0.42,
		stats: { health: 260, attackDamage: 18, attackSpeed: 1, attackRange: 7, moveSpeed: 4.2 },
		sight: 11,
		attacks: [{ damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 26 }]
	},
	{
		id: UNIT.mage,
		name: 'Mage',
		kind: 'unit',
		radius: 0.42,
		stats: { health: 300, mana: 400, manaRegen: 4, attackDamage: 16, attackSpeed: 0.9, attackRange: 6, moveSpeed: 4 },
		sight: 11,
		attacks: [{ damagePoint: 0.5, acquisitionRange: 7, projectileSpeed: 18 }]
	},
	{
		id: UNIT.knight,
		name: 'Knight',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 900, healthRegen: 2, mana: 500, manaRegen: 5, attackDamage: 42, attackSpeed: 0.8, attackRange: 0.6, armor: 30, moveSpeed: 4.4 },
		sight: 12,
		attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
		hero: { learns: [], growth: { stats: { health: 80, mana: 30, attackDamage: 3, armor: 3 } }, maxLevel: 10 },
		inventory: 6,
		level: 1
	},
	{
		// stands where it is put and takes what it is given: what an effect or an ability is tried on
		id: UNIT.dummy,
		name: 'Training dummy',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 5000, healthRegen: 50, moveSpeed: 0 },
		sight: 4
	}
]

/** Registers the shared units on the game */
export function sharedUnits(game: Game<any>): void {
	for (const unit of units) game.unit(unit)
}
