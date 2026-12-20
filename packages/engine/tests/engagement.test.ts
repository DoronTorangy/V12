/**
 * Who fights whom, and where around them: a crowd spreads around what it fights, a full target is passed over for
 * another, a target that cannot be got at is let go, and all of it is the game's to change and to ask about
 */
import { describe, expect, it } from 'vitest'
import {
	type RuleSettingsInit,
	attackersOf,
	bandOf,
	createWorld,
	defineHook,
	type Entity,
	engagedLike,
	engagedWith,
	engageLayer,
	engageWith,
	isCrowded,
	isShunned,
	release,
	roomFor,
	shun,
	spotFor,
	type Rules,
	type World,
	moving,
	fighting
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'
import { heldSlots } from '#engine/engagement'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]

/** The fixture, with a flyer */
const fixture = fixtureGame()
const game: Rules = {
	...fixture,
	units: [
		...fixture.units,
		{
			...fixture.units.find((def) => def.id === 'archer')!,
			id: 'flyer',
			name: 'Flyer',
			flying: true,
			stats: { health: 300, attackDamage: 20, attackSpeed: 1, attackRange: 4, moveSpeed: 5 }
		}
	]
}

/** A world of the fixture game, with its rules and hooks changed as a game would */
const world = (changes: { settings?: RuleSettingsInit; hooks?: (world: World) => void } = {}) =>
	createWorld({
		terrain: flatTerrain(64),
		// routes that know everything: what is tested here is who stands where around what they fight, not the way there
		rules: { ...game, paths: 'all', settings: { ...game.settings, ...changes.settings } },
		seed: 7,
		players
	}).then((made) => {
		changes.hooks?.(made)
		return made
	})

/** Units of a type in a block, facing nowhere in particular */
const block = (on: World, type: string, owner: number, at: { x: number; z: number }, count: number, across = 4) =>
	Array.from({ length: count }, (_, i) => on.spawn(type, owner, { x: at.x + (i % across) * 1.1, z: at.z + Math.floor(i / across) * 1.1 }))

const hold = (on: World, units: Entity[]) =>
	on.issue({ type: 'order', player: units[0].owner, entities: units.map((unit) => unit.id), order: { type: 'hold' } })

const attackMove = (on: World, units: Entity[], point: { x: number; z: number }) =>
	on.issue({ type: 'order', player: units[0].owner, entities: units.map((unit) => unit.id), order: { type: 'attackMove', point } })

/** Directions, seen from the target, of those fighting it */
const anglesAround = (target: Entity, attackers: Entity[]) =>
	attackers.map((attacker) => Math.atan2(attacker.pos.x - target.pos.x, attacker.pos.z - target.pos.z))

