/**
 * What units do with nothing to do: allies near one that is hit take its attacker (MF1, `RuleSettings.combat.helpRange`),
 * unless they are on hold, stand down, or a stance keeps them from it; they return to where they stood afterwards
 */
import { describe, expect, it } from 'vitest'
import { createWorld, dist, fighting, stanceCommand, stancesPack, type Entity, type Rules } from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

const PLAYER = 1
const ENEMY = 2

const world = (game: Rules = fixtureGame()) =>
	createWorld({
		terrain: flatTerrain(64),
		rules: game,
		seed: 3,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 0 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})

const targetOf = (unit: Entity) => unit.get(fighting)!.autoTarget

/**
 * An archer at the middle of the map with a creep of the enemy's beside it (the creep sees five; a soldier eight, helps
 * twelve). Soldiers round it at ten cells: in sight of the archer, out of their own acquisition range of the creep
 */
async function scene(game?: Rules) {
	const w = await world(game)
	const archer = w.spawn('archer', PLAYER, { x: 30, z: 30 })
	const creep = w.spawn('creep', ENEMY, { x: 31, z: 30 })
	// the creep stands still: only the hit matters
	standDown(w, [creep])
	const north = w.spawn('soldier', PLAYER, { x: 30, z: 40.5 })
	const west = w.spawn('soldier', PLAYER, { x: 19.5, z: 30 })
	const held = w.spawn('soldier', PLAYER, { x: 30, z: 19.5 })
	const far = w.spawn('soldier', PLAYER, { x: 30, z: 51 })
	run(w, 0.3)
	order(w, [held], { type: 'hold' })
	run(w, 0.3)
	return { w, archer, creep, north, west, held, far }
}

describe('allies answer a hit', () => {
	it('idle soldiers near an archer that is hit turn on its attacker, within 2 ticks; one on hold and one far off do not', async () => {
		const { w, archer, creep, north, west, held, far } = await scene()
		for (const unit of [north, west, held, far]) expect(targetOf(unit)).toBe(0)
		w.damage(archer, 5, creep)
		run(w, 2 / w.tickRate)
		expect(targetOf(north)).toBe(creep.id)
		expect(targetOf(west)).toBe(creep.id)
		expect(targetOf(held)).toBe(0)
		expect(targetOf(far)).toBe(0)
		console.log(
			`MF1 help: both idle soldiers on the creep ${targetOf(north) === creep.id && targetOf(west) === creep.id}, the one on hold ${targetOf(held)}, the far one ${targetOf(far)}`
		)
	})

	it('nobody helps when helpRange gives 0', async () => {
		const game = fixtureGame()
		const { w, archer, creep, north, west } = await scene({ ...game, settings: { ...game.settings, combat: { helpRange: () => 0 } } })
		w.damage(archer, 5, creep)
		run(w, 2 / w.tickRate)
		expect(targetOf(north)).toBe(0)
		expect(targetOf(west)).toBe(0)
	})

	it('a soldier in a stance that does not reach the attacker (defensive) or does not acquire (no attack) stays out of it', async () => {
		const game = fixtureGame()
		const { w, archer, creep, north, west } = await scene({ ...game, packs: [...(game.packs ?? []), stancesPack()] })
		w.issue({ ...stanceCommand.make({ entities: [north.id], stance: 'defensive' }), player: PLAYER })
		w.issue({ ...stanceCommand.make({ entities: [west.id], stance: 'noAttack' }), player: PLAYER })
		run(w, 0.2)
		w.damage(archer, 5, creep)
		run(w, 2 / w.tickRate)
		expect(targetOf(north)).toBe(0)
		expect(targetOf(west)).toBe(0)
	})

	it('the idle units are listed once a tick, not for good: a soldier that came after the first hit answers the next', async () => {
		const { w, archer, creep, west } = await scene()
		w.damage(archer, 5, creep)
		run(w, 2 / w.tickRate)
		expect(targetOf(west)).toBe(creep.id)
		const late = w.spawn('soldier', PLAYER, { x: 30, z: 41 })
		const second = w.spawn('creep', ENEMY, { x: 29, z: 30 })
		standDown(w, [second])
		run(w, 0.3)
		w.damage(archer, 5, second)
		run(w, 2 / w.tickRate)
		expect(targetOf(late)).toBe(second.id)
	})

	it('a helper comes back to where it stood when the fight is over', async () => {
		const { w, archer, creep, north } = await scene()
		const home = { x: north.pos.x, z: north.pos.z }
		w.damage(archer, 5, creep)
		run(w, 2 / w.tickRate)
		expect(north.get(fighting)!.guard).toEqual(home)
		// the creep is a way off: it goes to it
		run(w, 1)
		expect(dist(north.pos, home)).toBeGreaterThan(0.5)
		w.kill(creep)
		run(w, 15)
		expect(dist(north.pos, home)).toBeLessThan(1.5)
		expect(targetOf(north)).toBe(0)
	})

	it('one that is being hit does not walk out of its fight, however far from its post it was led, and goes home after', async () => {
		const w = await world()
		const home = { x: 12, z: 30 }
		const soldiers = [-1.5, 0, 1.5].map((z) => w.spawn('soldier', PLAYER, { x: home.x, z: home.z + z }))
		const archers = [-2, 0, 2].map((z) => w.spawn('archer', ENEMY, { x: 18, z: home.z + z }))
		run(w, 0.5)
		// led off, well past a chase (its acquisition range and six), by archers that turn to shoot
		let left = 0
		let farthest = 0
		const fought = new Set<Entity>()
		for (let round = 0; round < 24; round++) {
			for (const archer of archers) if (archer.alive) Object.assign(archer, { health: archer.maxHealth })
			for (const soldier of soldiers) Object.assign(soldier, { health: soldier.maxHealth })
			order(
				w,
				archers,
				round % 2 ? { type: 'attackMove', point: { x: 12, z: 30 } } : { type: 'move', point: { x: Math.min(20 + round * 2, 50), z: 30 } }
			)
			run(w, 1.2, () => {
				for (const soldier of soldiers) {
					farthest = Math.max(farthest, dist(soldier.pos, home))
					const hit = w.time - soldier.hurtAt < 1
					if (hit && targetOf(soldier)) fought.add(soldier)
					else if (hit && fought.has(soldier) && soldier.velocity.x < -1) left++
				}
				return false
			})
		}
		expect(farthest).toBeGreaterThan(18)
		expect(left).toBe(0)
		for (const archer of archers) w.kill(archer)
		run(w, 25)
		for (const soldier of soldiers) expect(dist(soldier.pos, home)).toBeLessThan(3)
	})

	it('holds the same world twice and from a save', async () => {
		const make = async () => {
			const { w, archer, creep } = await scene()
			w.damage(archer, 5, creep)
			return w
		}
		const report = await checkDeterminism(make, { ticks: 400, from: 100, rules: fixtureGame() })
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})

describe('acquisition range 0', () => {
	it('a worker (0) does not take up an enemy standing on it, as units of a bigger navigation size do by walking through it', async () => {
		const w = await world()
		const worker = w.spawn('worker', PLAYER, { x: 30, z: 30 })
		// no navigation keeps it off: it overlaps the worker, edge to edge below 0
		const creep = w.spawn('creep', ENEMY, { x: 30, z: 30.2 })
		standDown(w, [creep])
		const hp = creep.health
		run(w, 2)
		expect(targetOf(worker)).toBe(0)
		expect(creep.health).toBe(hp)
		w.dispose()
	})
})
