import { gameOver, playerDefeated } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, LocalSession, type World, spawnCamp } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

const game = fixtureGame()

const world = (players = 2) =>
	createWorld({
		terrain: flatTerrain(64),
		rules: game,
		players: [
			{ id: 1, name: 'One', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Two', team: 2, color: [1, 0, 0] },
			...(players > 2 ? [{ id: 3, name: 'Three', team: 2, color: [0, 1, 0] as [number, number, number] }] : []),
			{ id: 8, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: 9, name: 'Creeps', team: 9, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

const bases = (w: World, players: number[]) => players.map((id) => w.spawn('hall', id, { x: 8 + id * 14, z: 20 }))

describe('winning and losing', () => {
	it('whoever loses their last building is out, and the other side wins', async () => {
		const w = await world()
		const [mine, theirs] = bases(w, [1, 2])
		const farm = w.spawn('supply', 2, { x: 50, z: 40 })
		const survivor = w.spawn('soldier', 2, { x: 50, z: 44 })
		w.issue({ type: 'stop', player: 2, entities: [survivor.id] })
		const events: string[] = []
		w.events.on(playerDefeated, (player) => events.push(`out:${player.id}`))
		w.events.on(gameOver, ({ winner }) => events.push(`won:${winner}`))
		const session = new LocalSession(w, 1)
		const other = new LocalSession(w, 2)
		run(w, 1)
		expect(session.snapshot().outcome).toBe('playing')

		w.kill(theirs)
		run(w, 1)
		// a supply is a building too
		expect(events).toEqual([])
		w.kill(farm)
		run(w, 1)
		expect(events).toEqual(['out:2', 'won:1'])
		expect(w.winner).toBe(1)
		expect(session.snapshot().outcome).toBe('victory')
		expect(other.snapshot().outcome).toBe('defeat')
		expect(other.snapshot().players.find((p) => p.id === 2)!.defeated).toBe(true)
		expect(mine.alive).toBe(true)

		// the loser gets to watch, but not to play
		expect(other.snapshot().entities.some((entity) => entity.id === mine.id)).toBe(true)
		order(w, [survivor], { type: 'move', point: { x: 30, z: 30 } })
		run(w, 1)
		expect(survivor.orders).toHaveLength(0)
	})

	it('a team is in the game for as long as one of its players is', async () => {
		const w = await world(3)
		const [, two, three] = bases(w, [1, 2, 3])
		run(w, 1)
		w.kill(two)
		run(w, 1)
		expect(w.player(2).defeated).toBe(true)
		expect(w.winner).toBe(null)
		// their ally still sees for both of them
		expect(w.fog.isRevealed(2)).toBe(false)
		expect(new LocalSession(w, 2).snapshot().outcome).toBe('playing')
		w.kill(three)
		run(w, 1)
		expect(w.winner).toBe(1)
	})

	it('a building under construction counts', async () => {
		const w = await world()
		const [, theirs] = bases(w, [1, 2])
		w.spawn('supply', 2, { x: 50, z: 40 }, { underConstruction: true })
		run(w, 1)
		w.kill(theirs)
		run(w, 2)
		expect(w.player(2).defeated).toBe(false)
	})

	it('nobody loses who never had anything to lose', async () => {
		const w = await world()
		w.spawn('soldier', 1, { x: 10, z: 10 })
		w.spawn('hall', 2, { x: 40, z: 40 })
		run(w, 3)
		expect(w.player(1).defeated).toBe(false)
		expect(w.winner).toBe(null)
	})

	it('creeps and neutrals are not in the running', async () => {
		const w = await world()
		const [, theirs] = bases(w, [1, 2])
		w.spawn('mine', 8, { x: 30, z: 40 })
		spawnCamp(w, 9, { x: 50, z: 50 }, ['creep'])
		run(w, 1)
		w.kill(theirs)
		run(w, 1)
		expect(w.winner).toBe(1)
		expect(w.player(9).defeated).toBe(false)
	})

	it('a game module can do without the rule', async () => {
		const w = await createWorld({
			terrain: flatTerrain(64),
			rules: { ...game, victory: null },
			players: [
				{ id: 1, name: 'One', team: 1, color: [0, 0, 1] },
				{ id: 2, name: 'Two', team: 2, color: [1, 0, 0] }
			]
		})
		const [, theirs] = bases(w, [1, 2])
		run(w, 1)
		w.kill(theirs)
		run(w, 2)
		expect(w.winner).toBe(null)
		expect(w.player(2).defeated).toBe(false)
	})
})
