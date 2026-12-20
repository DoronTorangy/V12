/**
 * An attacker told to attack a target with no room left for it, or no way to it through its own, waits its turn: it
 * stands just behind those fighting, out of their way, hits what else comes into its reach without letting go of its
 * target, and goes in as a place frees up. It does not push into their backs, give up, and push again (GF1)
 */
import { describe, expect, it } from 'vitest'
import {
	attackStarted,
	createWorld,
	type Entity,
	defineHook,
	engageWith,
	engagedWith,
	freeSpot,
	type Rules,
	queuePoint,
	type RuleSettingsInit,
	type World,
	fighting
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const players = [
	{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]

/** The fixture, with a tower and a soldier that take a long beating and hit no one back */
const fixture = fixtureGame()
const of = (id: string) => fixture.units.find((def) => def.id === id)!
const game: Rules = {
	...fixture,
	units: [
		...fixture.units,
		{ ...of('tower'), id: 'bastion', stats: { health: 100000, armor: 0 }, attacks: undefined },
		{ ...of('soldier'), id: 'brute', stats: { ...of('soldier').stats, health: 100000, armor: 0 } },
		{ ...of('soldier'), id: 'giant', radius: 1.5, stats: { ...of('soldier').stats, health: 100000, armor: 0 } }
	]
}

const world = (rules: RuleSettingsInit = {}, hooks?: (world: World) => void) =>
	createWorld({ terrain: flatTerrain(64), rules: { ...game, paths: 'all', settings: { ...game.settings, ...rules } }, seed: 7, players }).then((made) => {
		hooks?.(made)
		return made
	})

const attack = (on: World, units: Entity[], target: Entity) =>
	on.issue({ type: 'order', player: units[0].owner, entities: units.map((unit) => unit.id), order: { type: 'attack', target: target.id } })

const waiting = (unit: Entity) => (unit.orders[0]?.state as { waiting?: boolean } | undefined)?.waiting === true

/**
 * Twelve soldiers in a block told to attack the target, for 30 seconds: who swung, the most swinging at once (a swing
 * a second each), and how far each strayed back and forth over the last 10 seconds (the widest of its places then)
 */
async function twelveOn(type: string) {
	const w = await world()
	const target = w.spawn(type, ENEMY, { x: 32, z: 34 })
	const combat = target.get(fighting)
	if (combat) combat.passive = true
	const swords = Array.from({ length: 12 }, (_, i) => w.spawn('soldier', PLAYER, { x: 28 + (i % 4) * 1.1, z: 26 + Math.floor(i / 4) * 1.1 }))
	// once it is in sight
	run(w, 0.2)
	attack(w, swords, target)
	const swung = new Set<number>()
	const last = new Map<number, number>()
	w.events.on(attackStarted, (event) => {
		if (event.target !== target) return
		swung.add(event.attacker.id)
		last.set(event.attacker.id, w.time)
	})
	let together = 0
	const box = new Map<number, { x0: number; x1: number; z0: number; z1: number }>()
	for (let tick = 0; tick < 30 * w.tickRate; tick++) {
		w.step()
		let now = 0
		for (const time of last.values()) if (w.time - time < 1.1) now++
		together = Math.max(together, now)
		if (w.time < 20.2) continue
		for (const sword of swords) {
			const b = box.get(sword.id) ?? { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
			box.set(sword.id, {
				x0: Math.min(b.x0, sword.pos.x),
				x1: Math.max(b.x1, sword.pos.x),
				z0: Math.min(b.z0, sword.pos.z),
				z1: Math.max(b.z1, sword.pos.z)
			})
		}
	}
	const strayed = swords.map((sword) => {
		const b = box.get(sword.id)!
		return Math.hypot(b.x1 - b.x0, b.z1 - b.z0)
	})
	const atRing = swords.filter(
		(sword) =>
			waiting(sword) && Math.hypot(sword.pos.x - target.pos.x, sword.pos.z - target.pos.z) <= w.settings.combat.queueDistance(w, sword, target) + 1.5
	)
	return { w, target, swords, swung, together, strayed, atRing }
}

describe('an ordered attack with no room', () => {
	it('twelve on a tower: each swings or waits at the ring, none jitters, and many hit it at once', async () => {
		const { target, swords, swung, together, strayed, atRing } = await twelveOn('bastion')
		for (const sword of swords) expect(swung.has(sword.id) || atRing.includes(sword)).toBe(true)
		expect(Math.max(...strayed)).toBeLessThan(1)
		expect(together).toBeGreaterThanOrEqual(8)
		expect(target.health).toBeLessThan(target.maxHealth)
		// every one of them still has its order
		expect(swords.every((sword) => sword.orders[0]?.type === 'attack')).toBe(true)
	})

	it('twelve on one soldier: as many as have room fight, the rest wait their turn behind them, still', async () => {
		const { w, target, swords, swung, together, strayed, atRing } = await twelveOn('brute')
		const room = w.settings.combat.engageRoom(w, target, swords[0])
		for (const sword of swords) expect(swung.has(sword.id) || atRing.includes(sword)).toBe(true)
		expect(atRing.length).toBeGreaterThan(0)
		// the formula's room is 8; seven stand packed by their spots, and the gaps left between them (under 1.66 cells, two
		// widths and a half) are too narrow for an eighth, so the eighth waits though a place is counted for it
		expect(room).toBe(8)
		expect(together).toBeGreaterThanOrEqual(room - 1)
		expect(together).toBeLessThanOrEqual(room)
		expect(Math.max(...strayed)).toBeLessThan(1)
		// those waiting make way for others, and stand out of the way of those fighting
		for (const sword of atRing) {
			expect(engagedWith(w, sword)).toBeUndefined()
			expect(Math.hypot(sword.pos.x - target.pos.x, sword.pos.z - target.pos.z)).toBeGreaterThan(1.5)
		}
	})

	it('hits a passing enemy in its reach while it waits, without letting go of its target, and goes in once there is room', async () => {
		// room for one sword around anything
		const w = await world({ combat: { engageRoom: () => 1 } })
		const target = w.spawn('brute', ENEMY, { x: 32, z: 34 })
		target.get(fighting)!.passive = true
		const first = w.spawn('soldier', PLAYER, { x: 32, z: 31 })
		// out of its own sight of the target: it does not go for it by itself first
		const second = w.spawn('soldier', PLAYER, { x: 35, z: 23 })
		run(w, 0.2)
		attack(w, [first], target)
		run(w, 0.5)
		attack(w, [second], target)
		run(w, 5)
		expect(engagedWith(w, first)).toBe(target)
		expect(waiting(second)).toBe(true)
		// where it waits: just behind, on its side
		const queue = queuePoint(w, second, target)
		expect(Math.hypot(second.pos.x - queue.x, second.pos.z - queue.z)).toBeLessThan(1)
		expect(freeSpot(w, second, target)).toBeUndefined()

		// an enemy walks by, into its reach
		const hits: Entity[] = []
		w.events.on(attackStarted, (event) => void (event.attacker === second && event.target && hits.push(event.target)))
		const passer = w.spawn('worker', ENEMY, { x: second.pos.x + 0.9, z: second.pos.z })
		passer.get(fighting)!.passive = true
		run(w, 2)
		expect(hits).toContain(passer)
		expect(hits).not.toContain(target)
		expect(second.orders[0]?.type).toBe('attack')
		expect((second.orders[0]?.init as { target: number }).target).toBe(target.id)

		// the first falls: the second goes in, and hits what it was told to
		w.kill(passer)
		w.kill(first)
		run(w, 4)
		expect(waiting(second)).toBe(false)
		expect(hits).toContain(target)
		expect(engagedWith(w, second)).toBe(target)
	})
})

/** A giant with six soldiers side by side at its south, anchored: their arc is a quarter and a half of its ring */
async function ringOfSix(hooks?: (world: World) => void) {
	const w = await world({}, hooks)
	const target = w.spawn('giant', ENEMY, { x: 32, z: 34 })
	target.get(fighting)!.passive = true
	const ring = Array.from({ length: 6 }, (_, i) =>
		w.spawn('soldier', PLAYER, { x: 32 + Math.sin(Math.PI + (i - 2.5) * 0.44) * 2.4, z: 34 + Math.cos(Math.PI + (i - 2.5) * 0.44) * 2.4 })
	)
	run(w, 0.2)
	attack(w, ring, target)
	run(w, 8)
	return { w, target, ring }
}

/** The angle from south, 0 to 180 degrees, of a unit seen from the target */
const fromSouth = (unit: Entity, target: Entity) =>
	(Math.acos(Math.min(1, Math.max(-1, -(unit.pos.z - target.pos.z) / Math.hypot(unit.pos.x - target.pos.x, unit.pos.z - target.pos.z)))) * 180) /
	Math.PI

describe('walking round the ring', () => {
	it('four more arriving on a side held by six anchored allies go round to the far side, none pushing through', async () => {
		const { w, target, ring } = await ringOfSix()
		expect(ring.every((unit) => engagedWith(w, unit) === target)).toBe(true)
		const before = ring.map((unit) => ({ x: unit.pos.x, z: unit.pos.z }))
		const more = Array.from({ length: 4 }, (_, i) => w.spawn('soldier', PLAYER, { x: 31 + i * 0.7, z: 29.5 }))
		attack(w, more, target)
		let moved = 0
		for (let tick = 0; tick < 6 * w.tickRate; tick++) {
			w.step()
			ring.forEach((unit, i) => (moved = Math.max(moved, Math.hypot(unit.pos.x - before[i].x, unit.pos.z - before[i].z))))
		}
		for (const unit of more) {
			expect(engagedWith(w, unit)).toBe(target)
			expect(waiting(unit)).toBe(false)
			expect(fromSouth(unit, target)).toBeGreaterThan(80)
		}
		expect(moved).toBeLessThan(0.3)
	})

	it('gives no place twice, and none when the ring is full', async () => {
		// room for three round the target
		const w = await world({ combat: { engageRoom: () => 3 } })
		const target = w.spawn('brute', ENEMY, { x: 32, z: 34 })
		target.get(fighting)!.passive = true
		// all from one side
		const swords = Array.from({ length: 4 }, (_, i) => w.spawn('soldier', PLAYER, { x: 32, z: 28 + i * 0.01 }))
		for (const sword of swords) engageWith(w, sword, target)
		const slots = swords.map((sword) => sword.get(fighting)!.slot)
		expect(slots.slice(0, 3).every((slot) => slot !== null)).toBe(true)
		expect(new Set(slots.slice(0, 3).map((slot) => Math.round((slot! / (Math.PI * 2)) * 3 + 30) % 3)).size).toBe(3)
		expect(slots[3]).toBeNull()
	})

	it('asks the approach hook for the point of the place actually taken', async () => {
		const asked = new Map<number, { x: number; z: number }>()
		const { w, target } = await ringOfSix((made) =>
			made.hooks.add(defineHook({ hook: 'approach', id: 'test.seen', run: (_w, event) => void asked.set(event.attacker.id, { ...event.point }) }))
		)
		const more = Array.from({ length: 4 }, (_, i) => w.spawn('soldier', PLAYER, { x: 31 + i * 0.7, z: 27 }))
		attack(w, more, target)
		run(w, 6)
		for (const unit of more) {
			const slot = unit.get(fighting)!.slot!
			const point = asked.get(unit.id)!
			// the last point it was asked about is the one of the place it holds, out from the target at that angle
			expect(Math.atan2(point.x - target.pos.x, point.z - target.pos.z)).toBeCloseTo(Math.atan2(Math.sin(slot), Math.cos(slot)), 5)
			expect(fromSouth(unit, target)).toBeGreaterThan(80)
		}
	})
})
