/**
 * Triggers and consumption (E2E-PLAN AB7): what a unit's passives (its abilities', its items', the buffs it carries) set
 * off when its attacks land (`onHit`, every `every`th, `consumes`), it is hurt (`onDamaged`), its abilities hit
 * (`onAbilityHit`), it kills (`onKill`), its health falls low (`onLowHealth`), each on its `cooldown`; `removeBuff`,
 * `BuffDef.breaksOn`, `onCarrierDeath` and `onMaxStacks`. Famous abilities of classic RTS and MOBA games written as data
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	attacksCounted,
	type BuffDef,
	checkRules,
	damaged,
	editableFields,
	effectFields,
	type Entity,
	hasBuff,
	type Rules,
	shieldOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 50, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4, armor: 0 },
	sight: 14,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 0 }],
	abilities,
	...extra
})

const buffs: BuffDef[] = [
	// Thorns Aura: melee attackers take back a third of what they dealt
	{ id: 'thorns', name: 'Thorns', passive: [{ type: 'onDamaged', melee: true, effects: [{ type: 'damage', byDamage: 0.3, damageType: 'true' }] }] },
	// Frost Armor, on an ally: whoever strikes it is slowed
	{
		id: 'frost-armor',
		name: 'Frost Armor',
		duration: 45,
		stats: { armor: 3 },
		passive: [{ type: 'onDamaged', attack: true, effects: [{ type: 'buff', buff: 'chilled' }] }]
	},
	{ id: 'hunter-marked', name: 'Marked', harmful: true, duration: 30 },
	{ id: 'chilled', name: 'Chilled', harmful: true, duration: 5, percent: { moveSpeed: -0.3 } },
	// Sleep: out cold until hurt
	{ id: 'sleep', name: 'Sleep', harmful: true, duration: 10, stun: true, breaksOn: ['damage'] },
	// Wind Walk: unseen and fast until it attacks or casts; the attack that breaks it hits harder
	{
		id: 'wind-walk',
		name: 'Wind Walk',
		duration: 20,
		invisible: true,
		percent: { moveSpeed: 0.5 },
		breaksOn: ['attack', 'cast'],
		passive: [{ type: 'onHit', effects: [{ type: 'damage', amount: 100, damageType: 'true' }] }]
	},
	// Doom: a demon where its carrier dies, the caster's
	{ id: 'doom', name: 'Doom', harmful: true, duration: 30, silence: true, onCarrierDeath: [{ type: 'spawn', unit: 'demon' }] },
	// Curator' Soul Strike: the next attack, and a stack of souls when it kills
	{ id: 'siphoning', name: 'Soul Strike', duration: 5 },
	{ id: 'souls', name: 'Souls', maxStacks: 1000, stats: { attackDamage: 3 }, perStack: true },
	// Monk's Flurry: two faster attacks
	{ id: 'flurry', name: 'Flurry', duration: 3, maxStacks: 2, percent: { attackSpeed: 0.4 } },
	// Lightmage's Illumination: popped by her next attack for more
	{ id: 'illumination', name: 'Illumination', harmful: true, duration: 6 },
	{ id: 'barrier', name: 'Mana Barrier', duration: 10, shield: 300 },
	// Inventor's Gravity Field: three stacks and it is a stun, the stacks spent
	{
		id: 'gravity',
		name: 'Gravity Field',
		harmful: true,
		duration: 2,
		maxStacks: 3,
		onMaxStacks: [{ type: 'buff', buff: 'stunned', duration: 1.5 }, { type: 'removeBuff', buff: 'gravity' }]
	},
	{ id: 'stunned', name: 'Stunned', harmful: true, stun: true },
	// two who hurt back whoever hurts them, attack or not: they never echo
	{ id: 'spite', name: 'Spite', passive: [{ type: 'onDamaged', effects: [{ type: 'damage', amount: 10, damageType: 'true' }] }] }
]

const abilities: AbilityDef[] = [
	{ id: 'thorns-aura', name: 'Thorns Aura', target: 'passive', effects: [{ type: 'aura', buff: 'thorns', radius: 8 }] },
	{ id: 'frost-armor', name: 'Frost Armor', target: 'unit', range: 10, targets: { allies: true, self: true }, effects: [{ type: 'buff', buff: 'frost-armor' }] },
	{ id: 'sleep', name: 'Sleep', target: 'unit', range: 10, targets: { enemies: true }, effects: [{ type: 'buff', buff: 'sleep' }] },
	{ id: 'wind-walk', name: 'Wind Walk', target: 'none', effects: [{ type: 'buff', buff: 'wind-walk', on: 'caster' }] },
	{ id: 'doom', name: 'Doom', target: 'unit', range: 10, targets: { enemies: true }, effects: [{ type: 'buff', buff: 'doom' }] },
	{
		id: 'siphoning-strike',
		name: 'Soul Strike',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'siphoning', on: 'caster' }],
		passive: [
			{ type: 'onHit', whileBuff: 'siphoning', consumes: true, effects: [{ type: 'damage', amount: 40, damageType: 'true' }] },
			{ type: 'onKill', whileBuff: 'siphoning', effects: [{ type: 'buff', buff: 'souls', stack: true, on: 'caster' }] }
		]
	},
	{
		id: 'flurry',
		name: 'Flurry',
		target: 'passive',
		effects: [{ type: 'onHit', whileBuff: 'flurry', consumes: true, effects: [{ type: 'heal', amount: 15, on: 'caster' }] }]
	},
	// Virtuoso's Whisper: the fourth shot is a crit
	{ id: 'whisper', name: 'Whisper', target: 'passive', effects: [{ type: 'onHit', every: 4, effects: [{ type: 'damage', amount: 75, damageType: 'true' }] }] },
	{
		id: 'illumination',
		name: 'Illumination',
		target: 'passive',
		effects: [
			{ type: 'onHit', effects: [{ type: 'damage', amount: 60, damageType: 'true', ifBuff: 'illumination' }, { type: 'removeBuff', buff: 'illumination' }] }
		]
	},
	// Vixen's Soul Sip: her abilities' hits heal her
	{ id: 'essence-theft', name: 'Soul Sip', target: 'passive', effects: [{ type: 'onAbilityHit', effects: [{ type: 'heal', amount: 20, on: 'caster' }] }] },
	{ id: 'orb', name: 'Glimmer Orb', target: 'none', effects: [{ type: 'damage', amount: 80, radius: 6, damageType: 'true' }] },
	// Golem's Mana Barrier: a shield once below 30%, a minute and a half before the next
	{ id: 'mana-barrier', name: 'Mana Barrier', target: 'passive', effects: [{ type: 'onLowHealth', below: 0.3, cooldown: 90, effects: [{ type: 'buff', buff: 'barrier' }] }] },
	{ id: 'gravity-field', name: 'Gravity Field', target: 'none', effects: [{ type: 'buff', buff: 'gravity', radius: 6, stack: true }] },
	{ id: 'spite', name: 'Spite', target: 'passive', effects: [{ type: 'aura', buff: 'spite', radius: 1 }] },
	// Hunter's Quarry Mark: a kill of one marked gives a stack, asked of the one killed (B44)
	{
		id: 'hunter-mark',
		name: 'Quarry Mark',
		target: 'passive',
		effects: [{ type: 'onKill', effects: [{ type: 'if', target: { buff: 'hunter-marked' }, effects: [{ type: 'buff', buff: 'souls', stack: true, on: 'caster' }] }] }]
	}
]

const game: Rules = {
	id: 'triggers',
	name: 'Triggers',
	units: [
		unit('hero', abilities.map((ability) => ability.id)),
		unit('archer', [], { attacks: [{ damagePoint: 0.2, acquisitionRange: 0, projectileSpeed: 30 }], stats: { health: 1000, attackDamage: 50, attackSpeed: 1, attackRange: 6, moveSpeed: 4 } }),
		unit('dummy', []),
		// what neither strikes back nor walks: a post to hit, a keeper of an aura
		unit('post', [], { attacks: [] }),
		unit('sage', abilities.map((ability) => ability.id), { attacks: [] }),
		unit('demon', [])
	],
	abilities,
	buffs
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(): Promise<World> {
	const world = await testWorld(game, { size: 64 })
	worlds.push(world)
	return world
}

/** A unit of the given type with only the abilities named learned */
function spawn(world: World, type: string, owner: number, x: number, z: number, learned: string[] = []): Entity {
	const entity = world.spawn(type, owner, { x, z })
	for (const state of entity.abilities) state.level = learned.includes(state.id) ? 1 : 0
	return entity
}

