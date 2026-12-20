/**
 * Conditions and chance (E2E-PLAN AB6): an `if` effect (what it asks of the caster and the target: a buff, health below
 * a share, a hero, tags, enemy or ally, or code; its `chance`; `effects`, `otherwise`), `chance` on any effect and on a
 * trigger, drawn from the world's numbers, and the tags of a unit type read by an effect's `tags` and an ability's
 * `targets.tags`. Famous abilities of classic RTS and MOBA games written as data
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	abilityValues,
	applyBuff,
	type BuffDef,
	casterFacts,
	checkRules,
	damaged,
	editableFields,
	effectFields,
	type Entity,
	hasBuff,
	heroesPack,
	type Rules,
	targetFacts,
	targetRefusal,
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
	{ id: 'bashed', name: 'Bashed', harmful: true, duration: 1, stun: true },
	{ id: 'airborne', name: 'Airborne', harmful: true, duration: 1, stun: true },
	{ id: 'chilled', name: 'Chilled', harmful: true, duration: 3, percent: { moveSpeed: -0.3 } }
]

const abilities: AbilityDef[] = [
	// a dwarf king's Bash: a quarter of his attacks hit for 25 more and stun, both by one draw
	{
		id: 'bash',
		name: 'Bash',
		target: 'passive',
		description: '{chance} of attacks stun',
		effects: [{ type: 'onHit', chance: 0.25, effects: [{ type: 'buff', buff: 'bashed' }, { type: 'damage', amount: 25, damageType: 'true' }] }]
	},
	// an execute: below 20% of its health the target dies, above it it takes 100
	{
		id: 'execute',
		name: 'Execute',
		target: 'unit',
		range: 10,
		targets: { enemies: true },
		effects: [
			{
				type: 'if',
				target: { healthBelow: 0.2 },
				effects: [{ type: 'damage', amount: 100000, damageType: 'true' }],
				otherwise: [{ type: 'damage', amount: 100, damageType: 'true' }]
			}
		]
	},
	// the Paladin's Holy Light: heals a living ally, hurts an undead enemy, does nothing to a living enemy
	{
		id: 'holy-light',
		name: 'Holy Light',
		target: 'unit',
		range: 10,
		targets: { allies: true, enemies: true },
		effects: [
			{
				type: 'if',
				target: { tags: ['undead'], is: 'enemy' },
				effects: [{ type: 'damage', amount: 200, damageType: 'true' }],
				otherwise: [{ type: 'if', target: { notTags: ['undead'], is: 'ally' }, effects: [{ type: 'heal', amount: 300 }] }]
			}
		]
	},
	// the Lich's Dark Ritual: only an undead ally may be given up
	{
		id: 'dark-ritual',
		name: 'Dark Ritual',
		target: 'unit',
		range: 10,
		targets: { allies: true, tags: ['undead'] },
		effects: [{ type: 'damage', amount: 100000, damageType: 'true' }, { type: 'mana', amount: 100, on: 'caster' }]
	},
	// an exorcism: everything undead around is hurt, nothing else
	{ id: 'exorcism', name: 'Exorcism', target: 'none', effects: [{ type: 'damage', amount: 80, radius: 8, affects: 'enemies', tags: ['undead'], damageType: 'true' }] },
	// Windblade's Last Gust: only on one thrown up
	{
		id: 'last-breath',
		name: 'Last Gust',
		target: 'unit',
		range: 12,
		targets: { enemies: true },
		effects: [{ type: 'if', target: { buff: 'airborne' }, effects: [{ type: 'damage', amount: 300, damageType: 'true' }] }]
	},
	// a blow that hits harder while the caster is under half health, and harder still on a hero, around it
	{
		id: 'desperate-blow',
		name: 'Desperate Blow',
		target: 'none',
		effects: [
			{
				type: 'if',
				radius: 6,
				caster: { healthBelow: 0.5 },
				target: { hero: true },
				effects: [{ type: 'damage', amount: 150, damageType: 'true' }],
				otherwise: [{ type: 'damage', amount: 30, damageType: 'true' }]
			}
		]
	},
	// a frost blast whose chill comes by chance: never, and always
	{
		id: 'frost-blast',
		name: 'Frost Blast',
		target: 'unit',
		range: 10,
		targets: { enemies: true },
		effects: [
			{ type: 'damage', amount: 10, damageType: 'true' },
			{ type: 'buff', buff: 'chilled', chance: [0, 1] }
		]
	},
	// Shade's Contempt for the Weak, in code: below half of its health, by what the caster's level says
	{
		id: 'contempt',
		name: 'Contempt',
		target: 'unit',
		range: 10,
		targets: { enemies: true },
		effects: [
			{
				type: 'if',
				target: (_context, unit) => unit.health < unit.maxHealth / 2,
				effects: [{ type: 'damage', amount: (_context, target) => (target ? target.maxHealth * 0.1 : 0), damageType: 'true' }]
			}
		]
	}
]

const game: Rules = {
	id: 'conditions',
	name: 'Conditions',
	units: [
		unit('hero', abilities.map((ability) => ability.id)),
		unit('champion', [], { hero: { growth: { stats: {} }, learns: [] } }),
		unit('dummy', []),
		unit('post', [], { attacks: [], stats: { health: 1_000_000, armor: 0 } }),
		unit('ghoul', [], { tags: ['undead'] }),
		unit('golem', [], { tags: ['mechanical'] })
	],
	abilities,
	buffs,
	packs: [heroesPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(rules: Rules = game): Promise<World> {
	const world = await testWorld(rules, { size: 64 })
	worlds.push(world)
	return world
}

/** A unit of the given type with only the abilities named learned */
function spawn(world: World, type: string, owner: number, x: number, z: number, learned: string[] = []): Entity {
	const entity = world.spawn(type, owner, { x, z })
	for (const state of entity.abilities) state.level = learned.includes(state.id) ? 1 : 0
	return entity
}

