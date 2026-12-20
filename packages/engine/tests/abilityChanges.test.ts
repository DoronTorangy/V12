/**
 * Abilities changed at runtime (E2E-PLAN AB16), the ability changes pack (`abilityChangesPack`): Usurper's Spellsnatch (the
 * target's ultimate in its place for one cast), a shrine's gift for a while, Spiritwalker's awakened stance for one cast,
 * Twinarms's weapons traded back and forth, Inventor's augment chosen for good, Revenant's possession in code, Charm and a
 * Dominate that wears off
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	abilityChangesPack,
	abilityGrants,
	checkRules,
	defineHook,
	editableFields,
	effectFields,
	type Entity,
	swapAbility,
	upgradeAbilityCommand,
	type Rules,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 1000, attackDamage: 0, attackSpeed: 1, attackRange: 0.6, moveSpeed: 3 },
	sight: 16,
	attacks: [{ damagePoint: 0.1, acquisitionRange: 0 }],
	abilities,
	...more
})

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

const abilities: AbilityDef[] = [
	// Usurper's Spellsnatch: the target's ultimate, his for one cast
	{ id: 'hijack', name: 'Spellsnatch', target: 'unit', range: 8, cooldown: 20, targets: { enemies: true }, ultimate: true, effects: [{ type: 'stealAbility' }] },
	{ id: 'deathMark', name: 'Doom Mark', target: 'unit', range: 8, cooldown: 30, targets: { enemies: true }, ultimate: true, effects: [hit(300)] },
	{ id: 'razorShuriken', name: 'Razor Star', target: 'unit', range: 8, targets: { enemies: true }, effects: [hit(10)] },
	{ id: 'ruinedBlade', name: 'Ruined Blade', target: 'none', effects: [] },
	{ id: 'wraithMaw', name: 'Wraith Maw', target: 'none', effects: [] },
	// a shrine's gift: a blink of one's own for five seconds
	{ id: 'shrineGift', name: 'Shrine', target: 'none', effects: [{ type: 'grantAbility', ability: 'blink', duration: 5, on: 'caster' }] },
	{ id: 'blink', name: 'Blink', target: 'point', range: 6, effects: [{ type: 'blink', distance: 6 }] },
	// Spiritwalker's awakening: his next Wild Claw is the awakened one, for one cast
	{ id: 'awaken', name: 'Awaken', target: 'none', effects: [{ type: 'swapAbility', from: 'wildingClaw', ability: 'wildingClawAwake', uses: 1 }] },
	{ id: 'wildingClaw', name: 'Wild Claw', target: 'none', effects: [{ ...hit(20), radius: 2 }] },
	{ id: 'wildingClawAwake', name: 'Wild Claw (awakened)', target: 'none', effects: [{ ...hit(60), radius: 2 }] },
	// Twinarms's weapons: each traded for the other as it is used
	{ id: 'moonrifle', name: 'Moonrifle', target: 'none', effects: [{ type: 'swapAbility', ability: 'sicklegun' }] },
	{ id: 'sicklegun', name: 'Sicklegun', target: 'none', effects: [{ type: 'swapAbility', ability: 'moonrifle' }] },
	// Inventor's Death Ray, augmented once he chooses
	{ id: 'deathRay', name: 'Death Ray', target: 'none', cooldown: 10, upgrades: ['deathRayAugmented'], effects: [] },
	{ id: 'deathRayAugmented', name: 'Death Ray (augmented)', target: 'none', cooldown: 10, effects: [] },
	// Charm for good, Dominate for three seconds
	{ id: 'charm', name: 'Charm', target: 'unit', range: 8, targets: { enemies: true }, effects: [{ type: 'convert' }] },
	{ id: 'dominate', name: 'Dominate', target: 'unit', range: 8, targets: { enemies: true }, effects: [{ type: 'convert', duration: 3 }] }
]

const game: Rules = {
	id: 'abilityChanges',
	name: 'Ability changes',
	units: [
		unit('usurper', ['razorShuriken', 'hijack']),
		unit('shade', ['razorShuriken', 'deathMark']),
		unit('pilgrim', ['shrineGift']),
		unit('spiritwalker', ['wildingClaw', 'awaken']),
		unit('twinarms', ['moonrifle']),
		unit('inventor', ['deathRay']),
		unit('revenant', ['ruinedBlade', 'wraithMaw']),
		unit('caster', ['charm', 'dominate']),
		unit('dummy', [], { stats: { health: 5000, moveSpeed: 0 } })
	],
	abilities,
	packs: [abilityChangesPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(rules = game): Promise<World> {
	const world = await testWorld(rules, { size: 40 })
	worlds.push(world)
	return world
}

const cast = (world: World, caster: Entity, ability: string, target?: Entity) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, ...(target && { target: target.id }) })
const ids = (entity: Entity) => entity.abilities.map((state) => state.id)
const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('taken, given and swapped', () => {
	it("Spellsnatch: Shade's Doom Mark in its place at its level, for one cast; then Spellsnatch is back, its cooldown run on", async () => {
		const world = await made()
		const usurper = world.spawn('usurper', PLAYER, { x: 10, z: 10 })
		const shade = world.spawn('shade', ENEMY, { x: 14, z: 10 })
		world.step()
		usurper.abilities.find((state) => state.id === 'hijack')!.level = 3
		cast(world, usurper, 'hijack', shade)
		run(world, 0.5)
		expect(ids(usurper)).toEqual(['razorShuriken', 'deathMark'])
		expect(usurper.abilities[1].level).toBe(3)
		expect(usurper.get(abilityGrants)).toEqual([expect.objectContaining({ ability: 'deathMark', uses: 1, replaced: expect.objectContaining({ id: 'hijack' }) })])
		// what Shade has is his still
		expect(ids(shade)).toEqual(['razorShuriken', 'deathMark'])
		run(world, 2)
		cast(world, usurper, 'deathMark', shade)
		run(world, 0.5)
		expect(lost(shade)).toBe(300)
		expect(ids(usurper)).toEqual(['razorShuriken', 'hijack'])
		const hijack = usurper.abilities[1]
		expect(hijack.level).toBe(3)
		expect(hijack.cooldown).toBeGreaterThan(16)
		expect(hijack.cooldown).toBeLessThan(18)
		expect(usurper.get(abilityGrants)).toBeUndefined()
	})

	it("a shrine's gift: Blink his own for five seconds, then gone", async () => {
		const world = await made()
		const pilgrim = world.spawn('pilgrim', PLAYER, { x: 10, z: 10 })
		world.step()
		cast(world, pilgrim, 'shrineGift')
		world.step()
		expect(ids(pilgrim)).toEqual(['shrineGift', 'blink'])
		world.issue({ type: 'cast', player: PLAYER, entities: [pilgrim.id], ability: 'blink', point: { x: 15, z: 10 } })
		run(world, 0.5)
		expect(pilgrim.pos.x).toBeGreaterThan(14)
		run(world, 4.6)
		expect(ids(pilgrim)).toEqual(['shrineGift'])
	})

	it("Spiritwalker's awakening: the next Wild Claw is the awakened one, once; then the plain one is back", async () => {
		const world = await made()
		const spiritwalker = world.spawn('spiritwalker', PLAYER, { x: 10, z: 10 })
		const foe = world.spawn('dummy', ENEMY, { x: 11.5, z: 10 })
		world.step()
		cast(world, spiritwalker, 'awaken')
		world.step()
		expect(ids(spiritwalker)).toEqual(['wildingClawAwake', 'awaken'])
		cast(world, spiritwalker, 'wildingClawAwake')
		run(world, 0.2)
		expect(lost(foe)).toBe(60)
		expect(ids(spiritwalker)).toEqual(['wildingClaw', 'awaken'])
		cast(world, spiritwalker, 'wildingClaw')
		run(world, 0.2)
		expect(lost(foe)).toBe(80)
	})

	it("Twinarms's weapons: each traded for the other as it is used, for good", async () => {
		const world = await made()
		const twinarms = world.spawn('twinarms', PLAYER, { x: 10, z: 10 })
		world.step()
		cast(world, twinarms, 'moonrifle')
		world.step()
		expect(ids(twinarms)).toEqual(['sicklegun'])
		cast(world, twinarms, 'sicklegun')
		world.step()
		expect(ids(twinarms)).toEqual(['moonrifle'])
		expect(twinarms.get(abilityGrants)).toBeUndefined()
	})

	it("Inventor's augment, chosen: Death Ray made the augmented one for good, at its level and cooldown; nothing else may be chosen", async () => {
		const world = await made()
		const inventor = world.spawn('inventor', PLAYER, { x: 10, z: 10 })
		world.step()
		inventor.abilities[0].level = 2
		inventor.abilities[0].cooldown = 4
		world.issue({ ...upgradeAbilityCommand.make({ entity: inventor.id, ability: 'deathRay', into: 'charm' }), player: PLAYER })
		world.step()
		expect(ids(inventor)).toEqual(['deathRay'])
		world.issue({ ...upgradeAbilityCommand.make({ entity: inventor.id, ability: 'deathRay', into: 'deathRayAugmented' }), player: ENEMY })
		world.step()
		expect(ids(inventor)).toEqual(['deathRay'])
		world.issue({ ...upgradeAbilityCommand.make({ entity: inventor.id, ability: 'deathRay', into: 'deathRayAugmented' }), player: PLAYER })
		world.step()
		expect(ids(inventor)).toEqual(['deathRayAugmented'])
		expect(inventor.abilities[0].level).toBe(2)
		expect(inventor.abilities[0].cooldown).toBeGreaterThan(3.8)
	})

	it("Revenant's possession, in code: who he kills lends him its abilities for ten seconds", async () => {
		const possession = defineHook({
			hook: 'death',
			id: 'test.possession',
			run(world, { entity, killer }) {
				if (killer?.def.id !== 'revenant') return
				entity.abilities.forEach((state, index) => {
					const own = killer.abilities[index]
					if (own) swapAbility(world, killer, own.id, state.id, { until: 10 })
				})
			}
		})
		const world = await made({ ...game, hooks: [possession] })
		const revenant = world.spawn('revenant', PLAYER, { x: 10, z: 10 })
		const shade = world.spawn('shade', ENEMY, { x: 14, z: 10 })
		world.step()
		world.damage(shade, 5000, revenant)
		world.step()
		expect(ids(revenant)).toEqual(['razorShuriken', 'deathMark'])
		run(world, 9)
		expect(ids(revenant)).toEqual(['razorShuriken', 'deathMark'])
		run(world, 1.5)
		expect(ids(revenant)).toEqual(['ruinedBlade', 'wraithMaw'])
	})

	it('Charm: the target is the caster’s for good; Dominate: for three seconds, then its own again', async () => {
		const world = await made()
		const caster = world.spawn('caster', PLAYER, { x: 10, z: 10 })
		const first = world.spawn('dummy', ENEMY, { x: 13, z: 10 })
		const second = world.spawn('dummy', ENEMY, { x: 10, z: 13 })
		world.step()
		cast(world, caster, 'charm', first)
		run(world, 0.3)
		expect(first.owner).toBe(PLAYER)
		cast(world, caster, 'dominate', second)
		run(world, 0.3)
		expect(second.owner).toBe(PLAYER)
		run(world, 3)
		expect(second.owner).toBe(ENEMY)
		expect(first.owner).toBe(PLAYER)
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('comes out the same twice and from a save with a stolen ultimate and a domination on', async () => {
		const make = async () => {
			const world = await made()
			const usurper = world.spawn('usurper', PLAYER, { x: 10, z: 10 })
			const shade = world.spawn('shade', ENEMY, { x: 14, z: 10 })
			const caster = world.spawn('caster', PLAYER, { x: 10, z: 14 })
			const dummy = world.spawn('dummy', ENEMY, { x: 13, z: 14 })
			const pilgrim = world.spawn('pilgrim', PLAYER, { x: 20, z: 20 })
			world.step()
			cast(world, usurper, 'hijack', shade)
			cast(world, caster, 'dominate', dummy)
			cast(world, pilgrim, 'shrineGift')
			return world
		}
		expect(await checkDeterminism(make, { ticks: 60, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 60, from: 20, rules: game })).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: an upgrade that is none, a swap from what is none, a pick that is none, the fields elsewhere and without the pack', () => {
		const problems = checkRules({
			...game,
			abilities: [
				...abilities,
				{ id: 'x', name: 'X', target: 'none', upgrades: ['deathRey'], effects: [{ type: 'swapAbility', ability: 'blink', from: 'blonk' }] },
				{ id: 'y', name: 'Y', target: 'unit', effects: [{ type: 'stealAbility', pick: 'best' as 'first' }, { ...hit(1), uses: 2 } as AbilityDef['effects'][number]] }
			]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'error', where: 'abilities.x.upgrades[0]' }),
				expect.objectContaining({ level: 'error', where: 'abilities.x.effects[0].from' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.y.effects[0].pick' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.y.effects[1].uses' })
			])
		)
		expect(checkRules({ ...game, packs: [] })).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'error', where: 'abilities.hijack.effects[0].type' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.deathRay.upgrades' })
			])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it("the Data panel offers the effects' fields and an ability's upgrades as abilities", () => {
		expect(effectFields(game, 'stealAbility').find((field) => field.path === 'pick')).toMatchObject({ options: ['ultimate', 'first', 'random'] })
		expect(effectFields(game, 'swapAbility').map((field) => field.path)).toEqual(expect.arrayContaining(['ability', 'from', 'atLevel', 'duration', 'uses']))
		const fields = editableFields({ editable: 'all' }, 'abilities', abilities.find((def) => def.id === 'deathRay')!)
		expect(fields.find((field) => field.path.startsWith('upgrades'))).toMatchObject({ of: 'abilities' })
	})
})
