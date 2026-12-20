/**
 * Cleave (`AttackDef.cleave`, `BuffDef.cleave`, items-and-spells plan, phase 2): a blow from up close strikes the
 * attacker's enemies round its target too, a part of its damage each, within a radius of the target and a cone from the
 * attacker through it. Not allies, not the target twice, not a ranged attack; the larger part of the attack's and its
 * buffs' counts; a game decides its own (`RuleSettings.combat.cleave`)
 */
import { describe, expect, it } from 'vitest'
import { applyBuff, checkRules, editableFields, type Entity, type Rules, type UnitTypeDef, type World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.4,
	stats: { health: 1000, attackDamage: 40, attackSpeed: 1, attackRange: 0.4, moveSpeed: 0, armor: 0 },
	sight: 10,
	...extra
})

function rules(settings?: Rules['settings']): Rules {
	return {
		id: 'cleave',
		name: 'Cleave',
		units: [
			unit('axeman', { attacks: [{ damagePoint: 0.1, acquisitionRange: 0, cleave: { part: 0.5, radius: 1.5, angle: Math.PI / 2 } }] }),
			unit('swordsman', { attacks: [{ damagePoint: 0.1, acquisitionRange: 0 }] }),
			unit('archer', {
				stats: { health: 1000, attackDamage: 40, attackSpeed: 1, attackRange: 5, moveSpeed: 0, armor: 0 },
				attacks: [{ damagePoint: 0.1, acquisitionRange: 0, projectileSpeed: 30, cleave: { part: 0.5, radius: 1.5 } }]
			}),
			unit('dummy', { stats: { health: 1000, moveSpeed: 0, armor: 0 } })
		],
		buffs: [
			{ id: 'great-cleave', name: 'Great Cleave', cleave: { part: [0.3, 0.8], radius: 2 } },
			{ id: 'small-cleave', name: 'Small Cleave', cleave: { part: 0.1, radius: 2 } }
		],
		settings
	}
}

interface Field {
	world: World
	attacker: Entity
	target: Entity
	behind: Entity
	beside: Entity
	far: Entity
	ally: Entity
}

/** An attacker facing east at its target, with an enemy behind it, one beside the attacker, one far, and an ally behind */
async function field(attacker = 'axeman', game = rules()): Promise<Field> {
	const world = await testWorld(game)
	const at = attacker === 'archer' ? 17 : 20
	const field: Field = {
		world,
		attacker: world.spawn(attacker, PLAYER, { x: at, z: 20 }),
		target: world.spawn('dummy', ENEMY, { x: 20.8, z: 20 }),
		behind: world.spawn('dummy', ENEMY, { x: 21.8, z: 20 }),
		beside: world.spawn('dummy', ENEMY, { x: 20.2, z: 21.3 }),
		far: world.spawn('dummy', ENEMY, { x: 25, z: 20 }),
		ally: world.spawn('dummy', PLAYER, { x: 21.6, z: 20.8 })
	}
	run(world, 0.1)
	return field
}

const hurt = (entity: Entity) => entity.maxHealth - entity.health

/** Has the attacker strike its target until the first blow lands */
function strike({ world, attacker, target }: Field): void {
	order(world, [attacker], { type: 'attack', target: target.id })
	run(world, 3, () => hurt(target) > 0)
	// and whatever flies to land
	run(world, 0.5)
}

describe('cleave', () => {
	it('strikes the enemies behind the target, a part of the blow, inside its cone', async () => {
		const f = await field()
		strike(f)
		expect(hurt(f.target)).toBe(40)
		expect(hurt(f.behind)).toBe(20)
		// beside the attacker: near the target, but out of the cone
		expect(hurt(f.beside)).toBe(0)
		expect(hurt(f.far)).toBe(0)
		expect(hurt(f.ally)).toBe(0)
		f.world.dispose()
	})

	it('of a buff, all round the target, the larger part of the attack’s and the buff’s at its level', async () => {
		const f = await field('swordsman')
		applyBuff(f.world, f.attacker, 'small-cleave')
		applyBuff(f.world, f.attacker, 'great-cleave', undefined, undefined, 2)
		strike(f)
		expect(hurt(f.behind)).toBeCloseTo(32, 6)
		// all round the target: beside the attacker too
		expect(hurt(f.beside)).toBeCloseTo(32, 6)
		expect(hurt(f.ally)).toBe(0)
		f.world.dispose()
	})

	it('is not of a shot: a ranged attack does not cleave, and the rules say so', async () => {
		const f = await field('archer')
		strike(f)
		expect(hurt(f.target)).toBe(40)
		expect(hurt(f.behind)).toBe(0)
		expect(checkRules(rules()).map((problem) => problem.where)).toContain('units.archer.attacks[0].cleave')
		f.world.dispose()
	})

	it('is the game’s to decide: none at all', async () => {
		const f = await field('axeman', rules({ combat: { cleave: () => undefined } }))
		strike(f)
		expect(hurt(f.behind)).toBe(0)
		f.world.dispose()
	})

	it('is offered by the Data panel, on each attack and on a buff, with the other new fields of a buff', () => {
		const game = { ...rules(), editable: 'all' as const }
		const unitFields = editableFields(game, 'units', game.units[1]).map((field) => field.path)
		expect(unitFields).toEqual(expect.arrayContaining(['attacks.0.cleave.part', 'attacks.0.cleave.radius', 'attacks.0.cleave.angle']))
		const buffFields = editableFields(game, 'buffs', { id: 'any', name: 'Any' }).map((field) => field.path)
		expect(buffFields).toEqual(expect.arrayContaining(['tags', 'phasing', 'cleave.part', 'overheal.buff', 'paysWithHealth']))
	})

	it('a cleave that reaches nobody is said by the rules', () => {
		const game = rules()
		game.buffs!.push({ id: 'nothing', name: 'Nothing', cleave: { part: 0, radius: 0 } })
		const where = checkRules(game).map((problem) => problem.where)
		expect(where).toContain('buffs.nothing.cleave.part')
		expect(where).toContain('buffs.nothing.cleave.radius')
	})
})