const cast = (world: World, caster: Entity, ability: string, target?: Entity) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		target: target?.id,
		point: target ? { x: target.pos.x, z: target.pos.z } : { x: caster.pos.x, z: caster.pos.z }
	})

const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('chance', () => {
	it('Bash: about a quarter of the attacks, each both hurting for 25 more and stunning, the same every run', async () => {
		const tally = async () => {
			const world = await made()
			const king = spawn(world, 'hero', PLAYER, 10, 30, ['bash'])
			const post = spawn(world, 'post', ENEMY, 11.2, 30, [])
			world.step()
			// each blow: an attack's, or Bash's, and whether the target was stunned once it landed
			const blows: { amount: number; stunned: boolean }[] = []
			world.events.on(damaged, ({ source, amount, target }) => {
				if (source === king) blows.push({ amount, stunned: hasBuff(target, 'bashed') })
			})
			world.issue({ type: 'order', player: PLAYER, entities: [king.id], order: { type: 'attack', target: post.id } })
			run(world, 60)
			return blows
		}
		const blows = await tally()
		const attacks = blows.filter((blow) => blow.amount === 50).length
		const bashes = blows.filter((blow) => blow.amount === 25)
		expect(attacks).toBeGreaterThan(40)
		expect(bashes.length / attacks).toBeGreaterThan(0.12)
		expect(bashes.length / attacks).toBeLessThan(0.4)
		// the stun comes with the damage, by the same draw: stunned as each Bash's 25 lands
		expect(bashes.every((blow) => blow.stunned)).toBe(true)
		// the very same draws in another run
		expect(await tally()).toEqual(blows)
	})

	it('chance on a plain effect: none at the first level, all at the second; its tooltip says it in percent', async () => {
		const world = await made()
		const lich = spawn(world, 'hero', PLAYER, 10, 30)
		const state = lich.abilities.find((ability) => ability.id === 'frost-blast')!
		const foe = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		state.level = 1
		cast(world, lich, 'frost-blast', foe)
		run(world, 0.5, () => lost(foe) > 0)
		expect(lost(foe)).toBe(10)
		expect(hasBuff(foe, 'chilled')).toBe(false)
		state.level = 2
		state.cooldown = 0
		cast(world, lich, 'frost-blast', foe)
		run(world, 0.5, () => lost(foe) > 10)
		expect(hasBuff(foe, 'chilled')).toBe(true)
		expect(abilityValues(world.registry.ability('bash'), 1, casterFacts(world, lich)).get('chance')).toMatchObject({ total: 25, unit: '%' })
	})
})

