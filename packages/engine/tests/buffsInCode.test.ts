/**
 * Buffs a game programs (item 68): stats per stack, by function and by hook; how a buff that is there already takes
 * another; code and effects as it is put on, every so often, and as it comes off; stuns and silences that decide
 */
import { damaged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	createWorld,
	type EffectDef,
	runEffects,
	defineHook,
	invalidateStats,
	isInvulnerable,
	isPhasing,
	isRooted,
	isSilenced,
	isStunned,
	isUnstoppable,
	isUntargetable,
	removeBuff,
	silences,
	statsOf,
	type World,
	fighting
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'
import type { Entity } from '@v12-engine/engine'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A world of the fixture game with buffs of a test's own */
const worldWith = (...buffs: BuffDef[]) =>
	createWorld({
		terrain: flatTerrain(),
		rules: { ...fixtureGame(), buffs: [...(fixtureGame().buffs ?? []), ...buffs] },
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})

const buff = (def: Omit<BuffDef, 'name'>): BuffDef => ({ name: def.id, ...def })

describe('stats a buff gives', () => {
	it('count once for every stack, when it says so', async () => {
		const world = await worldWith(buff({ id: 'chill', harmful: true, percent: { moveSpeed: -0.1 }, perStack: true, maxStacks: 5 }))
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const speed = statsOf(world, soldier).moveSpeed
		applyBuff(world, soldier, 'chill', 10)
		soldier.buffs[0].stacks = 3
		expect(statsOf(world, soldier).moveSpeed).toBeCloseTo(speed * 0.7)
	})

	it('can be worked out in code, and added up again when what they read changes', async () => {
		// two armor for every ally within five
		const allies = (world: World, carrier: { id: number; owner: number; pos: { x: number; z: number } }) =>
			[...world.entities.values()].filter(
				(other) =>
					other.id !== carrier.id && other.owner === carrier.owner && Math.hypot(other.pos.x - carrier.pos.x, other.pos.z - carrier.pos.z) < 5
			).length
		const world = await worldWith(buff({ id: 'rally', change: (world, carrier) => ({ stats: { armor: 2 * allies(world, carrier) } }) }))
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const armor = statsOf(world, soldier).armor
		applyBuff(world, soldier, 'rally', 10)
		expect(statsOf(world, soldier).armor).toBe(armor)
		world.spawn('soldier', PLAYER, { x: 11, z: 10 })
		world.spawn('soldier', PLAYER, { x: 10, z: 11 })
		// the engine cannot know an ally came near: the game says so. (Until it does, the debug checks of the tests
		// would throw for the stale stats: that is what they are for)
		invalidateStats(world, soldier)
		expect(statsOf(world, soldier).armor).toBe(armor + 4)
	})

	it('and the game can add to every unit’s stats with a hook', async () => {
		const world = await worldWith()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const damage = statsOf(world, soldier).attackDamage
		world.hooks.add(
			defineHook({
				hook: 'stats',
				id: 'test.veterans',
				run(_world, event) {
					if (event.entity.def.id === 'soldier') event.add({ stats: { attackDamage: 5 } })
				}
			})
		)
		invalidateStats(world)
		expect(statsOf(world, soldier).attackDamage).toBe(damage + 5)
	})
})

describe('a buff put on again', () => {
	it('keeps one of it for every unit that puts it on, with perSource', async () => {
		const world = await worldWith(buff({ id: 'poison', harmful: true, stacking: 'perSource' }))
		const target = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const one = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		const two = world.spawn('soldier', PLAYER, { x: 12, z: 12 })
		applyBuff(world, target, 'poison', 5, one)
		applyBuff(world, target, 'poison', 5, two)
		applyBuff(world, target, 'poison', 8, one)
		expect(target.buffs.map((instance) => instance.source)).toEqual([one.id, two.id])
		removeBuff(world, target, 'poison', two)
		expect(target.buffs.map((instance) => instance.source)).toEqual([one.id])
	})

	it('stacks and shields the one of it whose source put it on, with perSource and independent', async () => {
		// a venom each caster stacks its own of, and a ward each cast puts on anew, both by the `buff` effect
		const world = await worldWith(
			buff({ id: 'venom', harmful: true, stacking: 'perSource', maxStacks: 5 }),
			buff({ id: 'ward', stacking: 'independent' })
		)
		const sting: AbilityDef = { id: 'sting', name: 'Sting', target: 'unit', effects: [] }
		const target = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const one = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		const two = world.spawn('soldier', PLAYER, { x: 12, z: 12 })
		const hit = (caster: Entity, effect: EffectDef) => runEffects({ world, caster, ability: sting, level: 1, target, point: target.pos }, [effect])
		const venom: EffectDef = { type: 'buff', buff: 'venom', stack: true }
		hit(one, venom)
		hit(two, venom)
		hit(one, venom)
		const venoms = target.buffs.filter((instance) => instance.id === 'venom')
		expect(venoms.map((instance) => [instance.source, instance.stacks])).toEqual([
			[one.id, 2],
			[two.id, 1]
		])
		// each ward holds what its own cast said
		hit(one, { type: 'buff', buff: 'ward', amount: 50, affects: 'all' })
		hit(one, { type: 'buff', buff: 'ward', amount: 20, affects: 'all' })
		expect(target.buffs.filter((instance) => instance.id === 'ward').map((instance) => instance.shield)).toEqual([50, 20])
	})

	it('adds another every time with independent, starts over with refresh, and does as a function says', async () => {
		let asked = 0
		const world = await worldWith(
			buff({ id: 'scratch', stacking: 'independent' }),
			buff({ id: 'mark', stacking: 'refresh' }),
			// a longer one adds time to the one there, a shorter one is ignored
			buff({ id: 'burn', stacking: (existing, incoming) => (asked++, incoming.duration > existing.remaining ? 'renew' : 'keep') })
		)
		const target = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		for (let i = 0; i < 3; i++) applyBuff(world, target, 'scratch', 5)
		expect(target.buffs.filter((instance) => instance.id === 'scratch')).toHaveLength(3)

		applyBuff(world, target, 'mark', 5, undefined, 3)
		applyBuff(world, target, 'mark', 2, undefined, 1)
		expect(target.buffs.find((instance) => instance.id === 'mark')).toMatchObject({ level: 1, remaining: 2 })

		applyBuff(world, target, 'burn', 4)
		applyBuff(world, target, 'burn', 2)
		applyBuff(world, target, 'burn', 9)
		expect(asked).toBe(2)
		expect(target.buffs.find((instance) => instance.id === 'burn')!.remaining).toBe(9)
	})

	it('keeps the ability of a buff that a renewer without one replaces', async () => {
		const world = await worldWith(buff({ id: 'mark', stacking: 'refresh' }))
		const target = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		applyBuff(world, target, 'mark', 5, undefined, 1, 'cast')
		applyBuff(world, target, 'mark', 8, undefined, 1)
		const mark = target.buffs.find((instance) => instance.id === 'mark')!
		expect(mark.remaining).toBe(8)
		expect(mark.ability).toBe('cast')
		applyBuff(world, target, 'mark', 8, undefined, 1, 'other')
		expect(mark.ability).toBe('other')
	})
})

describe('what a buff does', () => {
	it('runs code as it is put on, every so often, and as it comes off, outliving who put it there', async () => {
		const said: string[] = []
		const world = await worldWith(
			buff({
				id: 'curse',
				duration: 3.05,
				onApply: (_world, carrier) => said.push(`on ${carrier.def.id}`),
				onTick: { every: 1, run: (_world, _carrier, instance) => said.push(`tick ${Math.round(instance.elapsed)}`) },
				onRemove: (_world, _carrier, _instance, expired) => said.push(expired ? 'ran out' : 'taken off')
			})
		)
		const target = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const caster = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		applyBuff(world, target, 'curse', undefined, caster)
		world.kill(caster)
		run(world, 4)
		expect(said).toEqual(['on soldier', 'tick 1', 'tick 2', 'tick 3', 'ran out'])

		said.length = 0
		applyBuff(world, target, 'curse')
		removeBuff(world, target, 'curse')
		expect(said).toEqual(['on soldier', 'taken off'])
	})

	it('has effects as it is put on and every so often, in the name of who put it there', async () => {
		const world = await worldWith(
			buff({
				id: 'bleed',
				harmful: true,
				duration: 2.05,
				onApply: [{ type: 'damage', amount: 30 }],
				onTick: { every: 1, effects: [{ type: 'damage', amount: 20 }] }
			})
		)
		const hurt: number[] = []
		world.events.on(damaged, ({ amount }) => hurt.push(amount))
		const target = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const caster = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		// only the bleeding hurts
		target.get(fighting)!.passive = caster.get(fighting)!.passive = true
		applyBuff(world, target, 'bleed', undefined, caster)
		run(world, 2.5)
		expect(hurt).toHaveLength(3)
		expect(hurt[0]).toBeGreaterThan(hurt[1])
	})

	it('stuns and silences as a function decides', async () => {
		const fire = { id: 'fireball', name: 'Fireball', target: 'unit', tags: ['fire'] } as AbilityDef
		const frost = { id: 'frostbolt', name: 'Frost Bolt', target: 'unit' } as AbilityDef
		const world = await worldWith(
			// stunned for as long as it is badly hurt
			buff({ id: 'shaken', stun: (_world, carrier) => carrier.health < carrier.maxHealth / 2 }),
			// no fire spells, the others still
			buff({ id: 'doused', silence: (ability) => !!ability.tags?.includes('fire') })
		)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		applyBuff(world, soldier, 'shaken', 10)
		applyBuff(world, soldier, 'doused', 10)
		expect(isStunned(world, soldier)).toBe(false)
		soldier.health = soldier.maxHealth / 4
		expect(isStunned(world, soldier)).toBe(true)
		expect(isSilenced(world, soldier, fire)).toBe(true)
		expect(isSilenced(world, soldier, frost)).toBe(false)
		// the screen asks the same
		const doused = world.registry.buff('doused').silence
		expect([silences(doused, fire), silences(doused, frost)]).toEqual([true, false])
	})
})

describe('the flags of the buffs on a unit', () => {
	/** What a flag of the buffs says, asked of each of them in turn: what the flags stand in for */
	const byTheBuffs = (
		world: World,
		carrier: Entity,
		flag: 'stun' | 'root' | 'invulnerable' | 'untargetable' | 'phasing' | 'invisible' | 'unstoppable'
	) =>
		carrier.buffs.some((instance) => {
			const value = world.registry.buff(instance.id)[flag]
			return typeof value === 'function' ? value(world, carrier, instance) : !!value
		})
	const asked = (world: World, carrier: Entity) => ({
		stun: isStunned(world, carrier),
		root: isRooted(world, carrier),
		invulnerable: isInvulnerable(world, carrier),
		untargetable: isUntargetable(world, carrier),
		phasing: isPhasing(world, carrier),
		invisible: world.sight.isInvisible(carrier),
		unstoppable: isUnstoppable(world, carrier)
	})
	const told = (world: World, carrier: Entity) => ({
		stun: byTheBuffs(world, carrier, 'stun'),
		root: byTheBuffs(world, carrier, 'root'),
		invulnerable: byTheBuffs(world, carrier, 'invulnerable'),
		untargetable: byTheBuffs(world, carrier, 'untargetable'),
		phasing: byTheBuffs(world, carrier, 'phasing'),
		invisible: byTheBuffs(world, carrier, 'invisible'),
		unstoppable: byTheBuffs(world, carrier, 'unstoppable')
	})
	const flagged = () =>
		worldWith(
			buff({ id: 'dazed', stun: true, duration: 0.5 }),
			buff({ id: 'held', root: true }),
			buff({ id: 'warded', invulnerable: true, untargetable: true }),
			buff({ id: 'ghostly', phasing: true, invisible: true }),
			// rooted for as long as it is badly hurt
			buff({ id: 'mired', root: (_world, carrier) => carrier.health < carrier.maxHealth / 2 }),
			buff({ id: 'plain', armor: 1 } as Omit<BuffDef, 'name'>)
		)

	it('say what the buffs say, as they come and go', async () => {
		const world = await flagged()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		expect(asked(world, soldier)).toEqual(told(world, soldier))
		for (const id of ['plain', 'dazed', 'held', 'warded', 'ghostly']) {
			applyBuff(world, soldier, id)
			expect(asked(world, soldier)).toEqual(told(world, soldier))
		}
		expect(asked(world, soldier)).toEqual({
			stun: true,
			root: true,
			invulnerable: true,
			untargetable: true,
			phasing: true,
			invisible: true,
			unstoppable: false
		})
		for (const id of ['held', 'warded', 'ghostly']) {
			removeBuff(world, soldier, id)
			expect(asked(world, soldier)).toEqual(told(world, soldier))
		}
		// the stun runs out by itself
		run(world, 1)
		expect(isStunned(world, soldier)).toBe(false)
		expect(asked(world, soldier)).toEqual(told(world, soldier))
	})

	it('ask a flag that is a function every time', async () => {
		const world = await flagged()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		applyBuff(world, soldier, 'mired')
		expect(isRooted(world, soldier)).toBe(false)
		soldier.health = soldier.maxHealth / 4
		expect(isRooted(world, soldier)).toBe(true)
		expect(asked(world, soldier)).toEqual(told(world, soldier))
	})

	it('follow a buff that is defined again, and one that holds nothing up', async () => {
		const world = await flagged()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		applyBuff(world, soldier, 'plain')
		expect(isStunned(world, soldier)).toBe(false)
		world.redefine('buffs', 'plain', { stun: true })
		expect(isStunned(world, soldier)).toBe(true)
		world.redefine('buffs', 'plain', { stun: false })
		expect(isStunned(world, soldier)).toBe(false)
		// what is unstoppable shrugs off a harmful stun, flag or not
		world.redefine('buffs', 'plain', { stun: true, harmful: true })
		world.redefine('buffs', 'held', { unstoppable: true })
		applyBuff(world, soldier, 'held')
		expect(isUnstoppable(world, soldier)).toBe(true)
		expect(isStunned(world, soldier)).toBe(false)
		expect(asked(world, soldier)).toMatchObject({ unstoppable: true, stun: false, root: true })
	})
})

describe('a buff whose end kills its carrier', () => {
	it('ends with the carrier’s other buffs still on it: the dead carry none, and the tick goes on', async () => {
		// a time bomb that kills, put on by an ability (an end's effects are its caster's), on one who carries two more
		// buffs, put on before it and after it
		const doom: AbilityDef = { id: 'doom', name: 'Doom', target: 'unit', effects: [{ type: 'buff', buff: 'doomed' }] }
		const game = fixtureGame()
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: {
				...game,
				abilities: [...(game.abilities ?? []), doom],
				buffs: [
					...(game.buffs ?? []),
					buff({ id: 'slowed', harmful: true, duration: 30 }),
					buff({ id: 'doomed', harmful: true, duration: 1, onEnd: [{ type: 'damage', amount: 100000, damageType: 'true' }] }),
					buff({ id: 'marked', harmful: true, duration: 30 })
				]
			},
			seed: 7,
			players: [
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const killer = world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		applyBuff(world, soldier, 'slowed')
		applyBuff(world, soldier, 'doomed', undefined, killer, 1, doom.id)
		applyBuff(world, soldier, 'marked')
		expect(() => run(world, 1.5)).not.toThrow()
		expect(soldier.alive).toBe(false)
	})
})

describe('a buff whose tick takes buffs off', () => {
	it('runs out itself as its last tick takes off a buff before it, and leaves the one after it alone', async () => {
		// a purge that takes the poison off every second and runs out as it does so the last time; a mark put on after it
		const ended: string[] = []
		const world = await worldWith(
			buff({ id: 'poisoned', harmful: true, duration: 30 }),
			buff({
				id: 'purge',
				duration: 1,
				onTick: { every: 1, run: (world, carrier) => removeBuff(world, carrier, 'poisoned') },
				onRemove: (_world, _carrier, instance, expired) => ended.push(`${instance.id} ${expired ? 'expired' : 'taken off'}`)
			}),
			buff({ id: 'marked', harmful: true, duration: 30 })
		)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		applyBuff(world, soldier, 'poisoned')
		applyBuff(world, soldier, 'purge')
		applyBuff(world, soldier, 'marked')
		run(world, 1.5)
		expect(soldier.buffs.map((instance) => instance.id)).toEqual(['marked'])
		expect(ended).toEqual(['purge expired'])
	})

	it('ends once where its last tick took itself off, and leaves the one after it alone', async () => {
		// the tick takes its own buff off, in the tick the buff would have run out in
		const ended: string[] = []
		const world = await worldWith(
			buff({ id: 'slowed', harmful: true, duration: 30 }),
			buff({
				id: 'flicker',
				duration: 1,
				onTick: { every: 1, run: (world, carrier) => removeBuff(world, carrier, 'flicker') },
				onRemove: (_world, _carrier, instance, expired) => ended.push(`${instance.id} ${expired ? 'expired' : 'taken off'}`)
			}),
			buff({ id: 'marked', harmful: true, duration: 30 })
		)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		applyBuff(world, soldier, 'slowed')
		applyBuff(world, soldier, 'flicker')
		applyBuff(world, soldier, 'marked')
		run(world, 1.5)
		expect(soldier.buffs.map((instance) => instance.id)).toEqual(['slowed', 'marked'])
		expect(ended).toEqual(['flicker taken off'])
	})
})

describe('a buff that ends', () => {
	it('and takes another off as it goes leaves the rest gone through once that tick', async () => {
		const world = await worldWith(
			buff({ id: 'first' }),
			buff({ id: 'cleansing', onRemove: (w, entity) => removeBuff(w, entity, 'first') }),
			buff({ id: 'last' })
		)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		applyBuff(world, soldier, 'first', 10)
		applyBuff(world, soldier, 'cleansing', 0.01)
		applyBuff(world, soldier, 'last', 10)
		const last = soldier.buffs.find((b) => b.id === 'last')!
		const before = last.elapsed
		const start = world.time
		run(world, 0.05)
		expect(soldier.buffs.map((b) => b.id)).toEqual(['last'])
		// as long as the time that went by, not a tick more
		expect(last.elapsed - before).toBeCloseTo(world.time - start)
	})
})
