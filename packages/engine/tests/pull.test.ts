/**
 * Pulling someone in (`pull`), what holds a unit (a buff's `stun` and `silence`), and missiles that come back
 * (`returns`): E2E-PLAN LB1's pieces of the engine, on a world of their own
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	applyBuff,
	dashing,
	defineEffect,
	dist,
	type Entity,
	type Rules,
	missileHit,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

// the test's own effect: where it happened, to see where a missile's end is
declare module '@v12-engine/engine' {
	interface EffectTypes {
		pullTestNote: object
	}
}

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[]): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 500, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 4 }],
	abilities
})

const notes: Vec2[] = []
const note = defineEffect({ type: 'pullTestNote', run: ({ point }) => void notes.push({ x: point.x, z: point.z }) })

const game: Rules = {
	id: 'pulls',
	name: 'Pulls',
	units: [unit('golem', ['grab', 'drag', 'shove']), unit('runner', ['flash', 'rush'])],
	buffs: [
		{ id: 'held', name: 'Held', harmful: true, duration: 2, stun: true },
		{ id: 'hushed', name: 'Hushed', harmful: true, duration: 2, silence: true }
	],
	abilities: [
		{
			id: 'grab',
			name: 'Grab',
			target: 'direction',
			range: 9,
			effects: [
				{
					type: 'missile',
					speed: 28,
					distance: 9,
					radius: 0.6,
					pierce: false,
					returns: true,
					effects: [{ type: 'pull', seconds: 0.6, effects: [{ type: 'damage', amount: 100, damageType: 'true' }] }],
					onEnd: [{ type: 'pullTestNote' }]
				}
			]
		},
		{ id: 'drag', name: 'Drag', target: 'unit', targets: { enemies: true }, range: 30, effects: [{ type: 'pull', seconds: 0.6 }] },
		{ id: 'shove', name: 'Shove', target: 'unit', targets: { enemies: true }, range: 30, effects: [{ type: 'knockback', distance: 4 }] },
		{ id: 'flash', name: 'Flash', target: 'direction', range: 4, effects: [{ type: 'blink', distance: 4 }] },
		{ id: 'rush', name: 'Rush', target: 'direction', range: 4, effects: [{ type: 'dash', distance: 4 }] }
	],
	effects: [note]
}

let world: World
afterEach(() => {
	world?.dispose()
	notes.length = 0
})

/** The golem at (10, 20), a runner of the enemy's `gap` cells east of it, both standing still */
async function face(gap = 8): Promise<{ golem: Entity; runner: Entity }> {
	world = await testWorld(game)
	const golem = world.spawn('golem', PLAYER, { x: 10, z: 20 })
	const runner = world.spawn('runner', ENEMY, { x: 10 + gap, z: 20 })
	world.step()
	return { golem, runner }
}

const cast = (caster: Entity, ability: string, at: { target?: Entity; point?: Vec2 }, queue?: boolean) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, target: at.target?.id, point: at.point ?? at.target?.pos, queue })

describe('a pull', () => {
	it('drags its target to the caster’s edge in its seconds', async () => {
		const { golem, runner } = await face()
		cast(golem, 'drag', { target: runner })
		const took = run(world, 2, () => !runner.get(dashing) && dist(runner.pos, golem.pos) < 1.2)
		expect(took).toBeGreaterThan(0.55)
		expect(took).toBeLessThan(0.75)
		// radius and radius: it stops at the edge, not on top of the golem
		expect(dist(runner.pos, golem.pos)).toBeCloseTo(1, 1)
	})

	it('goes after the caster as it moves, and still ends at its edge', async () => {
		const { golem, runner } = await face()
		cast(golem, 'drag', { target: runner })
		run(world, 0.2)
		expect(runner.get(dashing)?.pulled).toEqual({ by: golem.id, follows: true })
		world.place(golem, { x: 10, z: 26 })
		run(world, 2, () => !runner.get(dashing))
		expect(dist(runner.pos, golem.pos)).toBeCloseTo(1, 1)
	})

	it('holds what it drags: no blink, no dash, no knockback meanwhile; what it was told waits and goes on after', async () => {
		const { golem, runner } = await face()
		cast(golem, 'drag', { target: runner })
		run(world, 0.1)
		// told to blink away mid-pull, and thrown by someone else
		cast(runner, 'flash', { point: { x: 30, z: 20 } })
		cast(runner, 'rush', { point: { x: 30, z: 20 } })
		cast(golem, 'shove', { target: runner })
		// every tick of the drag a step along the line to the golem, and none farther than the drag goes in a tick
		let last = { ...runner.pos }
		let ticks = 0
		while (runner.get(dashing)?.pulled && ticks++ < 60) {
			last = { ...runner.pos }
			world.step()
			expect(Math.abs(runner.pos.z - 20)).toBeLessThan(0.05)
			expect(dist(runner.pos, last)).toBeLessThan(7 / 0.6 / world.tickRate + 0.01)
		}
		// let go at the golem's edge (the tick it arrives, it is there), and what it was told goes off then
		expect(dist(last, golem.pos)).toBeLessThan(1.5)
		run(world, 0.3)
		expect(dist(runner.pos, golem.pos)).toBeGreaterThan(3)
	})
})