const attack = (world: World, attacker: Entity, target: Entity) =>
	world.issue({ type: 'order', player: attacker.owner, entities: [attacker.id], order: { type: 'attack', target: target.id } })

const cast = (world: World, caster: Entity, ability: string, target?: Entity) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		target: target?.id,
		point: target ? { x: target.pos.x, z: target.pos.z } : { x: caster.pos.x, z: caster.pos.z }
	})

/** Counts the attacks of a unit that land */
function hits(world: World, attacker: Entity): { count: number } {
	const counted = { count: 0 }
	world.events.on(damaged, ({ source, attack }) => {
		if (source === attacker && attack) counted.count++
	})
	return counted
}

const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('RTS-style triggers', () => {
	it('Thorns Aura: a melee attacker takes back 30% of what it dealt, an archer nothing', async () => {
		const world = await made()
		const keeper = spawn(world, 'sage', PLAYER, 10, 30, ['thorns-aura'])
		const brute = spawn(world, 'dummy', ENEMY, 11.2, 30)
		const archer = spawn(world, 'archer', ENEMY, 14, 30)
		run(world, 1, () => hasBuff(keeper, 'thorns'))
		expect(hasBuff(keeper, 'thorns')).toBe(true)
		const brutal = hits(world, brute)
		attack(world, brute, keeper)
		attack(world, archer, keeper)
		run(world, 3.5)
		expect(brutal.count).toBeGreaterThan(1)
		expect(lost(brute)).toBeCloseTo(brutal.count * 15, 6)
		expect(lost(archer)).toBe(0)
	})

	it('Frost Armor: whoever strikes the one wearing it is chilled', async () => {
		const world = await made()
		const lich = spawn(world, 'hero', PLAYER, 10, 30, ['frost-armor'])
		const ally = spawn(world, 'dummy', PLAYER, 12, 30)
		const brute = spawn(world, 'dummy', ENEMY, 13.2, 30)
		world.step()
		cast(world, lich, 'frost-armor', ally)
		run(world, 0.5, () => hasBuff(ally, 'frost-armor'))
		expect(hasBuff(brute, 'chilled')).toBe(false)
		attack(world, brute, ally)
		run(world, 1.5, () => hasBuff(brute, 'chilled'))
		expect(hasBuff(brute, 'chilled')).toBe(true)
	})

	it('Sleep: out cold until hurt, and the blow wakes it', async () => {
		const world = await made()
		const dreadlord = spawn(world, 'hero', PLAYER, 10, 30, ['sleep'])
		const sleeper = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		cast(world, dreadlord, 'sleep', sleeper)
		run(world, 0.5, () => hasBuff(sleeper, 'sleep'))
		run(world, 2)
		expect(hasBuff(sleeper, 'sleep')).toBe(true)
		world.damage(sleeper, 5, dreadlord, { ability: 'sleep' })
		expect(hasBuff(sleeper, 'sleep')).toBe(false)
	})

	it('Wind Walk: the attack that breaks it hits for 100 more; a cast breaks it too', async () => {
		const world = await made()
		const blademaster = spawn(world, 'hero', PLAYER, 10, 30, ['wind-walk', 'sleep'])
		const dummy = spawn(world, 'dummy', ENEMY, 11.2, 30)
		world.step()
		cast(world, blademaster, 'wind-walk')
		run(world, 0.3, () => hasBuff(blademaster, 'wind-walk'))
		expect(hasBuff(blademaster, 'wind-walk')).toBe(true)
		const struck = hits(world, blademaster)
		attack(world, blademaster, dummy)
		run(world, 2, () => struck.count === 1)
		expect(lost(dummy)).toBe(150)
		expect(hasBuff(blademaster, 'wind-walk')).toBe(false)
		run(world, 1.2, () => struck.count === 2)
		expect(lost(dummy)).toBe(200)
		// walked again, and broken by a cast
		blademaster.abilities.forEach((state) => (state.cooldown = 0))
		cast(world, blademaster, 'wind-walk')
		run(world, 0.3, () => hasBuff(blademaster, 'wind-walk'))
		cast(world, blademaster, 'sleep', dummy)
		run(world, 0.5, () => hasBuff(dummy, 'sleep'))
		expect(hasBuff(blademaster, 'wind-walk')).toBe(false)
	})

	it("Doom: who dies carrying it leaves a demon, the caster's", async () => {
		const world = await made()
		const pitLord = spawn(world, 'hero', PLAYER, 10, 30, ['doom'])
		const doomed = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		cast(world, pitLord, 'doom', doomed)
		run(world, 0.5, () => hasBuff(doomed, 'doom'))
		world.damage(doomed, 5000, pitLord, { ability: 'doom' })
		world.step()
		const demons = [...world.units.values()].filter((entity) => entity.def.id === 'demon')
		expect(demons).toHaveLength(1)
		expect(demons[0].owner).toBe(PLAYER)
		expect(Math.hypot(demons[0].pos.x - 14, demons[0].pos.z - 30)).toBeLessThan(1)
	})
})

