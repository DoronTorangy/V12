/**
 * Untargetable, invulnerable, cheat death (E2E-PLAN AB9): a buff that keeps its carrier from harm (`invulnerable`) or
 * out of everyone else's reach (`untargetable`), a floor to its health (`minHealth`), a passive that keeps a unit from
 * dying (`onFatal`), and the dead brought back (`revive`, `raiseDead` `as: 'themselves'`). Famous abilities of classic RTS and
 * MOBA games written as data
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	canAttack,
	checkRules,
	corpses,
	editableFields,
	effectFields,
	type Entity,
	hasBuff,
	isInvulnerable,
	isUntargetable,
	removeBuff,
	type Rules,
	summoned,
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
	stats: { health: 1000, mana: 1000, attackDamage: 50, attackSpeed: 1, attackRange: 6, moveSpeed: 4, armor: 0 },
	sight: 20,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 0, projectileSpeed: 10 }],
	abilities,
	...extra
})

const buffs: BuffDef[] = [
	{ id: 'divine-shield', name: 'Divine Shield', duration: 10, invulnerable: true },
	// Hourglass of Stasis: in gold, nothing reaches in and nothing is done
	{ id: 'stasis', name: 'Stasis', duration: 2.5, invulnerable: true, untargetable: true, stun: true },
	{ id: 'playful', name: 'Playful', duration: 0.75, untargetable: true },
	{ id: 'undying-rage', name: 'Undying Rage', duration: 5, minHealth: [30, 50, 70] },
	{ id: 'lambs-respite', name: "Last Respite", duration: 4, minHealth: (_world, carrier) => carrier.maxHealth * 0.1 },
	// Timekeeper's Time Rewind, on an ally: the blow that would kill sends it back in time, whole again
	{ id: 'chronoshift', name: 'Time Rewind', duration: 5, passive: [{ type: 'onFatal', health: 0.5, effects: [{ type: 'buff', buff: 'stasis' }] }] }
]

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

const abilities: AbilityDef[] = [
	{ id: 'divine-shield', name: 'Divine Shield', target: 'none', effects: [{ type: 'buff', buff: 'divine-shield', on: 'caster' }] },
	{ id: 'zhonya', name: 'Stopwatch', target: 'none', effects: [{ type: 'buff', buff: 'stasis', on: 'caster' }] },
	{ id: 'playful', name: 'Playful', target: 'none', effects: [{ type: 'buff', buff: 'playful', on: 'caster' }] },
	{ id: 'undying-rage', name: 'Undying Rage', target: 'none', effects: [{ type: 'buff', buff: 'undying-rage', on: 'caster' }] },
	{ id: 'lambs-respite', name: "Last Respite", target: 'none', effects: [{ type: 'buff', buff: 'lambs-respite', radius: 6, affects: 'allies' }] },
	{ id: 'chronoshift', name: 'Time Rewind', target: 'unit', range: 10, targets: { allies: true, self: true }, effects: [{ type: 'buff', buff: 'chronoshift' }] },
	// what an enemy has to try them with
	{ id: 'bolt', name: 'Bolt', target: 'unit', range: 12, targets: { enemies: true }, effects: [hit(100)] },
	{ id: 'nova', name: 'Nova', target: 'none', effects: [{ ...hit(100), radius: 8 }] },
	{ id: 'wave', name: 'Wave', target: 'direction', range: 20, effects: [{ type: 'missile', speed: 20, distance: 20, radius: 1, effects: [hit(100)] }] },
	{ id: 'mend', name: 'Mend', target: 'unit', range: 10, targets: { allies: true }, effects: [{ type: 'heal', amount: 100 }] },
	// a chieftain's Reincarnation: back whole where he fell, once in four minutes
	{ id: 'reincarnation', name: 'Reincarnation', target: 'passive', cooldown: 240, effects: [{ type: 'onFatal', cooldown: 240, effects: [{ type: 'buff', buff: 'stasis' }] }] },
	// Icebird's Rebirth: an egg, and herself again if it lives six seconds
	{ id: 'rebirth', name: 'Rebirth', target: 'passive', cooldown: 240, effects: [{ type: 'onFatal', cooldown: 240, effects: [{ type: 'morph', into: 'egg', duration: 6 }] }] },
	// the Paladin's Resurrection: his side's dead back, as they were
	{ id: 'resurrection', name: 'Resurrection', target: 'none', effects: [{ type: 'revive', count: 6, radius: 8 }] },
	// the Death Knight's Animate Dead: anyone's dead, his for a while, as they were
	{ id: 'animate-dead', name: 'Animate Dead', target: 'none', effects: [{ type: 'raiseDead', as: 'themselves', count: 6, radius: 8, duration: 40 }] }
]

const game: Rules = {
	id: 'cheat-death',
	name: 'Cheat death',
	units: [
		unit('hero', abilities.map((ability) => ability.id)),
		unit('icebird', ['rebirth']),
		unit('egg', [], { stats: { health: 300, armor: 0 }, attacks: [] }),
		unit('footman', [], { attacks: [] }),
		unit('grunt', [], { attacks: [] })
	],
	abilities,
	buffs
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

function spawn(world: World, type: string, owner: number, x: number, z: number, learned: string[] = []): Entity {
	const entity = world.spawn(type, owner, { x, z })
	for (const state of entity.abilities) state.level = learned.includes(state.id) ? 1 : 0
	return entity
}

const cast = (world: World, caster: Entity, ability: string, target?: Entity, point?: { x: number; z: number }) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		target: target?.id,
		point: point ?? (target ? { x: target.pos.x, z: target.pos.z } : { x: caster.pos.x, z: caster.pos.z })
	})

const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('out of harm and out of reach', () => {
	it("Divine Shield: no damage, no enemy's ability cast on him, no attack aimed at him; an ally's heal still comes", async () => {
		const world = await made()
		const paladin = spawn(world, 'hero', PLAYER, 10, 30, ['divine-shield'])
		const priest = spawn(world, 'hero', PLAYER, 10, 33, ['mend'])
		const foe = spawn(world, 'hero', ENEMY, 16, 30, ['bolt'])
		world.step()
		world.damage(paladin, 300, foe, { damageType: 'true' })
		cast(world, paladin, 'divine-shield')
		run(world, 0.2)
		expect(isInvulnerable(world, paladin)).toBe(true)
		world.damage(paladin, 500, foe, { damageType: 'true' })
		expect(lost(paladin)).toBe(300)
		expect(targetRefusal(world.registry.ability('bolt'), targetFacts(world, foe, paladin))?.key).toBe('cannotTargetThat')
		expect(canAttack(world, foe, paladin, true)).toBe(false)
		cast(world, priest, 'mend', paladin)
		run(world, 0.5)
		expect(lost(paladin)).toBe(200)
		run(world, 10)
		expect(canAttack(world, foe, paladin, true)).toBe(true)
	})

	it("Trickster's Playful: no missile, area or arrow in flight reaches him, nor an enemy's ability; his own on himself still do", async () => {
		const world = await made()
		const trickster = spawn(world, 'hero', PLAYER, 10, 30, ['playful', 'divine-shield'])
		const foe = spawn(world, 'hero', ENEMY, 16, 30, ['bolt', 'nova', 'wave'])
		world.step()
		// an arrow on its way, and a wave
		world.issue({ type: 'order', player: ENEMY, entities: [foe.id], order: { type: 'attack', target: trickster.id } })
		run(world, 2, () => world.projectiles.length > 0)
		expect(world.projectiles.length).toBe(1)
		cast(world, trickster, 'playful')
		run(world, 0.05)
		expect(isUntargetable(world, trickster)).toBe(true)
		world.issue({ type: 'stop', player: ENEMY, entities: [foe.id] })
		cast(world, foe, 'wave', undefined, { x: 4, z: 30 })
		run(world, 0.6)
		expect(world.projectiles.length).toBe(0)
		expect(lost(trickster)).toBe(0)
		expect(targetRefusal(world.registry.ability('bolt'), targetFacts(world, foe, trickster))?.key).toBe('cannotTargetThat')
		// his own on himself
		expect(targetRefusal(world.registry.ability('chronoshift'), targetFacts(world, trickster, trickster))).toBeUndefined()
		cast(world, trickster, 'divine-shield')
		run(world, 0.05)
		expect(hasBuff(trickster, 'divine-shield')).toBe(true)
		// back in reach once it ends
		removeBuff(world, trickster, 'divine-shield')
		run(world, 1)
		cast(world, foe, 'nova')
		run(world, 0.3)
		expect(lost(trickster)).toBe(100)
	})

	it("an hourglass's stasis: neither hurt nor reached, and holding still", async () => {
		const world = await made()
		const mage = spawn(world, 'hero', PLAYER, 10, 30, ['zhonya'])
		const foe = spawn(world, 'hero', ENEMY, 14, 30, ['nova'])
		world.step()
		cast(world, mage, 'zhonya')
		run(world, 0.1)
		cast(world, foe, 'nova')
		run(world, 0.3)
		world.damage(mage, 5000, foe, { damageType: 'true' })
		expect(lost(mage)).toBe(0)
		expect(mage.alive).toBe(true)
	})
})

describe('a floor to its health', () => {
	it("Barbarian's Undying Rage: hurt down to 30 and no further; after it, what kills kills", async () => {
		const world = await made()
		const barbarian = spawn(world, 'hero', PLAYER, 10, 30, ['undying-rage'])
		const foe = spawn(world, 'hero', ENEMY, 14, 30)
		world.step()
		cast(world, barbarian, 'undying-rage')
		run(world, 0.1)
		world.damage(barbarian, 5000, foe, { damageType: 'true' })
		expect(barbarian.health).toBe(30)
		world.damage(barbarian, 5000, foe, { damageType: 'true' })
		expect(barbarian.health).toBe(30)
		run(world, 5)
		world.damage(barbarian, 5000, foe, { damageType: 'true' })
		expect(barbarian.alive).toBe(false)
	})

	it("Hunter's Last Respite in code: allies within kept at a tenth of their health", async () => {
		const world = await made()
		const hunter = spawn(world, 'hero', PLAYER, 10, 30, ['lambs-respite'])
		const ally = spawn(world, 'footman', PLAYER, 12, 30)
		const foe = spawn(world, 'hero', ENEMY, 16, 30)
		world.step()
		cast(world, hunter, 'lambs-respite')
		run(world, 0.1)
		world.damage(ally, 5000, foe, { damageType: 'true' })
		world.damage(hunter, 5000, foe, { damageType: 'true' })
		expect([ally.health, hunter.health]).toEqual([100, 100])
	})
})

describe('cheating death', () => {
	it('Reincarnation: back whole where he fell, in a stasis, its cooldown on the ability; not again within it', async () => {
		const world = await made()
		const chieftain = spawn(world, 'hero', PLAYER, 10, 30, ['reincarnation'])
		const foe = spawn(world, 'hero', ENEMY, 14, 30)
		world.step()
		world.damage(chieftain, 5000, foe, { damageType: 'true' })
		expect(chieftain.alive).toBe(true)
		expect(chieftain.health).toBe(chieftain.maxHealth)
		expect(hasBuff(chieftain, 'stasis')).toBe(true)
		expect(chieftain.abilities.find((ability) => ability.id === 'reincarnation')!.cooldown).toBe(240)
		run(world, 3)
		world.damage(chieftain, 5000, foe, { damageType: 'true' })
		expect(chieftain.alive).toBe(false)
	})

	it("Timekeeper's Time Rewind, a buff's: the ally kept at half its health, put in stasis", async () => {
		const world = await made()
		const timekeeper = spawn(world, 'hero', PLAYER, 10, 30, ['chronoshift'])
		const ally = spawn(world, 'footman', PLAYER, 12, 30)
		const foe = spawn(world, 'hero', ENEMY, 16, 30)
		world.step()
		cast(world, timekeeper, 'chronoshift', ally)
		run(world, 0.3, () => hasBuff(ally, 'chronoshift'))
		world.damage(ally, 5000, foe, { damageType: 'true' })
		expect(ally.alive).toBe(true)
		expect(ally.health).toBe(500)
		expect(hasBuff(ally, 'stasis')).toBe(true)
		// a kill by the rules, not a blow: an old ward's time running out, say, is no death it cheats
		run(world, 3)
		world.kill(ally, undefined, false, 'expired')
		expect(ally.alive).toBe(false)
	})

	it("Icebird's Rebirth: an egg; herself again if it lives, dead if it is broken", async () => {
		const world = await made()
		const icebird = spawn(world, 'icebird', PLAYER, 10, 30, ['rebirth'])
		const foe = spawn(world, 'hero', ENEMY, 14, 30)
		world.step()
		world.damage(icebird, 5000, foe, { damageType: 'true' })
		expect(icebird.alive).toBe(true)
		expect(icebird.def.id).toBe('egg')
		run(world, 6.2)
		expect(icebird.def.id).toBe('icebird')

		const again = spawn(world, 'icebird', PLAYER, 20, 30, ['rebirth'])
		world.step()
		world.damage(again, 5000, foe, { damageType: 'true' })
		expect(again.def.id).toBe('egg')
		world.damage(again, 5000, foe, { damageType: 'true' })
		expect(again.alive).toBe(false)
	})
})

describe('the dead brought back', () => {
	it("Resurrection: his side's dead back as they were, their own; Animate Dead: anyone's, his for a while", async () => {
		const world = await made()
		const paladin = spawn(world, 'hero', PLAYER, 10, 30, ['resurrection'])
		const knight = spawn(world, 'hero', ENEMY, 30, 30, ['animate-dead'])
		const fallen = [spawn(world, 'footman', PLAYER, 12, 30), spawn(world, 'footman', PLAYER, 12, 32)]
		const enemyDead = spawn(world, 'grunt', ENEMY, 11, 28)
		world.step()
		for (const each of [...fallen, enemyDead]) world.damage(each, 5000, undefined, { damageType: 'true' })
		run(world, 0.2)
		expect(world.state(corpses)).toHaveLength(3)
		cast(world, paladin, 'resurrection')
		run(world, 0.2)
		const back = [...world.units.values()].filter((entity) => entity.def.id === 'footman' && entity.alive)
		expect(back.map((entity) => [entity.owner, entity.health])).toEqual([
			[PLAYER, 1000],
			[PLAYER, 1000]
		])
		expect(back.some((entity) => entity.has(summoned))).toBe(false)
		// the grunt's corpse is left for the Death Knight
		expect(world.state(corpses).map((corpse) => corpse.type)).toEqual(['grunt'])

		world.place(knight, { x: 12, z: 29 })
		world.step()
		cast(world, knight, 'animate-dead')
		run(world, 0.2)
		const risen = [...world.units.values()].find((entity) => entity.def.id === 'grunt' && entity.alive)!
		expect(risen.owner).toBe(ENEMY)
		expect(risen.get(summoned)?.by).toBe(knight.id)
	})
})

describe('the same every time', () => {
	it('comes out the same twice and from a save, mid-stasis and with a floor on', async () => {
		const make = async () => {
			const world = await made()
			const chieftain = spawn(world, 'hero', PLAYER, 10, 30, ['reincarnation', 'undying-rage'])
			const foe = spawn(world, 'hero', ENEMY, 14, 30, ['bolt'])
			world.step()
			cast(world, chieftain, 'undying-rage')
			world.issue({ type: 'order', player: ENEMY, entities: [foe.id], order: { type: 'attack', target: chieftain.id } })
			world.issue({ type: 'order', player: PLAYER, entities: [chieftain.id], order: { type: 'attack', target: foe.id } })
			applyBuff(world, foe, 'stasis', 2, chieftain)
			return world
		}
		const report = await checkDeterminism(make, { ticks: 200, from: 30, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the rules and the Data panel', () => {
	it('checkRules: nothing to raise, a share of health that is none, a floor under 0, an as that is none', () => {
		const odd: Rules = {
			...game,
			abilities: [
				...abilities,
				{
					id: 'odd',
					name: 'Odd',
					target: 'passive',
					effects: [
						{ type: 'raiseDead', count: 2 },
						{ type: 'raiseDead', unit: 'footman', as: 'others' as never },
						{ type: 'onFatal', health: 1.5 }
					]
				}
			],
			buffs: [...buffs, { id: 'odd', name: 'Odd', minHealth: -5 }]
		}
		const said = checkRules(odd)
		expect(said.map((problem) => problem.where)).toEqual(
			expect.arrayContaining(['abilities.odd.effects[0].unit', 'abilities.odd.effects[1].as', 'abilities.odd.effects[2].health', 'buffs.odd.minHealth'])
		)
		expect(said.find((problem) => problem.where === 'abilities.odd.effects[0].unit')?.level).toBe('error')
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('offers a buff its flags and floor, onFatal its share, raiseDead its as, and revive', () => {
		const paths = editableFields({ editable: 'all' }, 'buffs', { id: 'b', name: 'B' }).map((field) => field.path)
		expect(paths).toEqual(expect.arrayContaining(['invulnerable', 'untargetable', 'minHealth']))
		expect(effectFields(game, 'onFatal').map((field) => field.path)).toEqual(expect.arrayContaining(['health', 'cooldown', 'effects']))
		expect(effectFields(game, 'raiseDead').map((field) => field.path)).toContain('as')
		expect(effectFields(game, 'revive').map((field) => field.path)).toContain('count')
	})
})