describe('if', () => {
	it('an execute: 100 above 20% of its health, dead below it', async () => {
		const world = await made()
		const hero = spawn(world, 'hero', PLAYER, 10, 30, ['execute'])
		const foe = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		cast(world, hero, 'execute', foe)
		run(world, 0.5, () => lost(foe) > 0)
		expect(lost(foe)).toBe(100)
		foe.health = 190
		hero.abilities.find((ability) => ability.id === 'execute')!.cooldown = 0
		cast(world, hero, 'execute', foe)
		run(world, 0.5, () => !foe.alive)
		expect(foe.alive).toBe(false)
	})

	it('Holy Light: heals a living ally, hurts an undead enemy, does nothing to a living enemy', async () => {
		const world = await made()
		const paladin = spawn(world, 'hero', PLAYER, 10, 30, ['holy-light'])
		const ally = spawn(world, 'dummy', PLAYER, 12, 30)
		const ghoul = spawn(world, 'ghoul', ENEMY, 14, 30)
		const living = spawn(world, 'dummy', ENEMY, 14, 33)
		ally.health = 500
		world.step()
		const state = paladin.abilities.find((ability) => ability.id === 'holy-light')!
		for (const target of [ally, ghoul, living]) {
			state.cooldown = 0
			cast(world, paladin, 'holy-light', target)
			run(world, 0.6)
		}
		expect(ally.health).toBe(800)
		expect(lost(ghoul)).toBe(200)
		expect(lost(living)).toBe(0)
	})

	it("Dark Ritual: only an undead ally may be given up; an exorcism hurts the undead alone", async () => {
		const world = await made()
		const lich = spawn(world, 'hero', PLAYER, 10, 30, ['dark-ritual', 'exorcism'])
		const ghoul = spawn(world, 'ghoul', PLAYER, 12, 30)
		const footman = spawn(world, 'dummy', PLAYER, 12, 32)
		world.step()
		const ritual = world.registry.ability('dark-ritual')
		expect(targetRefusal(ritual, targetFacts(world, lich, footman, ritual))?.key).toBe('cannotTargetThat')
		expect(targetRefusal(ritual, targetFacts(world, lich, ghoul, ritual))).toBeUndefined()
		cast(world, lich, 'dark-ritual', footman)
		run(world, 0.6)
		expect(footman.alive).toBe(true)
		cast(world, lich, 'dark-ritual', ghoul)
		run(world, 0.6)
		expect(ghoul.alive).toBe(false)

		const undead = spawn(world, 'ghoul', ENEMY, 14, 30)
		const golem = spawn(world, 'golem', ENEMY, 14, 31)
		const man = spawn(world, 'dummy', ENEMY, 13, 29)
		world.step()
		cast(world, lich, 'exorcism')
		run(world, 0.5)
		expect([lost(undead), lost(golem), lost(man)]).toEqual([80, 0, 0])
	})

	it("Windblade's Last Gust: only on one thrown up", async () => {
		const world = await made()
		const windblade = spawn(world, 'hero', PLAYER, 10, 30, ['last-breath'])
		const foe = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		const state = windblade.abilities.find((ability) => ability.id === 'last-breath')!
		cast(world, windblade, 'last-breath', foe)
		run(world, 0.5)
		expect(lost(foe)).toBe(0)
		applyBuff(world, foe, 'airborne', 1, windblade)
		state.cooldown = 0
		cast(world, windblade, 'last-breath', foe)
		run(world, 0.5, () => lost(foe) > 0)
		expect(lost(foe)).toBe(300)
	})

	it('around the caster, for each within it: a hero and a footman, the caster hale and hurt', async () => {
		const world = await made()
		const caster = spawn(world, 'hero', PLAYER, 10, 30, ['desperate-blow'])
		const hero = spawn(world, 'champion', ENEMY, 13, 30)
		const footman = spawn(world, 'dummy', ENEMY, 10, 33)
		world.step()
		cast(world, caster, 'desperate-blow')
		run(world, 0.3)
		// hale: what it asks of the caster does not hold, for either
		expect([lost(hero), lost(footman)]).toEqual([30, 30])
		caster.health = 400
		caster.abilities.find((ability) => ability.id === 'desperate-blow')!.cooldown = 0
		cast(world, caster, 'desperate-blow')
		run(world, 0.3)
		expect([lost(hero), lost(footman)]).toEqual([180, 60])
	})

	it("Shade's Contempt for the Weak in code: below half, a tenth of its max health", async () => {
		const world = await made()
		const shade = spawn(world, 'hero', PLAYER, 10, 30, ['contempt'])
		const foe = spawn(world, 'dummy', ENEMY, 14, 30)
		world.step()
		cast(world, shade, 'contempt', foe)
		run(world, 0.5)
		expect(lost(foe)).toBe(0)
		foe.health = 400
		shade.abilities.find((ability) => ability.id === 'contempt')!.cooldown = 0
		cast(world, shade, 'contempt', foe)
		run(world, 0.5, () => foe.health < 400)
		expect(foe.health).toBe(300)
	})
})