describe('MOBA-style triggers', () => {
	it("Soul Strike: the next attack hits for 40 more and is spent; one that kills gains a stack of souls", async () => {
		const world = await made()
		const curator = spawn(world, 'hero', PLAYER, 10, 30, ['siphoning-strike'])
		const dummy = spawn(world, 'dummy', ENEMY, 11.2, 30)
		world.step()
		const struck = hits(world, curator)
		cast(world, curator, 'siphoning-strike')
		run(world, 0.3, () => hasBuff(curator, 'siphoning'))
		attack(world, curator, dummy)
		run(world, 2, () => struck.count === 1)
		expect(lost(dummy)).toBe(90)
		expect(hasBuff(curator, 'siphoning')).toBe(false)
		run(world, 1.2, () => struck.count === 2)
		expect(lost(dummy)).toBe(140)
		// the strike that kills: a soul, and spent all the same
		dummy.health = 30
		curator.abilities.forEach((state) => (state.cooldown = 0))
		cast(world, curator, 'siphoning-strike')
		run(world, 0.3, () => hasBuff(curator, 'siphoning'))
		attack(world, curator, dummy)
		run(world, 2, () => !dummy.alive)
		expect(dummy.alive).toBe(false)
		expect(curator.buffs.find((buff) => buff.id === 'souls')?.stacks).toBe(1)
		expect(hasBuff(curator, 'siphoning')).toBe(false)
	})

	it("Hunter's mark: an onKill asks what the one killed carried as it fell (B44), and it carries nothing after", async () => {
		const world = await made()
		const hunter = spawn(world, 'hero', PLAYER, 10, 30, ['hunter-mark'])
		const marked = spawn(world, 'dummy', ENEMY, 14, 30)
		const plain = spawn(world, 'dummy', ENEMY, 14, 34)
		world.step()
		marked.addBuff({ id: 'hunter-marked', level: 1, remaining: 30, elapsed: 0, source: hunter.id })
		world.kill(plain, hunter)
		expect(hunter.buffs.find((buff) => buff.id === 'souls')).toBeUndefined()
		world.kill(marked, hunter)
		expect(hunter.buffs.find((buff) => buff.id === 'souls')?.stacks).toBe(1)
		expect(marked.buffs).toEqual([])
	})

	it("Flurry: two attacks use up its two stacks, one each", async () => {
		const world = await made()
		const lee = spawn(world, 'hero', PLAYER, 10, 30, ['flurry'])
		const dummy = spawn(world, 'post', ENEMY, 11.2, 30)
		world.step()
		applyBuff(world, lee, 'flurry', undefined, lee)
		lee.buffs.find((buff) => buff.id === 'flurry')!.stacks = 2
		lee.health = 500
		const struck = hits(world, lee)
		attack(world, lee, dummy)
		run(world, 2, () => struck.count === 1)
		expect(lee.buffs.find((buff) => buff.id === 'flurry')?.stacks).toBe(1)
		run(world, 2, () => struck.count === 2)
		expect(hasBuff(lee, 'flurry')).toBe(false)
		expect(lee.health).toBe(530)
	})

	it("Virtuoso's Whisper: every fourth attack that lands, 75 more; the count is kept on him", async () => {
		const world = await made()
		const virtuoso = spawn(world, 'hero', PLAYER, 10, 30, ['whisper'])
		const dummy = spawn(world, 'dummy', ENEMY, 11.2, 30)
		world.step()
		const struck = hits(world, virtuoso)
		attack(world, virtuoso, dummy)
		run(world, 10, () => struck.count === 3)
		expect(lost(dummy)).toBe(150)
		expect(attacksCounted(virtuoso, 'whisper')).toBe(3)
		run(world, 2, () => struck.count === 4)
		expect(lost(dummy)).toBe(275)
		expect(attacksCounted(virtuoso, 'whisper')).toBe(0)
		run(world, 10, () => struck.count === 8)
		expect(lost(dummy)).toBe(550)
	})

	it("Lightmage's Illumination: her attack pops the mark for 60 more, once", async () => {
		const world = await made()
		const lightmage = spawn(world, 'hero', PLAYER, 10, 30, ['illumination'])
		const dummy = spawn(world, 'dummy', ENEMY, 11.2, 30)
		world.step()
		applyBuff(world, dummy, 'illumination', undefined, lightmage)
		const struck = hits(world, lightmage)
		attack(world, lightmage, dummy)
		run(world, 2, () => struck.count === 1)
		expect(lost(dummy)).toBe(110)
		expect(hasBuff(dummy, 'illumination')).toBe(false)
		run(world, 2, () => struck.count === 2)
		expect(lost(dummy)).toBe(160)
	})

	it("Vixen's Soul Sip: 20 for each enemy her ability hits, nothing for her attacks", async () => {
		const world = await made()
		const vixen = spawn(world, 'hero', PLAYER, 10, 30, ['essence-theft', 'orb'])
		spawn(world, 'dummy', ENEMY, 13, 30)
		spawn(world, 'dummy', ENEMY, 13, 32)
		world.step()
		vixen.health = 500
		cast(world, vixen, 'orb')
		run(world, 0.3, () => vixen.health > 500)
		expect(vixen.health).toBe(540)
		world.damage(world.units.values().next().value!, 0, vixen, { attack: true })
		expect(vixen.health).toBe(540)
	})

	it("Golem's Mana Barrier: a shield as he falls below 30%, and not again for 90 seconds", async () => {
		const world = await made()
		const blitz = spawn(world, 'hero', PLAYER, 10, 30, ['mana-barrier'])
		const enemy = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		world.damage(blitz, 600, enemy, { damageType: 'true' })
		expect(shieldOf(blitz)).toBe(0)
		world.damage(blitz, 200, enemy, { damageType: 'true' })
		expect(shieldOf(blitz)).toBe(300)
		const state = blitz.abilities.find((each) => each.id === 'mana-barrier')!
		expect(state.cooldown).toBe(90)
		// the shield broken, healed back above and down again a second later: still cooling, no shield
		world.damage(blitz, 300, enemy, { damageType: 'true' })
		expect(shieldOf(blitz)).toBe(0)
		run(world, 1)
		expect(state.cooldown).toBeLessThan(90)
		blitz.health = 900
		world.damage(blitz, 700, enemy, { damageType: 'true' })
		expect(blitz.health).toBeCloseTo(200, 0)
		expect(shieldOf(blitz)).toBe(0)
	})

	it("Inventor's Gravity Field: the third stack stuns, and is spent", async () => {
		const world = await made()
		const inventor = spawn(world, 'hero', PLAYER, 10, 30, ['gravity-field'])
		const dummy = spawn(world, 'dummy', ENEMY, 13, 30)
		world.step()
		for (let i = 1; i <= 3; i++) {
			inventor.abilities.forEach((state) => (state.cooldown = 0))
			cast(world, inventor, 'gravity-field')
			world.step()
			world.step()
			if (i < 3) expect(dummy.buffs.find((buff) => buff.id === 'gravity')?.stacks).toBe(i)
		}
		expect(hasBuff(dummy, 'gravity')).toBe(false)
		expect(hasBuff(dummy, 'stunned')).toBe(true)
	})

	it('two who hurt back whoever hurts them never echo: one blow, one answer', async () => {
		const world = await made()
		const a = spawn(world, 'hero', PLAYER, 10, 30, ['spite'])
		const b = spawn(world, 'hero', ENEMY, 20, 30, ['spite'])
		run(world, 1, () => hasBuff(a, 'spite') && hasBuff(b, 'spite'))
		world.damage(b, 50, a, { damageType: 'true' })
		expect(lost(b)).toBe(50)
		expect(lost(a)).toBe(10)
	})
})