describe('engagement', () => {
	it('spreads the melee around what they fight, each on a spot of its own', async () => {
		const w = await world()
		// a big target, so that it has room for all of them
		const target = w.spawn('soldier', ENEMY, { x: 32, z: 40 })
		target.get(fighting)!.passive = true
		hold(w, [target])
		const swords = block(w, 'soldier', PLAYER, { x: 30, z: 26 }, 6, 3)
		attackMove(w, swords, { x: 32, z: 50 })
		// all six at their spots by 4 s (the two that cannot get into reach let go of theirs a second later, GF1)
		run(w, 4)

		const fighters = attackersOf(w, target)
		expect(fighters.length).toBe(6)
		const slots = fighters.map((attacker) => attacker.get(fighting)!.slot!)
		expect(new Set(slots.map((slot) => slot.toFixed(3))).size).toBe(6)
		// they came from one side, and stand on more than that side of it
		const angles = anglesAround(target, fighters)
		expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(Math.PI * 0.75)
	})

	it('counts room apart for each layer and each reach: the air, and the bows behind the swords', async () => {
		const w = await world()
		const target = w.spawn('soldier', ENEMY, { x: 32, z: 32 })
		const sword = w.spawn('soldier', PLAYER, { x: 31, z: 31 })
		const gun = w.spawn('archer', PLAYER, { x: 26, z: 32 })
		const flyer = w.spawn('flyer', PLAYER, { x: 32, z: 27 })
		expect(engageLayer(w, sword)).toBe('ground')
		expect(engageLayer(w, flyer)).toBe('air')
		expect(bandOf(w, sword)).not.toBe(bandOf(w, gun))
		// long guns have room for many more than swords
		expect(roomFor(w, target, gun)).toBeGreaterThan(roomFor(w, target, sword))

		sword.get(fighting)!.engaged = target.id
		w.step()
		expect(engagedLike(w, target, sword)).toBe(0)
		expect(engagedLike(w, target, w.spawn('soldier', PLAYER, { x: 33, z: 31 }))).toBe(1)
		expect(engagedLike(w, target, gun)).toBe(0)
		expect(engagedLike(w, target, flyer)).toBe(0)
		expect(attackersOf(w, target, 'ground')).toEqual([sword])
		expect(attackersOf(w, target, 'air')).toEqual([])
		expect(engagedWith(w, sword)).toBe(target)
	})

	it('passes over a target that is full for another that is not', async () => {
		// room for two swords around anything, as a game may have it
		const w = await world({ settings: { combat: { engageRoom: () => 2 } } })
		const near = w.spawn('soldier', ENEMY, { x: 32, z: 36 })
		const far = w.spawn('soldier', ENEMY, { x: 36, z: 37 })
		for (const target of [near, far]) target.get(fighting)!.passive = true
		hold(w, [near, far])
		const swords = block(w, 'soldier', PLAYER, { x: 31, z: 30 }, 4, 4)
		attackMove(w, swords, { x: 33, z: 50 })
		run(w, 4)
		expect(attackersOf(w, near).length).toBe(2)
		expect(attackersOf(w, far).length).toBe(2)
		// full for one more of them; not for one of the two already there
		expect(isCrowded(w, near, w.spawn('soldier', PLAYER, { x: 20, z: 20 }))).toBe(true)
		expect(isCrowded(w, near, attackersOf(w, near)[0])).toBe(false)
	})

	it('lets go of a target it picked itself and cannot get at, and leaves it alone a while; not one it was told to attack', async () => {
		const walledIn = async () => {
			const w = await world({ settings: { combat: { giveUpChase: () => 0.5 } } })
			const target = w.spawn('worker', ENEMY, { x: 32, z: 32 })
			hold(w, [target])
			// in a ring of supply buildings no one fights over
			for (let i = 0; i < 8; i++) {
				const angle = (i / 8) * Math.PI * 2
				w.spawn('supply', NEUTRAL, { x: 32 + Math.sin(angle) * 2.6, z: 32 + Math.cos(angle) * 2.6 })
			}
			return { w, target, sword: w.spawn('soldier', PLAYER, { x: 32, z: 26 }) }
		}

		const idle = await walledIn()
		// it lets go within 2 s, and leaves the worker alone for SHUN_TIME (4 s) after
		run(idle.w, 4)
		expect(isShunned(idle.w, idle.sword, idle.target)).toBe(true)
		expect(engagedWith(idle.w, idle.sword)).toBeUndefined()

		const told = await walledIn()
		// once it is in sight
		run(told.w, 0.2)
		told.w.issue({ type: 'order', player: PLAYER, entities: [told.sword.id], order: { type: 'attack', target: told.target.id } })
		run(told.w, 6)
		expect(told.sword.orders[0]?.type).toBe('attack')
		expect(isShunned(told.w, told.sword, told.target)).toBe(false)

		// and from code
		shun(told.w, told.sword, told.target, 2)
		expect(isShunned(told.w, told.sword, told.target)).toBe(true)
		run(told.w, 2.1)
		expect(isShunned(told.w, told.sword, told.target)).toBe(false)
	})

	it('waits by a fight it cannot get into, instead of walking on alone past it, and goes on once it is won', async () => {
		const w = await world({ settings: { combat: { giveUpChase: () => 0.3 } } })
		// a pocket one unit wide beside the way, closed at the far end, with the enemy in it: only the first gets at it
		for (let z = 31; z <= 41; z += 2) {
			w.spawn('supply', NEUTRAL, { x: 30.4, z })
			w.spawn('supply', NEUTRAL, { x: 33.6, z })
		}
		w.spawn('supply', NEUTRAL, { x: 32, z: 43 })
		const target = w.spawn('soldier', ENEMY, { x: 32, z: 37 })
		target.get(fighting)!.passive = true
		hold(w, [target])
		const swords = block(w, 'soldier', PLAYER, { x: 30.5, z: 25 }, 4, 4)
		// on their way past it, round the pocket
		const point = { x: 46, z: 58 }
		attackMove(w, swords, point)
		run(w, 10)
		expect(target.alive).toBe(true)
		// none left the fight to go on alone
		for (const sword of swords) expect(Math.hypot(sword.pos.x - target.pos.x, sword.pos.z - target.pos.z)).toBeLessThan(10)
		expect(swords.every((sword) => sword.orders[0]?.type === 'attackMove')).toBe(true)

		w.kill(target)
		run(w, 20)
		for (const sword of swords) expect(Math.hypot(sword.pos.x - point.x, sword.pos.z - point.z)).toBeLessThan(6)
	})

	it('keeps an attack-move going when the way is jammed, instead of giving it up', async () => {
		const w = await world()
		// a wall of supply buildings with a gap one unit wide
		for (let z = 4; z < 60; z += 2) if (Math.abs(z - 32) > 1) w.spawn('supply', NEUTRAL, { x: 32, z })
		const swords = block(w, 'soldier', PLAYER, { x: 20, z: 26 }, 16, 4)
		attackMove(w, swords, { x: 50, z: 32 })
		run(w, 40)
		for (const sword of swords) {
			const there = Math.hypot(sword.pos.x - 50, sword.pos.z - 32) < 6
			expect(there || sword.orders[0]?.type === 'attackMove').toBe(true)
		}
		expect(swords.filter((sword) => sword.pos.x > 33).length).toBeGreaterThan(8)
	})

	it('knows who holds what round a target as asking every attacker would: by layer and by band, worked out once a tick', async () => {
		// a third layer of the game's own for some of the bows, as `engageLayer` may have it
		const lifted = new Set<number>()
		const w = await world({
			settings: {
				combat: {
					engageLayer: (_w: World, attacker: Entity) => (lifted.has(attacker.id) ? 'tower' : attacker.def.flying ? 'air' : 'ground')
				}
			}
		})
		const target = w.spawn('soldier', ENEMY, { x: 32, z: 40 })
		target.get(fighting)!.passive = true
		hold(w, [target])
		const swords = block(w, 'soldier', PLAYER, { x: 28, z: 28 }, 8, 4)
		const bows = block(w, 'archer', PLAYER, { x: 34, z: 28 }, 6, 3)
		const flyers = block(w, 'flyer', PLAYER, { x: 30, z: 24 }, 3, 3)
		for (const bow of bows.slice(0, 2)) lifted.add(bow.id)
		attackMove(w, [...swords, ...bows, ...flyers], { x: 32, z: 50 })
		run(w, 2)

		// what each would have found asking every other engaged with the target for its layer and its band
		const ring = (each: Entity) => `${engageLayer(w, each)} ${bandOf(w, each)}`
		const like = (attacker: Entity) => attackersOf(w, target).filter((other) => other !== attacker && ring(other) === ring(attacker))
		expect(new Set(attackersOf(w, target).map(ring)).size).toBeGreaterThanOrEqual(3)
		expect(swords.filter((sword) => sword.get(fighting)!.slot !== null).length).toBeGreaterThan(1)
		const asker = w.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const same = (attacker: Entity) => {
			expect(engagedLike(w, target, attacker)).toBe(like(attacker).length)
			const count = Math.max(Math.min(roomFor(w, target, attacker), 48), 1)
			const step = (Math.PI * 2) / count
			const held = like(attacker)
				.map((other) => other.get(fighting)!.slot)
				.filter((slot): slot is number => slot !== null && slot !== undefined)
				.map((slot) => ((Math.round(slot / step) % count) + count) % count)
			expect([...heldSlots(w, attacker, target, count)].sort()).toEqual([...new Set(held)].sort())
		}
		for (const attacker of [...swords, ...bows, ...flyers, asker]) same(attacker)
		// a spot let go of, and taken again, in the tick: the next to ask sees it at once
		const holder = swords.find((sword) => sword.get(fighting)!.slot !== null)!
		release(holder, w)
		same(asker)
		engageWith(w, holder, target)
		expect(holder.get(fighting)!.slot).not.toBeNull()
		same(asker)

		// a bow that changes layer counts where it was for the rest of the tick, and where it is from the next
		const bow = bows[2]
		expect(engagedWith(w, bow)).toBe(target)
		const before = engagedLike(w, target, bows[3])
		lifted.add(bow.id)
		expect(engagedLike(w, target, bows[3])).toBe(before)
		w.step()
		expect(engagedLike(w, target, bows[3])).toBe(like(bows[3]).length)
		expect(engagedLike(w, target, bows[0])).toBe(like(bows[0]).length)
	})

	it('is the game’s: its own layers, its own room, and where an attacker goes, from hooks and rules', async () => {
		const scored: { engaged: number; room: number }[] = []
		const w = await world({
			settings: {
				combat: { engageLayer: (_w: World, attacker: Entity) => (attacker.def.id === 'archer' ? 'artillery' : 'ground'), engageRoom: () => 3 }
			},
			hooks: (made) => {
				made.hooks.add(
					defineHook({ hook: 'targetScore', id: 'test.scored', run: (_w, event) => void scored.push({ engaged: event.engaged, room: event.room }) })
				)
				// cavalry style: always from the north
				made.hooks.add(
					defineHook({
						hook: 'approach',
						id: 'test.north',
						run: (_w, event) => {
							event.point = { x: event.target.pos.x, z: event.target.pos.z + 1 }
						}
					})
				)
			}
		})
		const target = w.spawn('soldier', ENEMY, { x: 32, z: 32 })
		target.get(fighting)!.passive = true
		hold(w, [target])
		const gun = w.spawn('archer', PLAYER, { x: 20, z: 20 })
		expect(engageLayer(w, gun)).toBe('artillery')
		const sword = w.spawn('soldier', PLAYER, { x: 32, z: 26 })
		expect(roomFor(w, target, sword)).toBe(3)
		attackMove(w, [sword], { x: 32, z: 50 })
		run(w, 1)
		expect(scored.some((each) => each.room === 3)).toBe(true)
		expect(spotFor(w, sword, target)).toEqual({ x: 32, z: 33 })
		// the chase heads there (a lone attacker still stops as soon as it is in reach, on whatever side)
		run(w, 0.3)
		expect(sword.get(moving)!.goalEntity).toBe(target.id)
		expect(sword.get(moving)!.navGoal).toEqual({ x: 32, z: 33 })
	})
})