describe('the same every time', () => {
	it('comes out the same twice and from a save, with Bash drawing as the fight goes', async () => {
		const make = async () => {
			const world = await made()
			const king = spawn(world, 'hero', PLAYER, 10, 30, ['bash'])
			const foe = spawn(world, 'dummy', ENEMY, 11.2, 30)
			world.issue({ type: 'order', player: PLAYER, entities: [king.id], order: { type: 'attack', target: foe.id } })
			world.issue({ type: 'order', player: ENEMY, entities: [foe.id], order: { type: 'attack', target: king.id } })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 300, from: 120, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the rules and the Data panel', () => {
	it('checkRules: a tag no unit has, an if that asks nothing, a chance over 1, a condition on another effect, a misspelt buff', () => {
		const odd: Rules = {
			...game,
			abilities: [
				...abilities,
				{
					id: 'odd',
					name: 'Odd',
					target: 'unit',
					targets: { enemies: true, tags: ['undaed'] },
					effects: [
						{ type: 'if', effects: [] },
						{ type: 'damage', amount: 1, chance: 1.5, tags: ['mechanicl'], ...({ target: { hero: true } } as object) },
						{ type: 'if', target: { buff: 'airbone', is: 'foe' as never }, effects: [] }
					]
				}
			]
		}
		const said = checkRules(odd)
		const where = said.map((problem) => problem.where)
		expect(where).toEqual(
			expect.arrayContaining([
				'abilities.odd.targets.tags[0]',
				'abilities.odd.effects[0]',
				'abilities.odd.effects[1].chance',
				'abilities.odd.effects[1].tags[0]',
				'abilities.odd.effects[1].target',
				'abilities.odd.effects[2].target.buff',
				'abilities.odd.effects[2].target.is'
			])
		)
		expect(said.find((problem) => problem.where === 'abilities.odd.targets.tags[0]')?.message).toContain('Did you mean "undead"?')
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('offers an if its conditions, every effect its chance and tags, a unit its tags and an ability the tags it targets', () => {
		expect(effectFields(game, 'if').map((field) => field.path)).toEqual(
			expect.arrayContaining(['caster.healthBelow', 'target.buff', 'target.noBuff', 'target.hero', 'target.tags', 'target.notTags', 'target.is', 'effects', 'otherwise', 'chance', 'tags'])
		)
		expect(effectFields(game, 'damage').map((field) => field.path)).toEqual(expect.arrayContaining(['chance', 'tags']))
		const unitPaths = editableFields({ editable: 'all' }, 'units', game.units.find((each) => each.id === 'dummy')!).map((field) => field.path)
		expect(unitPaths).toContain('tags')
		const abilityPaths = editableFields({ editable: 'all' }, 'abilities', abilities.find((each) => each.id === 'execute')!).map((field) => field.path)
		expect(abilityPaths).toContain('targets.tags')
	})
})
