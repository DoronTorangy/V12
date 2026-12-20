/**
 * Missiles and impacts, on the rules' side: five shooters, each across from a dummy of its own. To the rules they are
 * five ranged units alike; what each shot looks like, as it flies and where it lands, is all the client's
 * (`./shots.look.ts`). They shoot only when told (`fx.shoot`): they look for nothing to shoot of themselves
 */
import { defineCommand, type Game, text, type UnitTypeDef } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

/** The shooters' ids, in their lanes from left to right */
export const SHOOTERS = ['fxBowman', 'fxFireMage', 'fxFrostMage', 'fxStormMage', 'fxBombardier'] as const

/** A ranged unit that shoots `speed` cells a second at what it is told to, from `range` away */
const shooter = (id: string, name: string, speed: number, cooldown = 1.2): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.42,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1 / cooldown, attackRange: 12, moveSpeed: 0 },
	sight: 14,
	// it looks for nothing to shoot: what it shoots is what `fx.shoot` says
	attacks: [{ damagePoint: 0.45, acquisitionRange: 0, projectileSpeed: speed }]
})

const units: UnitTypeDef[] = [
	shooter(SHOOTERS[0], 'Bowman', 24, 0.9),
	shooter(SHOOTERS[1], 'Fire mage', 13),
	shooter(SHOOTERS[2], 'Frost mage', 16),
	shooter(SHOOTERS[3], 'Storm mage', 30, 1.4),
	shooter(SHOOTERS[4], 'Bombardier', 11, 1.8)
]

/** Where each lane is across, and where its shooter and its dummy stand */
export const laneX = (lane: number) => 16 + lane * 4
export const SHOOTER_Z = 20
export const DUMMY_Z = 29

/** Sets one shooter or all of them (`all`) on their dummies, or (`none`) stops them all */
export const shoot = defineCommand('fx.shoot', { who: text }, (world, _player, { who }) => {
	const dummies = [...world.units.values()].filter((unit) => unit.def.id === UNIT.dummy && unit.alive)
	for (const unit of world.units.values()) {
		if (!unit.alive || !(SHOOTERS as readonly string[]).includes(unit.def.id)) continue
		const dummy = dummies.sort((a, b) => Math.abs(a.pos.x - unit.pos.x) - Math.abs(b.pos.x - unit.pos.x))[0]
		if (dummy && (who === 'all' || who === unit.def.id)) unit.order('attack', dummy)
		else unit.order('stop')
	}
})

export const shots: ExampleDef = {
	id: 'fx-shots',
	category: 'fx',
	title: 'Missiles and impacts',
	summary:
		"Five shooters, five looks of a shot: an arrow on an arc, a fireball that explodes, a frost bolt, a storm bolt that calls lightning down, a bomb trailing smoke. Pick who shoots; each shot is the unit look's `shot`, with its effect as it flies and its impact.",
	tags: ['projectile', 'missile', 'shot', 'impact', 'fireball', 'arrow', 'trail', 'ShotDef'],
	// two players: the shooters' and the dummies' they shoot
	map: () => exampleField({ name: 'Range', players: 2 }),
	start: (world) => {
		SHOOTERS.forEach((type, lane) => {
			world.spawn(type, { at: { x: laneX(lane), z: SHOOTER_Z }, owner: PLAYER, facing: 0 })
			world.spawn(UNIT.dummy, { at: { x: laneX(lane), z: DUMMY_Z }, owner: ENEMY })
		})
	},
	source: ['examples/fx/shots.ts', 'examples/fx/shots.look.ts']
}

/** Registers the shooters and their command */
export function shotsRules(game: Game<any>): void {
	for (const unit of units) game.unit(unit)
	game.command(shoot)
}
