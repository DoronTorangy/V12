/**
 * What the heroes' innates need of the engine (items-and-spells plan, phase 4): healing past full health that becomes
 * a shield (`BuffDef.overheal`: Mercy's Echo), and abilities paid with health, not mana (`BuffDef.paysWithHealth`:
 * Blood Tithe), refused with too little health as the screen says
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, abilityRefusal, applyBuff, type BuffDef, checkRules, type Rules, shieldOf, type UnitTypeDef } from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1

const unit = (id: string, abilities: string[] = []): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, mana: 100, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 3, armor: 0 },
	sight: 10,
	abilities
})

const buffs: BuffDef[] = [
	{ id: 'mercy', name: 'Mercy’s Echo', overheal: { buff: 'echo', part: [0.5, 1], most: 0.25 } },
	{ id: 'echo', name: 'Echo', duration: 4 },
	{ id: 'bulwark-self', name: 'Thick Blood', overheal: { buff: 'echo', of: 'taken' } },
	{ id: 'tithe', name: 'Blood Tithe', paysWithHealth: 2 }
]

const abilities: AbilityDef[] = [
	{
		id: 'mend',
		name: 'Mend',
		target: 'unit',
		targets: { allies: true, self: false },
		range: 6,
		cooldown: 1,
		manaCost: 20,
		effects: [{ type: 'heal', amount: 100 }]
	},
	{ id: 'bolt', name: 'Bolt', target: 'none', cooldown: 0, manaCost: 30, effects: [] }
]

const rules = (): Rules => ({ id: 'innates', name: 'Innates', units: [unit('priest', ['mend', 'bolt']), unit('knight')], abilities, buffs })

describe('overheal', () => {
	it('healing past full health a healer gives becomes a shield on whoever it heals, by its part and up to its most', async () => {
		const world = await testWorld(rules())
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		const knight = world.spawn('knight', PLAYER, { x: 22, z: 20 })
		applyBuff(world, priest, 'mercy')
		knight.health = 380
		// 20 heals, 80 spills over: half of it at level 1
		expect(world.heal(knight, 100, priest)).toBe(20)
		expect(shieldOf(knight)).toBe(40)
		// more spills on top, up to a quarter of 400
		world.heal(knight, 200, priest)
		expect(shieldOf(knight)).toBe(100)
		// someone else's healing is not his to echo
		const other = world.spawn('knight', PLAYER, { x: 24, z: 20 })
		world.heal(other, 100)
		expect(shieldOf(other)).toBe(0)
		world.dispose()
	})

	it('of the healing a unit gets, where its buff says taken', async () => {
		const world = await testWorld(rules())
		const knight = world.spawn('knight', PLAYER, { x: 22, z: 20 })
		applyBuff(world, knight, 'bulwark-self')
		world.heal(knight, 50)
		expect(shieldOf(knight)).toBe(50)
		world.dispose()
	})

	it('through a cast heal, at the buff’s level', async () => {
		const world = await testWorld(rules())
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		const knight = world.spawn('knight', PLAYER, { x: 22, z: 20 })
		priest.abilities.find((state) => state.id === 'mend')!.level = 1
		applyBuff(world, priest, 'mercy', undefined, undefined, 2)
		knight.health = 399
		world.issue({
			type: 'cast',
			player: PLAYER,
			entities: [priest.id],
			ability: 'mend',
			target: knight.id,
			point: { x: knight.pos.x, z: knight.pos.z }
		})
		run(world, 2, () => shieldOf(knight) > 0)
		// 1 healed, all 99 of the rest a shield at level 2
		expect(shieldOf(knight)).toBe(99)
		world.dispose()
	})

	it('names a shield buff the rules have', () => {
		const game = rules()
		game.buffs!.push({ id: 'typo', name: 'Typo', overheal: { buff: 'ecko' } })
		expect(checkRules(game).find((problem) => problem.where === 'buffs.typo.overheal.buff')?.message).toMatch(/Did you mean "echo"/)
	})
})

describe('abilities paid with health', () => {
	it('cost health, at the buff’s rate, and no mana', async () => {
		const world = await testWorld(rules())
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		priest.abilities.find((state) => state.id === 'bolt')!.level = 1
		applyBuff(world, priest, 'tithe')
		world.issue({ type: 'cast', player: PLAYER, entities: [priest.id], ability: 'bolt' })
		run(world, 1, () => priest.health < priest.maxHealth)
		expect(priest.health).toBe(400 - 60)
		expect(priest.mana).toBe(100)
		world.dispose()
	})

	it('are refused with no more health than they cost, mana or none', async () => {
		const world = await testWorld(rules())
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		const bolt = priest.abilities.find((state) => state.id === 'bolt')!
		bolt.level = 1
		applyBuff(world, priest, 'tithe')
		priest.mana = 0
		priest.health = 60
		const facts = { level: 1, cooldown: 0, mana: 0, health: 60, maxHealth: 400, healthPerMana: 2 }
		expect(abilityRefusal(abilities[1], facts)?.key).toBe('notEnoughHealth')
		expect(abilityRefusal(abilities[1], { ...facts, health: 61 })).toBeUndefined()
		// without the buff: mana, which it has none of
		expect(abilityRefusal(abilities[1], { ...facts, health: 61, healthPerMana: 0 })?.key).toBe('notEnoughMana')
		world.issue({ type: 'cast', player: PLAYER, entities: [priest.id], ability: 'bolt' })
		run(world, 1)
		expect(priest.health).toBe(60)
		world.dispose()
	})
})