describe('the same every time', () => {
	it('comes out the same twice and from a save, with attacks counted and a stack spent', async () => {
		const make = async () => {
			const world = await made()
			const virtuoso = spawn(world, 'hero', PLAYER, 10, 30, ['whisper', 'siphoning-strike', 'thorns-aura'])
			const dummy = spawn(world, 'dummy', ENEMY, 11.2, 30)
			world.step()
			cast(world, virtuoso, 'siphoning-strike')
			attack(world, virtuoso, dummy)
			attack(world, dummy, virtuoso)
			return world
		}
		const report = await checkDeterminism(make, { ticks: 200, from: 70, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the rules and the Data panel', () => {
	it('checkRules: a buff passive that is no trigger, a misspelt break, max stacks it never comes to', () => {
		const odd: Rules = {
			...game,
			buffs: [
				...buffs,
				{
					id: 'wrong',
					name: 'Wrong',
					passive: [{ type: 'damage', amount: 1 }],
					breaksOn: ['damge' as never],
					onMaxStacks: [{ type: 'removeBuff', buff: 'wrong' }]
				}
			]
		}
		const said = checkRules(odd).map((problem) => problem.where)
		expect(said).toEqual(expect.arrayContaining(['buffs.wrong.passive[0]', 'buffs.wrong.breaksOn[0]', 'buffs.wrong.onMaxStacks']))
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('offers the triggers their fields, and a buff its passive, breaks and what it does at its most', () => {
		expect(effectFields(game, 'onHit').map((field) => field.path)).toEqual(expect.arrayContaining(['whileBuff', 'every', 'consumes', 'cooldown', 'effects']))
		expect(effectFields(game, 'onDamaged').map((field) => field.path)).toEqual(expect.arrayContaining(['attack', 'melee', 'effects']))
		expect(effectFields(game, 'onLowHealth').map((field) => field.path)).toEqual(expect.arrayContaining(['below', 'cooldown']))
		expect(effectFields(game, 'removeBuff').map((field) => field.path)).toEqual(expect.arrayContaining(['buff', 'stacks']))
		expect(effectFields(game, 'damage').map((field) => field.path)).toContain('byDamage')
		const paths = editableFields({ editable: 'all' }, 'buffs', buffs.find((buff) => buff.id === 'gravity')!).map((field) => field.path)
		expect(paths).toEqual(expect.arrayContaining(['breaksOn', 'passive', 'onCarrierDeath', 'onMaxStacks', 'onMaxStacks.0.buff']))
	})
})