describe('what holds a unit', () => {
	it('a stunned unit neither moves, casts nor attacks, and its order goes on after', async () => {
		const { golem, runner } = await face(1.1)
		applyBuff(world, runner, 'held', 2, golem)
		order(world, [runner], { type: 'move', point: { x: 30, z: 20 } })
		cast(runner, 'flash', { point: { x: 30, z: 20 } }, true)
		const hp = golem.health
		const at = { ...runner.pos }
		run(world, 1.5)
		expect(dist(runner.pos, at)).toBeLessThan(0.3)
		expect(golem.health).toBe(hp)
		run(world, 4)
		expect(runner.pos.x).toBeGreaterThan(20)
	})

	it('a silenced unit attacks, but neither casts nor blinks', async () => {
		const { golem, runner } = await face(1.1)
		applyBuff(world, runner, 'hushed', 2, golem)
		const at = { ...runner.pos }
		cast(runner, 'flash', { point: { x: 30, z: 20 } })
		run(world, 0.2)
		expect(dist(runner.pos, at)).toBeLessThan(0.3)
		order(world, [runner], { type: 'attack', target: golem.id })
		const hp = golem.health
		run(world, 1.5)
		expect(golem.health).toBeLessThan(hp)
	})
})

describe('a missile that comes back', () => {
	it('flies its way, comes back after the caster wherever it went, and its end happens at the caster', async () => {
		const { golem } = await face(30)
		cast(golem, 'grab', { point: { x: 30, z: 20 } })
		run(world, 0.25)
		world.place(golem, { x: 10, z: 14 })
		run(world, 1.5, () => notes.length > 0)
		expect(notes).toHaveLength(1)
		expect(dist(notes[0], golem.pos)).toBeLessThan(0.01)
		expect(world.missiles).toHaveLength(0)
	})

	it('stops at the first enemy, pulls it in, the damage on its arrival, and comes back', async () => {
		const { golem, runner } = await face(6)
		const behind = world.spawn('runner', ENEMY, { x: 18, z: 20 })
		world.step()
		const hits: number[] = []
		world.events.on(missileHit, ({ target }) => void hits.push(target.id))
		cast(golem, 'grab', { point: { x: 30, z: 20 } })
		run(world, 1, () => hits.length > 0)
		expect(hits).toEqual([runner.id])
		// hit, and on its way in: nothing taken yet
		expect(runner.health).toBe(500)
		run(world, 1, () => !runner.get(dashing))
		expect(runner.health).toBe(400)
		expect(dist(runner.pos, golem.pos)).toBeCloseTo(1, 1)
		run(world, 1, () => world.missiles.length === 0)
		expect(notes).toHaveLength(1)
		expect(behind.health).toBe(500)
	})

	it('comes out the same twice and from a save', async () => {
		const report = await checkDeterminism(
			async () => {
				const made = await testWorld(game)
				const golem = made.spawn('golem', PLAYER, { x: 10, z: 20 })
				made.spawn('runner', ENEMY, { x: 16, z: 20 })
				made.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'grab', point: { x: 30, z: 20 } })
				return made
			},
			{ ticks: 90 }
		)
		expect(report).toEqual({ twice: null })
	})
})
